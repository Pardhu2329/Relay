import { beforeAll, describe, expect, it } from "vitest";
import {
  constantTimeEqual,
  decryptJson,
  encryptJson,
  generateEncryptionKey,
  randomToken,
  sha256,
} from "../lib/crypto";
import { isPrivateAddress, requestHttp, SsrfError } from "../lib/http";
import { hashPassword, verifyPassword } from "../lib/password";

beforeAll(() => {
  process.env.ENCRYPTION_KEY = generateEncryptionKey();
});

describe("crypto", () => {
  it("encrypts and decrypts credential payloads", () => {
    const payload = { token: "super-secret-token", username: "relay" };
    const encrypted = encryptJson(payload);
    expect(encrypted).not.toContain("super-secret-token");
    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(decryptJson(encrypted)).toEqual(payload);
  });

  it("produces non-deterministic ciphertext", () => {
    const first = encryptJson({ value: "same" });
    const second = encryptJson({ value: "same" });
    expect(first).not.toBe(second);
  });

  it("compares secrets in constant time", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(sha256("abc")).toHaveLength(64);
  });

  it("generates URL-safe random tokens", () => {
    const token = randomToken(16);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token).not.toBe(randomToken(16));
  });
});

describe("password hashing", () => {
  it("verifies the right password and rejects the wrong one", async () => {
    const hash = await hashPassword("correct-horse-battery-staple");
    expect(hash.startsWith("scrypt$")).toBe(true);
    await expect(verifyPassword("correct-horse-battery-staple", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong", hash)).resolves.toBe(false);
  });

  it("uses a different salt for each hash", async () => {
    const first = await hashPassword("same-password");
    const second = await hashPassword("same-password");
    expect(first).not.toBe(second);
  });
});

describe("SSRF guard", () => {
  it("identifies private and link-local addresses", () => {
    for (const address of [
      "127.0.0.1",
      "10.0.0.1",
      "192.168.1.10",
      "172.16.0.1",
      "169.254.169.254",
      "::1",
      "fc00::1",
      "fe80::1",
    ]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
    for (const address of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) {
      expect(isPrivateAddress(address), address).toBe(false);
    }
  });

  it("blocks private URLs by default", async () => {
    const previous = process.env.ALLOW_PRIVATE_HTTP;
    process.env.ALLOW_PRIVATE_HTTP = "false";
    await expect(
      requestHttp({ method: "GET", url: "http://127.0.0.1:3000/admin" }),
    ).rejects.toBeInstanceOf(SsrfError);
    await expect(
      requestHttp({ method: "GET", url: "http://169.254.169.254/latest/meta-data" }),
    ).rejects.toBeInstanceOf(SsrfError);
    process.env.ALLOW_PRIVATE_HTTP = previous;
  });

  it("blocks non-http protocols and embedded credentials", async () => {
    await expect(requestHttp({ method: "GET", url: "file:///etc/passwd" })).rejects.toThrow(
      /http and https/,
    );
    await expect(
      requestHttp({ method: "GET", url: "https://user:pass@example.com" }),
    ).rejects.toThrow(/embedded credentials/);
  });
});
