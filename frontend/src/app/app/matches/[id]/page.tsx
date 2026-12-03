import type { Metadata } from "next";
import { ComingSoon } from "@/components/AppShell";

export const metadata: Metadata = { title: "Чат — Roomie" };

// The real-time chat comes in KAN-48, once the chat backend (KAN-56, KAN-57) is merged.
export default function ChatPage() {
  return <ComingSoon title="Чат" text="Листування з’явиться зовсім скоро. Поки що можна повернутися до списку метчів." />;
}
