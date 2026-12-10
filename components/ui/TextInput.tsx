import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type TextInputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
};

export function TextInput({ invalid = false, className, ...props }: TextInputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        "h-12 w-full min-w-0 rounded-control border bg-surface px-4 text-base text-fg placeholder:text-muted",
        "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand",
        invalid ? "border-danger" : "border-border",
        className,
      )}
      {...props}
    />
  );
}
