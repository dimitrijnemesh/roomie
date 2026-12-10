import { PrismaClient } from '@prisma/client';

/** Ids are compared as strings in the matches CHECK constraint, so 'u_a' < 'u_b' < 'u_c'. */
const A = 'u_a';
const B = 'u_b';
const C = 'u_c';

describe('Таблиці messages, reports, blocks (e2e)', () => {
  const prisma = new PrismaClient();
  let matchId: string;

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "users" CASCADE');
    await prisma.user.createMany({
      data: [A, B, C].map((id) => ({ id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: 'Тест', verified: true })),
    });
    matchId = (await prisma.match.create({ data: { userAId: A, userBId: B } })).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('повідомлення — від 1 до 2000 символів, емодзі рахується як один', async () => {
    await prisma.message.create({ data: { matchId, authorId: A, text: 'а'.repeat(2000) } });
    await prisma.message.create({ data: { matchId, authorId: B, text: '😀'.repeat(2000) } });

    await expect(prisma.message.create({ data: { matchId, authorId: A, text: '' } })).rejects.toThrow(/messages_text_length_check/);
    await expect(prisma.message.create({ data: { matchId, authorId: A, text: 'а'.repeat(2001) } })).rejects.toThrow(
      /messages_text_length_check/,
    );
  });

  it('видалення метчу видаляє його переписку', async () => {
    await prisma.message.createMany({
      data: [
        { matchId, authorId: A, text: 'Привіт' },
        { matchId, authorId: B, text: 'Привіт!' },
      ],
    });

    await prisma.match.delete({ where: { id: matchId } });

    expect(await prisma.message.count()).toBe(0);
  });

  it('скаргу й блок на себе створити не можна, причина — лише зі списку, блок — один на пару', async () => {
    await prisma.report.create({ data: { fromId: A, userId: C, reason: 'spam' } });
    await prisma.block.create({ data: { fromId: A, userId: C } });

    await expect(prisma.report.create({ data: { fromId: A, userId: A, reason: 'spam' } })).rejects.toThrow(/reports_not_self_check/);
    await expect(prisma.report.create({ data: { fromId: A, userId: C, reason: 'boring' } })).rejects.toThrow(/reports_reason_check/);
    await expect(prisma.block.create({ data: { fromId: A, userId: A } })).rejects.toThrow(/blocks_not_self_check/);
    await expect(prisma.block.create({ data: { fromId: A, userId: C } })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('видалення користувача чистить його повідомлення, скарги й блоки в обидва боки', async () => {
    await prisma.message.create({ data: { matchId, authorId: A, text: 'Привіт' } });
    await prisma.report.createMany({
      data: [
        { fromId: A, userId: C, reason: 'fake' },
        { fromId: C, userId: A, reason: 'rude' },
        { fromId: B, userId: C, reason: 'other' },
      ],
    });
    await prisma.block.createMany({ data: [{ fromId: A, userId: C }, { fromId: C, userId: A }, { fromId: B, userId: C }] });

    await prisma.user.delete({ where: { id: A } });

    expect(await prisma.message.count()).toBe(0);
    expect(await prisma.report.findMany({ select: { fromId: true, userId: true } })).toEqual([{ fromId: B, userId: C }]);
    expect(await prisma.block.findMany({ select: { fromId: true, userId: true } })).toEqual([{ fromId: B, userId: C }]);
  });
});
