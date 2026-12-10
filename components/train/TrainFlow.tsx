"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import type { PublicAgent, TrainStatusResponse } from "@/supabase/functions/_shared/api";
import { ApiClientError, callFunction, streamTrain } from "@/lib/api";
import { displayName, parseSiteUrl } from "@/lib/site-url";
import { addOwnedAgent, ownedAgentsServerSnapshot, ownedAgentsSnapshot, subscribeOwnedAgents } from "@/lib/storage";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextInput } from "@/components/ui/TextInput";
import { AgentReadyCard } from "./AgentReadyCard";
import { OwnedAgents } from "./OwnedAgents";
import { ProgressList, type ReadPage } from "./ProgressList";

type Created = { agentId: string; ownerToken: string };
type Result = { agent: PublicAgent; chatUrl: string; inboxUrl: string | null };
type Phase = "form" | "progress" | "ready";

const STATUS_POLL_MS = 2000;
const STATUS_POLL_LIMIT = 90; // about three minutes
const GENERIC_ERROR = "Something went wrong. Please try again.";
const FAILED_ERROR = "We could not read this website. Check the address and try again.";

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done);
  });
}

export function TrainFlow() {
  const [phase, setPhase] = useState<Phase>("form");
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [pages, setPages] = useState<ReadPage[]>([]);
  const [summarizing, setSummarizing] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const owned = useSyncExternalStore(subscribeOwnedAgents, ownedAgentsSnapshot, ownedAgentsServerSnapshot);

  useEffect(() => () => abortRef.current?.abort(), []);

  function fail(message: string) {
    setError(message);
    setPhase("form");
  }

  function finish(agent: PublicAgent, created: Created | null) {
    const origin = window.location.origin;
    const chatUrl = `${origin}/a/${agent.id}`;
    const inboxUrl = created ? `${origin}/a/${agent.id}/inbox?token=${encodeURIComponent(created.ownerToken)}` : null;
    if (inboxUrl) {
      addOwnedAgent({
        id: agent.id,
        name: displayName(agent.business_name, agent.site_url),
        siteUrl: agent.site_url,
        chatUrl,
        inboxUrl,
        createdAt: new Date().toISOString(),
      });
    }
    setResult({ agent, chatUrl, inboxUrl });
    setPhase("ready");
  }

  /** Used when the stream ends early: the agent keeps training on the server. */
  async function pollStatus(created: Created, signal: AbortSignal) {
    for (let attempt = 0; attempt < STATUS_POLL_LIMIT; attempt++) {
      await wait(STATUS_POLL_MS, signal);
      if (signal.aborted) return;
      try {
        const { agent } = await callFunction<TrainStatusResponse>("train", {
          action: "status",
          agent_id: created.agentId,
        });
        if (signal.aborted) return;
        if (agent.status === "ready") return finish(agent, created);
        if (agent.status === "failed") return fail(agent.status_detail ?? FAILED_ERROR);
      } catch {
        // Keep trying; a single failed status check should not end training.
      }
    }
    if (!signal.aborted) fail("Training is taking too long. Please try again.");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseSiteUrl(input);
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const run: { created: Created | null; finished: boolean } = { created: null, finished: false };

    setError(null);
    setTotal(null);
    setPages([]);
    setSummarizing(false);
    setResult(null);
    setPhase("progress");

    try {
      await streamTrain(
        parsed.url,
        (ev) => {
          if (controller.signal.aborted || run.finished) return;
          switch (ev.type) {
            case "created":
              run.created = { agentId: ev.agent_id, ownerToken: ev.owner_token };
              break;
            case "plan":
              setTotal(ev.total);
              break;
            case "page":
              setTotal(ev.total);
              setPages((prev) => [...prev, { url: ev.url, title: ev.title, ok: ev.ok }]);
              break;
            case "summarizing":
              setSummarizing(true);
              break;
            case "done":
              run.finished = true;
              finish(ev.agent, run.created);
              break;
            case "error":
              run.finished = true;
              fail(ev.message || FAILED_ERROR);
              break;
          }
        },
        controller.signal,
      );
    } catch (err) {
      if (controller.signal.aborted) return;
      if (!run.created) {
        fail(err instanceof ApiClientError ? err.message : GENERIC_ERROR);
        return;
      }
    }

    if (controller.signal.aborted || run.finished) return;
    if (run.created) await pollStatus(run.created, controller.signal);
    else fail(GENERIC_ERROR);
  }

  function reset() {
    abortRef.current?.abort();
    setInput("");
    setError(null);
    setResult(null);
    setPhase("form");
  }

  if (phase === "ready" && result) {
    return <AgentReadyCard agent={result.agent} chatUrl={result.chatUrl} inboxUrl={result.inboxUrl} onReset={reset} />;
  }

  if (phase === "progress") {
    return <ProgressList pages={pages} total={total} summarizing={summarizing} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
        <label htmlFor="site-url" className="sr-only">
          Your website address
        </label>
        <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-2 shadow-card sm:flex-row">
          <TextInput
            id="site-url"
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://yourbusiness.com"
            value={input}
            invalid={error !== null}
            aria-describedby={error ? "site-url-error" : undefined}
            onChange={(event) => setInput(event.target.value)}
          />
          <Button type="submit" size="lg">
            Create my agent
          </Button>
        </div>
        <p className="px-1 text-xs text-muted">We read up to 10 main pages of your site.</p>
        {error ? (
          <div id="site-url-error">
            <Notice tone="danger">{error}</Notice>
          </div>
        ) : null}
      </form>
      <OwnedAgents agents={owned} />
    </div>
  );
}
