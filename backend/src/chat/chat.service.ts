import { Injectable } from '@nestjs/common';
import { Match, Message, Prisma } from '@prisma/client';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { ChatEvents } from './chat-events';
import { MessageDto, MessagePageDto, ReadResultDto } from './dto/message.dto';
import { MESSAGES_PAGE_SIZE, messageText } from './message-text';

/** API shape of a saved message. */
export function toMessageDto(m: Message): MessageDto {
  return { id: m.id, matchId: m.matchId, authorId: m.authorId, text: m.text, createdAt: m.createdAt, readAt: m.readAt };
}

/** Newest first; the id breaks ties between messages saved in the same millisecond. */
const NEWEST_FIRST: Prisma.MessageOrderByWithRelationInput[] = [{ createdAt: 'desc' }, { id: 'desc' }];

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: ChatEvents,
  ) {}

  /** The match if `userId` is one of its two people; 404 if it doesn't exist, 403 if it's someone else's. */
  async myMatch(userId: string, matchId: string): Promise<Match> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) throw new ApiException(404, 'MATCH_NOT_FOUND', 'Такого метчу немає');
    if (match.userAId !== userId && match.userBId !== userId) {
      throw new ApiException(403, 'NOT_YOUR_MATCH', 'Це не твій метч');
    }
    return match;
  }

  /**
   * One page of the chat, MESSAGES_PAGE_SIZE messages. Without `before` — the newest ones;
   * with `before` — the ones older than that message. Inside the page the oldest comes first,
   * so the client appends the page above what it already shows.
   */
  async history(userId: string, matchId: string, before?: string): Promise<MessagePageDto> {
    await this.myMatch(userId, matchId);

    let olderThan: Prisma.MessageWhereInput = {};
    if (before) {
      const from = await this.prisma.message.findFirst({ where: { id: before, matchId }, select: { id: true, createdAt: true } });
      if (!from) throw new ApiException(400, 'VALIDATION_ERROR', 'Такого повідомлення в цьому чаті немає', 'before');
      olderThan = { OR: [{ createdAt: { lt: from.createdAt } }, { createdAt: from.createdAt, id: { lt: from.id } }] };
    }

    // One extra row tells whether an older page exists.
    const rows = await this.prisma.message.findMany({
      where: { matchId, ...olderThan },
      orderBy: NEWEST_FIRST,
      take: MESSAGES_PAGE_SIZE + 1,
    });
    return {
      items: rows.slice(0, MESSAGES_PAGE_SIZE).reverse().map(toMessageDto),
      hasMore: rows.length > MESSAGES_PAGE_SIZE,
    };
  }

  /** Saves my message and emits `message:new` (the gateway forwards it to both people in the match). */
  async send(userId: string, matchId: string, rawText: unknown): Promise<MessageDto> {
    await this.myMatch(userId, matchId);
    const text = messageText(rawText);

    let message: Message;
    try {
      message = await this.prisma.message.create({ data: { matchId, authorId: userId, text } });
    } catch (e) {
      // The match was removed (or the person blocked me) between the check and the insert.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
        throw new ApiException(404, 'MATCH_NOT_FOUND', 'Такого метчу немає');
      }
      throw e;
    }

    const dto = toMessageDto(message);
    this.events.emitMessageNew(dto);
    return dto;
  }

  /** Marks every unread message from the other person as read; emits `message:read` if anything changed. */
  async markRead(userId: string, matchId: string): Promise<ReadResultDto> {
    await this.myMatch(userId, matchId);
    const readAt = new Date();
    const { count } = await this.prisma.message.updateMany({
      where: { matchId, authorId: { not: userId }, readAt: null },
      data: { readAt },
    });
    if (count) this.events.emitMessageRead({ matchId, readerId: userId, readAt });
    return { read: count };
  }
}
