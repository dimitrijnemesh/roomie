import type { Metadata } from "next";
import { Matches } from "./Matches";

export const metadata: Metadata = { title: "Метчі — Roomie" };

export default function MatchesPage() {
  return <Matches />;
}
