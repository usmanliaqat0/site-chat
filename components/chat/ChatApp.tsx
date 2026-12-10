"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type {
  ChatLoadResponse,
  ChatPollResponse,
  ChatResumeAiResponse,
  ChatSendResponse,
  ConversationMode,
  ConversationRef,
  MessageDto,
  PublicAgent,
} from "@/supabase/functions/_shared/api";
import { MAX_VISITOR_MESSAGE_CHARS } from "@/supabase/functions/_shared/limits";
import { ApiClientError, callFunction } from "@/lib/api";
import { subscribePokes } from "@/lib/realtime";
import { displayName } from "@/lib/site-url";
import { clearConversationRef, getConversationRef, setConversationRef } from "@/lib/storage";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Logo } from "@/components/ui/Logo";
import { Notice } from "@/components/ui/Notice";
import { ChatHeader } from "./ChatHeader";
import { ChipRow } from "./ChipRow";
import { Composer } from "./Composer";
import { Avatar } from "@/components/ui/Avatar";
import { MessageList } from "./MessageList";

type ChatAppProps = { params: Promise<{ id: string }> };

type Conv = {
  ref: ConversationRef;
  channel: string;
  mode: ConversationMode;
  needs_human: boolean;
  remaining: number;
};

type Phase = "loading" | "not_found" | "error" | "ready";

const TRAINING_POLL_MS = 3000;
const HUMAN_POLL_MS = 10000;
const GENERIC_ERROR = "Something went wrong. Please try again.";

function errorMessage(err: unknown): string {
  return err instanceof ApiClientError ? err.message : GENERIC_ERROR;
}

/** Merges new messages by id, dropping optimistic (negative id) visitor messages the server now has. */
function mergeMessages(prev: MessageDto[], incoming: MessageDto[]): MessageDto[] {
  if (incoming.length === 0) return prev;
  const seen = new Set(prev.map((m) => m.id));
  const fresh = incoming.filter((m) => !seen.has(m.id));
  if (fresh.length === 0) return prev;
  const arrived = new Set(fresh.filter((m) => m.role === "visitor").map((m) => m.content));
  const confirmed = prev.filter((m) => m.id > 0);
  const optimistic = prev.filter((m) => m.id < 0 && !arrived.has(m.content));
  return [...confirmed, ...fresh].sort((a, b) => a.id - b.id).concat(optimistic);
}

async function loadChat(agentId: string): Promise<{ data: ChatLoadResponse; ref: ConversationRef | null }> {
  const stored = getConversationRef(agentId);
  const data = await callFunction<ChatLoadResponse>("chat", {
    action: "load",
    agent_id: agentId,
    ...(stored ? { conversation: stored } : {}),
  });
  if (stored && !data.conversation) clearConversationRef(agentId);
  return { data, ref: data.conversation ? stored : null };
}

export function ChatApp({ params }: ChatAppProps) {
  const { id } = use(params);

  const [phase, setPhase] = useState<Phase>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [agent, setAgent] = useState<PublicAgent | null>(null);
  const [conv, setConv] = useState<Conv | null>(null);
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [pending, setPending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Latest values for async callbacks (pokes, intervals) without re-subscribing.
  const convRef = useRef<ConversationRef | null>(null);
  const lastIdRef = useRef(0);
  const pendingRef = useRef(false);

  useEffect(() => {
    convRef.current = conv?.ref ?? null;
  }, [conv?.ref]);

  useEffect(() => {
    lastIdRef.current = messages.reduce((max, m) => (m.id > max ? m.id : max), 0);
  }, [messages]);

  const applyLoad = useCallback((data: ChatLoadResponse, ref: ConversationRef | null) => {
    setAgent(data.agent);
    const c = data.conversation;
    setConv(
      c && ref
        ? { ref, channel: c.channel, mode: c.mode, needs_human: c.needs_human, remaining: c.remaining }
        : null,
    );
    setMessages(c?.messages ?? []);
    setPhase("ready");
  }, []);

  const resetConversation = useCallback(() => {
    clearConversationRef(id);
    convRef.current = null;
    setConv(null);
    setMessages([]);
  }, [id]);

  // Initial load (and "Try again").
  useEffect(() => {
    let active = true;
    loadChat(id)
      .then(({ data, ref }) => {
        if (active) applyLoad(data, ref);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.code === "not_found") {
          setPhase("not_found");
        } else {
          setLoadError(errorMessage(err));
          setPhase("error");
        }
      });
    return () => {
      active = false;
    };
  }, [id, reloadKey, applyLoad]);

  // While the agent is still training, reload every few seconds.
  const training = agent?.status === "training";
  useEffect(() => {
    if (!training) return;
    let active = true;
    const timer = setInterval(() => {
      loadChat(id)
        .then(({ data, ref }) => {
          if (active) applyLoad(data, ref);
        })
        .catch(() => {
          // Keep polling; a transient error should not end the wait.
        });
    }, TRAINING_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [training, id, applyLoad]);

  const applyPoll = useCallback((res: ChatPollResponse, replace: boolean) => {
    setMessages((prev) => (replace ? res.messages : mergeMessages(prev, res.messages)));
    setConv((prev) =>
      prev ? { ...prev, mode: res.mode, needs_human: res.needs_human, remaining: res.remaining } : prev,
    );
  }, []);

  const pollNow = useCallback(async () => {
    const ref = convRef.current;
    if (!ref) return;
    try {
      const res = await callFunction<ChatPollResponse>("chat", {
        action: "poll",
        agent_id: id,
        conversation: ref,
        after_id: lastIdRef.current,
      });
      if (convRef.current?.id === ref.id) applyPoll(res, false);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "conversation_not_found") resetConversation();
    }
  }, [id, applyPoll, resetConversation]);

  // Realtime pokes for the open conversation.
  const channel = conv?.channel;
  useEffect(() => {
    if (!channel) return;
    return subscribePokes(`conv:${channel}`, () => void pollNow());
  }, [channel, pollNow]);

  // Fallback polling while a team member is handling the chat.
  const mode = conv?.mode;
  useEffect(() => {
    if (mode !== "human") return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void pollNow();
    }, HUMAN_POLL_MS);
    return () => clearInterval(timer);
  }, [mode, pollNow]);

  const send = useCallback(
    async (text: string): Promise<boolean> => {
      if (pendingRef.current) return false;
      pendingRef.current = true;
      setPending(true);
      setError(null);

      const tempId = -Date.now();
      const optimistic: MessageDto = {
        id: tempId,
        role: "visitor",
        content: text,
        event_type: null,
        sources: [],
        follow_ups: [],
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimistic]);
      setTyping(mode !== "human");

      const post = (conversation: ConversationRef | null) =>
        callFunction<ChatSendResponse>("chat", {
          action: "send",
          agent_id: id,
          conversation: conversation ?? undefined,
          text,
          client_msg_id: crypto.randomUUID(),
        });

      try {
        let res: ChatSendResponse;
        const current = convRef.current;
        try {
          res = await post(current);
        } catch (err) {
          // A stale stored conversation: start a new chat and retry once.
          if (!(current && err instanceof ApiClientError && err.code === "conversation_not_found")) throw err;
          clearConversationRef(id);
          convRef.current = null;
          setConv(null);
          setMessages([optimistic]);
          res = await post(null);
        }
        const c = res.conversation;
        const ref = c.token ? { id: c.id, token: c.token } : convRef.current;
        if (c.token && ref) setConversationRef(id, ref);
        if (ref) {
          convRef.current = ref;
          setConv({ ref, channel: c.channel, mode: c.mode, needs_human: c.needs_human, remaining: c.remaining });
        }
        setMessages(c.messages);
        return true;
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setError(errorMessage(err));
        if (err instanceof ApiClientError) {
          if (err.code === "conversation_not_found") resetConversation();
          if (err.code === "limit_reached") setConv((prev) => (prev ? { ...prev, remaining: 0 } : prev));
        }
        return false;
      } finally {
        pendingRef.current = false;
        setPending(false);
        setTyping(false);
      }
    },
    [id, mode, resetConversation],
  );

  async function resumeAi() {
    const ref = convRef.current;
    if (!ref) return;
    setError(null);
    try {
      const res = await callFunction<ChatResumeAiResponse>("chat", {
        action: "resume_ai",
        agent_id: id,
        conversation: ref,
      });
      applyPoll(res, true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function newChat() {
    resetConversation();
    setError(null);
  }

  if (phase === "loading") return <ChatSkeleton />;
  if (phase === "not_found") return <NotFoundState />;
  if (phase === "error" || !agent) {
    return (
      <CenteredState>
        <Notice tone="danger">{loadError ?? GENERIC_ERROR}</Notice>
        <Button
          onClick={() => {
            setPhase("loading");
            setReloadKey((k) => k + 1);
          }}
        >
          Try again
        </Button>
      </CenteredState>
    );
  }

  const name = displayName(agent.business_name, agent.site_url);

  if (agent.status === "training") {
    return (
      <CenteredState>
        <Card className="flex flex-col items-center gap-3 px-6 py-8 text-center">
          <span className="size-6 animate-spin rounded-pill border-2 border-brand-soft border-t-brand" aria-hidden="true" />
          <p className="font-medium text-fg">This assistant is still reading the website.</p>
          <p className="text-sm text-muted">This page will open the chat as soon as it is ready.</p>
        </Card>
      </CenteredState>
    );
  }

  if (agent.status === "failed") {
    return (
      <CenteredState>
        <Notice tone="danger">{agent.status_detail ?? "This assistant could not be set up."}</Notice>
        <Link href="/" className="text-sm font-medium text-brand underline underline-offset-2">
          Create a new agent
        </Link>
      </CenteredState>
    );
  }

  const limitReached = conv !== null && conv.remaining <= 0;
  const humanMode = conv?.mode === "human";
  const empty = messages.length === 0;

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <ChatHeader agentId={agent.id} name={name} summary={agent.summary} onNewChat={conv && !pending ? newChat : undefined} />

      {humanMode ? (
        <div className="border-b border-border bg-owner-soft text-owner-fg">
          <div className="mx-auto flex w-full max-w-3xl items-center gap-2.5 px-4 py-1.5 sm:px-6">
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0" fill="currentColor">
              <path d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6.5 7c0-3 2.9-5 6.5-5s6.5 2 6.5 5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1Z" />
            </svg>
            <p className="min-w-0 flex-1 text-sm">You&apos;re chatting with a team member.</p>
            <Button variant="ghost" onClick={resumeAi} className="-mr-3 px-3 text-owner-fg hover:bg-surface">
              Back to the assistant
            </Button>
          </div>
        </div>
      ) : null}

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6 sm:px-6">
          {empty ? (
            <Welcome name={name}>
              <ChipRow
                label="Suggested questions"
                questions={agent.suggested_questions}
                onSelect={send}
                disabled={pending}
              />
            </Welcome>
          ) : (
            <MessageList messages={messages} typing={typing} avatarName={name} />
          )}
        </div>
      </main>

      <footer className="bg-bg">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {limitReached ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Notice className="flex-1">This chat has reached its limit.</Notice>
              <Button onClick={newChat} disabled={pending}>
                New chat
              </Button>
            </div>
          ) : (
            <Composer
              maxLength={MAX_VISITOR_MESSAGE_CHARS}
              onSend={send}
              disabled={pending}
              placeholder="Ask a question…"
            />
          )}
        </div>
      </footer>
    </div>
  );
}

/** Greeting shown before the first message, with the suggested questions below it. */
function Welcome({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="my-auto flex flex-col items-center gap-5 py-6 text-center">
      <Avatar name={name} size="lg" />
      <div className="flex max-w-md flex-col gap-1.5">
        <h2 className="text-xl font-semibold tracking-tight text-balance text-fg" dir="auto">
          Hi! I&apos;m the assistant for {name}.
        </h2>
        <p className="text-sm text-muted" dir="auto">
          Ask me anything about {name}.
        </p>
      </div>
      <div className="w-full max-w-xl *:justify-center">{children}</div>
    </div>
  );
}

function CenteredState({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 py-10">
      <Logo />
      <div className="flex w-full max-w-md flex-col items-center gap-4">{children}</div>
    </div>
  );
}

function NotFoundState() {
  return (
    <CenteredState>
      <p className="text-center text-fg">This assistant does not exist or was removed.</p>
      <Link href="/" className="text-sm font-medium text-brand underline underline-offset-2">
        Create your own agent
      </Link>
    </CenteredState>
  );
}

/** Placeholder while the chat loads. Also used as the route's Suspense fallback. */
export function ChatSkeleton() {
  return (
    <div className="flex h-dvh flex-col bg-bg" aria-busy="true" aria-label="Loading chat">
      <div className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
          <div className="size-10 shrink-0 animate-pulse rounded-pill bg-surface-muted" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="h-4 w-36 animate-pulse rounded-pill bg-surface-muted" />
            <div className="h-3 w-64 max-w-full animate-pulse rounded-pill bg-surface-muted" />
            <div className="h-3 w-40 max-w-full animate-pulse rounded-pill bg-surface-muted" />
          </div>
          <div className="h-10 w-24 shrink-0 animate-pulse rounded-control bg-surface-muted" />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-5 px-4 py-12 sm:px-6">
        <div className="size-14 animate-pulse rounded-pill bg-surface-muted" />
        <div className="flex w-full flex-col items-center gap-2">
          <div className="h-5 w-64 max-w-full animate-pulse rounded-pill bg-surface-muted" />
          <div className="h-3.5 w-48 max-w-full animate-pulse rounded-pill bg-surface-muted" />
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <div className="h-8 w-36 animate-pulse rounded-pill bg-surface-muted" />
          <div className="h-8 w-44 animate-pulse rounded-pill bg-surface-muted" />
          <div className="h-8 w-32 animate-pulse rounded-pill bg-surface-muted" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="h-14 rounded-card border border-border bg-surface shadow-card" />
      </div>
    </div>
  );
}
