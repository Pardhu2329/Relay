import vm from "node:vm";

const MAX_CODE_LENGTH = 20_000;

export interface SandboxResult {
  output: unknown;
  logs: string[];
}

function serializeLogArgs(args: unknown[]): string {
  return args
    .map((value) => {
      if (typeof value === "string") return value;
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    })
    .join(" ")
    .slice(0, 1000);
}

export function runCode(
  code: string,
  context: Record<string, unknown>,
  timeoutMs = 2000,
): SandboxResult {
  if (code.length > MAX_CODE_LENGTH) {
    throw new Error(`Code is too large (limit ${MAX_CODE_LENGTH} characters).`);
  }

  const logs: string[] = [];
  const sandbox = {
    ...context,
    console: {
      log: (...args: unknown[]) => logs.push(serializeLogArgs(args)),
      info: (...args: unknown[]) => logs.push(serializeLogArgs(args)),
      warn: (...args: unknown[]) => logs.push(`warn: ${serializeLogArgs(args)}`),
      error: (...args: unknown[]) => logs.push(`error: ${serializeLogArgs(args)}`),
    },
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
  };

  const vmContext = vm.createContext(sandbox);
  const script = new vm.Script(`(function () {\n"use strict";\n${code}\n})()`, {
    filename: "relay-transform.js",
  });

  let output: unknown;
  try {
    output = script.runInContext(vmContext, { timeout: timeoutMs });
  } catch (error) {
    throw new Error(`Code failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  if (output && typeof (output as { then?: unknown }).then === "function") {
    throw new Error("Code must return synchronously. Async transforms are not supported.");
  }

  return { output, logs };
}

export function evaluateExpression(
  expression: string,
  context: Record<string, unknown>,
  timeoutMs = 1000,
): boolean {
  if (!expression.trim()) throw new Error("Condition expression is empty.");
  if (expression.length > MAX_CODE_LENGTH) {
    throw new Error("Condition expression is too large.");
  }

  const sandbox = {
    ...context,
    console: { log: () => undefined },
    URL,
    URLSearchParams,
  };
  const vmContext = vm.createContext(sandbox);
  const script = new vm.Script(`Boolean(${expression})`, {
    filename: "relay-condition.js",
  });

  try {
    return Boolean(script.runInContext(vmContext, { timeout: timeoutMs }));
  } catch (error) {
    throw new Error(`Condition failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
