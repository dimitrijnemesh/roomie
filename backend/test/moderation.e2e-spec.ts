import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../src/prisma/prisma.service';
import { MatchEvents, MatchRemovedEvent } from '../src/swipes/match-events';
import { createApp } from './helpers';

const habits = { sleep: 'early', clean: 4, smoking: false, guests: 'rarely' };
const looking = { roommateGender: 'any', housing: 'dorm', budget: [3000, 5000] };

describe('Модерація: скарги і блокування (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];
  let removed: MatchRemovedEvent[];

  /** A user who fits everyone else's feed (same habits and wishes). Returns their token. */
  async function user(id: string) {
    await prisma.user.create({ data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified: true, onboarded: true } });
    await prisma.profile.create({
      data: { userId: id, university: 'lpnu', gender: 'male', birthDate: new Date('2007-05-14'), course: 1, habits, looking },
    });
    return app.get(JwtService, { strict: false }).sign({ sub: id, ver: 0 });
  }

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const feedIds = async (token: string) =>
    (await http().get('/feed').set(as(token)).expect(200)).body.items.map((i: { id: string }) => i.id).sort();

  beforeEach(async () => {
    ({ app, prisma, http } = await createApp());
    removed = [];
    app.get(MatchEvents).on('match:removed', (e: MatchRemovedEvent) => removed.push(e));
  });

  afterEach(async () => {
    await app.close();
  });

  it('скарга зберігається; на себе, на неіснуючого чи з чужою причиною — помилка', async () => {
    const a = await user('u_a');
    await user('u_b');

    expect((await http().post('/reports').set(as(a)).send({ userId: 'u_b', reason: 'fake' }).expect(201)).body).toEqual({
      reported: true,
    });
    expect(await prisma.report.findMany({ select: { fromId: true, userId: true, reason: true } })).toEqual([
      { fromId: 'u_a', userId: 'u_b', reason: 'fake' },
    ]);

    const self = await http().post('/reports').set(as(a)).send({ userId: 'u_a', reason: 'spam' }).expect(400);
    expect(self.body.error.code).toBe('CANNOT_REPORT_SELF');
    const nobody = await http().post('/reports').set(as(a)).send({ userId: 'nobody', reason: 'spam' }).expect(404);
    expect(nobody.body.error.code).toBe('USER_NOT_FOUND');
    const reason = await http().post('/reports').set(as(a)).send({ userId: 'u_b', reason: 'boring' }).expect(400);
    expect(reason.body.error).toMatchObject({ code: 'VALIDATION_ERROR', field: 'reason' });
    await http().post('/reports').send({ userId: 'u_b', reason: 'spam' }).expect(401);
  });

  it('блок прибирає метч із перепискою і ховає обох одне від одного в стрічці', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    const c = await user('u_c');
    const matchId = (await prisma.match.create({ data: { userAId: 'u_a', userBId: 'u_b' } })).id;
    await prisma.message.create({ data: { matchId, authorId: 'u_a', text: 'Привіт' } });
    expect(await feedIds(a)).toEqual(['u_b', 'u_c']);

    const res = await http().post('/blocks').set(as(b)).send({ userId: 'u_a' }).expect(201);
    expect(res.body).toEqual({ blocked: true, removedMatchId: matchId });
    expect(await prisma.match.count()).toBe(0);
    expect(await prisma.message.count()).toBe(0);
    expect(removed).toEqual([{ matchId, userIds: ['u_a', 'u_b'] }]);

    // Neither sees the other, both still see everyone else.
    expect(await feedIds(a)).toEqual(['u_c']);
    expect(await feedIds(b)).toEqual(['u_c']);
    expect(await feedIds(c)).toEqual(['u_a', 'u_b']);
    expect((await http().get('/matches').set(as(a)).expect(200)).body).toEqual([]);
  });

  it('заблокованого не свайпнеш; повторний блок — не помилка; себе чи неіснуючого — помилка', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    await http().post('/swipes').set(as(b)).send({ targetId: 'u_a', liked: true }).expect(201);
    await http().post('/blocks').set(as(a)).send({ userId: 'u_b' }).expect(201);

    // Even a like back to an existing like doesn't create a match after a block — in both directions.
    const swipe = await http().post('/swipes').set(as(a)).send({ targetId: 'u_b', liked: true }).expect(404);
    expect(swipe.body.error.code).toBe('USER_NOT_FOUND');
    expect(await prisma.match.count()).toBe(0);

    expect((await http().post('/blocks').set(as(a)).send({ userId: 'u_b' }).expect(201)).body).toEqual({
      blocked: true,
      removedMatchId: null,
    });
    expect(await prisma.block.count()).toBe(1);

    expect((await http().post('/blocks').set(as(a)).send({ userId: 'u_a' }).expect(400)).body.error.code).toBe('CANNOT_BLOCK_SELF');
    expect((await http().post('/blocks').set(as(a)).send({ userId: 'nobody' }).expect(404)).body.error.code).toBe('USER_NOT_FOUND');
  });
});
