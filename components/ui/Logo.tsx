import { cn } from "@/lib/cn";

type LogoProps = {
  /** Show the "SiteChat" wordmark next to the mark. */
  withName?: boolean;
  className?: string;
};

/** Brand mark. The tab icon in app/icon.svg uses the same shape. */
export function Logo({ withName = true, className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="grid size-8 place-items-center rounded-control bg-brand text-brand-fg">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="currentColor">
          <path d="M5 4h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-6.5L8 21.5V18H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" />
          <circle cx="8" cy="11" r="1.4" className="fill-brand" />
          <circle cx="12" cy="11" r="1.4" className="fill-brand" />
          <circle cx="16" cy="11" r="1.4" className="fill-brand" />
        </svg>
      </span>
      {withName ? <span className="text-lg font-semibold tracking-tight text-fg">SiteChat</span> : null}
    </span>
  );
}
