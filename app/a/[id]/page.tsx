import { Suspense } from "react";
import { ChatApp, ChatSkeleton } from "@/components/chat/ChatApp";

export default function Page({ params }: PageProps<"/a/[id]">) {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <ChatApp params={params} />
    </Suspense>
  );
}
