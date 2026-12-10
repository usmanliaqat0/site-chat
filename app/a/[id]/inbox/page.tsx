import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxApp } from "@/components/inbox/InboxApp";

export const metadata: Metadata = {
  title: "Inbox - SiteChat",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function InboxSkeleton() {
  return (
    <div className="flex h-dvh flex-col" aria-busy="true" aria-label="Loading inbox">
      <div className="h-16 border-b border-border bg-surface" />
      <div className="flex min-h-0 flex-1">
        <div className="flex w-full flex-col gap-3 p-4 md:w-[22rem] md:border-r md:border-border">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="h-16 animate-pulse rounded-control bg-surface-muted" />
          ))}
        </div>
        <div className="hidden flex-1 md:block" />
      </div>
    </div>
  );
}

export default function InboxPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<InboxSkeleton />}>
      <InboxApp params={params} />
    </Suspense>
  );
}
