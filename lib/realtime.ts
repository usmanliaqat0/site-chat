import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { POKE_EVENT } from "@/supabase/functions/_shared/api";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

let client: SupabaseClient | null = null;

function browserClient(): SupabaseClient {
  client ??= createClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

type Entry = {
  channel: RealtimeChannel;
  listeners: Set<() => void>;
  subscribed: boolean;
  removeTimer?: ReturnType<typeof setTimeout>;
};

// supabase-js reuses a channel by topic, even while it is still leaving. Sharing one channel per
// topic and removing it a tick late lets an immediate resubscribe (React StrictMode) reuse it safely.
const entries = new Map<string, Entry>();

function openEntry(topic: string): Entry {
  const supabase = browserClient();
  const entry: Entry = { channel: supabase.channel(topic), listeners: new Set(), subscribed: false };
  entry.channel
    .on("broadcast", { event: POKE_EVENT }, () => entry.listeners.forEach((fn) => fn()))
    .subscribe((status) => {
      entry.subscribed = status === "SUBSCRIBED";
      if (entry.subscribed) entry.listeners.forEach((fn) => fn());
    });
  entries.set(topic, entry);
  return entry;
}

/**
 * Calls `onPoke` whenever the server broadcasts a poke on `topic`, and once after subscribing
 * so anything missed while connecting is refetched. Returns a cleanup function.
 */
export function subscribePokes(topic: string, onPoke: () => void): () => void {
  const entry = entries.get(topic) ?? openEntry(topic);
  clearTimeout(entry.removeTimer);
  const listener = () => onPoke();
  entry.listeners.add(listener);
  if (entry.subscribed) onPoke();

  return () => {
    entry.listeners.delete(listener);
    if (entry.listeners.size > 0) return;
    entry.removeTimer = setTimeout(() => {
      if (entry.listeners.size > 0) return;
      entries.delete(topic);
      void browserClient().removeChannel(entry.channel);
    }, 0);
  };
}
