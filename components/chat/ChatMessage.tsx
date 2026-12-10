import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";

export type ChatRole = "visitor" | "assistant" | "owner";

const bubbleClasses: Record<ChatRole, string> = {
  visitor: "rounded-br-md bg-brand text-brand-fg",
  assistant: "rounded-bl-md border border-border bg-surface text-fg",
  owner: "rounded-bl-md bg-owner-soft text-owner-fg",
};

type ChatMessageProps = {
  role: ChatRole;
  text: string;
  /** Business name. When set, assistant and team messages show a small avatar on the left. */
  avatarName?: string;
};

export function ChatMessage({ role, text, avatarName }: ChatMessageProps) {
  const isVisitor = role === "visitor";
  const showAvatar = !isVisitor && avatarName !== undefined;

  return (
    <div className={cn("flex items-end gap-2", isVisitor ? "justify-end" : "justify-start")}>
      {showAvatar ? <Avatar name={avatarName} tone={role === "owner" ? "owner" : "brand"} /> : null}
      <div className={cn("flex max-w-[85%] min-w-0 flex-col gap-1 sm:max-w-[75%]", isVisitor ? "items-end" : "items-start")}>
        {role === "owner" ? <span className="px-1 text-xs font-medium text-muted">Team</span> : null}
        <p
          dir="auto"
          className={cn(
            "rounded-bubble px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words",
            bubbleClasses[role],
          )}
        >
          {text}
        </p>
      </div>
    </div>
  );
}
