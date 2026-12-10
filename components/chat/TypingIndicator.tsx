/** Three pulsing dots in an assistant bubble while a reply is being written. */
export function TypingIndicator() {
  return (
    <div className="flex items-start" role="status" aria-label="The assistant is typing">
      <span className="inline-flex items-center gap-1 rounded-bubble rounded-bl-sm bg-surface-muted px-4 py-3.5">
        {[0, 150, 300].map((delay) => (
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
