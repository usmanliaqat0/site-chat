"use client";

import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

type ComposerProps = {
  maxLength: number;
  /** Returns true when the message was accepted, which clears the input. */
  onSend: (text: string) => Promise<boolean>;
  disabled?: boolean;
  placeholder?: string;
};

const MAX_HEIGHT_PX = 128; // about five lines

export function Composer({ maxLength, onSend, disabled = false, placeholder = "Type your message" }: ComposerProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [text]);

  const length = [...text].length;
  const canSend = !disabled && !sending && text.trim().length > 0 && length <= maxLength;

  async function submit() {
    if (!canSend) return;
    setSending(true);
    try {
      if (await onSend(text.trim())) setText("");
    } finally {
      setSending(false);
      ref.current?.focus();
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2 rounded-card border border-border bg-surface p-2 focus-within:border-brand">
        <textarea
          ref={ref}
          rows={1}
          dir="auto"
          value={text}
          maxLength={maxLength}
          disabled={disabled && !sending}
          placeholder={placeholder}
          aria-label="Message"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-base text-fg outline-none placeholder:text-muted disabled:cursor-not-allowed sm:text-sm"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-control bg-brand text-brand-fg transition-colors hover:bg-brand-hover",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="currentColor">
            <path d="M3.4 20.4 21 12 3.4 3.6l-.01 6.53L15 12 3.39 13.87z" />
          </svg>
        </button>
      </div>
      <p className={cn("self-end px-1 text-xs", length >= maxLength ? "text-danger" : "text-muted")} aria-live="polite">
        {length}/{maxLength}
      </p>
    </form>
  );
}
