import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/AppShell";
import { Chat } from "./Chat";

export const metadata: Metadata = { title: "Чат — Roomie" };

// The match id is known only at request time, so the chat streams in after the shell.
export default function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <ChatFor params={params} />
    </Suspense>
  );
}

async function ChatFor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Chat matchId={id} />;
}
