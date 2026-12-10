import type { ConversationMode } from "@/supabase/functions/_shared/api";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

type TakeOverBarProps = {
  mode: ConversationMode;
  busy?: boolean;
  onSetMode: (mode: ConversationMode) => void;
};

export function TakeOverBar({ mode, busy = false, onSetMode }: TakeOverBarProps) {
  const human = mode === "human";

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-b border-border px-4 py-2.5",
        human ? "bg-brand-soft" : "bg-surface-muted",
      )}
    >
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-pill", human ? "bg-brand" : "bg-success")}
        />
        <span className={cn("min-w-0 text-pretty", human ? "font-medium text-brand-soft-fg" : "text-muted")}>
          {human ? "You're replying. AI is paused." : "AI is answering this visitor."}
        </span>
      </p>
      <Button
        variant={human ? "secondary" : "primary"}
        disabled={busy}
        aria-busy={busy || undefined}
        onClick={() => onSetMode(human ? "ai" : "human")}
      >
        {busy ? "Saving..." : human ? "Hand back to AI" : "Take over"}
      </Button>
    </div>
  );
}
