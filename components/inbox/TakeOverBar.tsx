import type { ConversationMode } from "@/supabase/functions/_shared/api";
import { Button } from "@/components/ui/Button";

type TakeOverBarProps = {
  mode: ConversationMode;
  busy?: boolean;
  onSetMode: (mode: ConversationMode) => void;
};

export function TakeOverBar({ mode, busy = false, onSetMode }: TakeOverBarProps) {
  const human = mode === "human";

  return (
    <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-muted px-4 py-3">
      <p className="text-sm text-muted">
        {human ? "You are replying. The assistant is paused." : "The assistant is answering."}
      </p>
      <Button
        variant={human ? "secondary" : "primary"}
        disabled={busy}
        onClick={() => onSetMode(human ? "ai" : "human")}
      >
        {human ? "Hand back to AI" : "Take over"}
      </Button>
    </div>
  );
}
