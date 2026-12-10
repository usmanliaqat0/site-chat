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
/** The counter shows while focused, or always once the text gets this close to the limit. */
const COUNTER_RATIO = 0.8;

export function Composer({ maxLength, onSend, disabled = false, placeholder = "Type your message" }: ComposerProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [text]);

  const length = [...text].length;
  const canSend = !disabled && !sending && text.trim().length > 0 && length <= maxLength;
  const showCounter = focused || length >= maxLength * COUNTER_RATIO;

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
    <form onSubmit={onSubmit}>
      <div
        className={cn(
          "flex items-end gap-2 rounded-card border border-border bg-surface p-1.5 pl-2 shadow-card transition-colors",
          "focus-within:border-brand",
        )}
      >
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
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-base text-fg outline-none placeholder:text-muted disabled:cursor-not-allowed sm:text-sm"
        />
        {showCounter ? (
          <span
            className={cn(
              "shrink-0 self-center text-xs tabular-nums",
              length >= maxLength ? "text-danger" : "text-muted",
            )}
            aria-live="polite"
          >
            {length}/{maxLength}
          </span>
        ) : null}
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-pill bg-brand text-brand-fg transition-colors hover:bg-brand-hover",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
            "disabled:cursor-not-allowed disabled:opacity-40",
          )}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </div>
    </form>
  );
}
