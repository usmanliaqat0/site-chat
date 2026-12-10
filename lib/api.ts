import type { ApiError, TrainEvent } from "@/supabase/functions/_shared/api";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

export type FunctionName = "train" | "chat" | "inbox";

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

const NETWORK_MESSAGE = "Could not reach the server. Check your connection and try again.";

function endpoint(fn: FunctionName): string {
  return `${supabaseUrl()}/functions/v1/${fn}`;
}

async function post(fn: FunctionName, body: object, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(endpoint(fn), {
      method: "POST",
      headers: { apikey: supabasePublishableKey(), "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError(0, "network", NETWORK_MESSAGE);
  }
}

async function errorFrom(res: Response): Promise<ApiClientError> {
  try {
    const data = (await res.json()) as Partial<ApiError>;
    if (data.error?.message) return new ApiClientError(res.status, data.error.code ?? "error", data.error.message);
  } catch {
    // Not JSON: fall through to a generic message.
  }
  return new ApiClientError(res.status, "http_error", "Something went wrong. Please try again.");
}

/** POSTs `body` to an Edge Function and returns the parsed JSON response. */
export async function callFunction<TRes>(fn: FunctionName, body: object): Promise<TRes> {
  const res = await post(fn, body);
  if (!res.ok) throw await errorFrom(res);
  try {
    return (await res.json()) as TRes;
  } catch {
    throw new ApiClientError(res.status, "bad_response", "The server sent an unexpected response.");
  }
}

/**
 * Starts training for the site at `url` and reports each NDJSON event.
 * Resolves when the stream ends. Aborting resolves quietly.
 */
export async function streamTrain(
  url: string,
  onEvent: (e: TrainEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  try {
    const res = await post("train", { action: "start", url }, signal);
    if (!res.ok) throw await errorFrom(res);
    if (!res.body) throw new ApiClientError(res.status, "bad_response", "The server sent an unexpected response.");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const emit = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        onEvent(JSON.parse(trimmed) as TrainEvent);
      } catch {
        // Ignore a malformed line rather than failing the whole stream.
      }
    };

    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") throw err;
        throw new ApiClientError(0, "network", NETWORK_MESSAGE);
      }
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(emit);
    }
    buffer += decoder.decode();
    emit(buffer);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return;
    throw err;
  }
}
