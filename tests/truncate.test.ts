import { describe, expect, it } from "vitest";
import { errorMessage, safeJson } from "../lib/truncate";

describe("safeJson", () => {
  it("truncates long strings", () => {
    const result = safeJson({ note: "x".repeat(50) }, { maxString: 10 }) as {
      note: string;
    };
    expect(result.note.startsWith("xxxxxxxxxx…")).toBe(true);
    expect(result.note).toContain("truncated");
  });

  it("caps array length", () => {
    const result = safeJson([1, 2, 3, 4, 5], { maxItems: 3 }) as number[];
    expect(result).toEqual([1, 2, 3]);
  });

  it("handles circular structures", () => {
    const input: Record<string, unknown> = { name: "relay" };
    input.self = input;
    const result = safeJson(input) as Record<string, unknown>;
    expect(result.name).toBe("relay");
    expect(result.self).toBe("[Circular]");
  });

  it("serializes dates and errors", () => {
    const date = new Date("2026-01-01T00:00:00.000Z");
    expect(safeJson(date)).toBe("2026-01-01T00:00:00.000Z");
    expect(safeJson(new Error("boom"))).toEqual({ name: "Error", message: "boom" });
  });

  it("shortens error messages", () => {
    expect(errorMessage(new Error("x".repeat(100)), 12)).toHaveLength(13);
  });
});
