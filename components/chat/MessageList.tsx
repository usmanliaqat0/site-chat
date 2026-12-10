"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { MessageDto } from "@/supabase/functions/_shared/api";
import { Badge } from "@/components/ui/Badge";
import { ChatMessage } from "./ChatMessage";
import { ToolLabel } from "./ToolLabel";
import { TypingIndicator } from "./TypingIndicator";

type MessageListProps = {
  messages: MessageDto[];
  typing?: boolean;
  /** Business name. When set, assistant and team messages show a small avatar. */
  avatarName?: string;
  /** Rendered after the messages and kept in view by the auto-scroll, e.g. question chips. */
  children?: ReactNode;
};

function EventRow({ message }: { message: MessageDto }) {
  switch (message.event_type) {
    case "lead_saved":
    case "handed_to_human":
      return <ToolLabel event={message.event_type} />;
    case "owner_joined":
      return (
        <div className="flex justify-center py-1">
          <Badge tone="owner">A team member joined</Badge>
        </div>
      );
    case "handed_to_ai":
      return (
        <div className="flex justify-center py-1">
          <Badge tone="brand">Back to the assistant</Badge>
        </div>
      );
    default:
      return null;
  }
}

export function MessageList({ messages, typing = false, avatarName, children }: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [lastId, messages.length, typing]);

  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      {messages.map((message) =>
        message.role === "event" ? (
          <EventRow key={message.id} message={message} />
        ) : (
          <ChatMessage key={message.id} role={message.role} text={message.content} avatarName={avatarName} />
        ),
      )}
      {typing ? <TypingIndicator avatarName={avatarName} /> : null}
      {children}
      <div ref={endRef} />
    </div>
  );
}
