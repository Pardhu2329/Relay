import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { HttpMethod, HttpResult } from "./types";

const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_REDIRECTS = 4;

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

function normalizeIp(address: string): string {
  const lower = address.toLowerCase();
  if (lower.startsWith("::ffff:")) return lower.slice(7);
  return lower;
}

function isPrivateIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return false;
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(address: string): boolean {
  const lower = address.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea")) return true;
  if (lower.startsWith("feb")) return true;
  return false;
}

export function isPrivateAddress(address: string): boolean {
  const normalized = normalizeIp(address);
  const version = isIP(normalized);
  if (version === 4) return isPrivateIpv4(normalized);
  if (version === 6) return isPrivateIpv6(normalized);
  return false;
}

function assertAllowedHostname(hostname: string): void {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (
    host === "metadata.google.internal" ||
    host === "metadata.goog" ||
    host === "169.254.169.254"
  ) {
    throw new SsrfError("Cloud metadata endpoints are blocked.");
  }

  const allowPrivate = process.env.ALLOW_PRIVATE_HTTP === "true";
  if (allowPrivate) return;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    throw new SsrfError(
      "This URL points to a private network. Set ALLOW_PRIVATE_HTTP=true for local demo use.",
    );
  }

  const version = isIP(host);
  if (version > 0 && isPrivateAddress(host)) {
    throw new SsrfError("This URL points to a private IP address.");
  }
}

async function assertSafeUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new SsrfError(`Invalid URL: ${rawUrl}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SsrfError("Only http and https URLs are supported.");
  }
  if (url.username || url.password) {
    throw new SsrfError(
      "URLs with embedded credentials are not allowed. Use a credential instead.",
    );
  }

  assertAllowedHostname(url.hostname);

  if (process.env.ALLOW_PRIVATE_HTTP !== "true" && isIP(url.hostname) === 0) {
    let addresses: Array<{ address: string }>;
    try {
      addresses = await lookup(url.hostname, { all: true });
    } catch {
      throw new SsrfError(`Could not resolve host: ${url.hostname}`);
    }
    if (addresses.some((entry) => isPrivateAddress(entry.address))) {
      throw new SsrfError("This hostname resolves to a private network address.");
    }
  }

  return url;
}

function pickHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of ["content-type", "content-length", "date", "server"]) {
    const value = headers.get(key);
    if (value) result[key] = value;
  }
  return result;
}

async function parseResponseBody(
  response: Response,
): Promise<{ body: unknown; truncated: boolean }> {
  const contentLength = Number(response.headers.get("content-length") ?? "0");
  const truncated = contentLength > MAX_RESPONSE_BYTES;
  const text = (await response.text()).slice(0, MAX_RESPONSE_BYTES);
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("json") || looksLikeJson(text)) {
    try {
      return { body: JSON.parse(text), truncated };
    } catch {
      return { body: text, truncated };
    }
  }
  return { body: text, truncated };
}

function looksLikeJson(value: string): boolean {
  const trimmed = value.trim();
  return (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  );
}

export interface HttpRequestOptions {
  method: HttpMethod;
  url: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export async function requestHttp(options: HttpRequestOptions): Promise<HttpResult> {
  const start = Date.now();
  const timeoutMs = Math.min(60_000, Math.max(1_000, options.timeoutMs ?? 10_000));
  let method = options.method || "GET";
  let body = options.body || "";
  let currentUrl = await assertSafeUrl(options.url);

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const headers: Record<string, string> = {
      "User-Agent": "Relay/1.0 (workflow automation)",
      ...options.headers,
    };

    let response: Response;
    try {
      response = await fetch(currentUrl, {
        method,
        headers,
        body: method === "GET" ? undefined : body || undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new Error(
        `Request to ${currentUrl.host} failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        const parsed = await parseResponseBody(response);
        return {
          status: response.status,
          ok: response.ok,
          url: currentUrl.toString(),
          headers: pickHeaders(response.headers),
          body: parsed.body,
          durationMs: Date.now() - start,
          truncated: parsed.truncated,
        };
      }

      const nextUrl = new URL(location, currentUrl);
      currentUrl = await assertSafeUrl(nextUrl.toString());

      if ([301, 302, 303].includes(response.status)) {
        method = "GET";
        body = "";
      }
      continue;
    }

    const parsed = await parseResponseBody(response);
    return {
      status: response.status,
      ok: response.ok,
      url: currentUrl.toString(),
      headers: pickHeaders(response.headers),
      body: parsed.body,
      durationMs: Date.now() - start,
      truncated: parsed.truncated,
    };
  }

  throw new Error(`Too many redirects (max ${MAX_REDIRECTS}).`);
}
