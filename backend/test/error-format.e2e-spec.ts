import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, FakeMail, PASSWORD } from './helpers';

/** Every error the API sends has exactly this shape, a code in CAPS and a Ukrainian message. */
function expectApiError(body: unknown, code?: string) {
  expect(Object.keys(body as object)).toEqual(['error']);
  const { error } = body as { error: Record<string, unknown> };
  expect(Object.keys(error).every((k) => ['code', 'message', 'field'].includes(k))).toBe(true);
  expect(error.code).toMatch(/^[A-Z_]+$/);
  expect(error.message).toMatch(/[а-щьюяіїєґА-ЩЬЮЯІЇЄҐ]/);
  if (code) expect(error.code).toBe(code);
}

describe('Однаковий формат помилок і крайові випадки (e2e)', () => {
  let app: INestApplication;
  let mail: FakeMail;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];

  const habits = { sleep: 'early', clean: 4, smoking: false, guests: 'rarely' };
  const looking = { roommateGender: 'any', housing: 'any', budget: [2000, 5000] };

  async function user(id: string) {
    await prisma.user.create({ data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified: true, onboarded: true } });
    await prisma.profile.create({
      data: { userId: id, university: 'lpnu', gender: 'male', birthDate: new Date('2007-05-14'), course: 1, habits, looking },
    });
    return app.get(JwtService, { strict: false }).sign({ sub: id, ver: 0 });
  }
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    ({ app, mail, prisma, http } = await createApp());
  });

  afterEach(async () => {
    await app.close();
  });

  it('усі модулі відповідають помилкою однієї форми', async () => {
    const a = await user('u_a');
    await user('u_b');
    await http().post('/swipes').set(as(a)).send({ targetId: 'u_b', liked: true }).expect(201);

    const cases: [number, string | undefined, () => Promise<{ status: number; body: unknown }>][] = [
      [404, 'NOT_FOUND', () => http().get('/no-such-route')],
      [400, 'BAD_REQUEST', () => http().post('/auth/login').set('Content-Type', 'application/json').send('{"email":')],
      [413, 'PAYLOAD_TOO_LARGE', () => http().post('/auth/register').send({ name: 'x'.repeat(200_000) })],
      [400, 'EMAIL_NOT_STUDENT', () => http().post('/auth/register').send({ email: 'a@gmail.com', password: PASSWORD, name: 'Іван' })],
      [401, 'INVALID_CREDENTIALS', () => http().post('/auth/login').send({ email: 'nobody@lpnu.ua', password: PASSWORD })],
      [401, 'UNAUTHORIZED', () => http().get('/feed')],
      [401, 'TOKEN_INVALID', () => http().get('/feed').set(as('not.a.token'))],
      [400, 'VALIDATION_ERROR', () => http().get('/feed?limit=abc').set(as(a))],
      [400, 'CANNOT_SWIPE_SELF', () => http().post('/swipes').set(as(a)).send({ targetId: 'u_a', liked: true })],
      [409, 'ALREADY_SWIPED', () => http().post('/swipes').set(as(a)).send({ targetId: 'u_b', liked: false })],
      [404, 'MATCH_NOT_FOUND', () => http().delete('/matches/nope').set(as(a))],
      [400, 'VALIDATION_ERROR', () => http().post('/boost').set(as(a)).send({ plan: 'year' })],
    ];

    for (const [status, code, call] of cases) {
      const res = await call();
      expect({ code, status: res.status }).toEqual({ code, status });
      expectApiError(res.body, code);
    }
  });

  it('ліміт запитів — теж у тій самій формі', async () => {
    const attempt = () => http().post('/auth/login').send({ email: 'nobody@lpnu.ua', password: PASSWORD });
    for (let i = 0; i < 10; i++) await attempt();
    const res = await attempt().expect(429);
    expectApiError(res.body, 'TOO_MANY_REQUESTS');
  });

  it('пошта не надіслала лист — 503, і можна одразу спробувати ще раз', async () => {
    const send = mail.sendVerificationCode.bind(mail);
    mail.sendVerificationCode = async () => {
      throw new Error('SMTP is down');
    };
    const body = { email: 'ivan.pp.2026@lpnu.ua', password: PASSWORD, name: 'Іван' };

    const failed = await http().post('/auth/register').send(body).expect(503);
    expectApiError(failed.body, 'MAIL_SEND_FAILED');
    expect(await prisma.emailCode.count()).toBe(0);

    mail.sendVerificationCode = send;
    await http().post('/auth/register').send(body).expect(201);
    expect(mail.last(body.email, 'verify')).toBeDefined();
  });

  it('подвійний клік на свайп: один збережено, другий — 409', async () => {
    const a = await user('u_a');
    await user('u_b');

    const statuses = (await Promise.all([1, 2].map(() => http().post('/swipes').set(as(a)).send({ targetId: 'u_b', liked: true }))))
      .map((r) => r.status)
      .sort();

    expect(statuses).toEqual([201, 409]);
    expect(await prisma.swipe.count()).toBe(1);
  });

  it('два одночасні видалення одного метчу: 204 і 404, а не 500', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    await http().post('/swipes').set(as(a)).send({ targetId: 'u_b', liked: true }).expect(201);
    const matchId = (await http().post('/swipes').set(as(b)).send({ targetId: 'u_a', liked: true }).expect(201)).body.match.id;

    const results = await Promise.all([a, b].map((t) => http().delete(`/matches/${matchId}`).set(as(t))));

    expect(results.map((r) => r.status).sort()).toEqual([204, 404]);
    expectApiError(results.find((r) => r.status === 404)!.body);
  });
});
