import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { ChatMessage } from "./ChatMessage";
import { ToolLabel } from "./ToolLabel";

/** Static sample conversation for the home page, shown in a browser frame. Fictional business, clearly labelled. */
export function ExampleChat() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 px-1">
        <Badge tone="brand">Example conversation</Badge>
        <span className="text-xs text-muted">Fictional business</span>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-border bg-surface-muted px-4 py-2.5">
          <div className="flex gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-pill bg-border" />
            <span className="size-2.5 rounded-pill bg-border" />
            <span className="size-2.5 rounded-pill bg-border" />
          </div>
          <div className="min-w-0 flex-1 truncate rounded-pill border border-border bg-surface px-3 py-1 text-center text-xs text-muted">
            bloombakery.example/chat
          </div>
        </div>

        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <Avatar name="Bloom Bakery" size="md" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-fg">Bloom Bakery assistant</p>
            <p className="truncate text-xs text-muted">Fresh cakes and pastries, delivered city-wide.</p>
          </div>
        </div>

        <div className="flex flex-col gap-4 bg-bg px-4 py-5 sm:px-5">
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
    </div>
  );
}
