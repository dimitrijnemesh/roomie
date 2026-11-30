import type { HabitsDto, LookingDto } from '../profile/dto/update-profile.dto';

export const HABIT_KEYS = ['sleep', 'clean', 'smoking', 'guests'] as const;
export type HabitKey = (typeof HABIT_KEYS)[number];

/** Each of the 4 habits that match adds 25 %, so 4/3/2/1/0 matches give 100/75/50/25/0. */
export const POINTS_PER_HABIT = 25;

/** Cleanliness is a 1–5 scale: neighbours within one step of each other count as a match. */
const CLEAN_TOLERANCE = 1;

/** A profile counts for the feed only when all four habits are filled in. */
export function hasAllHabits(h: HabitsDto | null | undefined): h is Required<HabitsDto> {
  return !!h && h.sleep != null && h.clean != null && h.smoking != null && h.guests != null;
}

/**
 * Which habits of two people match:
 * - sleep: same value, or either of them is "flexible";
 * - clean: differ by at most 1 on the 1–5 scale;
 * - smoking and guests: exactly the same.
 */
export function matchedHabits(a: Required<HabitsDto>, b: Required<HabitsDto>): HabitKey[] {
  const matches: Record<HabitKey, boolean> = {
    sleep: a.sleep === b.sleep || a.sleep === 'flexible' || b.sleep === 'flexible',
    clean: Math.abs(a.clean - b.clean) <= CLEAN_TOLERANCE,
    smoking: a.smoking === b.smoking,
    guests: a.guests === b.guests,
  };
  return HABIT_KEYS.filter((k) => matches[k]);
}

/** Compatibility 0–100: 25 % for every matching habit. Budget and housing are filters, not points. */
export function compatibility(a: Required<HabitsDto>, b: Required<HabitsDto>): number {
  return matchedHabits(a, b).length * POINTS_PER_HABIT;
}

/** Budgets [from, to] fit when the ranges share at least one value; touching ends count (4000 and 4000). */
export function budgetsOverlap(a: [number, number] | undefined, b: [number, number] | undefined): boolean {
  if (!a || !b) return true;
  return a[0] <= b[1] && b[0] <= a[1];
}

/** "any" or an unset value accepts everything. */
export function fits<T extends string>(wanted: T | 'any' | undefined, actual: T | 'any' | undefined | null): boolean {
  return !wanted || wanted === 'any' || !actual || actual === 'any' || wanted === actual;
}

/** Whether two people may live together at all, before compatibility is counted. */
export function canBeRoommates(
  me: { gender: string | null; looking: LookingDto },
  them: { gender: string | null; looking: LookingDto },
  filters: { roommateGender?: string; housing?: string; budget?: [number, number] },
): boolean {
  return (
    fits(filters.roommateGender ?? me.looking.roommateGender, them.gender) &&
    fits(them.looking.roommateGender, me.gender) &&
    fits(filters.housing ?? me.looking.housing, them.looking.housing) &&
    budgetsOverlap(filters.budget ?? me.looking.budget, them.looking.budget)
  );
}

export interface Ranked {
  id: string;
  compatibility: number;
  boosted: boolean;
}

/**
 * Feed order: active Boost first, then higher compatibility; equal ones are ordered by id
 * so the same data always gives the same feed.
 */
export function byFeedOrder(a: Ranked, b: Ranked): number {
  return Number(b.boosted) - Number(a.boosted) || b.compatibility - a.compatibility || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
