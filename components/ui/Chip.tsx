import { cn } from "@/lib/cn";

type ChipProps = {
  label: string;
  /** Without a handler the chip renders as static text, as in the example chat. */
  onSelect?: (label: string) => void;
  disabled?: boolean;
};

const chipClasses =
  "inline-flex min-h-10 max-w-full items-center rounded-pill border border-border bg-surface px-3.5 py-2 text-left text-sm text-fg";

export function Chip({ label, onSelect, disabled = false }: ChipProps) {
  if (!onSelect) {
    return (
      <span className={chipClasses} dir="auto">
        {label}
      </span>
    );
  }

  return (
    <button
      type="button"
      dir="auto"
      disabled={disabled}
      onClick={() => onSelect(label)}
      className={cn(
        chipClasses,
        "transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand-soft-fg",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        "disabled:cursor-not-allowed disabled:opacity-60",
      )}
    >
      {label}
    </button>
  );
}
