import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/Card";

export type ReadPage = { url: string; title: string; ok: boolean };

type ProgressListProps = {
  pages: ReadPage[];
  total: number | null;
  summarizing: boolean;
};

function heading({ pages, total, summarizing }: ProgressListProps): string {
  if (summarizing) return "Writing a summary…";
  if (total === null) return "Opening your website…";
  return `Reading page ${Math.min(pages.length + 1, total)} of ${total}`;
}

function percent({ pages, total, summarizing }: ProgressListProps): number {
  if (summarizing) return 100;
  if (!total) return 4;
  return Math.max(4, Math.round((pages.length / total) * 100));
}

function StatusIcon({ ok }: { ok: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-pill",
        ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger",
      )}
    >
      <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
        {ok ? <path d="m3.5 8.5 3 3 6-7" /> : <path d="m4.5 4.5 7 7m0-7-7 7" />}
      </svg>
    </span>
  );
}

/** Live training progress: a step header with a bar, then which pages were read and whether each worked. */
export function ProgressList(props: ProgressListProps) {
  const { pages, total, summarizing } = props;
  const value = percent(props);

  return (
    <Card className="flex flex-col gap-5 p-5 sm:p-6" aria-live="polite">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span
            className="size-5 shrink-0 animate-spin rounded-pill border-2 border-brand-soft border-t-brand"
            aria-hidden="true"
          />
          <p className="font-semibold text-fg">{heading(props)}</p>
          {total && !summarizing ? (
            <span className="ml-auto text-xs font-medium text-muted tabular-nums">
              {pages.length}/{total}
            </span>
          ) : null}
        </div>
        <div
          role="progressbar"
          aria-label="Training progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          className="h-1.5 overflow-hidden rounded-pill bg-surface-muted"
        >
          <div className="h-full rounded-pill bg-brand transition-[width] duration-500 ease-out" style={{ width: `${value}%` }} />
        </div>
        <p className="text-xs text-muted">
          {summarizing ? "Almost done. Your agent is learning what your business does." : "This usually takes under a minute."}
        </p>
      </div>

      {pages.length > 0 ? (
        <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto border-t border-border pt-4 text-sm">
          {pages.map((page) => (
            <li key={page.url} className="flex items-center gap-2.5 py-0.5">
              <StatusIcon ok={page.ok} />
              <span className="sr-only">{page.ok ? "Read:" : "Could not read:"}</span>
              <span className={cn("truncate", page.ok ? "text-fg" : "text-muted line-through")} dir="auto">
                {page.title || page.url}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
