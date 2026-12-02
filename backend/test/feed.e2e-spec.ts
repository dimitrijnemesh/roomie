import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp, FakeMail, signUp } from './helpers';

const ME = 'me.pp.2026@lpnu.ua';
const habits = { sleep: 'early', clean: 4, smoking: false, guests: 'rarely' };
const looking = { roommateGender: 'male', housing: 'dorm', budget: [2000, 4000] };

describe('Стрічка GET /feed (e2e)', () => {
  let app: INestApplication;
  let mail: FakeMail;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];
  let token: string;
  let myId: string;

  const feed = (query = '') => http().get(`/feed${query}`).set({ Authorization: `Bearer ${token}` });

  /** A verified, onboarded candidate; anything in `p` overrides the defaults. */
  async function candidate(id: string, p: Record<string, unknown> = {}, user: Record<string, unknown> = {}) {
    await prisma.user.create({
      data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified: true, onboarded: true, ...user },
    });
    await prisma.profile.create({
      data: {
        userId: id,
        university: 'lpnu',
        gender: 'male',
        birthDate: new Date('2007-05-14'),
        course: 1,
        habits,
        looking: { roommateGender: 'any', housing: 'dorm', budget: [3000, 5000] },
        ...p,
      },
    });
  }

  beforeEach(async () => {
    ({ app, mail, prisma, http } = await createApp());
    token = await signUp(app, mail, ME);
    myId = (await prisma.user.findUniqueOrThrow({ where: { email: ME } })).id;
  });

  afterEach(async () => {
    await app.close();
  });

  async function finishMyProfile() {
    await prisma.profile.create({
      data: { userId: myId, university: 'lpnu', gender: 'male', birthDate: new Date('2007-01-01'), course: 1, habits, looking },
    });
    await prisma.user.update({ where: { id: myId }, data: { onboarded: true } });
  }

  it('без заповненої анкети стрічки немає — 403 PROFILE_INCOMPLETE', async () => {
    const res = await feed().expect(403);
    expect(res.body.error.code).toBe('PROFILE_INCOMPLETE');
  });

  it('показує лише тих, хто підходить, і за правильним порядком', async () => {
    await finishMyProfile();
    await candidate('u_full', {}); // 4/4 збіги
    await candidate('u_three', { habits: { ...habits, guests: 'often' } }); // 3/4
    await candidate('u_boost', { habits: { ...habits, guests: 'often', smoking: true } }); // 2/4, але з Бустом
    await prisma.boost.create({ data: { userId: 'u_boost', plan: 'week', until: new Date(Date.now() + 86_400_000) } });
    await candidate('u_old_boost', { habits: { ...habits, guests: 'often', smoking: true, sleep: 'late' } }); // 1/4, Буст минув
    await prisma.boost.create({ data: { userId: 'u_old_boost', plan: 'week', until: new Date(Date.now() - 1000) } });

    // Не мають потрапити:
    await candidate('x_female', { gender: 'female' }); // я шукаю хлопця
    await candidate('x_wants_girl', { looking: { roommateGender: 'female', housing: 'dorm', budget: [3000, 5000] } });
    await candidate('x_flat', { looking: { roommateGender: 'any', housing: 'flat', budget: [3000, 5000] } });
    await candidate('x_rich', { looking: { roommateGender: 'any', housing: 'dorm', budget: [4001, 9000] } });
    await candidate('x_unverified', {}, { verified: false });
    await candidate('x_not_onboarded', {}, { onboarded: false });
    await candidate('x_no_habits', { habits: { sleep: 'early' } });
    await candidate('x_swiped', {});
    await prisma.swipe.create({ data: { fromId: myId, toId: 'x_swiped', liked: false } });

    const res = await feed().expect(200);

    expect(res.body.items.map((i: { id: string; compatibility: number; boosted: boolean }) => [i.id, i.compatibility, i.boosted])).toEqual([
      ['u_boost', 50, true],
      ['u_full', 100, false],
      ['u_three', 75, false],
      ['u_old_boost', 25, false],
    ]);
    expect(res.body.items[1].matchedHabits).toEqual(['sleep', 'clean', 'smoking', 'guests']);
    expect(res.body.message).toBeUndefined();
  });

  it('бюджет рівно на межі проходить; публічна анкета без пошти й дати народження', async () => {
    await finishMyProfile();
    await candidate('u_edge', { looking: { roommateGender: 'any', housing: 'any', budget: [4000, 6000] } });

    const res = await feed().expect(200);

    expect(res.body.items).toHaveLength(1);
    const item = res.body.items[0];
    expect(item).toMatchObject({ id: 'u_edge', name: 'u_edge', age: expect.any(Number), photos: [] });
    expect(item).not.toHaveProperty('email');
    expect(item).not.toHaveProperty('birthDate');
    expect(JSON.stringify(res.body)).not.toContain('@lpnu.ua');
  });

  it('фільтри з запиту: виш, курс, житло, бюджет, стать', async () => {
    await finishMyProfile();
    await candidate('u_lnu', { university: 'lnu' });
    await candidate('u_course2', { course: 2 });
    await candidate('u_flat_rich', { looking: { roommateGender: 'any', housing: 'flat', budget: [6000, 8000] } });
    await candidate('u_girl', { gender: 'female' });

    const ids = async (q: string) => (await feed(q).expect(200)).body.items.map((i: { id: string }) => i.id).sort();

    expect(await ids('?university=lnu')).toEqual(['u_lnu']);
    expect(await ids('?course=2')).toEqual(['u_course2']);
    expect(await ids('?housing=flat&budgetFrom=6000&budgetTo=7000')).toEqual(['u_flat_rich']);
    expect(await ids('?roommateGender=female')).toEqual(['u_girl']);
    expect(await ids('?limit=1')).toHaveLength(1);
  });

  it('нікого немає — порожній список і повідомлення; неправильні фільтри — 400', async () => {
    await finishMyProfile();

    const res = await feed().expect(200);
    expect(res.body).toEqual({ items: [], message: expect.stringContaining('нікого не знайшли') });

    expect((await feed('?limit=0').expect(400)).body.error.code).toBe('VALIDATION_ERROR');
    expect((await feed('?budgetFrom=5000&budgetTo=1000').expect(400)).body.error.field).toBe('budgetFrom');
    expect((await feed('?university=harvard').expect(400)).body.error.field).toBe('university');
  });
});
