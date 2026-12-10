import type { ReactNode } from "react";
import type { PublicAgent } from "@/supabase/functions/_shared/api";
import { displayName } from "@/lib/site-url";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { Notice } from "@/components/ui/Notice";

type AgentReadyCardProps = {
  agent: PublicAgent;
  chatUrl: string;
  inboxUrl: string | null;
  onReset: () => void;
};

const linkClasses = "break-all text-sm text-brand underline decoration-border underline-offset-2 hover:decoration-brand";

function LinkRow({ label, url, children }: { label: string; url: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-fg">{label}</p>
      <p className="rounded-control border border-border bg-surface-muted px-3 py-2 font-mono text-xs break-all text-fg">
        {url}
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={url} />
        {children}
      </div>
    </div>
  );
}

/** Shown when training finishes: summary, pages read, and the public and private links. */
export function AgentReadyCard({ agent, chatUrl, inboxUrl, onReset }: AgentReadyCardProps) {
  const lines = (agent.summary ?? "").split("\n").filter(Boolean);

  return (
    <Card className="flex flex-col gap-5 p-5">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-success">Your agent is ready</p>
        <h2 className="text-xl font-semibold text-fg" dir="auto">
          {displayName(agent.business_name, agent.site_url)}
        </h2>
        {lines.map((line, index) => (
          <p key={index} className="text-sm text-muted" dir="auto">
            {line}
          </p>
        ))}
      </div>

      {agent.pages.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-fg">Pages read ({agent.pages.length})</summary>
          <ul className="mt-2 flex flex-col gap-1">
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

      <LinkRow label="Public chat link" url={chatUrl}>
        <a
          href={chatUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center rounded-control bg-brand px-4 text-sm font-medium text-brand-fg hover:bg-brand-hover"
        >
          Open chat
        </a>
      </LinkRow>

      {inboxUrl ? (
        <div className="flex flex-col gap-3">
          <LinkRow label="Private inbox link" url={inboxUrl} />
          <Notice tone="danger">Save this link now. It is the only way to open your inbox.</Notice>
        </div>
      ) : null}

      <Button variant="ghost" onClick={onReset} className="self-start">
        Train another site
      </Button>
    </Card>
  );
}
