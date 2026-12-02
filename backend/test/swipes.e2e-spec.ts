import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../src/prisma/prisma.service';
import { MatchEvents, MatchNewEvent } from '../src/swipes/match-events';
import { createApp } from './helpers';

describe('Свайпи і метчі (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];
  let events: MatchNewEvent[];

  /** A verified user; onboarded with a profile and a photo unless told otherwise. Returns their token. */
  async function user(id: string, opts: { onboarded?: boolean; verified?: boolean } = {}) {
    const { onboarded = true, verified = true } = opts;
    await prisma.user.create({ data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified, onboarded } });
    await prisma.profile.create({ data: { userId: id, university: 'lpnu', birthDate: new Date('2007-05-14') } });
    await prisma.photo.create({ data: { userId: id, file: `${id}.webp`, position: 0 } });
    return app.get(JwtService, { strict: false }).sign({ sub: id, ver: 0 });
  }

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const swipe = (token: string, targetId: string, liked = true) =>
    http().post('/swipes').set(as(token)).send({ targetId, liked });

  beforeEach(async () => {
    ({ app, prisma, http } = await createApp());
    events = [];
    app.get(MatchEvents).on('match:new', (e: MatchNewEvent) => events.push(e));
  });

  afterEach(async () => {
    await app.close();
  });

  it('двоє лайкають один одного — обидва бачать метч і отримують match:new', async () => {
    const a = await user('u_a');
    const b = await user('u_b');

    const first = await swipe(a, 'u_b').expect(201);
    expect(first.body).toEqual({ match: null });
    expect(events).toHaveLength(0);

    const second = await swipe(b, 'u_a').expect(201);
    expect(second.body.match).toMatchObject({ id: expect.any(String), user: { id: 'u_a', name: 'u_a', age: expect.any(Number) } });
    expect(second.body.match.user.photo).toMatch(/\/uploads\/u_a\.webp$/);

    const matchId = second.body.match.id;
    expect(events).toEqual([{ matchId, userIds: ['u_a', 'u_b'] }]);

    const listA = await http().get('/matches').set(as(a)).expect(200);
    const listB = await http().get('/matches').set(as(b)).expect(200);
    expect(listA.body).toEqual([expect.objectContaining({ id: matchId, user: expect.objectContaining({ id: 'u_b' }), lastMessage: null, unread: 0 })]);
    expect(listB.body).toEqual([expect.objectContaining({ id: matchId, user: expect.objectContaining({ id: 'u_a' }) })]);
    expect(JSON.stringify(listA.body)).not.toContain('@lpnu.ua');
  });

  it('«Ні» у відповідь на «Так» — метчу немає', async () => {
    const a = await user('u_a');
    const b = await user('u_b');

    await swipe(a, 'u_b', true).expect(201);
    expect((await swipe(b, 'u_a', false).expect(201)).body).toEqual({ match: null });
    expect(await prisma.match.count()).toBe(0);
  });

  it('одночасні взаємні лайки дають рівно один метч', async () => {
    const pairs = 5;
    for (let i = 0; i < pairs; i++) {
      const a = await user(`p${i}_a`);
      const b = await user(`p${i}_b`);
      const [ra, rb] = await Promise.all([swipe(a, `p${i}_b`), swipe(b, `p${i}_a`)]);
      expect([ra.status, rb.status]).toEqual([201, 201]);
      expect([ra.body.match, rb.body.match].filter(Boolean)).toHaveLength(1);
    }
    expect(await prisma.match.count()).toBe(pairs);
    expect(events).toHaveLength(pairs);
  });

  it('повторний свайп — 409, себе — 400, недоступну людину — 404, без анкети — 403', async () => {
    const a = await user('u_a');
    await user('u_b');
    await user('u_hidden', { onboarded: false });
    await user('u_unverified', { verified: false });
    const newbie = await user('u_newbie', { onboarded: false });

    await swipe(a, 'u_b').expect(201);
    expect((await swipe(a, 'u_b', false).expect(409)).body.error.code).toBe('ALREADY_SWIPED');
    expect((await swipe(a, 'u_a').expect(400)).body.error.code).toBe('CANNOT_SWIPE_SELF');
    expect((await swipe(a, 'nobody').expect(404)).body.error.code).toBe('USER_NOT_FOUND');
    await swipe(a, 'u_hidden').expect(404);
    await swipe(a, 'u_unverified').expect(404);
    expect((await swipe(newbie, 'u_b').expect(403)).body.error.code).toBe('PROFILE_INCOMPLETE');
    expect((await http().post('/swipes').set(as(a)).send({ targetId: 'u_b' }).expect(400)).body.error.field).toBe('liked');
    await http().post('/swipes').send({ targetId: 'u_b', liked: true }).expect(401);
  });

  it('список метчів — лише мої, спершу новіші', async () => {
    const me = await user('u_m');
    const others = ['u_x', 'u_y', 'u_z'];
    for (const id of others) {
      const t = await user(id);
      await swipe(t, 'u_m').expect(201);
      await swipe(me, id).expect(201);
    }
    const stranger = await user('u_s');
    await swipe(stranger, 'u_x').expect(201);

    const list = await http().get('/matches').set(as(me)).expect(200);
    expect(list.body.map((m: { user: { id: string } }) => m.user.id)).toEqual(['u_z', 'u_y', 'u_x']);
  });

  it('видалити можна лише свій метч; після видалення його не бачить ніхто', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    const c = await user('u_c');
    await swipe(a, 'u_b').expect(201);
    const matchId = (await swipe(b, 'u_a').expect(201)).body.match.id;

    expect((await http().delete(`/matches/${matchId}`).set(as(c)).expect(403)).body.error.code).toBe('NOT_YOUR_MATCH');
    expect((await http().delete('/matches/nope').set(as(a)).expect(404)).body.error.code).toBe('MATCH_NOT_FOUND');

    await http().delete(`/matches/${matchId}`).set(as(a)).expect(204);
    expect((await http().get('/matches').set(as(a)).expect(200)).body).toEqual([]);
    expect((await http().get('/matches').set(as(b)).expect(200)).body).toEqual([]);
    await swipe(a, 'u_b').expect(409);
  });
});
