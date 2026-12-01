// Test data for the feed while the backend (KAN-52 GET /feed, KAN-53 POST /swipes) is not merged yet.
// Same shape as the real API, so switching is one flag: FEED_MOCK in this file.
import type { FeedFilters, FeedItem, Match } from "./api";

/** TODO(KAN-43): set to false when KAN-52 and KAN-53 are in `development`. */
export const FEED_MOCK = true;

/** A simple placeholder photo (SVG): coloured background, a person silhouette and the initial. */
function photo(name: string, bg: string, fg: string, n: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
  <rect width="400" height="500" fill="${bg}"/>
  <circle cx="200" cy="${190 + n * 6}" r="78" fill="${fg}" opacity="0.55"/>
  <rect x="90" y="${300 + n * 6}" width="220" height="240" rx="110" fill="${fg}" opacity="0.55"/>
  <text x="200" y="${215 + n * 6}" font-family="sans-serif" font-size="72" font-weight="700" text-anchor="middle" fill="#ffffff">${name[0]}</text>
  <text x="372" y="40" font-family="sans-serif" font-size="22" text-anchor="end" fill="#ffffff" opacity="0.8">${n + 1}</text>
</svg>`;
  return { id: `${name}-${n}`, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` };
}

const photos = (name: string, colors: [string, string][]) => colors.map(([bg, fg], i) => photo(name, bg, fg, i));

type MockItem = FeedItem & { likedMe: boolean };

const PEOPLE: MockItem[] = [
  {
    id: "mock-1",
    name: "Остап",
    university: "lpnu",
    gender: "male",
    age: 18,
    degree: "bachelor",
    faculty: "Інститут комп’ютерних наук та інформаційних технологій",
    specialty: "Інженерія програмного забезпечення",
    specialization: null,
    course: 1,
    bio: "Пишу код ночами, але в навушниках. Шукаю спокійного сусіда в гуртожиток.",
    habits: { sleep: "late", clean: 4, smoking: false, guests: "rarely" },
    looking: { roommateGender: "male", housing: "dorm", budget: [1500, 3000] },
    photos: photos("Остап", [["#3CCB98", "#12302A"], ["#0F7A5F", "#8FE3C0"], ["#12302A", "#3CCB98"]]),
    compatibility: 86,
    boosted: true,
    likedMe: true,
  },
  {
    id: "mock-2",
    name: "Соломія",
    university: "lnu",
    gender: "female",
    age: 19,
    degree: "bachelor",
    faculty: "Факультет журналістики",
    specialty: "Журналістика",
    specialization: null,
    course: 2,
    bio: "Люблю каву, книжки й чистоту. Рано встаю.",
    habits: { sleep: "early", clean: 5, smoking: false, guests: "never" },
    looking: { roommateGender: "female", housing: "flat", budget: [3000, 5000], district: "Франківський" },
    photos: photos("Соломія", [["#8FE3C0", "#0F7A5F"], ["#E8F7F1", "#3CCB98"]]),
    compatibility: 74,
    boosted: false,
    likedMe: false,
  },
  {
    id: "mock-3",
    name: "Марко",
    university: "lpnu",
    gender: "male",
    age: 20,
    degree: "bachelor",
    faculty: "Інститут архітектури та дизайну",
    specialty: "Архітектура та містобудування",
    specialization: null,
    course: 3,
    bio: null,
    habits: { sleep: "flexible", clean: 3, smoking: true, guests: "often" },
    looking: { roommateGender: "any", housing: "flat", budget: [2500, 4500] },
    photos: photos("Марко", [["#12302A", "#8FE3C0"]]),
    compatibility: 52,
    boosted: false,
    likedMe: true,
  },
  {
    id: "mock-4",
    name: "Ірина",
    university: "lnmu",
    gender: "female",
    age: 21,
    degree: "master",
    faculty: "Медичний факультет",
    specialty: "Медицина",
    specialization: null,
    course: 4,
    bio: "Багато вчуся, тому ціную тишу. Готую на всіх по неділях.",
    habits: { sleep: "early", clean: 4, smoking: false, guests: "rarely" },
    looking: { roommateGender: "female", housing: "any", budget: [2000, 4000] },
    photos: photos("Ірина", [["#0F7A5F", "#E8F7F1"], ["#3CCB98", "#F2FBF7"], ["#8FE3C0", "#12302A"], ["#12302A", "#BFE3D6"]]),
    compatibility: 79,
    boosted: true,
    likedMe: false,
  },
  {
    id: "mock-5",
    name: "Назар",
    university: "lnu",
    gender: "male",
    age: 18,
    degree: "bachelor",
    faculty: "Юридичний факультет",
    specialty: "Право",
    specialization: null,
    course: 1,
    bio: "Граю на гітарі (тихо, обіцяю). Шукаю квартиру ближче до центру.",
    habits: { sleep: "late", clean: 3, smoking: false, guests: "rarely" },
    looking: { roommateGender: "male", housing: "flat", budget: [2000, 3500], district: "Галицький" },
    photos: photos("Назар", [["#3CCB98", "#F2FBF7"], ["#0F7A5F", "#BFE3D6"]]),
    compatibility: 68,
    boosted: false,
    likedMe: false,
  },
];

const swiped = new Set<string>();
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Like `GET /feed`: Boosted first, then by compatibility; people already swiped are skipped. */
export async function mockFeed(limit: number, filters: FeedFilters = {}): Promise<{ items: FeedItem[] }> {
  await delay(400);
  const items = PEOPLE.filter((p) => !swiped.has(p.id))
    .filter((p) => !filters.university || p.university === filters.university)
    .filter((p) => !filters.course || p.course === filters.course)
    .filter((p) => !filters.roommateGender || filters.roommateGender === "any" || p.gender === filters.roommateGender)
    .filter((p) => !filters.housing || filters.housing === "any" || p.looking?.housing === "any" || p.looking?.housing === filters.housing)
    // Budgets overlap: their «від» is not above my «до» and their «до» is not below my «від»
    .filter((p) => filters.budgetTo === undefined || (p.looking?.budget?.[0] ?? 0) <= filters.budgetTo)
    .filter((p) => filters.budgetFrom === undefined || (p.looking?.budget?.[1] ?? Infinity) >= filters.budgetFrom)
    .sort((a, b) => Number(b.boosted) - Number(a.boosted) || b.compatibility - a.compatibility)
    .slice(0, limit);
  // `likedMe` is test-only: the real API never tells who liked you before the match.
  return { items: items.map((p) => ({ ...p, likedMe: undefined })) };
}

/** Like `POST /swipes`: a match when they already liked me. */
export async function mockSwipe(targetId: string, liked: boolean): Promise<{ match: Match | null }> {
  await delay(250);
  swiped.add(targetId);
  const p = PEOPLE.find((x) => x.id === targetId);
  if (!liked || !p?.likedMe) return { match: null };
  return { match: { id: `match-${p.id}`, user: { id: p.id, name: p.name, photos: p.photos } } };
}
