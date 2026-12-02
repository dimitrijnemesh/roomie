// Feed filters (KAN-44): kept in localStorage, so they stay after a page reload.
import type { FeedFilters, Looking } from "./api";

const KEY = "roomie:feed-filters";

/** Saved filters, or `{}` (no filters) if nothing is saved or storage is blocked. */
export function loadFilters(): FeedFilters {
  try {
    const raw = typeof window === "undefined" ? null : localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as FeedFilters) : {};
  } catch {
    return {};
  }
}

export function saveFilters(f: FeedFilters) {
  try {
    if (Object.keys(f).length) localStorage.setItem(KEY, JSON.stringify(f));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode / blocked storage: filters still work until the page is reloaded.
  }
}

/**
 * Keeps only filters that change something. «Кого шукаю», житло and бюджет default to the user's own
 * profile on the backend, so a value equal to the profile is not a filter.
 */
export function cleanFilters(f: FeedFilters, looking: Looking | null): FeedFilters {
  const out: FeedFilters = {};
  if (f.university) out.university = f.university;
  if (f.course) out.course = f.course;
  if (f.roommateGender && f.roommateGender !== looking?.roommateGender) out.roommateGender = f.roommateGender;
  if (f.housing && f.housing !== looking?.housing) out.housing = f.housing;
  // Budget goes as a pair: if only one end is sent, the backend leaves the other one open (0 / 100 000)
  // instead of taking it from the profile. So when either end differs from the profile, send both.
  const [from, to] = looking?.budget ?? [];
  const budgetFrom = f.budgetFrom ?? from;
  const budgetTo = f.budgetTo ?? to;
  if ((budgetFrom !== from || budgetTo !== to) && budgetFrom !== undefined && budgetTo !== undefined) {
    out.budgetFrom = budgetFrom;
    out.budgetTo = budgetTo;
  }
  return out;
}

/** How many filters are on — shown on the «Фільтри» button. Budget «від–до» counts as one. */
export function countFilters(f: FeedFilters) {
  return (
    Number(!!f.university) +
    Number(!!f.course) +
    Number(!!f.roommateGender) +
    Number(!!f.housing) +
    Number(f.budgetFrom !== undefined || f.budgetTo !== undefined)
  );
}
