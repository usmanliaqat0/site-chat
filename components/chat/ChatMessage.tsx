import { cn } from "@/lib/cn";
import { SourceCard, type Source } from "./SourceCard";

export type ChatRole = "visitor" | "assistant" | "owner";

const bubbleClasses: Record<ChatRole, string> = {
  visitor: "rounded-br-sm bg-brand text-brand-fg",
  assistant: "rounded-bl-sm bg-surface-muted text-fg",
  owner: "rounded-bl-sm bg-owner-soft text-owner-fg",
};

type ChatMessageProps = {
  role: ChatRole;
  text: string;
  sources?: Source[];
};

export function ChatMessage({ role, text, sources = [] }: ChatMessageProps) {
  const isVisitor = role === "visitor";

  return (
    <div className={cn("flex flex-col gap-1.5", isVisitor ? "items-end" : "items-start")}>
      {role === "owner" ? <span className="px-1 text-xs font-medium text-muted">Team</span> : null}
      <p
        dir="auto"
        className={cn(
          "max-w-[85%] rounded-bubble px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words",
          bubbleClasses[role],
        )}
      >
        {text}
      </p>
      {sources.length > 0 ? (
        <div className="flex w-full max-w-[85%] flex-col gap-1.5">
          {sources.map((source) => (
            <SourceCard key={`${source.url}-${source.quote}`} {...source} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
