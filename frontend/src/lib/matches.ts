import { request } from "./api";

// ---------- Matches (backend: KAN-53, `GET /matches`) ----------

/** The other person in a match: only the main photo, no email or date of birth. */
export type MatchPerson = { id: string; name: string; age: number | null; university: string | null; photo: string | null };

export type MatchListItem = {
  id: string;
  user: MatchPerson;
  /** ISO date — when the match happened */
  createdAt: string;
  /** ISO date — the last message, or the match itself if nobody has written yet. The list is sorted by it. */
  lastActivityAt: string;
  lastMessage: { text: string; createdAt: string; mine: boolean } | null;
  /** Unread messages from this person */
  unread: number;
};

export const matchesApi = {
  /** My matches, most recent activity first. */
  list: () => request<MatchListItem[]>("/matches", { auth: true }),
};

const timeFmt = new Intl.DateTimeFormat("uk-UA", { hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "short" });

/** «14:05» today, «вчора», otherwise «2 груд.» — like in messengers. */
export function shortTime(iso: string, now = new Date()) {
  const d = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (d >= startOfToday) return timeFmt.format(d);
  if (d >= new Date(startOfToday.getTime() - 86_400_000)) return "вчора";
  return dayFmt.format(d);
}
