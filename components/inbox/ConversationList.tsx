import type { InboxConversation } from "@/supabase/functions/_shared/api";
import { Badge } from "@/components/ui/Badge";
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

export function ConversationList({ conversations, selectedId, onSelect, now }: ConversationListProps) {
  if (conversations.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-muted">
        No conversations yet. Share your chat link to get started.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-1 p-2">
      {conversations.map((conversation) => {
        const selected = conversation.id === selectedId;
        const time = conversation.last_message_at ?? conversation.created_at;
        return (
          <li key={conversation.id}>
            <button
              type="button"
              onClick={() => onSelect(conversation.id)}
              aria-current={selected || undefined}
              className={cn(
                "flex w-full flex-col gap-1.5 rounded-control px-3 py-2.5 text-left transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                selected ? "bg-brand-soft" : "hover:bg-surface-muted",
              )}
            >
              <span className="flex items-center gap-2">
                {conversation.unread ? (
                  <span className="size-2 shrink-0 rounded-pill bg-brand">
                    <span className="sr-only">Unread</span>
                  </span>
                ) : null}
                <span
                  dir="auto"
                  className={cn(
                    "min-w-0 flex-1 truncate text-sm",
                    conversation.unread ? "font-semibold text-fg" : "text-fg",
                  )}
                >
                  {conversation.last_message_preview ?? "No messages yet"}
                </span>
                <time dateTime={time} className="shrink-0 text-xs text-muted">
                  {formatRelative(time, now)}
                </time>
              </span>
              {conversation.needs_human || conversation.mode === "human" || conversation.has_lead ? (
                <span className="flex flex-wrap gap-1.5">
                  {conversation.needs_human ? <Badge tone="owner">Needs human</Badge> : null}
                  {conversation.mode === "human" ? <Badge tone="brand">Human</Badge> : null}
                  {conversation.has_lead ? <Badge tone="success">Lead</Badge> : null}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
