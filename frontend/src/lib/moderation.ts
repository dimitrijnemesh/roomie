import { request } from "./api";

// ---------- Reports, blocks, removing a match (backend: KAN-58) ----------

export const REPORT_REASONS = [
  { value: "spam", label: "Спам або реклама" },
  { value: "fake", label: "Фейкова анкета" },
  { value: "rude", label: "Образи чи грубість" },
  { value: "other", label: "Інше" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const moderationApi = {
  /** The team gets the report; the person isn't told. At most 10 reports a minute. */
  report: (userId: string, reason: ReportReason) =>
    request<{ reported: true }>("/reports", { method: "POST", body: { userId, reason }, auth: true }),
  /** Removes our match with the chat and hides us from each other's feed. Blocking twice is fine. */
  block: (userId: string) =>
    request<{ blocked: true; removedMatchId: string | null }>("/blocks", { method: "POST", body: { userId }, auth: true }),
  /** Deletes the match and the whole chat for both people (204, no body). */
  removeMatch: (matchId: string) => request<null>(`/matches/${encodeURIComponent(matchId)}`, { method: "DELETE", auth: true }),
};
