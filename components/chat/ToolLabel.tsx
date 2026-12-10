import { Badge, type BadgeTone } from "@/components/ui/Badge";

export type ToolEvent = "lead_saved" | "handed_to_human";

const labels: Record<ToolEvent, { text: string; tone: BadgeTone }> = {
  lead_saved: { text: "Lead saved", tone: "success" },
  handed_to_human: { text: "Handed to a human", tone: "owner" },
};

/** Small centered label shown in the chat when the agent used a tool. */
export function ToolLabel({ event }: { event: ToolEvent }) {
  const { text, tone } = labels[event];
  return (
    <div className="flex justify-center">
      <Badge tone={tone}>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3" fill="currentColor">
          <path d="M6.5 11.2 3.3 8l-1 1 4.2 4.2 8-8-1-1z" />
        </svg>
        {text}
      </Badge>
    </div>
  );
}
