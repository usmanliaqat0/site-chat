// Request/response contract shared by the Edge Functions and the Next app.
// This file must stay import-free so both Deno and Next can load it.

export type AgentStatus = "training" | "ready" | "failed";

export type PublicPage = { title: string; url: string };

export type PublicAgent = {
  id: string;
  business_name: string | null;
  site_url: string;
  status: AgentStatus;
  status_detail: string | null;
  summary: string | null; // two lines separated by "\n"
  suggested_questions: string[];
  pages: PublicPage[];
};

export type Source = { quote: string; title: string; url: string };

export type MessageRole = "visitor" | "assistant" | "owner" | "event";
export type EventType = "lead_saved" | "handed_to_human" | "owner_joined" | "handed_to_ai";

export type MessageDto = {
  id: number;
  role: MessageRole;
  content: string;
  event_type: EventType | null;
  sources: Source[];
  follow_ups: string[];
  created_at: string;
};

export type ConversationMode = "ai" | "human";

/** Visitor credentials for one conversation, kept in localStorage. */
export type ConversationRef = { id: string; token: string };

export type ConversationState = {
  id: string;
  mode: ConversationMode;
  needs_human: boolean;
  channel: string; // Realtime topic is `conv:${channel}`
  remaining: number; // visitor messages left
  messages: MessageDto[];
};

export type ApiError = { error: { code: string; message: string } };

// ---------- train ----------

export type TrainStartRequest = { action: "start"; url: string };
export type TrainStatusRequest = { action: "status"; agent_id: string };

/** NDJSON events streamed by train/start, one JSON object per line. */
export type TrainEvent =
  | { type: "created"; agent_id: string; owner_token: string }
  | { type: "plan"; total: number }
  | { type: "page"; done: number; total: number; url: string; title: string; ok: boolean }
  | { type: "summarizing" }
  | { type: "done"; agent: PublicAgent }
  | { type: "error"; code: string; message: string };

export type TrainStatusResponse = { agent: PublicAgent };

// ---------- chat (visitor) ----------

export type ChatLoadRequest = { action: "load"; agent_id: string; conversation?: ConversationRef };
export type ChatLoadResponse = { agent: PublicAgent; conversation: ConversationState | null };

export type ChatSendRequest = {
  action: "send";
  agent_id: string;
  conversation?: ConversationRef;
  text: string;
  client_msg_id: string; // uuid generated in the browser
};
/** `token` is present only when this send created the conversation. */
export type ChatSendResponse = { conversation: ConversationState & { token?: string } };

export type ChatPollRequest = {
  action: "poll";
  agent_id: string;
  conversation: ConversationRef;
  after_id: number;
};
export type ChatPollResponse = {
  mode: ConversationMode;
  needs_human: boolean;
  remaining: number;
  messages: MessageDto[]; // messages with id > after_id
};

export type ChatResumeAiRequest = { action: "resume_ai"; agent_id: string; conversation: ConversationRef };
export type ChatResumeAiResponse = ChatPollResponse;

// ---------- inbox (owner) ----------

type OwnerAuth = { agent_id: string; owner_token: string };

export type InboxConversation = {
  id: string;
  mode: ConversationMode;
  needs_human: boolean;
  human_reason: string | null;
  has_lead: boolean;
  unread: boolean;
  visitor_message_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  created_at: string;
};

export type Lead = {
  id: string;
  conversation_id: string;
  name: string;
  contact: string;
  need: string;
  created_at: string;
};

export type InboxOverviewRequest = OwnerAuth & { action: "overview" };
export type InboxOverviewResponse = {
  agent: PublicAgent;
  inbox_channel: string; // Realtime topic is `inbox:${inbox_channel}`
  conversations: InboxConversation[];
  leads: Lead[];
};

export type InboxThreadRequest = OwnerAuth & { action: "thread"; conversation_id: string; after_id?: number };
export type InboxThreadResponse = { conversation: InboxConversation; messages: MessageDto[] };

export type InboxReplyRequest = OwnerAuth & {
  action: "reply";
  conversation_id: string;
  text: string;
  client_msg_id: string;
};
export type InboxSetModeRequest = OwnerAuth & {
  action: "set_mode";
  conversation_id: string;
  mode: ConversationMode;
};
export type InboxMarkReadRequest = OwnerAuth & { action: "mark_read"; conversation_id: string };
/** reply, set_mode and mark_read all return the updated thread. */
export type InboxMutationResponse = InboxThreadResponse;

// ---------- realtime ----------

/** Broadcast event name. Payload carries no message content, only a hint to refetch. */
export const POKE_EVENT = "poke";
export type PokePayload = { conversation_id: string; kind: "message" | "mode" | "lead" | "conversation" };
