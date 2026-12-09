import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, FakeMail, PASSWORD, signUp } from './helpers';

/** "YYYY-MM-DD" of the date `years` years and `days` days before today (UTC, like the age rule). */
function birthDate(years: number, days = 0): string {
  const t = new Date();
  return new Date(Date.UTC(t.getUTCFullYear() - years, t.getUTCMonth(), t.getUTCDate() - days)).toISOString().slice(0, 10);
}

describe('Крайові випадки (e2e)', () => {
  let app: INestApplication;
  let mail: FakeMail;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    ({ app, mail, prisma, http } = await createApp());
  });

  afterEach(async () => {
    await app.close();
  });

  it('вік рівно 16 і рівно 60 проходить, на день менше 16 чи 61 — ні; 29 лютого лише у високосний рік', async () => {
    const token = await signUp(app, mail, 'age.pp.2026@lpnu.ua');
    const save = (date: string) => http().put('/profile/me').set(as(token)).send({ birthDate: date });

    await save(birthDate(16)).expect(200);
    await save(birthDate(61, -1)).expect(200); // 60, the 61st birthday is tomorrow
    for (const tooYoungOrOld of [birthDate(16, -1), birthDate(61)]) {
      const res = await save(tooYoungOrOld).expect(400);
      expect(res.body.error).toEqual({ code: 'VALIDATION_ERROR', message: 'Roomie — для студентів від 16 до 60 років', field: 'birthDate' });
    }

    await save('2008-02-29').expect(200);
    const res = await save('2007-02-29').expect(400);
    expect(res.body.error).toMatchObject({ field: 'birthDate', message: 'Такої дати не існує — перевір день і місяць' });
  });

  it('видалення акаунта, в якого є метч і переписка: у співрозмовника метч і повідомлення зникають', async () => {
    const tokenA = await signUp(app, mail, 'del.a.pp.2026@lpnu.ua');
    const tokenB = await signUp(app, mail, 'del.b.pp.2026@lpnu.ua');
    const [a, b] = await Promise.all(
      ['del.a.pp.2026@lpnu.ua', 'del.b.pp.2026@lpnu.ua'].map((email) => prisma.user.findUniqueOrThrow({ where: { email } })),
    );
    const match = await prisma.match.create({ data: { userAId: a.id < b.id ? a.id : b.id, userBId: a.id < b.id ? b.id : a.id } });
    await http().post(`/matches/${match.id}/messages`).set(as(tokenA)).send({ text: 'Привіт!' }).expect(201);
    await http().post(`/matches/${match.id}/messages`).set(as(tokenB)).send({ text: 'Привіт, як справи?' }).expect(201);

    await http().delete('/auth/me').set(as(tokenA)).send({ password: PASSWORD }).expect(200);

    expect((await http().get('/matches').set(as(tokenB)).expect(200)).body).toEqual([]);
    expect(await prisma.message.count()).toBe(0);
    const res = await http().get(`/matches/${match.id}/messages`).set(as(tokenB)).expect(404);
    expect(res.body.error.code).toBe('MATCH_NOT_FOUND');
    await http().get('/auth/me').set(as(tokenA)).expect(401);
  });
});
