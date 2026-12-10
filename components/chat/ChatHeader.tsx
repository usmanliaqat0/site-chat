"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";

type ChatHeaderProps = {
  agentId: string;
  name: string;
  summary: string | null;
  /** Shown as a "New chat" button when set, i.e. when a conversation exists. */
  onNewChat?: () => void;
};

const noopSubscribe = () => () => {};
const clientOrigin = () => window.location.origin;
const serverOrigin = () => "";

export function ChatHeader({ agentId, name, summary, onNewChat }: ChatHeaderProps) {
  const origin = useSyncExternalStore(noopSubscribe, clientOrigin, serverOrigin);
  const lines = (summary ?? "").split("\n").filter(Boolean).slice(0, 2);

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex w-full max-w-3xl items-start justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h1 className="truncate font-semibold text-fg" dir="auto">
            {name}
          </h1>
          {lines.map((line, index) => (
            <p key={index} className="mt-0.5 truncate text-sm text-muted" dir="auto">
              {line}
            </p>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onNewChat ? (
            <Button variant="ghost" onClick={onNewChat}>
              New chat
            </Button>
          ) : null}
          {origin ? <CopyButton text={`${origin}/a/${agentId}`} /> : null}
        </div>
      </div>
    </header>
  );
}
