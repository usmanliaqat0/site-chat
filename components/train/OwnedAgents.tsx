import type { OwnedAgent } from "@/lib/storage";
import { Card } from "@/components/ui/Card";

const linkClasses = "text-sm font-medium text-brand underline decoration-border underline-offset-2 hover:decoration-brand";

/** Agents created in this browser, with their chat and inbox links. */
export function OwnedAgents({ agents }: { agents: OwnedAgent[] }) {
  if (agents.length === 0) return null;

  return (
    <section className="flex flex-col gap-2" aria-labelledby="owned-agents">
      <h2 id="owned-agents" className="text-sm font-semibold text-fg">
        Your agents
      </h2>
      <Card className="divide-y divide-border">
        {agents.map((agent) => (
          <div key={agent.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium text-fg" dir="auto">
                {agent.name}
              </p>
              <p className="truncate text-xs text-muted">{agent.siteUrl}</p>
            </div>
            <div className="flex shrink-0 gap-3">
              <a href={agent.chatUrl} className={linkClasses}>
                Chat
              </a>
              <a href={agent.inboxUrl} className={linkClasses}>
                Inbox
              </a>
            </div>
          </div>
        ))}
      </Card>
    </section>
  );
}
