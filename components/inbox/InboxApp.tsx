"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type {
  InboxConversation,
  InboxOverviewRequest,
  InboxOverviewResponse,
} from "@/supabase/functions/_shared/api";
import { ApiClientError, callFunction } from "@/lib/api";
import { subscribePokes } from "@/lib/realtime";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Logo } from "@/components/ui/Logo";
import { Notice } from "@/components/ui/Notice";
import { Tabs, tabId, tabPanelId } from "@/components/ui/Tabs";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChatBubbleIcon, ConversationList } from "./ConversationList";
import { LeadsList } from "./LeadsList";
import { ThreadPanel } from "./ThreadPanel";

const POLL_MS = 20_000;
const INVALID_LINK = "This inbox link is not valid.";

type Tab = "conversations" | "leads";

const subscribeNothing = () => () => {};

/** Page origin on the client, empty during the server render. */
function useOrigin(): string {
  return useSyncExternalStore(
    subscribeNothing,
    () => window.location.origin,
    () => "",
  );
}

function errorMessage(err: unknown): string {
  return err instanceof ApiClientError ? err.message : "Something went wrong. Please try again.";
}

export function InboxApp({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const token = useSearchParams().get("token");
  const origin = useOrigin();

  const [overview, setOverview] = useState<InboxOverviewResponse | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [tab, setTab] = useState<Tab>("conversations");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [threadRefresh, setThreadRefresh] = useState(0);

  const overviewSeq = useRef(0);
  const hasOverview = useRef(false);

  const loadOverview = useCallback(() => {
    if (!token) return;
    const seq = ++overviewSeq.current;
    const body: InboxOverviewRequest = { action: "overview", agent_id: id, owner_token: token };
    callFunction<InboxOverviewResponse>("inbox", body).then(
      (data) => {
        if (seq !== overviewSeq.current) return;
        hasOverview.current = true;
        setOverview(data);
        setLoadedAt(Date.now());
        setLoadError(null);
      },
      (err: unknown) => {
        if (seq !== overviewSeq.current) return;
        if (err instanceof ApiClientError && err.status === 401) setInvalid(true);
        // A failed background refresh keeps the data already on screen.
        else if (!hasOverview.current) setLoadError(errorMessage(err));
      },
    );
  }, [id, token]);

  const refresh = useEffectEvent(() => {
    loadOverview();
    setThreadRefresh((n) => n + 1);
  });

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const channel = overview?.inbox_channel;
  useEffect(() => {
    if (!channel) return;
    return subscribePokes(`inbox:${channel}`, () => refresh());
  }, [channel]);

  const ready = overview !== null;
  useEffect(() => {
    if (!ready) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = window.setInterval(refreshIfVisible, POLL_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [ready]);

  const updateConversation = useCallback((conversation: InboxConversation) => {
    setOverview((prev) =>
      prev && {
        ...prev,
        conversations: prev.conversations.map((c) => (c.id === conversation.id ? conversation : c)),
      },
    );
  }, []);

  const closeThread = useCallback(() => setSelectedId(null), []);

  if (!token || invalid) {
    return (
      <StatusScreen>
        <Notice tone="danger">{INVALID_LINK}</Notice>
      </StatusScreen>
    );
  }

  if (!overview) {
    return (
      <StatusScreen>
        {loadError ? (
          <div className="flex flex-col items-start gap-3">
            <Notice tone="danger">{loadError}</Notice>
            <Button variant="secondary" onClick={loadOverview}>
              Try again
            </Button>
          </div>
        ) : (
          <p role="status" className="text-sm text-muted">
            Loading inbox...
          </p>
        )}
      </StatusScreen>
    );
  }

  const { agent, conversations, leads } = overview;
  const publicPath = `/a/${id}`;
  const businessName = agent.business_name ?? agent.site_url;

  const needsYou = conversations.filter((c) => c.needs_human).length;
  const statusParts = [
    `${conversations.length} ${conversations.length === 1 ? "conversation" : "conversations"}`,
    needsYou > 0 ? `${needsYou} ${needsYou === 1 ? "needs" : "need"} you` : "all handled",
  ];

  function openFromLead(conversationId: string) {
    setTab("conversations");
    setSelectedId(conversationId);
  }

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <header className="flex items-center gap-3 border-b border-border bg-surface px-4 py-3">
        <Logo withName={false} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1 dir="auto" className="truncate font-semibold tracking-tight text-fg">
              {businessName}
            </h1>
            <Badge tone="brand" className="shrink-0">
              Inbox
            </Badge>
          </div>
          <p className={cn("truncate text-xs", needsYou > 0 ? "font-medium text-owner-fg" : "text-muted")}>
            {statusParts.join(" · ")}
          </p>
        </div>
        <Link
          href={publicPath}
          target="_blank"
          rel="noreferrer"
          aria-label="Open public chat"
          className={cn(
            "inline-flex h-10 shrink-0 items-center gap-2 rounded-control px-3 text-sm font-medium text-brand transition-colors hover:bg-brand-soft",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          )}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" className="size-5">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
            />
          </svg>
          <span className="hidden sm:inline">Open public chat</span>
        </Link>
        {origin ? <CopyButton text={`${origin}${publicPath}`} label="Copy chat link" shortLabel="Copy link" /> : null}
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "min-h-0 w-full flex-col border-border bg-surface md:flex md:w-[22rem] md:shrink-0 md:border-r",
            selectedId ? "hidden" : "flex",
          )}
        >
          <div className="p-3">
            <Tabs
              label="Inbox sections"
              active={tab}
              onChange={(next) => setTab(next as Tab)}
              tabs={[
                { id: "conversations", label: "Conversations", count: conversations.length },
                { id: "leads", label: "Leads", count: leads.length },
              ]}
            />
          </div>
          <div
            role="tabpanel"
            id={tabPanelId(tab)}
            aria-labelledby={tabId(tab)}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {tab === "conversations" ? (
              <ConversationList
                conversations={conversations}
                selectedId={selectedId}
                onSelect={setSelectedId}
                now={loadedAt}
              />
            ) : (
              <LeadsList leads={leads} onOpenConversation={openFromLead} />
            )}
          </div>
        </aside>

        <main className={cn("min-h-0 min-w-0 flex-1 flex-col md:flex", selectedId ? "flex" : "hidden")}>
          {selectedId ? (
            <ThreadPanel
              key={selectedId}
              agentId={id}
              token={token}
              conversationId={selectedId}
              refreshKey={threadRefresh}
              onBack={closeThread}
              onConversation={updateConversation}
            />
          ) : (
            <EmptyState icon={<ChatBubbleIcon />} title="Pick a conversation">
              {needsYou > 0
                ? "Start with the ones marked Needs you."
                : "Select a conversation on the left to read and reply."}
            </EmptyState>
          )}
        </main>
      </div>
    </div>
  );
}

function StatusScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <header className="border-b border-border bg-surface px-4 py-3">
        <Logo />
      </header>
      <div className="mx-auto w-full max-w-md px-5 py-16">{children}</div>
    </div>
  );
}
