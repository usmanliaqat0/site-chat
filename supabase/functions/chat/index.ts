// Visitor chat: load, send (runs the agent), poll, resume_ai.
import type {
  ChatPollResponse,
  ConversationRef,
  ConversationState,
  MessageDto,
  PokePayload,
} from "../_shared/api.ts";
import { HISTORY_MESSAGES, MAX_VISITOR_MESSAGE_CHARS, MAX_VISITOR_MESSAGES } from "../_shared/limits.ts";
import { clientIp, HttpError, json, readJson, withErrors } from "../_shared/http.ts";
import { admin, hashIp, rateLimit } from "../_shared/db.ts";
import { randomToken, sha256Hex, timingSafeEqualHex } from "../_shared/tokens.ts";
import { convTopic, inboxTopic, poke } from "../_shared/realtime.ts";
import { loadPublicAgent } from "../_shared/agents.ts";
import { callClaude, CLAUDE_MODEL, type ClaudeResponse, type ToolUseBlock } from "../_shared/claude.ts";
import {
  ANSWER_SCHEMA,
  type AnswerKind,
  buildSystemBlocks,
  capAnswer,
  checkLeadInput,
  codePointLength,
  FALLBACK_ANSWER,
  finalizeFollowUps,
  HUMAN_REASON_CHARS,
  mapHistory,
  parseAnswer,
  type PromptPage,
  resolveSources,
  TOOLS,
} from "../_shared/agent_prompt.ts";

const AGENT_ID_RE = /^[A-Za-z0-9]{12}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGE_COLUMNS = "id, role, content, event_type, sources, follow_ups, created_at";
const CONV_COLUMNS =
  "id, agent_id, visitor_token_hash, channel, mode, needs_human, has_lead, visitor_message_count, reply_pending_since";
const MAX_MODEL_CALLS = 3;
const AI_BUDGET_MS = 40000;

type ConvRow = {
  id: string;
  agent_id: string;
  visitor_token_hash: string;
  channel: string;
  mode: "ai" | "human";
  needs_human: boolean;
  has_lead: boolean;
  visitor_message_count: number;
  reply_pending_since: string | null;
};

type AgentForChat = {
  id: string;
  status: string;
  business_name: string | null;
  tone: string | null;
  source_url: string;
  suggested_questions: unknown;
  inbox_channel: string;
};

// ---------- helpers ----------

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function requireAgentId(v: unknown): string {
  const id = str(v);
  if (!AGENT_ID_RE.test(id)) throw new HttpError(404, "not_found", "This assistant does not exist.");
  return id;
}

function parseRef(v: unknown): ConversationRef | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id);
  const token = str(o.token);
  if (!UUID_RE.test(id) || token.length < 20 || token.length > 200) return null;
  return { id, token };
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

async function loadMessages(conversationId: string, afterId = 0): Promise<MessageDto[]> {
  const { data, error } = await admin
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("conversation_id", conversationId)
    .gt("id", afterId)
    .order("id", { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((r) => toDto(r as Record<string, unknown>));
}

async function getConversation(id: string): Promise<ConvRow | null> {
  const { data, error } = await admin.from("conversations").select(CONV_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as ConvRow | null;
}

/** Returns the conversation when the ref's token matches, else null. */
async function authConversation(agentId: string, ref: ConversationRef | null): Promise<ConvRow | null> {
  if (!ref) return null;
  const conv = await getConversation(ref.id);
  if (!conv || conv.agent_id !== agentId) return null;
  const hash = await sha256Hex(ref.token);
  return timingSafeEqualHex(hash, conv.visitor_token_hash) ? conv : null;
}

async function requireConversation(agentId: string, raw: unknown): Promise<ConvRow> {
  const conv = await authConversation(agentId, parseRef(raw));
  if (!conv) throw new HttpError(404, "conversation_not_found", "This chat could not be found. Start a new chat.");
  return conv;
}

function remaining(conv: ConvRow): number {
  return Math.max(0, MAX_VISITOR_MESSAGES - conv.visitor_message_count);
}

async function stateOf(conv: ConvRow): Promise<ConversationState> {
  return {
    id: conv.id,
    mode: conv.mode,
    needs_human: conv.needs_human,
    channel: conv.channel,
    remaining: remaining(conv),
    messages: await loadMessages(conv.id),
  };
}

async function pollOf(conv: ConvRow, afterId: number): Promise<ChatPollResponse> {
  return {
    mode: conv.mode,
    needs_human: conv.needs_human,
    remaining: remaining(conv),
    messages: await loadMessages(conv.id, afterId),
  };
}

async function insertEvent(conv: ConvRow, eventType: string): Promise<void> {
  const { error } = await admin
    .from("messages")
    .insert({ conversation_id: conv.id, agent_id: conv.agent_id, role: "event", event_type: eventType, content: "" });
  if (error) throw error;
}

async function pokeBoth(inboxChannel: string, conv: ConvRow, kind: PokePayload["kind"]): Promise<void> {
  const payload: PokePayload = { conversation_id: conv.id, kind };
  await Promise.all([poke(inboxTopic(inboxChannel), payload), poke(convTopic(conv.channel), payload)]);
}

async function inboxChannelOf(agentId: string): Promise<string> {
  const { data, error } = await admin.from("agents").select("inbox_channel").eq("id", agentId).maybeSingle();
  if (error) throw error;
  return str(data?.inbox_channel);
}

// ---------- agent loop ----------

type AgentResult = {
  answer: string;
  kind: AnswerKind | null;
  sources: { quote: string; title: string; url: string }[];
  follow_ups: string[];
  usage: Record<string, unknown>;
};

type ToolContext = { conv: ConvRow; agent: AgentForChat; visitorTexts: string[] };

async function runTool(block: ToolUseBlock, ctx: ToolContext): Promise<{ content: string; is_error?: boolean }> {
  const { conv, agent } = ctx;
  if (block.name === "save_lead") {
    const checked = checkLeadInput(block.input, ctx.visitorTexts);
    if ("error" in checked) return { content: checked.error, is_error: true };
    const { error } = await admin.from("leads").insert({ agent_id: agent.id, conversation_id: conv.id, ...checked.lead });
    if (error) {
      console.error("lead insert failed", error.message);
      return { content: "Lead not saved because of a server error.", is_error: true };
    }
    await admin.from("conversations").update({ has_lead: true }).eq("id", conv.id);
    await insertEvent(conv, "lead_saved");
    await poke(inboxTopic(agent.inbox_channel), { conversation_id: conv.id, kind: "lead" });
    return { content: "Lead saved." };
  }
  if (block.name === "request_human") {
    const reason = str((block.input ?? {}).reason).trim().slice(0, HUMAN_REASON_CHARS) || null;
    const { error } = await admin
      .from("conversations")
      .update({ mode: "human", needs_human: true, human_reason: reason })
      .eq("id", conv.id);
    if (error) {
      console.error("handoff failed", error.message);
      return { content: "Could not reach the team right now.", is_error: true };
    }
    await insertEvent(conv, "handed_to_human");
    await pokeBoth(agent.inbox_channel, conv, "mode");
    return { content: "A team member has been notified. Tell the visitor someone will reply here soon." };
  }
  return { content: `Unknown tool ${block.name}.`, is_error: true };
}

async function runAgent(conv: ConvRow, agent: AgentForChat, visitorMsgId: number): Promise<AgentResult> {
  const [pagesRes, historyRes, visitorRes] = await Promise.all([
    admin.from("pages").select("position, title, url, text").eq("agent_id", agent.id).order("position"),
    admin
      .from("messages")
      .select("id, role, content")
      .eq("conversation_id", conv.id)
      .lte("id", visitorMsgId)
      .order("id", { ascending: false })
      .limit(HISTORY_MESSAGES),
    admin.from("messages").select("content").eq("conversation_id", conv.id).eq("role", "visitor"),
  ]);
  if (pagesRes.error) throw pagesRes.error;
  if (historyRes.error) throw historyRes.error;
  if (visitorRes.error) throw visitorRes.error;

  const pages = (pagesRes.data ?? []) as PromptPage[];
  const suggestions = Array.isArray(agent.suggested_questions)
    ? agent.suggested_questions.filter((q): q is string => typeof q === "string")
    : [];
  const history = mapHistory(
    ((historyRes.data ?? []) as { role: "visitor" | "assistant" | "owner" | "event"; content: string }[]).reverse(),
  );
  const ctx: ToolContext = { conv, agent, visitorTexts: (visitorRes.data ?? []).map((r) => str(r.content)) };

  // Built once so system and tools stay byte-identical across the loop (prompt cache).
  const system = buildSystemBlocks(
    {
      business_name: agent.business_name,
      tone: agent.tone,
      site_url: agent.source_url,
      suggested_questions: suggestions,
    },
    pages,
    { leadSaved: conv.has_lead },
  );
  const messages: Record<string, unknown>[] = history.map((t) => ({ role: t.role, content: t.content }));

  const usage = { model: CLAUDE_MODEL, calls: 0, input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  const fallback = (why: string): AgentResult => {
    console.warn("agent fallback", why);
    return { answer: FALLBACK_ANSWER, kind: null, sources: [], follow_ups: finalizeFollowUps([], suggestions), usage };
  };
  if (messages.length === 0) return fallback("empty history");

  const started = Date.now();
  let response: ClaudeResponse | null = null;
  for (let call = 1; call <= MAX_MODEL_CALLS; call++) {
    const left = AI_BUDGET_MS - (Date.now() - started);
    if (left < 3000) return fallback("time budget spent");
    response = await callClaude(
      {
        max_tokens: 1200,
        system,
        tools: TOOLS,
        tool_choice: call === MAX_MODEL_CALLS ? { type: "none" } : { type: "auto" },
        output_config: { effort: "low", format: { type: "json_schema", schema: ANSWER_SCHEMA } },
        messages,
      },
      Math.min(25000, left),
    );
    usage.calls++;
    usage.input_tokens += response.usage?.input_tokens ?? 0;
    usage.output_tokens += response.usage?.output_tokens ?? 0;
    usage.cache_creation_input_tokens += response.usage?.cache_creation_input_tokens ?? 0;
    usage.cache_read_input_tokens += response.usage?.cache_read_input_tokens ?? 0;

    if (response.stop_reason !== "tool_use") break;
    if (call === MAX_MODEL_CALLS) return fallback("tool_use on last call");

    const toolUses = response.content.filter((b): b is ToolUseBlock => b.type === "tool_use");
    const results = [];
    for (const block of toolUses) {
      const r = await runTool(block, ctx);
      results.push({ type: "tool_result", tool_use_id: block.id, content: r.content, ...(r.is_error ? { is_error: true } : {}) });
    }
    messages.push({ role: "assistant", content: response.content });
    messages.push({ role: "user", content: results });
  }

  if (!response || (response.stop_reason !== "end_turn" && response.stop_reason !== "stop_sequence")) {
    return fallback(`stop_reason ${response?.stop_reason}`);
  }
  const texts = response.content.filter((b) => b.type === "text") as { text: string }[];
  const parsed = texts.length ? parseAnswer(texts[texts.length - 1].text) : null;
  if (!parsed) return fallback("unparseable answer");

  const { sources, dropped } = resolveSources(parsed.sources, pages);
  if (dropped) console.warn("dropped unverified sources", dropped, "kind", parsed.kind);
  console.log("agent usage", JSON.stringify(usage));
  return {
    answer: capAnswer(parsed.answer),
    kind: parsed.kind,
    sources,
    follow_ups: finalizeFollowUps(parsed.follow_ups, suggestions),
    usage,
  };
}

// ---------- actions ----------

async function load(body: Record<string, unknown>, ipHash: string) {
  await rateLimit("chat_load", ipHash, 60, 60);
  const agentId = requireAgentId(body.agent_id);
  const agent = await loadPublicAgent(agentId);
  if (!agent) throw new HttpError(404, "not_found", "This assistant does not exist.");
  const conv = await authConversation(agentId, parseRef(body.conversation));
  return json({ agent, conversation: conv ? await stateOf(conv) : null });
}

async function send(body: Record<string, unknown>, ipHash: string) {
  const text = str(body.text).trim();
  if (!text) throw new HttpError(400, "bad_request", "Type a message first.");
  if (codePointLength(text) > MAX_VISITOR_MESSAGE_CHARS) {
    throw new HttpError(400, "too_long", `Messages can be at most ${MAX_VISITOR_MESSAGE_CHARS} characters.`);
  }
  const clientMsgId = str(body.client_msg_id);
  if (!UUID_RE.test(clientMsgId)) throw new HttpError(400, "bad_request", "client_msg_id must be a uuid.");
  const agentId = requireAgentId(body.agent_id);

  await rateLimit("chat_send_min", ipHash, 60, 10);
  await rateLimit("chat_send_day", ipHash, 86400, 100);

  const { data: agentData, error: agentErr } = await admin
    .from("agents")
    .select("id, status, business_name, tone, source_url, suggested_questions, inbox_channel")
    .eq("id", agentId)
    .maybeSingle();
  if (agentErr) throw agentErr;
  if (!agentData) throw new HttpError(404, "not_found", "This assistant does not exist.");
  const agent = agentData as AgentForChat;
  if (agent.status !== "ready") throw new HttpError(409, "not_ready", "This assistant is not ready yet.");
  await rateLimit("chat_agent_day", agentId, 86400, 500);

  let conv: ConvRow | null;
  let token: string | undefined;
  if (body.conversation) {
    conv = await requireConversation(agentId, body.conversation);
  } else {
    await rateLimit("chat_new_conv", `${agentId}:${ipHash}`, 3600, 5);
    token = randomToken();
    const { data, error } = await admin
      .from("conversations")
      .insert({
        agent_id: agentId,
        visitor_token_hash: await sha256Hex(token),
        channel: randomToken(),
        visitor_ip_hash: ipHash,
      })
      .select(CONV_COLUMNS)
      .single();
    if (error) throw error;
    conv = data as ConvRow;
  }
  const created = token !== undefined;
  const discardNew = async () => {
    if (created) await admin.from("conversations").delete().eq("id", conv!.id);
  };

  const { data: msgId, error: rpcErr } = await admin.rpc("add_visitor_message", {
    p_conversation_id: conv.id,
    p_content: text,
    p_client_msg_id: clientMsgId,
  });
  if (rpcErr) {
    await discardNew();
    const m = rpcErr.message ?? "";
    if (m.includes("limit_reached")) {
      throw new HttpError(429, "limit_reached", `This chat has reached its ${MAX_VISITOR_MESSAGES} message limit. Start a new chat.`);
    }
    if (m.includes("reply_pending")) throw new HttpError(409, "reply_pending", "Still answering your last message.");
    if (m.includes("not_found")) throw new HttpError(404, "conversation_not_found", "This chat could not be found.");
    throw rpcErr;
  }
  const visitorMsgId = Number(msgId);
  await poke(inboxTopic(agent.inbox_channel), { conversation_id: conv.id, kind: created ? "conversation" : "message" });

  conv = (await getConversation(conv.id))!;
  const respond = async (c: ConvRow) => json({ conversation: { ...(await stateOf(c)), ...(created ? { token } : {}) } });

  if (conv.mode === "human") return respond(conv);

  // A retried send whose answer already exists must not be answered twice.
  const { data: later, error: laterErr } = await admin
    .from("messages")
    .select("id")
    .eq("conversation_id", conv.id)
    .eq("role", "assistant")
    .gt("id", visitorMsgId)
    .limit(1);
  if (laterErr) throw laterErr;
  if (later && later.length) return respond(conv);

  let result: AgentResult;
  try {
    result = await runAgent(conv, agent, visitorMsgId);
  } catch (err) {
    console.error("agent failed", err);
    // A tool may already have saved a lead or asked for a person. Keep that chat and say so honestly.
    const after = await getConversation(conv.id);
    const toolRan = after !== null && ((after.has_lead && !conv.has_lead) || (after.needs_human && !conv.needs_human));
    if (toolRan) {
      const reply = after.has_lead && !conv.has_lead ? LEAD_SAVED_FALLBACK : HANDOFF_FALLBACK;
      conv = await saveAssistantReply(conv, agent, { answer: reply, kind: null, sources: [], follow_ups: [], usage: {} });
      return respond(conv);
    }
    await admin.from("conversations").update({ reply_pending_since: null }).eq("id", conv.id);
    await discardNew();
    if (err instanceof HttpError) throw err;
    throw new HttpError(503, "ai_unavailable", "The assistant is busy. Please try again.");
  }

  conv = await saveAssistantReply(conv, agent, result);
  return respond(conv);
}

const LEAD_SAVED_FALLBACK = "Thanks, your details are saved and the team will get back to you. I could not finish my answer, please ask again.";
const HANDOFF_FALLBACK = "I have asked the team to join. Someone will reply here soon.";

type ReplyFields = Pick<AgentResult, "answer" | "kind" | "sources" | "follow_ups" | "usage">;

/** Stores an assistant reply, clears the pending flag and notifies both sides. */
async function saveAssistantReply(conv: ConvRow, agent: AgentForChat, reply: ReplyFields): Promise<ConvRow> {
  const { data: inserted, error: insErr } = await admin
    .from("messages")
    .insert({
      conversation_id: conv.id,
      agent_id: agent.id,
      role: "assistant",
      content: reply.answer,
      answer_kind: reply.kind,
      sources: reply.sources,
      follow_ups: reply.follow_ups,
      usage: reply.usage,
    })
    .select("created_at")
    .single();
  if (insErr) {
    await admin.from("conversations").update({ reply_pending_since: null }).eq("id", conv.id);
    throw insErr;
  }
  await admin
    .from("conversations")
    .update({
      reply_pending_since: null,
      last_message_at: inserted.created_at,
      last_message_preview: reply.answer.slice(0, 140),
    })
    .eq("id", conv.id);
  const fresh = (await getConversation(conv.id))!;
  await pokeBoth(agent.inbox_channel, fresh, "message");
  return fresh;
}

function afterIdOf(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

async function poll(body: Record<string, unknown>, ipHash: string) {
  await rateLimit("chat_poll", ipHash, 60, 60);
  const agentId = requireAgentId(body.agent_id);
  const conv = await requireConversation(agentId, body.conversation);
  return json(await pollOf(conv, afterIdOf(body.after_id)));
}

async function resumeAi(body: Record<string, unknown>, ipHash: string) {
  await rateLimit("chat_poll", ipHash, 60, 60);
  const agentId = requireAgentId(body.agent_id);
  let conv = await requireConversation(agentId, body.conversation);
  if (conv.mode !== "ai" || conv.needs_human) {
    const { error } = await admin
      .from("conversations")
      .update({ mode: "ai", needs_human: false, reply_pending_since: null })
      .eq("id", conv.id);
    if (error) throw error;
    await insertEvent(conv, "handed_to_ai");
    conv = (await getConversation(conv.id))!;
    await pokeBoth(await inboxChannelOf(agentId), conv, "mode");
  }
  return json(await pollOf(conv, 0));
}

Deno.serve(
  withErrors(async (req) => {
    const body = await readJson(req, 8192);
    const ipHash = await hashIp(clientIp(req));
    switch (body.action) {
      case "load":
        return await load(body, ipHash);
      case "send":
        return await send(body, ipHash);
      case "poll":
        return await poll(body, ipHash);
      case "resume_ai":
        return await resumeAi(body, ipHash);
      default:
        throw new HttpError(400, "bad_request", "Unknown action.");
    }
  }),
);
