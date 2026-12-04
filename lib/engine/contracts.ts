import type { HttpRequestOptions } from "../http";
import type { AiResult, CredentialPayload, HttpResult } from "../types";
import type { SandboxResult } from "./sandbox";

export interface AiRequest {
  system: string;
  prompt: string;
  model?: string;
}

export interface ExecuteServices {
  requestHttp: (options: HttpRequestOptions) => Promise<HttpResult>;
  generateAi: (options: AiRequest) => Promise<AiResult>;
  loadCredential: (credentialId: string, userId: string) => Promise<CredentialPayload | null>;
  sleep: (ms: number) => Promise<void>;
  runCode: (code: string, context: Record<string, unknown>, timeoutMs?: number) => SandboxResult;
  evaluateExpression: (
    expression: string,
    context: Record<string, unknown>,
    timeoutMs?: number,
  ) => boolean;
  now: () => Date;
}

export interface NodeResult {
  output: unknown;
  display?: unknown;
  branch?: "true" | "false";
  logs?: string[];
}

export type NodeFinishStatus = "success" | "failed" | "skipped";
