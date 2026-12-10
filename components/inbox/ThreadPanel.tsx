"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ConversationMode,
  InboxConversation,
  InboxMarkReadRequest,
  InboxMutationResponse,
  InboxReplyRequest,
  InboxSetModeRequest,
  InboxThreadRequest,
  InboxThreadResponse,
} from "@/supabase/functions/_shared/api";
import { MAX_OWNER_MESSAGE_CHARS } from "@/supabase/functions/_shared/limits";
import { ApiClientError, callFunction } from "@/lib/api";
import { cn } from "@/lib/cn";
import { Composer } from "@/components/chat/Composer";
import { MessageList } from "@/components/chat/MessageList";
import { Badge } from "@/components/ui/Badge";
import { Notice } from "@/components/ui/Notice";
import { Avatar } from "@/components/ui/Avatar";
import { visitorLabel } from "./ConversationList";
import { TakeOverBar } from "./TakeOverBar";

type ThreadPanelProps = {
  agentId: string;
  token: string;
  conversationId: string;
  /** Bumped by the parent on realtime pokes and polls to refetch the thread. */
  refreshKey: number;
  onBack: () => void;
  onConversation: (conversation: InboxConversation) => void;
};

function errorMessage(err: unknown): string {
  return err instanceof ApiClientError ? err.message : "Something went wrong. Please try again.";
}

export function ThreadPanel({ agentId, token, conversationId, refreshKey, onBack, onConversation }: ThreadPanelProps) {
  const [thread, setThread] = useState<InboxThreadResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modeBusy, setModeBusy] = useState(false);

  // Only the newest request may write the thread, so a slow refetch cannot undo a reply or mode change.
  const seq = useRef(0);
  const markedRead = useRef(false);

  const apply = useCallback(
    (res: InboxThreadResponse) => {
      setThread(res);
      onConversation(res.conversation);
    },
    [onConversation],
  );

  useEffect(() => {
    let active = true;
    const current = ++seq.current;
    const isLatest = () => active && current === seq.current;
    const auth = { agent_id: agentId, owner_token: token, conversation_id: conversationId };

    void (async () => {
      try {
        const threadBody: InboxThreadRequest = { action: "thread", ...auth };
        const res = await callFunction<InboxThreadResponse>("inbox", threadBody);
        if (!isLatest()) return;
        apply(res);
        setLoadError(null);
        // Mark read once on open, then only when new visitor messages arrive while it is open.
        if (!markedRead.current || res.conversation.unread) {
          markedRead.current = true;
          const readBody: InboxMarkReadRequest = { action: "mark_read", ...auth };
          const read = await callFunction<InboxMutationResponse>("inbox", readBody);
          if (isLatest()) apply(read);
        }
      } catch (err) {
        if (isLatest()) setLoadError(errorMessage(err));
      }
    })();

    return () => {
      active = false;
    };
  }, [agentId, token, conversationId, refreshKey, apply]);

  async function mutate(body: InboxReplyRequest | InboxSetModeRequest): Promise<boolean> {
    const current = ++seq.current;
    try {
      const res = await callFunction<InboxMutationResponse>("inbox", body);
      if (current === seq.current) apply(res);
      setActionError(null);
      return true;
    } catch (err) {
      setActionError(errorMessage(err));
      return false;
    }
  }

  async function setMode(mode: ConversationMode) {
    setModeBusy(true);
    await mutate({ action: "set_mode", agent_id: agentId, owner_token: token, conversation_id: conversationId, mode });
    setModeBusy(false);
  }

  function reply(text: string): Promise<boolean> {
    return mutate({
      action: "reply",
      agent_id: agentId,
      owner_token: token,
      conversation_id: conversationId,
      text,
      client_msg_id: crypto.randomUUID(),
    });
  }

  const conversation = thread?.conversation;
  const human = conversation?.mode === "human";

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg">
      <div className="flex min-h-16 items-center gap-2 border-b border-border bg-surface px-2 py-2 md:gap-3 md:px-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-control text-fg transition-colors hover:bg-surface-muted md:hidden",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          )}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="size-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
        </button>
        <Avatar name={conversationId} size="md" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold text-fg">{visitorLabel(conversationId)}</h2>
          {conversation ? (
            <p className="truncate text-xs text-muted">
              {conversation.visitor_message_count}{" "}
              {conversation.visitor_message_count === 1 ? "visitor message" : "visitor messages"}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
          {conversation?.needs_human ? <Badge tone="owner">Needs you</Badge> : null}
          {conversation?.has_lead ? <Badge tone="success">Lead</Badge> : null}
        </div>
      </div>

      {conversation ? <TakeOverBar mode={conversation.mode} busy={modeBusy} onSetMode={setMode} /> : null}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          {conversation?.needs_human && conversation.human_reason ? (
            <div
              role="status"
              className="flex gap-3 rounded-card border border-border bg-owner-soft px-4 py-3 text-owner-fg"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m0 3.75h.008M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                />
              </svg>
              <div className="min-w-0 text-sm">
                <p className="font-semibold">This visitor needs you</p>
                <p dir="auto" className="break-words">
                  {conversation.human_reason}
                </p>
              </div>
            </div>
          ) : null}
          {loadError && !thread ? <Notice tone="danger">{loadError}</Notice> : null}
          {thread ? (
            <MessageList messages={thread.messages} />
          ) : loadError ? null : (
            <div role="status" aria-label="Loading conversation" className="flex flex-col gap-3">
              <div className="h-10 w-2/3 animate-pulse rounded-card bg-surface-muted" />
              <div className="h-10 w-1/2 animate-pulse self-end rounded-card bg-surface-muted" />
              <div className="h-10 w-3/5 animate-pulse rounded-card bg-surface-muted" />
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-border bg-surface px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-4">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {actionError ? <Notice tone="danger">{actionError}</Notice> : null}
          {conversation && !human ? (
            <p className="flex items-center justify-between gap-3 px-1 text-sm text-muted">
              <span>Take over to reply. AI is handling this chat.</span>
              <button
                type="button"
                disabled={modeBusy}
                onClick={() => setMode("human")}
                className="min-h-10 shrink-0 font-medium text-brand hover:underline disabled:opacity-60"
              >
                Take over
              </button>
            </p>
          ) : null}
          <Composer
            maxLength={MAX_OWNER_MESSAGE_CHARS}
            onSend={reply}
            disabled={!human}
            placeholder={human ? "Reply to the visitor" : "Take over to reply"}
          />
        </div>
      </div>
    </div>
  );
}
