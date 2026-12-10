// Owner inbox: overview, thread, reply, set_mode, mark_read. Auth is agent_id + owner_token.
import type { InboxConversation, InboxThreadResponse, Lead, MessageDto, PokePayload } from "../_shared/api.ts";
import { MAX_OWNER_MESSAGE_CHARS } from "../_shared/limits.ts";
import { clientIp, HttpError, json, readJson, withErrors } from "../_shared/http.ts";
import { admin, hashIp, rateLimit } from "../_shared/db.ts";
import { sha256Hex, timingSafeEqualHex } from "../_shared/tokens.ts";
import { convTopic, inboxTopic, poke } from "../_shared/realtime.ts";
import { loadPublicAgent } from "../_shared/agents.ts";
import { codePointLength } from "../_shared/agent_prompt.ts";

const AGENT_ID_RE = /^[A-Za-z0-9]{12}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGE_COLUMNS = "id, role, content, event_type, sources, follow_ups, created_at";
const CONV_COLUMNS =
  "id, channel, mode, needs_human, human_reason, has_lead, visitor_message_count, last_message_at, last_message_preview, owner_last_read_at, created_at";

type Owner = { agentId: string; inboxChannel: string };
type ConvRow = {
  id: string;
  channel: string;
  mode: "ai" | "human";
  needs_human: boolean;
  human_reason: string | null;
  has_lead: boolean;
  visitor_message_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  owner_last_read_at: string | null;
  created_at: string;
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

async function authenticate(body: Record<string, unknown>, ipHash: string): Promise<Owner> {
  const agentId = str(body.agent_id);
  const token = str(body.owner_token);
  let ok = false;
  let inboxChannel = "";
  if (AGENT_ID_RE.test(agentId) && token.length >= 20 && token.length <= 200) {
    const { data, error } = await admin
      .from("agents")
      .select("owner_token_hash, inbox_channel")
      .eq("id", agentId)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      ok = timingSafeEqualHex(await sha256Hex(token), str(data.owner_token_hash));
      inboxChannel = str(data.inbox_channel);
    }
  }
  if (!ok) {
    await rateLimit("inbox_bad_token", ipHash, 600, 10);
    throw new HttpError(401, "unauthorized", "This inbox link is not valid.");
  }
  return { agentId, inboxChannel };
}

function toInboxConversation(c: ConvRow): InboxConversation {
  const unread = !!c.last_message_at &&
    (!c.owner_last_read_at || new Date(c.last_message_at).getTime() > new Date(c.owner_last_read_at).getTime());
  return {
    id: c.id,
    mode: c.mode,
    needs_human: c.needs_human,
    human_reason: c.human_reason,
    has_lead: c.has_lead,
    unread,
    visitor_message_count: c.visitor_message_count,
    last_message_at: c.last_message_at,
    last_message_preview: c.last_message_preview,
    created_at: c.created_at,
  };
}

function toDto(row: Record<string, unknown>): MessageDto {
  return {
    id: Number(row.id),
    role: row.role as MessageDto["role"],
    content: str(row.content),
    event_type: (row.event_type ?? null) as MessageDto["event_type"],
    sources: Array.isArray(row.sources) ? (row.sources as MessageDto["sources"]) : [],
    follow_ups: Array.isArray(row.follow_ups) ? (row.follow_ups as string[]) : [],
    created_at: str(row.created_at),
  };
}

async function requireConversation(owner: Owner, raw: unknown): Promise<ConvRow> {
  const id = str(raw);
  if (!UUID_RE.test(id)) throw new HttpError(404, "not_found", "Conversation not found.");
  const { data, error } = await admin
    .from("conversations")
    .select(CONV_COLUMNS)
    .eq("id", id)
    .eq("agent_id", owner.agentId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "not_found", "Conversation not found.");
  return data as ConvRow;
}

async function thread(owner: Owner, conversationId: string, afterId = 0): Promise<InboxThreadResponse> {
  const conv = await requireConversation(owner, conversationId);
  const { data, error } = await admin
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("conversation_id", conv.id)
    .gt("id", afterId)
    .order("id", { ascending: true })
    .limit(500);
  if (error) throw error;
  return { conversation: toInboxConversation(conv), messages: (data ?? []).map((r) => toDto(r as Record<string, unknown>)) };
}

async function pokeBoth(owner: Owner, conv: ConvRow, kind: PokePayload["kind"]): Promise<void> {
  const payload: PokePayload = { conversation_id: conv.id, kind };
  await Promise.all([poke(inboxTopic(owner.inboxChannel), payload), poke(convTopic(conv.channel), payload)]);
}

async function overview(owner: Owner) {
  const [agent, convRes, leadsRes] = await Promise.all([
    loadPublicAgent(owner.agentId),
    admin
      .from("conversations")
      .select(CONV_COLUMNS)
      .eq("agent_id", owner.agentId)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(100),
    admin
      .from("leads")
      .select("id, conversation_id, name, contact, need, created_at")
      .eq("agent_id", owner.agentId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (!agent) throw new HttpError(404, "not_found", "This assistant does not exist.");
  if (convRes.error) throw convRes.error;
  if (leadsRes.error) throw leadsRes.error;
  return json({
    agent,
    inbox_channel: owner.inboxChannel,
    conversations: ((convRes.data ?? []) as ConvRow[]).map(toInboxConversation),
    leads: (leadsRes.data ?? []) as Lead[],
  });
}

async function reply(owner: Owner, body: Record<string, unknown>) {
  const text = str(body.text).trim();
  if (!text) throw new HttpError(400, "bad_request", "Type a reply first.");
  if (codePointLength(text) > MAX_OWNER_MESSAGE_CHARS) {
    throw new HttpError(400, "too_long", `Replies can be at most ${MAX_OWNER_MESSAGE_CHARS} characters.`);
  }
  const clientMsgId = str(body.client_msg_id);
  if (!UUID_RE.test(clientMsgId)) throw new HttpError(400, "bad_request", "client_msg_id must be a uuid.");
  const conv = await requireConversation(owner, body.conversation_id);
  if (conv.mode !== "human") {
    throw new HttpError(409, "not_human_mode", "Take over the conversation before replying.");
  }
  const { data, error } = await admin
    .from("messages")
    .insert({ conversation_id: conv.id, agent_id: owner.agentId, role: "owner", content: text, client_msg_id: clientMsgId })
    .select("created_at")
    .single();
  if (error) {
    if (error.code === "23505") return json(await thread(owner, conv.id)); // retried reply, already stored
    throw error;
  }
  const { error: upErr } = await admin
    .from("conversations")
    .update({ last_message_at: data.created_at, last_message_preview: text.slice(0, 140), owner_last_read_at: data.created_at })
    .eq("id", conv.id);
  if (upErr) throw upErr;
  await pokeBoth(owner, conv, "message");
  return json(await thread(owner, conv.id));
}

async function setMode(owner: Owner, body: Record<string, unknown>) {
  const mode = body.mode;
  if (mode !== "human" && mode !== "ai") throw new HttpError(400, "bad_request", "mode must be human or ai.");
  const conv = await requireConversation(owner, body.conversation_id);
  if (conv.mode !== mode || conv.needs_human) {
    const update: Record<string, unknown> = { mode, needs_human: false };
    if (mode === "ai") update.reply_pending_since = null;
    const { error } = await admin.from("conversations").update(update).eq("id", conv.id);
    if (error) throw error;
    if (conv.mode !== mode) {
      const { error: evErr } = await admin.from("messages").insert({
        conversation_id: conv.id,
        agent_id: owner.agentId,
        role: "event",
        event_type: mode === "human" ? "owner_joined" : "handed_to_ai",
        content: "",
      });
      if (evErr) throw evErr;
    }
    await pokeBoth(owner, conv, "mode");
  }
  return json(await thread(owner, conv.id));
}

async function markRead(owner: Owner, body: Record<string, unknown>) {
  const conv = await requireConversation(owner, body.conversation_id);
  const { error } = await admin
    .from("conversations")
    .update({ owner_last_read_at: new Date().toISOString() })
    .eq("id", conv.id);
  if (error) throw error;
  return json(await thread(owner, conv.id));
}

Deno.serve(
  withErrors(async (req) => {
    const body = await readJson(req, 8192);
    const ipHash = await hashIp(clientIp(req));
    await rateLimit("inbox", ipHash, 60, 120);
    const owner = await authenticate(body, ipHash);
    switch (body.action) {
      case "overview":
        return await overview(owner);
      case "thread": {
        const n = Number(body.after_id ?? 0);
        return json(await thread(owner, str(body.conversation_id), Number.isSafeInteger(n) && n >= 0 ? n : 0));
      }
      case "reply":
        return await reply(owner, body);
      case "set_mode":
        return await setMode(owner, body);
      case "mark_read":
        return await markRead(owner, body);
      default:
        throw new HttpError(400, "bad_request", "Unknown action.");
    }
  }),
);
