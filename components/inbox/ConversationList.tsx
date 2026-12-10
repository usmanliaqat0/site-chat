import type { InboxConversation } from "@/supabase/functions/_shared/api";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/cn";

type ConversationListProps = {
  conversations: InboxConversation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Epoch ms used as "now" for relative times, captured when the data loaded. */
  now: number;
};

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" });

/** Largest unit first: [unit, seconds per unit]. */
const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["week", 604800],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

function formatRelative(iso: string, now: number): string {
  const seconds = (new Date(iso).getTime() - now) / 1000;
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

/** Short, stable label for an anonymous visitor. */
export function visitorLabel(conversationId: string): string {
  return `Visitor #${conversationId.slice(0, 4).toUpperCase()}`;
}

export function ChatBubbleIcon({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" className={className}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 8.25h9m-9 3.75h6M21 12c0 4.556-4.03 8.25-9 8.25a9.8 9.8 0 0 1-3.8-.76L3 20.25l1.4-3.74A7.9 7.9 0 0 1 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z"
      />
    </svg>
  );
}

/** Conversations that need the owner come first; otherwise the server order is kept. */
function sortForOwner(conversations: InboxConversation[]): InboxConversation[] {
  return [...conversations].sort((a, b) => Number(b.needs_human) - Number(a.needs_human));
}

export function ConversationList({ conversations, selectedId, onSelect, now }: ConversationListProps) {
  if (conversations.length === 0) {
    return (
      <EmptyState icon={<ChatBubbleIcon />} title="No conversations yet">
        Share your chat link and new visitor chats will appear here.
      </EmptyState>
    );
  }

  return (
    <ul className="flex flex-col gap-1 p-2">
      {sortForOwner(conversations).map((conversation) => {
        const selected = conversation.id === selectedId;
        const time = conversation.last_message_at ?? conversation.created_at;
        const badges = conversation.needs_human || conversation.mode === "human" || conversation.has_lead;
        return (
          <li key={conversation.id}>
            <button
              type="button"
              onClick={() => onSelect(conversation.id)}
              aria-current={selected || undefined}
              className={cn(
                "relative flex min-h-16 w-full items-start gap-3 overflow-hidden rounded-control px-3 py-3 text-left transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                selected ? "bg-brand-soft" : "hover:bg-surface-muted",
              )}
            >
              {conversation.needs_human ? (
                <span aria-hidden="true" className="absolute inset-y-2 left-0 w-1 rounded-pill bg-owner-fg" />
              ) : null}
              <Avatar name={conversation.id} size="md" tone={selected ? "solid" : "brand"} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-sm",
                      conversation.unread ? "font-semibold text-fg" : "font-medium text-fg",
                    )}
                  >
                    {visitorLabel(conversation.id)}
                  </span>
                  <time
                    dateTime={time}
                    className={cn("shrink-0 text-xs", conversation.unread ? "font-medium text-brand" : "text-muted")}
                  >
                    {formatRelative(time, now)}
                  </time>
                </span>
                <span className="flex items-center gap-2">
                  <span
                    dir="auto"
                    className={cn(
                      "min-w-0 flex-1 truncate text-sm",
                      conversation.unread ? "font-semibold text-fg" : "text-muted",
                    )}
                  >
                    {conversation.last_message_preview ?? "No messages yet"}
                  </span>
                  {conversation.unread ? (
                    <span className="size-2.5 shrink-0 rounded-pill bg-brand">
                      <span className="sr-only">Unread</span>
                    </span>
                  ) : null}
                </span>
                {badges ? (
                  <span className="mt-0.5 flex flex-wrap gap-1.5">
                    {conversation.needs_human ? <Badge tone="owner">Needs you</Badge> : null}
                    {conversation.mode === "human" ? <Badge tone="brand">You&apos;re replying</Badge> : null}
                    {conversation.has_lead ? <Badge tone="success">Lead</Badge> : null}
                  </span>
                ) : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
