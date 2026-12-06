import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
const habits = { sleep: 'early', clean: 4, smoking: false, guests: 'rarely' };
const looking = { roommateGender: 'any', housing: 'any', budget: [2000, 5000] };

describe('Буст GET / POST /boost (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];

  /** A verified user with a full profile (or without one); returns their token. */
  async function user(id: string, p: { habits?: object; onboarded?: boolean } = {}) {
    const onboarded = p.onboarded ?? true;
    await prisma.user.create({ data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified: true, onboarded } });
    await prisma.profile.create({
      data: {
        userId: id,
        university: 'lpnu',
        gender: 'male',
        birthDate: new Date('2007-05-14'),
        course: 1,
        habits: p.habits ?? habits,
        looking,
      },
    });
    return app.get(JwtService, { strict: false }).sign({ sub: id, ver: 0 });
  }

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const buy = (token: string, plan = 'week') => http().post('/boost').set(as(token)).send({ plan });
  const daysFromNow = (iso: string) => (new Date(iso).getTime() - Date.now()) / DAY;

  beforeEach(async () => {
    ({ app, prisma, http } = await createApp());
  });

  afterEach(async () => {
    await app.close();
  });

  it('після увімкнення Бусту анкета з’являється першою в стрічці інших', async () => {
    const viewer = await user('u_viewer');
    await user('u_best'); // 4/4 збіги — 100 %
    const boosted = await user('u_low', { habits: { ...habits, guests: 'often', smoking: true } }); // 50 %

    const before = await http().get('/feed').set(as(viewer)).expect(200);
    expect(before.body.items.map((i: { id: string }) => i.id)).toEqual(['u_best', 'u_low']);

    await buy(boosted).expect(200);

    const after = await http().get('/feed').set(as(viewer)).expect(200);
    expect(after.body.items.map((i: { id: string; boosted: boolean }) => [i.id, i.boosted])).toEqual([
      ['u_low', true],
      ['u_best', false],
    ]);
  });

  it('GET /boost до покупки, покупка на 7 днів і продовження ще на 7', async () => {
    const me = await user('u_me');

    expect((await http().get('/boost').set(as(me)).expect(200)).body).toEqual({ active: false, until: null, price: null });

    const first = await buy(me).expect(200);
    expect(first.body.active).toBe(true);
    expect(daysFromNow(first.body.until)).toBeCloseTo(7, 1);

    const second = await buy(me).expect(200);
    expect(daysFromNow(second.body.until)).toBeCloseTo(14, 1);

    const status = await http().get('/boost').set(as(me)).expect(200);
    expect(status.body).toEqual({ active: true, until: second.body.until, price: null });
  });

  it('прострочений Буст неактивний, нова покупка рахується від зараз', async () => {
    const me = await user('u_me');
    await prisma.boost.create({ data: { userId: 'u_me', plan: 'week', until: new Date(Date.now() - 3 * DAY) } });

    expect((await http().get('/boost').set(as(me)).expect(200)).body.active).toBe(false);
    expect(daysFromNow((await buy(me).expect(200)).body.until)).toBeCloseTo(7, 1);
  });

  it('одночасні покупки не губляться: 5 кліків — 5 тижнів', async () => {
    const me = await user('u_me');
    const results = await Promise.all(Array.from({ length: 5 }, () => buy(me)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);

    const status = await http().get('/boost').set(as(me)).expect(200);
    expect(daysFromNow(status.body.until)).toBeCloseTo(35, 1);
  });

  it('помилки: невідомий план — 400, без анкети — 403, без токена — 401', async () => {
    const me = await user('u_me');
    const newbie = await user('u_newbie', { onboarded: false });

    expect((await buy(me, 'year').expect(400)).body.error.field).toBe('plan');
    expect((await buy(newbie).expect(403)).body.error.code).toBe('PROFILE_INCOMPLETE');
    await http().post('/boost').send({ plan: 'week' }).expect(401);
    await http().get('/boost').expect(401);
  });
});

describe('Ціна Бусту з конфігу (e2e)', () => {
  afterEach(() => {
    delete process.env.BOOST_PRICE_UAH;
  });

  it('BOOST_PRICE_UAH потрапляє в GET /boost', async () => {
    process.env.BOOST_PRICE_UAH = '99';
    const { app, prisma, http } = await createApp();
    await prisma.user.create({ data: { id: 'u_p', email: 'u_p@lpnu.ua', passwordHash: 'x', name: 'p', verified: true, onboarded: true } });
    const token = app.get(JwtService, { strict: false }).sign({ sub: 'u_p', ver: 0 });

    const res = await http().get('/boost').set({ Authorization: `Bearer ${token}` }).expect(200);
    expect(res.body.price).toBe(99);
    await app.close();
  });
});
