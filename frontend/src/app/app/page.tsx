import type { Metadata } from "next";
import { Feed } from "./Feed";

export const metadata: Metadata = { title: "Стрічка — Roomie" };

export default function AppPage() {
  return <Feed />;
}
