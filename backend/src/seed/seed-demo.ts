import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import sharp from 'sharp';
import { findSpecialty } from '../config/academics';
import { universityByEmail } from '../config/universities';
import { removeFile, saveFile } from '../profile/photos.storage';
import { orderedPair } from '../swipes/match-user';
import { BOOSTS, DEMO_EMAIL, DEMO_PASSWORD, LIKES, MATCHES, MESSAGES, STUDENTS, type DemoStudent } from './demo-data';

const DAY_MS = 24 * 60 * 60 * 1000;
const PALETTE = ['#3CCB98', '#0F7A5F', '#8FE3C0', '#12302A', '#E8F7F1'];

export interface SeedSummary {
  users: number;
  photos: number;
  matches: number;
  messages: number;
  likes: number;
  boosts: number;
}

/** Only demo accounts: the demo login and every `demo.*@…` address. Real users are never selected. */
const demoUsers = { OR: [{ email: DEMO_EMAIL }, { email: { startsWith: 'demo.' } }] };

/**
 * Replaces the demo accounts with a fresh set: removes the old ones (their photo files too) and
 * creates students with complete profiles, photos, matches with chats, likes waiting for an answer and Boosts.
 * Safe to run again and again; other accounts stay untouched.
 */
export async function seedDemo(prisma: PrismaClient, now = new Date()): Promise<SeedSummary> {
  const old = await prisma.photo.findMany({ where: { user: demoUsers }, select: { file: true } });
  await prisma.user.deleteMany({ where: demoUsers });
  await Promise.all(old.map((p) => removeFile(p.file)));

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const ids = new Map<string, string>();
  let photos = 0;

  for (const [i, s] of STUDENTS.entries()) {
    const university = universityByEmail(s.email)!.code;
    // Same rule as PUT /profile/me: faculty and specialty must be on the university's list.
    if (!findSpecialty(university, s.faculty, s.specialty)) {
      throw new Error(`Seed: «${s.faculty} / ${s.specialty}» немає у списку ${university} — онови demo-data.ts`);
    }
    const user = await prisma.user.create({
      data: {
        email: s.email,
        passwordHash,
        name: s.name,
        verified: true,
        onboarded: true,
        profile: {
          create: {
            university,
            gender: s.gender,
            birthDate: new Date(`${s.birthDate}T00:00:00Z`),
            degree: s.degree ?? 'bachelor',
            faculty: s.faculty,
            specialty: s.specialty,
            course: s.course,
            bio: s.bio,
            habits: s.habits,
            looking: s.looking,
          },
        },
      },
    });
    ids.set(s.key, user.id);

    for (let n = 0; n < s.photos; n++) {
      const file = await saveFile(await avatar(s, i + n), 'webp');
      await prisma.photo.create({ data: { userId: user.id, file, position: n } });
      photos++;
    }
  }

  const id = (key: string) => ids.get(key)!;
  const matchIds = new Map<string, string>();
  const pairKey = (a: string, b: string) => orderedPair(id(a), id(b)).join(':');
  for (const [a, b] of MATCHES) {
    await prisma.swipe.createMany({
      data: [
        { fromId: id(a), toId: id(b), liked: true },
        { fromId: id(b), toId: id(a), liked: true },
      ],
    });
    const [userAId, userBId] = orderedPair(id(a), id(b));
    const match = await prisma.match.create({ data: { userAId, userBId, createdAt: new Date(now.getTime() - 2 * DAY_MS) } });
    matchIds.set(pairKey(a, b), match.id);
  }

  await prisma.message.createMany({
    data: MESSAGES.map((m) => {
      const matchId = matchIds.get(pairKey(m.from, m.to));
      if (!matchId) throw new Error(`Seed: повідомлення ${m.from} → ${m.to}, але метчу між ними немає в MATCHES`);
      const createdAt = new Date(now.getTime() - m.minutesAgo * 60_000);
      return { matchId, authorId: id(m.from), text: m.text, createdAt, readAt: m.read ? new Date(createdAt.getTime() + 60_000) : null };
    }),
  });
  await prisma.swipe.createMany({ data: LIKES.map(([from, to]) => ({ fromId: id(from), toId: id(to), liked: true })) });
  await prisma.boost.createMany({
    data: BOOSTS.map(([key, days]) => ({ userId: id(key), plan: 'week', until: new Date(now.getTime() + days * DAY_MS) })),
  });

  return { users: STUDENTS.length, photos, matches: MATCHES.length, messages: MESSAGES.length, likes: LIKES.length, boosts: BOOSTS.length };
}

/** A simple avatar picture (no fonts needed): brand-coloured background and a person silhouette. */
function avatar(s: DemoStudent, seed: number): Promise<Buffer> {
  const bg = PALETTE[seed % PALETTE.length];
  const fg = PALETTE[(seed + 2) % PALETTE.length];
  const hair = s.gender === 'female' ? `<ellipse cx="400" cy="420" rx="190" ry="230" fill="${fg}" opacity="0.55"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#FBFDFC"/>
    </linearGradient></defs>
    <rect width="800" height="1000" fill="url(#g)"/>
    ${hair}
    <circle cx="400" cy="400" r="150" fill="#FBFDFC"/>
    <path d="M150 1000 C150 720 650 720 650 1000 Z" fill="#FBFDFC"/>
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
}
