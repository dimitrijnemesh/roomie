import type { Metadata } from "next";
import { Boost } from "./Boost";

export const metadata: Metadata = { title: "Буст — Roomie" };

export default function BoostPage() {
  return <Boost />;
}
