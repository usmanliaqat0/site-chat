"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Avatar } from "@/components/ui/Avatar";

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
  const about = (summary ?? "").split("\n").map((line) => line.trim()).filter(Boolean).join(" ");

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
        <Avatar name={name} size="md" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base leading-tight font-semibold text-fg" dir="auto">
            {name}
          </h1>
          {about ? (
            <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted sm:text-sm" dir="auto" title={about}>
              {about}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onNewChat ? (
            <Button variant="ghost" onClick={onNewChat} aria-label="New chat" className="px-3">
              <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M10 4v12M4 10h12" />
              </svg>
              <span className="hidden sm:inline">New chat</span>
            </Button>
          ) : null}
          {origin ? <CopyButton text={`${origin}/a/${agentId}`} /> : null}
        </div>
      </div>
    </header>
  );
}
