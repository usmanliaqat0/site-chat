import type { ReactNode } from "react";
import type { PublicAgent } from "@/supabase/functions/_shared/api";
import { cn } from "@/lib/cn";
import { displayName } from "@/lib/site-url";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";

type AgentReadyCardProps = {
  agent: PublicAgent;
  chatUrl: string;
  inboxUrl: string | null;
  onReset: () => void;
};

const linkClasses = "text-sm text-brand underline decoration-border underline-offset-2 hover:decoration-brand";

const openLinkClasses =
  "inline-flex h-10 items-center rounded-control bg-brand px-4 text-sm font-medium text-brand-fg transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

type LinkBlockProps = {
  label: string;
  hint: string;
  url: string;
  openLabel: string;
  tone?: "default" | "private";
  children?: ReactNode;
};

function LinkBlock({ label, hint, url, openLabel, tone = "default", children }: LinkBlockProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-control border p-4",
        tone === "private" ? "border-danger/30 bg-danger-soft" : "border-border bg-surface-muted",
      )}
    >
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-semibold text-fg">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <p className="rounded-control border border-border bg-surface px-3 py-2 font-mono text-xs break-all text-fg">
        {url}
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={url} />
        <a href={url} target="_blank" rel="noopener noreferrer" className={openLinkClasses}>
          {openLabel}
        </a>
      </div>
      {children}
    </div>
  );
}

/** Shown when training finishes: summary, the public and private links, and pages read. */
export function AgentReadyCard({ agent, chatUrl, inboxUrl, onReset }: AgentReadyCardProps) {
  const lines = (agent.summary ?? "").split("\n").filter(Boolean);

  return (
    <Card className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-pill bg-success-soft text-success">
          <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m3.5 8.5 3 3 6-7" />
          </svg>
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-medium text-success">Your agent is ready</p>
          <h2 className="text-xl font-semibold tracking-tight text-fg" dir="auto">
            {displayName(agent.business_name, agent.site_url)}
          </h2>
          {lines.length > 0 ? (
            <p className="line-clamp-2 text-sm text-muted" dir="auto">
              {lines.join(" ")}
            </p>
          ) : null}
        </div>
      </div>

      <LinkBlock
        label="Public chat link"
        hint="Share this with visitors or put it on your site."
        url={chatUrl}
        openLabel="Open chat"
      />

      {inboxUrl ? (
        <LinkBlock
          label="Private inbox link"
          hint="Only for you. See chats, leads and take over."
          url={inboxUrl}
          openLabel="Open inbox"
          tone="private"
        >
          <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
            <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 2.5 14 13H2L8 2.5Z" />
              <path d="M8 6.5v3" />
              <path d="M8 11.5h.01" />
            </svg>
            Save this link now. It is the only way to open your inbox.
          </p>
        </LinkBlock>
      ) : null}

      {agent.pages.length > 0 ? (
        <details className="group rounded-control border border-border px-4 py-3 text-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-fg [&::-webkit-details-marker]:hidden">
            Pages read ({agent.pages.length})
            <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="m4 6 4 4 4-4" />
            </svg>
          </summary>
          <ul className="mt-3 flex flex-col gap-1.5">
            {agent.pages.map((page) => (
              <li key={page.url} className="truncate">
                <a href={page.url} target="_blank" rel="noopener noreferrer" className={linkClasses} dir="auto">
                  {page.title || page.url}
                </a>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <Button variant="secondary" onClick={onReset} className="self-start">
        Train another site
      </Button>
    </Card>
  );
}
