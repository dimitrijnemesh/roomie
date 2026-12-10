import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { MessageReadEvent, ChatEvents } from '../src/chat/chat-events';
import { MessageDto } from '../src/chat/dto/message.dto';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers';

describe('Чат: REST (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];
  let sent: MessageDto[];
  let read: MessageReadEvent[];

  /** A verified, onboarded user with a profile and a photo. Returns their token. */
  async function user(id: string) {
    await prisma.user.create({ data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified: true, onboarded: true } });
    await prisma.profile.create({ data: { userId: id, university: 'lpnu', birthDate: new Date('2007-05-14') } });
    await prisma.photo.create({ data: { userId: id, file: `${id}.webp`, position: 0 } });
    return app.get(JwtService, { strict: false }).sign({ sub: id, ver: 0 });
  }

  /** A match between two users; ids must already be in order (smaller first). */
  async function match(userAId: string, userBId: string, createdAt = new Date()) {
    return (await prisma.match.create({ data: { userAId, userBId, createdAt } })).id;
  }

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const send = (token: string, matchId: string, text: unknown) =>
    http().post(`/matches/${matchId}/messages`).set(as(token)).send({ text });
  const history = (token: string, matchId: string, before?: string) =>
    http()
      .get(`/matches/${matchId}/messages`)
      .query(before ? { before } : {})
      .set(as(token));

  beforeEach(async () => {
    ({ app, prisma, http } = await createApp());
    sent = [];
    read = [];
    const events = app.get(ChatEvents);
    events.on('message:new', (m: MessageDto) => sent.push(m));
    events.on('message:read', (e: MessageReadEvent) => read.push(e));
  });

  afterEach(async () => {
    await app.close();
  });

  it('двоє в метчі листуються: повідомлення зберігається, обидва бачать його в історії, є подія message:new', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    const matchId = await match('u_a', 'u_b');

    const res = await send(a, matchId, '  Привіт! Ти ще шукаєш сусіда?  ').expect(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      matchId,
      authorId: 'u_a',
      text: 'Привіт! Ти ще шукаєш сусіда?',
      createdAt: expect.any(String),
      readAt: null,
    });
    expect(sent).toEqual([expect.objectContaining({ id: res.body.id, matchId, authorId: 'u_a' })]);

    await send(b, matchId, 'Так, шукаю 🙂').expect(201);

    for (const token of [a, b]) {
      const page = await history(token, matchId).expect(200);
      expect(page.body.hasMore).toBe(false);
      expect(page.body.items.map((m: MessageDto) => m.text)).toEqual(['Привіт! Ти ще шукаєш сусіда?', 'Так, шукаю 🙂']);
    }
  });

  it('історія — по 30, нові знизу; before дає старіші, поки hasMore', async () => {
    const a = await user('u_a');
    await user('u_b');
    const matchId = await match('u_a', 'u_b');
    const start = Date.now() - 3600_000;
    await prisma.message.createMany({
      data: Array.from({ length: 65 }, (_, i) => ({
        matchId,
        authorId: i % 2 ? 'u_b' : 'u_a',
        text: `m${i}`,
        createdAt: new Date(start + i * 1000),
      })),
    });
    const texts = (body: { items: MessageDto[] }) => body.items.map((m) => m.text);

    const first = (await history(a, matchId).expect(200)).body;
    expect(texts(first)).toEqual(Array.from({ length: 30 }, (_, i) => `m${35 + i}`));
    expect(first.hasMore).toBe(true);

    const second = (await history(a, matchId, first.items[0].id).expect(200)).body;
    expect(texts(second)).toEqual(Array.from({ length: 30 }, (_, i) => `m${5 + i}`));
    expect(second.hasMore).toBe(true);

    const last = (await history(a, matchId, second.items[0].id).expect(200)).body;
    expect(texts(last)).toEqual(['m0', 'm1', 'm2', 'm3', 'm4']);
    expect(last.hasMore).toBe(false);
  });

  it('чужий метч — 403, неіснуючий — 404, порожній чи задовгий текст — 400', async () => {
    const a = await user('u_a');
    await user('u_b');
    const c = await user('u_c');
    const matchId = await match('u_a', 'u_b');
    const otherMatch = await match('u_a', 'u_c');
    const otherMessage = (await send(a, otherMatch, 'інший чат').expect(201)).body.id;

    expect((await history(c, matchId).expect(403)).body.error.code).toBe('NOT_YOUR_MATCH');
    expect((await send(c, matchId, 'Привіт').expect(403)).body.error.code).toBe('NOT_YOUR_MATCH');
    expect((await http().post(`/matches/${matchId}/read`).set(as(c)).expect(403)).body.error.code).toBe('NOT_YOUR_MATCH');
    expect((await history(a, 'no-such-match').expect(404)).body.error.code).toBe('MATCH_NOT_FOUND');
    expect((await send(a, 'no-such-match', 'Привіт').expect(404)).body.error.code).toBe('MATCH_NOT_FOUND');

    expect((await send(a, matchId, '   ').expect(400)).body.error).toMatchObject({ code: 'MESSAGE_EMPTY', field: 'text' });
    expect((await send(a, matchId, 'а'.repeat(2001)).expect(400)).body.error.code).toBe('MESSAGE_TOO_LONG');
    expect((await send(a, matchId, 42).expect(400)).body.error.field).toBe('text');
    await send(a, matchId, 'а'.repeat(2000)).expect(201);

    // `before` from another chat doesn't leak that chat's messages.
    expect((await history(a, matchId, otherMessage).expect(400)).body.error.field).toBe('before');
    await http().get('/matches/x/messages').expect(401);
  });

  it('GET /matches: останнє повідомлення, непрочитані й сортування; прочитання обнуляє unread', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    await user('u_c');
    const ab = await match('u_a', 'u_b', new Date('2026-12-01T10:00:00Z'));
    const bc = await match('u_b', 'u_c', new Date('2026-12-05T10:00:00Z'));

    // Before any message the newer match goes first.
    expect((await http().get('/matches').set(as(b)).expect(200)).body.map((m: { id: string }) => m.id)).toEqual([bc, ab]);

    await send(a, ab, 'перше').expect(201);
    const second = (await send(a, ab, 'друге').expect(201)).body;

    const listB = (await http().get('/matches').set(as(b)).expect(200)).body;
    expect(listB.map((m: { id: string }) => m.id)).toEqual([ab, bc]);
    expect(listB[0]).toMatchObject({
      lastMessage: { text: 'друге', createdAt: second.createdAt, mine: false },
      lastActivityAt: second.createdAt,
      unread: 2,
    });
    expect(listB[1]).toMatchObject({ lastMessage: null, unread: 0 });

    const listA = (await http().get('/matches').set(as(a)).expect(200)).body;
    expect(listA[0]).toMatchObject({ id: ab, lastMessage: { text: 'друге', mine: true }, unread: 0 });

    expect((await http().post(`/matches/${ab}/read`).set(as(b)).expect(200)).body).toEqual({ read: 2 });
    expect(read).toEqual([{ matchId: ab, readerId: 'u_b', readAt: expect.any(Date) }]);
    expect((await http().get('/matches').set(as(b)).expect(200)).body[0].unread).toBe(0);
    expect((await history(a, ab).expect(200)).body.items.every((m: MessageDto) => m.readAt)).toBe(true);

    // Nothing new to read — no event.
    expect((await http().post(`/matches/${ab}/read`).set(as(b)).expect(200)).body).toEqual({ read: 0 });
    expect(read).toHaveLength(1);
  });
});
