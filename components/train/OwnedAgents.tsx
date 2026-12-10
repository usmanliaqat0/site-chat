import type { OwnedAgent } from "@/lib/storage";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";

const linkClasses =
  "inline-flex h-8 items-center rounded-control px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

function host(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Agents created in this browser, with their chat and inbox links. */
export function OwnedAgents({ agents }: { agents: OwnedAgent[] }) {
  if (agents.length === 0) return null;

  return (
    <section className="flex flex-col gap-2" aria-labelledby="owned-agents">
      <h2 id="owned-agents" className="px-1 text-xs font-semibold tracking-wide text-muted uppercase">
        Your agents
      </h2>
      <Card className="divide-y divide-border overflow-hidden">
        {agents.map((agent) => (
          <div key={agent.id} className="flex items-center gap-3 px-4 py-3">
            <Avatar name={agent.name || "SiteChat"} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-fg" dir="auto">
                {agent.name}
              </p>
              <p className="truncate text-xs text-muted">{host(agent.siteUrl)}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <a href={agent.chatUrl} className={`${linkClasses} bg-brand-soft text-brand-soft-fg hover:bg-brand hover:text-brand-fg`}>
                Open chat
              </a>
              <a href={agent.inboxUrl} className={`${linkClasses} text-fg hover:bg-surface-muted`}>
                Inbox
              </a>
            </div>
          </div>
        ))}
      </Card>
    </section>
  );
}
