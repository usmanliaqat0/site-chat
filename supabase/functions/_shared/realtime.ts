// Realtime "poke" broadcasts over the REST endpoint. Payloads carry ids only, never message content.
// Header per https://supabase.com/docs/guides/realtime/broadcast ("Broadcast using the REST API"): apikey only.
import { POKE_EVENT, type PokePayload } from "./api.ts";
import { secretKey, SUPABASE_URL } from "./db.ts";

export const inboxTopic = (channel: string): string => `inbox:${channel}`;
export const convTopic = (channel: string): string => `conv:${channel}`;

/** Fire-and-forget broadcast. Never throws; failures are logged. */
export async function poke(topic: string, payload: PokePayload): Promise<void> {
  try {
    const res = await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: secretKey, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ topic, event: POKE_EVENT, payload, private: false }] }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      console.error("realtime poke failed", res.status, (await res.text()).slice(0, 300));
    } else {
      await res.body?.cancel();
    }
  } catch (err) {
    console.error("realtime poke error", err instanceof Error ? err.message : err);
  }
}
