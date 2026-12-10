import type { Lead } from "@/supabase/functions/_shared/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";

type LeadsListProps = {
  leads: Lead[];
  onOpenConversation: (conversationId: string) => void;
};

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s().-]{7,}$/;

/** mailto: or tel: link when the contact looks like an email or phone number. */
function contactHref(contact: string): string | null {
  const value = contact.trim();
  if (EMAIL.test(value)) return `mailto:${value}`;
  if (PHONE.test(value)) return `tel:${value.replace(/[^\d+]/g, "")}`;
  return null;
}

function PersonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className="size-6"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.5 20.1a7.5 7.5 0 0 1 15 0A17.9 17.9 0 0 1 12 21.75c-2.68 0-5.22-.58-7.5-1.65Z"
      />
    </svg>
  );
}

export function LeadsList({ leads, onOpenConversation }: LeadsListProps) {
  if (leads.length === 0) {
    return (
      <EmptyState icon={<PersonIcon />} title="No leads yet">
        When a visitor leaves their details, they show up here.
      </EmptyState>
    );
  }

  return (
    <ul className="flex flex-col gap-3 p-3">
      {leads.map((lead) => {
        const href = contactHref(lead.contact);
        return (
          <li key={lead.id}>
            <Card className="flex flex-col gap-3 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={lead.name} size="md" tone="success" />
                <div className="min-w-0">
                  <p dir="auto" className="truncate font-semibold text-fg">
                    {lead.name}
                  </p>
                  {href ? (
                    <a
                      href={href}
                      dir="auto"
                      className="block truncate text-sm font-medium text-brand hover:underline"
                    >
                      {lead.contact}
                    </a>
                  ) : (
                    <p dir="auto" className="truncate text-sm text-fg">
                      {lead.contact}
                    </p>
                  )}
                  <time
                    dateTime={lead.created_at}
                    className="block text-xs text-muted"
                  >
                    {dateFormat.format(new Date(lead.created_at))}
                  </time>
                </div>
              </div>
              {lead.need ? (
                <p
                  dir="auto"
                  className="rounded-control bg-surface-muted px-3 py-2 text-sm break-words text-fg"
                >
                  {lead.need}
                </p>
              ) : null}
              <Button
                variant="secondary"
                className="w-full sm:w-auto sm:self-start"
                onClick={() => onOpenConversation(lead.conversation_id)}
              >
                View conversation
              </Button>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
