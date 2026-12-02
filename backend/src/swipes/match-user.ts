import { ageFrom } from '../profile/age';
import { publicUrl } from '../profile/photos.storage';

/** The few user fields a match card needs; select them with MATCH_USER_SELECT. */
export const MATCH_USER_SELECT = {
  id: true,
  name: true,
  profile: { select: { birthDate: true, university: true } },
  photos: { orderBy: { position: 'asc' as const }, take: 1, select: { file: true } },
};

export interface MatchUserRow {
  id: string;
  name: string;
  profile: { birthDate: Date | null; university: string } | null;
  photos: { file: string }[];
}

export interface MatchUser {
  id: string;
  name: string;
  age: number | null;
  university: string | null;
  photo: string | null;
}

/** Public card of the other person: no email, no date of birth, only the main photo. */
export function toMatchUser(row: MatchUserRow, today = new Date()): MatchUser {
  return {
    id: row.id,
    name: row.name,
    age: row.profile?.birthDate ? ageFrom(row.profile.birthDate, today) : null,
    university: row.profile?.university ?? null,
    photo: row.photos[0] ? publicUrl(row.photos[0].file) : null,
  };
}

/** A pair is stored once, smaller id first — the matches table enforces the same order. */
export function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}
