import { Avatar } from "@/components/ui/Avatar";

/** Three bouncing dots in an assistant bubble while a reply is being written. */
export function TypingIndicator({ avatarName }: { avatarName?: string }) {
  return (
    <div className="flex items-end gap-2" role="status" aria-label="The assistant is typing">
      {avatarName !== undefined ? <Avatar name={avatarName} /> : null}
      <span className="inline-flex h-10 items-center gap-1 rounded-bubble rounded-bl-md border border-border bg-surface px-4">
        {[0, 160, 320].map((delay) => (
          <span
            key={delay}
            className="size-1.5 animate-bounce rounded-pill bg-muted"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
    </div>
  );
}
