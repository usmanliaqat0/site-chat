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
import { Composer } from "@/components/chat/Composer";
import { MessageList } from "@/components/chat/MessageList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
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
      <div className="flex items-center gap-2 border-b border-border bg-surface px-2 py-2 md:px-4">
        <Button variant="ghost" className="md:hidden" onClick={onBack}>
          Back
        </Button>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">Visitor conversation</h2>
        {conversation?.needs_human ? <Badge tone="owner">Needs human</Badge> : null}
        {conversation?.has_lead ? <Badge tone="success">Lead</Badge> : null}
      </div>

      {conversation ? <TakeOverBar mode={conversation.mode} busy={modeBusy} onSetMode={setMode} /> : null}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          {conversation?.human_reason ? (
            <Notice>
              <span className="font-medium">Needs a person: </span>
              <span dir="auto">{conversation.human_reason}</span>
            </Notice>
          ) : null}
          {loadError && !thread ? <Notice tone="danger">{loadError}</Notice> : null}
          {thread ? (
            <MessageList messages={thread.messages} />
          ) : loadError ? null : (
            <p role="status" className="text-sm text-muted">
              Loading conversation...
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-border bg-surface px-4 py-3">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {actionError ? <Notice tone="danger">{actionError}</Notice> : null}
          <Composer
            maxLength={MAX_OWNER_MESSAGE_CHARS}
            onSend={reply}
            disabled={!human}
            placeholder="Reply to the visitor"
          />
        </div>
      </div>
    </div>
  );
}
