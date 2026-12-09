import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import * as bcrypt from 'bcrypt';
import sharp from 'sharp';
import { facultiesOf } from '../src/config/academics';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, PASSWORD } from './helpers';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Operation = {
  security?: unknown[];
  responses: Record<string, { content?: Record<string, { examples?: Record<string, { value: unknown }> }> }>;
};
type Res = { status: number; body: unknown };

describe('Приклади Swagger для auth, profile, chat, moderation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];
  let doc: OpenAPIObject;

  const operations = () =>
    Object.entries(doc.paths).flatMap(([path, item]) =>
      (['get', 'post', 'put', 'patch', 'delete'] as Method[])
        .filter((m) => (item as Record<string, unknown>)[m])
        .map((m) => ({ path, method: m, op: (item as Record<Method, Operation>)[m] })),
    );
  const example = (path: string, method: Method, status: number, key: string) =>
    (doc.paths[path] as Record<Method, Operation>)[method].responses[String(status)]?.content?.['application/json']?.examples?.[key]
      ?.value;
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    ({ app, prisma, http } = await createApp());
    doc = SwaggerModule.createDocument(app, new DocumentBuilder().addBearerAuth().build());
  });

  afterEach(async () => {
    await app.close();
  });

  it('у кожного ендпоінта кожна помилка має приклад, а захищені — приклад 401', () => {
    const missing: string[] = [];
    for (const { path, method, op } of operations()) {
      for (const [status, response] of Object.entries(op.responses)) {
        if (Number(status) >= 400 && !Object.keys(response.content?.['application/json']?.examples ?? {}).length) {
          missing.push(`${method} ${path} ${status}`);
        }
      }
      if (op.security?.length && !op.responses['401']) missing.push(`${method} ${path} 401`);
    }
    expect(missing).toEqual([]);
  });

  it('приклади помилок дослівно збігаються з тим, що повертає API', async () => {
    // Users are created in the database: the API allows only 5 sign-ups a minute, and the cases below need those.
    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    const account = async (email: string, verified: boolean) => {
      const user = await prisma.user.create({ data: { email, passwordHash, name: 'Іван', verified } });
      return { id: user.id, token: app.get(JwtService, { strict: false }).sign({ sub: user.id, ver: 0 }) };
    };
    const { id: meId, token: me } = await account('me.pp.2026@lpnu.ua', true);
    const { id: otherId, token: other } = await account('other.pp.2026@lpnu.ua', true);
    await account('pending.pp.2026@lpnu.ua', false);
    await account('expired.pp.2026@lpnu.ua', false);
    const code = { codeHash: await bcrypt.hash('999999', 10), attempts: 0, createdAt: new Date() };
    await prisma.emailCode.create({ data: { email: 'pending.pp.2026@lpnu.ua', ...code, expiresAt: new Date(Date.now() + 600_000) } });
    await prisma.emailCode.create({ data: { email: 'expired.pp.2026@lpnu.ua', ...code, expiresAt: new Date(Date.now() - 1000) } });

    // A chat between two other people, and one of mine.
    const stranger = async (id: string) =>
      prisma.user.create({ data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified: true, onboarded: true } });
    await stranger('x_a');
    await stranger('x_b');
    const theirs = (await prisma.match.create({ data: { userAId: 'x_a', userBId: 'x_b' } })).id;
    const [userAId, userBId] = meId < otherId ? [meId, otherId] : [otherId, meId];
    const mine = (await prisma.match.create({ data: { userAId, userBId } })).id;

    const faculty = facultiesOf('lpnu')[0].name;
    const realPhoto = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#3CCB98' } }).jpeg().toBuffer();

    const cases: [string, Method, number, string, () => Promise<Res>][] = [
      ['/auth/register', 'post', 400, 'EMAIL_NOT_STUDENT (email)', () => http().post('/auth/register').send({ email: 'a@gmail.com', password: PASSWORD, name: 'Іван' })],
      ['/auth/register', 'post', 400, 'WEAK_PASSWORD (password)', () => http().post('/auth/register').send({ email: 'w.pp.2026@lpnu.ua', password: 'short', name: 'Іван' })],
      ['/auth/register', 'post', 400, 'INVALID_NAME (name)', () => http().post('/auth/register').send({ email: 'n.pp.2026@lpnu.ua', password: PASSWORD, name: 'X' })],
      ['/auth/register', 'post', 409, 'EMAIL_TAKEN', () => http().post('/auth/register').send({ email: 'me.pp.2026@lpnu.ua', password: PASSWORD, name: 'Іван' })],
      ['/auth/register', 'post', 429, 'RESEND_TOO_SOON', () => http().post('/auth/register').send({ email: 'pending.pp.2026@lpnu.ua', password: PASSWORD, name: 'Новий' })],
      ['/auth/verify-email', 'post', 400, 'CODE_INVALID (не 6 цифр)', () => http().post('/auth/verify-email').send({ email: 'pending.pp.2026@lpnu.ua', code: 'abc' })],
      ['/auth/verify-email', 'post', 400, 'CODE_INVALID (неправильний)', () => http().post('/auth/verify-email').send({ email: 'pending.pp.2026@lpnu.ua', code: '123456' })],
      ['/auth/verify-email', 'post', 400, 'CODE_EXPIRED (code)', () => http().post('/auth/verify-email').send({ email: 'expired.pp.2026@lpnu.ua', code: '123456' })],
      ['/auth/resend-code', 'post', 400, 'ALREADY_VERIFIED', () => http().post('/auth/resend-code').send({ email: 'me.pp.2026@lpnu.ua' })],
      ['/auth/resend-code', 'post', 404, 'USER_NOT_FOUND', () => http().post('/auth/resend-code').send({ email: 'nobody.pp.2026@lpnu.ua' })],
      ['/auth/login', 'post', 401, 'INVALID_CREDENTIALS', () => http().post('/auth/login').send({ email: 'me.pp.2026@lpnu.ua', password: 'wrong-pass1!' })],
      ['/auth/login', 'post', 403, 'EMAIL_NOT_VERIFIED', () => http().post('/auth/login').send({ email: 'pending.pp.2026@lpnu.ua', password: PASSWORD })],
      ['/auth/change-password', 'post', 400, 'WRONG_PASSWORD (currentPassword)', () => http().post('/auth/change-password').set(as(me)).send({ currentPassword: 'nope1234!', newPassword: 'roomie2027?' })],
      ['/auth/change-password', 'post', 400, 'WEAK_PASSWORD (newPassword)', () => http().post('/auth/change-password').set(as(me)).send({ currentPassword: PASSWORD, newPassword: 'short' })],
      ['/auth/change-password', 'post', 400, 'SAME_PASSWORD (newPassword)', () => http().post('/auth/change-password').set(as(me)).send({ currentPassword: PASSWORD, newPassword: PASSWORD })],
      ['/auth/me', 'patch', 400, 'INVALID_NAME (name)', () => http().patch('/auth/me').set(as(me)).send({ name: 'X' })],
      ['/auth/me', 'delete', 400, 'WRONG_PASSWORD (password)', () => http().delete('/auth/me').set(as(me)).send({ password: 'nope1234!' })],
      ['/auth/me', 'get', 401, 'UNAUTHORIZED', () => http().get('/auth/me')],

      ['/profile/me', 'put', 400, 'VALIDATION_ERROR (gender)', () => http().put('/profile/me').set(as(me)).send({ gender: 'robot' })],
      ['/profile/me', 'put', 400, 'VALIDATION_ERROR (birthDate: немає такої дати)', () => http().put('/profile/me').set(as(me)).send({ birthDate: '2007-02-30' })],
      ['/profile/me', 'put', 400, 'VALIDATION_ERROR (birthDate: вік)', () => http().put('/profile/me').set(as(me)).send({ birthDate: '1950-01-01' })],
      ['/profile/me', 'put', 400, 'VALIDATION_ERROR (faculty)', () => http().put('/profile/me').set(as(me)).send({ faculty: 'Факультет чарівництва' })],
      ['/profile/me', 'put', 400, 'VALIDATION_ERROR (specialty)', () => http().put('/profile/me').set(as(me)).send({ faculty, specialty: 'Чарівництво' })],
      ['/profile/me', 'put', 400, 'VALIDATION_ERROR (course)', () => http().put('/profile/me').set(as(me)).send({ degree: 'bachelor', course: 5 })],
      ['/profile/me', 'put', 400, 'VALIDATION_ERROR (looking)', () => http().put('/profile/me').set(as(me)).send({ looking: { budget: [5000, 1000] } })],
      ['/profile/me', 'get', 401, 'TOKEN_INVALID', () => http().get('/profile/me').set(as('not.a.token'))],
      ['/profile/me/photos', 'post', 400, 'PHOTO_REQUIRED (photo)', () => http().post('/profile/me/photos').set(as(me))],
      ['/profile/me/photos', 'post', 400, 'PHOTO_INVALID (photo)', () => http().post('/profile/me/photos').set(as(me)).attach('photo', Buffer.from('not an image'), 'x.jpg')],
      ['/profile/me/photos', 'post', 413, 'PAYLOAD_TOO_LARGE', () => http().post('/profile/me/photos').set(as(me)).attach('photo', Buffer.alloc(5 * 1024 * 1024 + 1), 'big.jpg')],
      ['/profile/me/photos/{id}', 'delete', 404, 'PHOTO_NOT_FOUND', () => http().delete('/profile/me/photos/nope').set(as(me))],
      ['/profile/me/photos/order', 'put', 400, 'INVALID_ORDER (ids)', () => http().put('/profile/me/photos/order').set(as(me)).send({ ids: ['nope'] })],
      ['/users/{id}', 'get', 404, 'USER_NOT_FOUND', () => http().get('/users/nope').set(as(me))],

      ['/matches/{id}/messages', 'get', 400, 'VALIDATION_ERROR (before)', () => http().get(`/matches/${mine}/messages?before=nope`).set(as(me))],
      ['/matches/{id}/messages', 'get', 403, 'NOT_YOUR_MATCH', () => http().get(`/matches/${theirs}/messages`).set(as(me))],
      ['/matches/{id}/messages', 'get', 404, 'MATCH_NOT_FOUND', () => http().get('/matches/nope/messages').set(as(me))],
      ['/matches/{id}/messages', 'post', 400, 'MESSAGE_EMPTY (text)', () => http().post(`/matches/${mine}/messages`).set(as(me)).send({ text: '   ' })],
      ['/matches/{id}/messages', 'post', 400, 'MESSAGE_TOO_LONG (text)', () => http().post(`/matches/${mine}/messages`).set(as(me)).send({ text: 'я'.repeat(2001) })],
      ['/matches/{id}/messages', 'post', 403, 'NOT_YOUR_MATCH', () => http().post(`/matches/${theirs}/messages`).set(as(me)).send({ text: 'Привіт' })],
      ['/matches/{id}/read', 'post', 404, 'MATCH_NOT_FOUND', () => http().post('/matches/nope/read').set(as(me))],

      ['/reports', 'post', 400, 'CANNOT_REPORT_SELF (userId)', () => http().post('/reports').set(as(me)).send({ userId: meId, reason: 'spam' })],
      ['/reports', 'post', 400, 'VALIDATION_ERROR (reason)', () => http().post('/reports').set(as(me)).send({ userId: otherId, reason: 'boring' })],
      ['/reports', 'post', 404, 'USER_NOT_FOUND (userId)', () => http().post('/reports').set(as(me)).send({ userId: 'nobody', reason: 'spam' })],
      ['/blocks', 'post', 400, 'CANNOT_BLOCK_SELF (userId)', () => http().post('/blocks').set(as(me)).send({ userId: meId })],
      ['/blocks', 'post', 404, 'USER_NOT_FOUND (userId)', () => http().post('/blocks').set(as(other)).send({ userId: 'nobody' })],
    ];

    for (const [path, method, status, key, call] of cases) {
      const res = await call();
      expect({ path, method, key, status: res.status }).toEqual({ path, method, key, status });
      expect({ path, method, key, body: res.body }).toEqual({ path, method, key, body: example(path, method, status, key) });
    }

    // The 4-photo limit is checked before the image is decoded, so any real image hits it.
    for (let i = 0; i < 4; i++) await prisma.photo.create({ data: { userId: meId, file: `p${i}.webp`, position: i } });
    const tooMany = await http().post('/profile/me/photos').set(as(me)).attach('photo', realPhoto, 'ok.jpg').expect(400);
    expect(tooMany.body).toEqual(example('/profile/me/photos', 'post', 400, 'TOO_MANY_PHOTOS (photo)'));

    await prisma.emailCode.updateMany({ where: { email: 'pending.pp.2026@lpnu.ua' }, data: { attempts: 5 } });
    const attempts = await http().post('/auth/verify-email').send({ email: 'pending.pp.2026@lpnu.ua', code: '123456' }).expect(429);
    expect(attempts.body).toEqual(example('/auth/verify-email', 'post', 429, 'TOO_MANY_ATTEMPTS (code)'));
  });
});
