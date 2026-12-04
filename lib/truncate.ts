interface TruncateOptions {
  maxString?: number;
  maxItems?: number;
  maxDepth?: number;
}

const DEFAULTS: Required<TruncateOptions> = {
  maxString: 4000,
  maxItems: 100,
  maxDepth: 10,
};

export function safeJson(value: unknown, options: TruncateOptions = {}): unknown {
  const limits = { ...DEFAULTS, ...options };
  const seen = new WeakSet<object>();

  function walk(current: unknown, depth: number): unknown {
    if (current === null || current === undefined) return current ?? null;
    if (typeof current === "string") {
      return current.length > limits.maxString
        ? `${current.slice(0, limits.maxString)}… [truncated ${current.length - limits.maxString} chars]`
        : current;
    }
    if (typeof current === "number" || typeof current === "boolean") return current;
    if (typeof current === "bigint") return current.toString();
    if (typeof current === "function") return "[Function]";
    if (current instanceof Date) return current.toISOString();
    if (current instanceof Error) return { name: current.name, message: current.message };

    if (typeof current !== "object") return String(current);

    if (seen.has(current)) return "[Circular]";
    if (depth >= limits.maxDepth) return "[Max depth reached]";
    seen.add(current);

    if (Array.isArray(current)) {
      return current.slice(0, limits.maxItems).map((entry) => walk(entry, depth + 1));
    }

    if (current instanceof Map) {
      return Object.fromEntries(
        [...current.entries()]
          .slice(0, limits.maxItems)
          .map(([key, entry]) => [String(key), walk(entry, depth + 1)]),
      );
    }

    if (current instanceof Set) {
      return [...current].slice(0, limits.maxItems).map((entry) => walk(entry, depth + 1));
    }

    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(current as Record<string, unknown>).slice(
      0,
      limits.maxItems,
    )) {
      result[key] = walk(entry, depth + 1);
    }
    return result;
  }

  return walk(value, 0);
}

export function errorMessage(error: unknown, maxLength = 1000): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.length > maxLength ? `${message.slice(0, maxLength)}…` : message;
}
