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
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[40rem]">
        <div className="absolute -top-40 left-1/2 size-[44rem] -translate-x-1/2 rounded-pill bg-brand-soft blur-3xl lg:left-1/4" />
        <div className="absolute top-10 right-0 size-72 translate-x-1/3 rounded-pill bg-brand/10 blur-3xl" />
      </div>

      <header className="mx-auto flex w-full max-w-6xl items-center px-5 py-5 sm:px-8">
        <Logo />
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-12 px-5 pt-6 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-16 lg:pt-14">
        <section className="flex min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-4">
            <span className="inline-flex w-fit items-center gap-2 rounded-pill border border-border bg-surface/80 px-3 py-1 text-xs font-medium text-muted shadow-card backdrop-blur">
              <span className="size-1.5 rounded-pill bg-success" aria-hidden="true" />
              Free · No login · Ready in under a minute
            </span>
            <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance text-fg sm:text-5xl lg:text-6xl">
              Paste your website. <span className="text-brand">Get an AI agent that knows it.</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted text-pretty sm:text-lg">
              SiteChat reads your site and gives you a chat link to share. Your agent answers visitors from your own
              content, saves leads and hands the chat to you when a person is needed.
            </p>
          </div>

          <TrainFlow />

          <ol className="grid gap-3 text-sm text-muted sm:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step} className="flex items-start gap-3 sm:flex-col sm:gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-pill bg-brand-soft text-xs font-semibold text-brand-soft-fg">
                  {index + 1}
                </span>
                <span className="text-pretty">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-label="Example conversation" className="min-w-0">
          <ExampleChat />
        </section>
      </main>
    </div>
  );
}
