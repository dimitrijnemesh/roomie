import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { MatchEvents, MatchNewEvent, MatchRemovedEvent } from '../swipes/match-events';
import { ChatEvents, MessageReadEvent } from './chat-events';
import { ChatService } from './chat.service';
import { MessageDto, ReadResultDto } from './dto/message.dto';
import { SlidingWindowLimit } from './send-rate-limit';

/** Every socket of a user joins this room, so events reach all their tabs and devices. */
export const userRoom = (userId: string) => `user:${userId}`;
/** Both people of a match join this room; chat events go here. */
export const matchRoom = (matchId: string) => `match:${matchId}`;

/** What an event handler sends back in the acknowledgement when it fails — same format as REST errors. */
export interface WsError {
  error: { code: string; message: string; field?: string };
}

/** The user id the handshake stored on the socket (see afterInit). */
function userIdOf(socket: Socket): string {
  return socket.data.userId;
}

/** Same origins as REST in main.ts: the list from CORS_ORIGIN, or any origin when it isn't set. */
function corsOrigin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
  const allowed = process.env.CORS_ORIGIN?.split(',');
  callback(null, !allowed || !origin || allowed.includes(origin));
}

/** The `matchId` from an event payload, or 400 if it's missing. */
function matchIdOf(body: unknown): string {
  const matchId = (body as { matchId?: unknown } | null)?.matchId;
  if (typeof matchId !== 'string' || !matchId) throw new ApiException(400, 'VALIDATION_ERROR', 'Який чат?', 'matchId');
  return matchId;
}

/**
 * Real-time chat over Socket.IO, on the same port as the API.
 *
 * Connect with `io(API_URL, { auth: { token } })` — the same JWT as REST. On connect the socket joins
 * the room of every match of the user. Client → server: `message:send {matchId, text}`,
 * `message:read {matchId}`, `typing {matchId, isTyping}`; the first two answer through the
 * acknowledgement callback with the result or `{error: {code, message}}`.
 * Server → client: `ready` (rooms joined — the chat is live), `message:new`, `message:read`, `typing`,
 * `match:new`, `match:removed`.
 * `message:send` is limited to 20 messages per 10 s per user (send-rate-limit.ts); over it the ack is
 * `{error: {code: 'TOO_MANY_REQUESTS'}}`.
 */
@WebSocketGateway({ cors: { origin: corsOrigin, credentials: true } })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);
  private readonly sendLimit = new SlidingWindowLimit();

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly chatEvents: ChatEvents,
    private readonly matchEvents: MatchEvents,
  ) {}

  /** Checks the token before the connection is accepted; a bad token ends as `connect_error` on the client. */
  afterInit(server: Server) {
    server.use((socket, next) => {
      this.authenticate(socket)
        .then((userId) => {
          socket.data.userId = userId;
          next();
        })
        .catch(() => {
          const error = new Error('UNAUTHORIZED') as Error & { data?: unknown };
          error.data = { code: 'UNAUTHORIZED', message: 'Потрібно увійти' };
          next(error);
        });
    });
  }

  async handleConnection(client: Socket) {
    const userId = userIdOf(client);
    const matches = await this.prisma.match.findMany({
      where: { OR: [{ userAId: userId }, { userBId: userId }] },
      select: { id: true },
    });
    await client.join([userRoom(userId), ...matches.map((m) => matchRoom(m.id))]);
    // Rooms are joined only now; until `ready` the client could miss a `message:new`.
    client.emit('ready', { userId });
  }

  @SubscribeMessage('message:send')
  onSend(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): Promise<MessageDto | WsError> {
    if (!this.sendLimit.allow(userIdOf(client))) {
      return Promise.resolve({ error: { code: 'TOO_MANY_REQUESTS', message: 'Забагато повідомлень підряд — зачекай кілька секунд' } });
    }
    // ChatService emits `message:new`; onMessageNew below sends it to the room, the sender included.
    return this.reply(() => this.chat.send(userIdOf(client), matchIdOf(body), (body as { text?: unknown }).text));
  }

  @SubscribeMessage('message:read')
  onRead(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): Promise<ReadResultDto | WsError> {
    return this.reply(() => this.chat.markRead(userIdOf(client), matchIdOf(body)));
  }

  /** Forwarded only to the other person, and only for a chat this socket is in. Nothing is saved. */
  @SubscribeMessage('typing')
  onTyping(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const matchId = (body as { matchId?: unknown } | null)?.matchId;
    if (typeof matchId !== 'string' || !client.rooms.has(matchRoom(matchId))) return;
    const isTyping = (body as { isTyping?: unknown }).isTyping !== false;
    client.to(matchRoom(matchId)).emit('typing', { matchId, userId: userIdOf(client), isTyping });
  }

  onModuleInit() {
    this.chatEvents.on('message:new', this.onMessageNew);
    this.chatEvents.on('message:read', this.onMessageRead);
    this.matchEvents.on('match:new', this.onMatchNew);
    this.matchEvents.on('match:removed', this.onMatchRemoved);
  }

  onModuleDestroy() {
    this.chatEvents.off('message:new', this.onMessageNew);
    this.chatEvents.off('message:read', this.onMessageRead);
    this.matchEvents.off('match:new', this.onMatchNew);
    this.matchEvents.off('match:removed', this.onMatchRemoved);
  }

  private readonly onMessageNew = (message: MessageDto) => {
    this.server.to(matchRoom(message.matchId)).emit('message:new', message);
  };

  private readonly onMessageRead = (event: MessageReadEvent) => {
    this.server.to(matchRoom(event.matchId)).emit('message:read', event);
  };

  /** Both people's sockets join the new room right away, so the first message reaches them without a reconnect. */
  private readonly onMatchNew = (event: MatchNewEvent) => {
    for (const userId of event.userIds) {
      this.server.in(userRoom(userId)).socketsJoin(matchRoom(event.matchId));
      this.server.to(userRoom(userId)).emit('match:new', { matchId: event.matchId });
    }
  };

  private readonly onMatchRemoved = (event: MatchRemovedEvent) => {
    this.server.to(matchRoom(event.matchId)).emit('match:removed', { matchId: event.matchId });
    this.server.in(matchRoom(event.matchId)).socketsLeave(matchRoom(event.matchId));
  };

  /** The same checks as JwtAuthGuard: a valid token whose version matches the user's. Returns the user id. */
  private async authenticate(socket: Socket): Promise<string> {
    const header = socket.handshake.headers.authorization?.split(' ');
    const fromAuth: unknown = socket.handshake.auth?.token;
    const token = typeof fromAuth === 'string' ? fromAuth : header?.[0] === 'Bearer' ? header[1] : undefined;
    if (!token) throw new Error('no token');

    const payload = await this.jwt.verifyAsync<{ sub: string; ver?: number }>(token);
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, tokenVersion: true } });
    if (!user || (payload.ver ?? 0) !== user.tokenVersion) throw new Error('stale token');
    return user.id;
  }

  /** Runs a handler and turns errors into the REST error format for the acknowledgement. */
  private async reply<T>(run: () => Promise<T>): Promise<T | WsError> {
    try {
      return await run();
    } catch (e) {
      if (e instanceof ApiException) return e.getResponse() as WsError;
      this.logger.error(e);
      return { error: { code: 'INTERNAL_ERROR', message: 'Щось пішло не так, спробуй ще раз' } };
    }
  }
}
