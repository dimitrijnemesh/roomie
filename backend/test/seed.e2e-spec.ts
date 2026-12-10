import { INestApplication } from '@nestjs/common';
import { existsSync } from 'fs';
import { join } from 'path';
import { PrismaService } from '../src/prisma/prisma.service';
import { UPLOAD_DIR } from '../src/profile/photos.storage';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../src/seed/demo-data';
import { seedDemo } from '../src/seed/seed-demo';
import { createApp } from './helpers';

describe('npm run seed — дані для демо (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];

  beforeEach(async () => {
    ({ app, prisma, http } = await createApp());
  });

  afterEach(async () => {
    await app.close();
  });

  async function loginDemo() {
    const res = await http().post('/auth/login').send({ email: DEMO_EMAIL, password: DEMO_PASSWORD }).expect(200);
    return { Authorization: `Bearer ${res.body.accessToken}` };
  }

  it('після seed є кого свайпати, з ким уже метч і хто відповість «Це метч!»', async () => {
    const summary = await seedDemo(prisma);
    expect(summary.users).toBeGreaterThanOrEqual(10);
    expect(summary.users).toBeLessThanOrEqual(16);

    const as = await loginDemo();

    const feed = await http().get('/feed?limit=50').set(as).expect(200);
    expect(feed.body.items.length).toBeGreaterThanOrEqual(8);
    expect(feed.body.items[0].boosted).toBe(true);
    for (const item of feed.body.items) expect(item.photos.length).toBeGreaterThan(0);

    const matches = await http().get('/matches').set(as).expect(200);
    expect(matches.body.length).toBeGreaterThanOrEqual(2);
    // Taras wrote last and the demo account hasn't read it: the chat is on top with an unread counter.
    expect(matches.body[0]).toMatchObject({ user: { name: 'Тарас' }, unread: 2, lastMessage: { mine: false } });
    expect(matches.body[1].lastMessage).toMatchObject({ mine: true });

    const chat = await http().get(`/matches/${matches.body[0].id}/messages`).set(as).expect(200);
    expect(chat.body.items.length).toBeGreaterThanOrEqual(3);

    const maksym = await prisma.user.findUniqueOrThrow({ where: { email: 'demo.maksym@lpnu.ua' } });
    const like = await http().post('/swipes').set(as).send({ targetId: maksym.id, liked: true }).expect(201);
    expect(like.body.match.user.name).toBe('Максим');

    const photo = await prisma.photo.findFirstOrThrow({ where: { userId: maksym.id } });
    expect(existsSync(join(UPLOAD_DIR, photo.file))).toBe(true);
  });

  it('повторний запуск нічого не дублює, старі фото видаляє, справжніх користувачів не чіпає', async () => {
    await prisma.user.create({ data: { email: 'real.student.pp.2026@lpnu.ua', passwordHash: 'x', name: 'Справжній', verified: true } });

    await seedDemo(prisma);
    const firstPhotos = await prisma.photo.findMany({ select: { file: true } });
    const counts = async () => ({
      users: await prisma.user.count(),
      photos: await prisma.photo.count(),
      swipes: await prisma.swipe.count(),
      matches: await prisma.match.count(),
      messages: await prisma.message.count(),
      boosts: await prisma.boost.count(),
    });
    const before = await counts();

    await seedDemo(prisma);

    expect(await counts()).toEqual(before);
    expect(await prisma.user.count({ where: { email: 'real.student.pp.2026@lpnu.ua' } })).toBe(1);
    expect(firstPhotos.every((p) => !existsSync(join(UPLOAD_DIR, p.file)))).toBe(true);
  });

  it('у всіх демо-анкет факультет і спеціальність — зі списку вишу, анкета заповнена', async () => {
    await seedDemo(prisma);
    const as = await loginDemo();

    const me = await http().get('/profile/me').set(as).expect(200);
    expect(me.body).toMatchObject({ onboarded: true, university: 'lpnu', degree: 'bachelor' });
    expect(me.body.photos).toHaveLength(1);

    const incomplete = await prisma.user.count({ where: { email: { startsWith: 'demo' }, onboarded: false } });
    expect(incomplete).toBe(0);
  });
});
