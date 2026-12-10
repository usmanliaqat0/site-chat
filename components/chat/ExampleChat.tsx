import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { ChatMessage } from "./ChatMessage";
import { ToolLabel } from "./ToolLabel";

/** Static sample conversation for the home page. Fictional business, clearly labelled. */
export function ExampleChat() {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <p className="font-semibold text-fg">Bloom Bakery assistant</p>
          <p className="mt-0.5 text-sm text-muted">
            Fresh cakes and pastries baked daily.
            <br />
            Custom orders and city-wide delivery.
          </p>
        </div>
        <Badge tone="brand" className="shrink-0">
          Example conversation
        </Badge>
      </div>

      <div className="flex flex-col gap-4 px-5 py-5">
        <ChatMessage role="visitor" text="Do you deliver on Sundays?" />
        <ChatMessage
          role="assistant"
          text="Yes. We deliver every day, including Sundays, from 9 am to 7 pm anywhere in the city."
        />
        <ChatMessage role="visitor" text="Wedding cake ka order kaise karun?" />
        <ChatMessage
          role="assistant"
          text="Wedding cake ke liye kam az kam 7 din pehle order karein. Apna naam aur contact de dein, hamari team aap se rabta karegi."
        />
        <ChatMessage role="visitor" text="Sara, sara@mail.example, 3 tier cake for 15 March" />
        <ToolLabel event="lead_saved" />
        <ChatMessage role="assistant" text="Shukriya Sara! Hamari team jald aap se rabta karegi." />
      </div>
    </Card>
  );
}
