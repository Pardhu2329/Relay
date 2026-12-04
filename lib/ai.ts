import type { AiResult } from "./types";

interface GenerateAiOptions {
  system: string;
  prompt: string;
  model?: string;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

function simulate(prompt: string, system: string): string {
  const compact = prompt.replace(/\s+/g, " ").trim();
  const preview = compact.length > 420 ? `${compact.slice(0, 420)}…` : compact;
  const tone = system.toLowerCase().includes("classif") ? "Classification" : "Summary";

  return [
    `[simulated ${tone.toLowerCase()}] ${preview || "No prompt was provided."}`,
    "",
    "This run did not call a model because AI_API_KEY is not configured. Set AI_API_KEY (and optionally AI_BASE_URL / AI_MODEL) to enable live responses.",
  ].join("\n");
}

export async function generateAi(options: GenerateAiOptions): Promise<AiResult> {
  const apiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "";
  const model = options.model || process.env.AI_MODEL || "gpt-4o-mini";
  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

  if (!apiKey) {
    return {
      text: simulate(options.prompt, options.system),
      model: "simulated",
      simulated: true,
    };
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 700,
        messages: [
          {
            role: "system",
            content: options.system || "You are a concise automation assistant.",
          },
          { role: "user", content: options.prompt },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    throw new Error(
      `Could not reach the AI provider: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`AI request failed with ${response.status}: ${detail || response.statusText}`);
  }

  const payload = (await response.json().catch(() => null)) as ChatCompletionResponse | null;
  const text = payload?.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error("The AI provider returned an empty response.");
  }

  return {
    text,
    model,
    simulated: false,
    usage: payload?.usage
      ? {
          promptTokens: payload.usage.prompt_tokens,
          completionTokens: payload.usage.completion_tokens,
          totalTokens: payload.usage.total_tokens,
        }
      : undefined,
  };
}
