import type { Lead } from "@/supabase/functions/_shared/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type LeadsListProps = {
  leads: Lead[];
  onOpenConversation: (conversationId: string) => void;
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

export function LeadsList({ leads, onOpenConversation }: LeadsListProps) {
  if (leads.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-muted">
        No leads yet. When a visitor leaves their details, they show up here.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3 p-3">
      {leads.map((lead) => (
        <li key={lead.id}>
          <Card className="flex flex-col gap-2 p-4">
            <div className="flex items-start justify-between gap-3">
              <p dir="auto" className="min-w-0 truncate font-semibold text-fg">
                {lead.name}
              </p>
              <time dateTime={lead.created_at} className="shrink-0 text-xs text-muted">
                {dateFormat.format(new Date(lead.created_at))}
              </time>
            </div>
            <p dir="auto" className="text-sm break-words text-fg">
              {lead.contact}
            </p>
            {lead.need ? (
              <p dir="auto" className="text-sm break-words text-muted">
                {lead.need}
              </p>
            ) : null}
            <Button variant="secondary" className="self-start" onClick={() => onOpenConversation(lead.conversation_id)}>
              View conversation
            </Button>
          </Card>
        </li>
      ))}
    </ul>
  );
}
