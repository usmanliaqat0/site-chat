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

/** Live training progress: which pages were read and whether each worked. */
export function ProgressList(props: ProgressListProps) {
  const { pages } = props;
  return (
    <Card className="flex flex-col gap-4 p-5" aria-live="polite">
      <div className="flex items-center gap-3">
        <span
          className="size-5 shrink-0 animate-spin rounded-pill border-2 border-brand-soft border-t-brand"
          aria-hidden="true"
        />
        <p className="font-medium text-fg">{heading(props)}</p>
      </div>
      {pages.length > 0 ? (
        <ul className="flex flex-col gap-2 text-sm">
          {pages.map((page) => (
            <li key={page.url} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-pill text-xs font-semibold",
                  page.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger",
                )}
              >
                {page.ok ? "✓" : "✕"}
              </span>
              <span className="sr-only">{page.ok ? "Read:" : "Could not read:"}</span>
              <span className="truncate text-fg" dir="auto">
                {page.title || page.url}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
