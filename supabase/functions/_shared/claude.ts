// Minimal Anthropic Messages API client over fetch (no SDK).
// Written against the Messages API reference as of 2026-11 with `anthropic-version: 2026-10-21`:
// - On 2026-10-21 any `temperature`, `top_p` or `top_k` is a 400, so callers must never send them.
// - Structured output: `output_config: { format: { type: "json_schema", schema } }`; every object in the
//   schema needs `additionalProperties: false`; string/array length constraints are not supported.
// - claude-haiku-5-5 runs adaptive thinking by default and thinking counts toward `max_tokens`;
//   use `output_config.effort` ("low" for cheap calls). Responses can start with `thinking` blocks,
//   so read text blocks by type, never `content[0]`.
// - Prompt caching: `cache_control: { type: "ephemeral" }` on a system or content block.
// - stop_reason: end_turn | max_tokens | stop_sequence | tool_use | pause_turn | refusal.
// - Forced tool_choice (`any` / `tool`) works on Haiku 5.5 but skips thinking.
import { HttpError } from "./http.ts";

const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2026-10-21";

export const CLAUDE_MODEL: string = Deno.env.get("CLAUDE_MODEL") ?? "claude-haiku-5-5";

export type TextBlock = { type: "text"; text: string; citations?: unknown[] | null };
export type ThinkingBlock = { type: "thinking"; thinking: string; signature: string };
export type RedactedThinkingBlock = { type: "redacted_thinking"; data: string };
export type ToolUseBlock = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
export type ContentBlock =
  | TextBlock
  | ThinkingBlock
  | RedactedThinkingBlock
  | ToolUseBlock
  | { type: string; [key: string]: unknown };

export type StopReason =
  | "end_turn"
  | "max_tokens"
  | "stop_sequence"
  | "tool_use"
  | "pause_turn"
  | "refusal"
  | null;

export type ClaudeUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  [key: string]: unknown;
};

export type ClaudeResponse = {
  id: string;
  type: "message";
  role: "assistant";
  model: string;
  content: ContentBlock[];
  stop_reason: StopReason;
  stop_details?: { type: string; category?: string | null; explanation?: string | null } | null;
  usage: ClaudeUsage;
};

const busy = () => new HttpError(503, "ai_unavailable", "The assistant is busy. Please try again.");

function retryable(status: number): boolean {
  return status === 429 || status === 529 || status >= 500;
}

/**
 * Sends one Messages API request. Retries once on 429/5xx/overloaded (not on timeout, so the
 * worst case stays bounded). Throws HttpError 503 `ai_unavailable` on any failure.
 * The caller decides what a usable `stop_reason` is.
 */
export async function callClaude(body: Record<string, unknown>, timeoutMs = 25000): Promise<ClaudeResponse> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY is not set");
    throw busy();
  }
  const payload = JSON.stringify({ model: CLAUDE_MODEL, ...body });
  const deadline = Date.now() + timeoutMs;

  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 1000) break;
    let res: Response;
    try {
      res = await fetch(API_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": API_VERSION,
        },
        body: payload,
        signal: AbortSignal.timeout(remaining),
      });
    } catch (err) {
      console.error("claude request failed", err instanceof Error ? err.message : err);
      throw busy();
    }

    if (res.ok) {
      try {
        return (await res.json()) as ClaudeResponse;
      } catch (err) {
        console.error("claude response was not JSON", err instanceof Error ? err.message : err);
        throw busy();
      }
    }

    const detail = (await res.text().catch(() => "")).slice(0, 500);
    console.error("claude error", res.status, detail);
    if (!retryable(res.status) || attempt === 1) break;

    const retryAfter = Number(res.headers.get("retry-after"));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 3000) : 800;
    if (Date.now() + waitMs > deadline - 1000) break;
    await new Promise((r) => setTimeout(r, waitMs));
  }
  throw busy();
}

/** Text of the first `text` block, or "" when there is none. */
export function firstText(response: ClaudeResponse): string {
  for (const block of response.content ?? []) {
    if (block.type === "text" && typeof (block as TextBlock).text === "string") return (block as TextBlock).text;
  }
  return "";
}
