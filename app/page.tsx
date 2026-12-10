import { ExampleChat } from "@/components/chat/ExampleChat";
import { TrainFlow } from "@/components/train/TrainFlow";
import { Logo } from "@/components/ui/Logo";

const steps = [
  "Paste your website address.",
  "We read up to 10 main pages.",
  "Share your chat link. Your agent answers from your pages only.",
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center px-5 py-5 sm:px-8">
        <Logo />
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-10 px-5 pt-4 pb-16 sm:px-8 lg:grid-cols-[1fr_minmax(0,28rem)] lg:gap-16 lg:pt-12">
        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-fg sm:text-5xl">
              Paste your website. Get an AI agent that knows it.
            </h1>
            <p className="max-w-xl text-lg text-muted text-pretty">
              SiteChat reads your site and gives you a chat link to share. Your agent answers visitors from your own
              content, saves leads and hands the chat to you when a person is needed.
            </p>
          </div>

          <TrainFlow />

          <ol className="flex flex-col gap-2 text-sm text-muted">
            {steps.map((step, index) => (
              <li key={step} className="flex items-center gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-pill bg-brand-soft text-xs font-semibold text-brand-soft-fg">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </section>

        <section aria-label="Example conversation">
          <ExampleChat />
        </section>
      </main>
    </div>
  );
}
