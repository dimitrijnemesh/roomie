import { PrismaClient } from '@prisma/client';

/** Ids are compared as strings in the CHECK constraint, so 'u_a' < 'u_b' < 'u_c'. */
const A = 'u_a';
const B = 'u_b';
const C = 'u_c';

describe('Таблиці swipes, matches, boosts (e2e)', () => {
  const prisma = new PrismaClient();

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "users" CASCADE');
    await prisma.user.createMany({
      data: [A, B, C].map((id) => ({ id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: 'Тест', verified: true })),
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('одна пара — один свайп, і себе свайпнути не можна', async () => {
    await prisma.swipe.create({ data: { fromId: A, toId: B, liked: true } });
    await prisma.swipe.create({ data: { fromId: B, toId: A, liked: false } });

    await expect(prisma.swipe.create({ data: { fromId: A, toId: B, liked: false } })).rejects.toMatchObject({ code: 'P2002' });
    await expect(prisma.swipe.create({ data: { fromId: A, toId: A, liked: true } })).rejects.toThrow(/swipes_not_self_check/);
  });

  it('метч зберігається лише з меншим id в userAId і лише один раз', async () => {
    await prisma.match.create({ data: { userAId: A, userBId: B } });

    await expect(prisma.match.create({ data: { userAId: B, userBId: A } })).rejects.toThrow(/matches_ordered_pair_check/);
    await expect(prisma.match.create({ data: { userAId: A, userBId: B } })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('у користувача лише один рядок бусту', async () => {
    const until = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    await prisma.boost.create({ data: { userId: A, plan: 'week', until } });

    await expect(prisma.boost.create({ data: { userId: A, plan: 'week', until } })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('видалення користувача каскадом чистить його свайпи, метчі й буст в обидва боки', async () => {
    await prisma.swipe.createMany({
      data: [
        { fromId: A, toId: B, liked: true },
        { fromId: B, toId: A, liked: true },
        { fromId: B, toId: C, liked: true },
      ],
    });
    await prisma.match.createMany({ data: [{ userAId: A, userBId: B }, { userAId: B, userBId: C }] });
    await prisma.boost.createMany({
      data: [
        { userId: A, plan: 'week', until: new Date() },
        { userId: B, plan: 'week', until: new Date() },
      ],
    });

    await prisma.user.delete({ where: { id: A } });

    expect(await prisma.swipe.findMany({ select: { fromId: true, toId: true } })).toEqual([{ fromId: B, toId: C }]);
    expect(await prisma.match.findMany({ select: { userAId: true, userBId: true } })).toEqual([{ userAId: B, userBId: C }]);
    expect(await prisma.boost.findMany({ select: { userId: true } })).toEqual([{ userId: B }]);
  });
});
