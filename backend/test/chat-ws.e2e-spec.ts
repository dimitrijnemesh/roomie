import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AddressInfo } from 'net';
import { io, Socket } from 'socket.io-client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers';

describe('Чат: WebSocket (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];
  let url: string;
  let sockets: Socket[];

  /** A verified, onboarded user with a profile and a photo. Returns their token. */
  async function user(id: string) {
    await prisma.user.create({ data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified: true, onboarded: true } });
    await prisma.profile.create({ data: { userId: id, university: 'lpnu', birthDate: new Date('2007-05-14') } });
    await prisma.photo.create({ data: { userId: id, file: `${id}.webp`, position: 0 } });
    return app.get(JwtService, { strict: false }).sign({ sub: id, ver: 0 });
  }

  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  /** Next `event` on the socket; fails the test after 2 s instead of hanging. */
  function next<T = Record<string, unknown>>(socket: Socket, event: string): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no ${event} in 2 s`)), 2000);
      socket.once(event, (data: T) => {
        clearTimeout(timer);
        resolve(data);
      });
    });
  }

  /** Connects like the frontend does and waits until the server has joined the rooms (`ready`). */
  async function connect(token?: string): Promise<Socket> {
    const socket = io(url, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(socket);
    const ready = next(socket, 'ready');
    // If the handshake fails, `ready` never comes; its timeout must not become an unhandled rejection.
    ready.catch(() => undefined);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    await ready;
    return socket;
  }

  const ask = <T = Record<string, unknown>>(socket: Socket, event: string, body: unknown): Promise<T> =>
    socket.timeout(2000).emitWithAck(event, body);

  beforeEach(async () => {
    ({ app, prisma, http } = await createApp());
    await app.listen(0);
    url = `http://localhost:${(app.getHttpServer().address() as AddressInfo).port}`;
    sockets = [];
  });

  afterEach(async () => {
    sockets.forEach((s) => s.disconnect());
    await app.close();
  });

  it('повідомлення через сокет одразу приходить другому — і надіслане через REST теж', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    const matchId = (await prisma.match.create({ data: { userAId: 'u_a', userBId: 'u_b' } })).id;
    const sa = await connect(a);
    const sb = await connect(b);

    const arrives = next(sb, 'message:new');
    const ack = await ask(sa, 'message:send', { matchId, text: '  Привіт!  ' });
    expect(ack).toMatchObject({ matchId, authorId: 'u_a', text: 'Привіт!', readAt: null });
    expect(await arrives).toEqual(ack);

    const viaRest = next(sb, 'message:new');
    await http().post(`/matches/${matchId}/messages`).set(as(a)).send({ text: 'через Swagger' }).expect(201);
    expect(await viaRest).toMatchObject({ matchId, authorId: 'u_a', text: 'через Swagger' });

    expect((await http().get(`/matches/${matchId}/messages`).set(as(b)).expect(200)).body.items).toHaveLength(2);
  });

  it('без токена або зі зіпсованим — connect_error UNAUTHORIZED', async () => {
    await expect(connect()).rejects.toMatchObject({ message: 'UNAUTHORIZED' });
    await expect(connect('not-a-token')).rejects.toMatchObject({ message: 'UNAUTHORIZED' });

    // A token from before a password change (old version) doesn't work either.
    await user('u_a');
    await prisma.user.update({ where: { id: 'u_a' }, data: { tokenVersion: 1 } });
    const old = app.get(JwtService, { strict: false }).sign({ sub: 'u_a', ver: 0 });
    await expect(connect(old)).rejects.toMatchObject({ message: 'UNAUTHORIZED' });
  });

  it('typing і message:read доходять до співрозмовника; чужий чат і порожній текст — помилка в ack', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    const c = await user('u_c');
    const matchId = (await prisma.match.create({ data: { userAId: 'u_a', userBId: 'u_b' } })).id;
    const sa = await connect(a);
    const sb = await connect(b);
    const sc = await connect(c);

    const typing = next(sb, 'typing');
    sa.emit('typing', { matchId, isTyping: true });
    expect(await typing).toEqual({ matchId, userId: 'u_a', isTyping: true });

    // Someone outside the chat can't make anyone see «друкує…».
    let leaked = false;
    sb.once('typing', () => (leaked = true));
    sc.emit('typing', { matchId, isTyping: true });

    await ask(sa, 'message:send', { matchId, text: 'Привіт' });
    const seen = next<{ matchId: string; readerId: string; readAt: string }>(sa, 'message:read');
    expect(await ask(sb, 'message:read', { matchId })).toEqual({ read: 1 });
    expect(await seen).toEqual({ matchId, readerId: 'u_b', readAt: expect.any(String) });
    expect(leaked).toBe(false);

    expect(await ask(sc, 'message:send', { matchId, text: 'Привіт' })).toMatchObject({ error: { code: 'NOT_YOUR_MATCH' } });
    expect(await ask(sa, 'message:send', { matchId, text: '   ' })).toMatchObject({ error: { code: 'MESSAGE_EMPTY' } });
    expect(await ask(sa, 'message:send', { text: 'куди?' })).toMatchObject({ error: { code: 'VALIDATION_ERROR', field: 'matchId' } });
    expect(await prisma.message.count()).toBe(1);
  });

  it('новий метч: обидва отримують match:new і одразу листуються; блок закриває чат', async () => {
    const a = await user('u_a');
    const b = await user('u_b');
    const sa = await connect(a);
    const sb = await connect(b);

    const newA = next<{ matchId: string }>(sa, 'match:new');
    const newB = next<{ matchId: string }>(sb, 'match:new');
    await http().post('/swipes').set(as(a)).send({ targetId: 'u_b', liked: true }).expect(201);
    await http().post('/swipes').set(as(b)).send({ targetId: 'u_a', liked: true }).expect(201);
    const { matchId } = await newA;
    expect(await newB).toEqual({ matchId });

    // No reconnect needed: both sockets are already in the new chat's room.
    const arrives = next(sa, 'message:new');
    await ask(sb, 'message:send', { matchId, text: 'Це метч!' });
    expect(await arrives).toMatchObject({ matchId, text: 'Це метч!' });

    const gone = next<{ matchId: string }>(sa, 'match:removed');
    await http().post('/blocks').set(as(b)).send({ userId: 'u_a' }).expect(201);
    expect(await gone).toEqual({ matchId });
    expect(await ask(sa, 'message:send', { matchId, text: 'Ей?' })).toMatchObject({ error: { code: 'MATCH_NOT_FOUND' } });
  });

  it('більше 20 повідомлень за 10 с — ack TOO_MANY_REQUESTS, зайве не зберігається; ліміт спільний для всіх вкладок', async () => {
    const a = await user('u_a');
    await user('u_b');
    const matchId = (await prisma.match.create({ data: { userAId: 'u_a', userBId: 'u_b' } })).id;
    const tab1 = await connect(a);
    const tab2 = await connect(a);

    for (let i = 0; i < 10; i++) {
      expect(await ask(tab1, 'message:send', { matchId, text: `#${i}` })).toMatchObject({ text: `#${i}` });
      expect(await ask(tab2, 'message:send', { matchId, text: `#${i}b` })).toMatchObject({ text: `#${i}b` });
    }
    expect(await ask(tab1, 'message:send', { matchId, text: 'забагато' })).toEqual({
      error: { code: 'TOO_MANY_REQUESTS', message: expect.any(String) },
    });
    expect(await ask(tab2, 'message:send', { matchId, text: 'і тут' })).toMatchObject({ error: { code: 'TOO_MANY_REQUESTS' } });
    expect(await prisma.message.count({ where: { matchId } })).toBe(20);
  });
});
