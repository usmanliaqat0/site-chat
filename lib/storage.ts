import type { ConversationRef } from "@/supabase/functions/_shared/api";

export type OwnedAgent = {
  id: string;
  name: string;
  siteUrl: string;
  chatUrl: string;
  inboxUrl: string;
  createdAt: string;
};

const CONV_PREFIX = "sitechat:conv:";
const OWNED_KEY = "sitechat:owned";
const OWNED_EVENT = "sitechat:owned-change";

function readRaw(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the app keeps working without persistence.
  }
}

function isString(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

// ---------- conversation ref per agent ----------

export function getConversationRef(agentId: string): ConversationRef | null {
  const ref = parse<Partial<ConversationRef>>(readRaw(CONV_PREFIX + agentId));
  return ref && isString(ref.id) && isString(ref.token) ? { id: ref.id, token: ref.token } : null;
}

export function setConversationRef(agentId: string, ref: ConversationRef): void {
  write(CONV_PREFIX + agentId, { id: ref.id, token: ref.token });
}

export function clearConversationRef(agentId: string): void {
  write(CONV_PREFIX + agentId, null);
}

// ---------- owned agents ----------

function parseOwned(raw: string | null): OwnedAgent[] {
  const list = parse<unknown>(raw);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (a): a is OwnedAgent =>
      !!a && typeof a === "object" && isString((a as OwnedAgent).id) && isString((a as OwnedAgent).inboxUrl),
  );
}

export function getOwnedAgents(): OwnedAgent[] {
  return parseOwned(readRaw(OWNED_KEY));
}

/** Adds or replaces an agent (matched by id) at the top of the owned list. */
export function addOwnedAgent(agent: OwnedAgent): OwnedAgent[] {
  const next = [agent, ...getOwnedAgents().filter((a) => a.id !== agent.id)];
  write(OWNED_KEY, next);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OWNED_EVENT));
  return next;
}

// useSyncExternalStore helpers: the snapshot is cached so it stays referentially stable.
const EMPTY: OwnedAgent[] = [];
let cachedRaw: string | null = null;
let cachedList: OwnedAgent[] = EMPTY;

export function subscribeOwnedAgents(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(OWNED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(OWNED_EVENT, onChange);
  };
}

export function ownedAgentsSnapshot(): OwnedAgent[] {
  const raw = readRaw(OWNED_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedList = parseOwned(raw);
  }
  return cachedList;
}

export function ownedAgentsServerSnapshot(): OwnedAgent[] {
  return EMPTY;
}
