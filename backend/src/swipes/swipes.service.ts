import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { MatchListItemDto, SwipeResultDto } from './dto/match.dto';
import { SwipeDto } from './dto/swipe.dto';
import { MatchEvents } from './match-events';
import { MATCH_USER_SELECT, orderedPair, toMatchUser } from './match-user';

@Injectable()
export class SwipesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: MatchEvents,
  ) {}

  /**
   * Saves a swipe; a like that answers the other person's like creates the match.
   * Swipes inside one pair run one at a time (advisory lock on the pair), so two people
   * liking each other at the same moment always see each other's like and get exactly one match.
   */
  async swipe(me: User, dto: SwipeDto): Promise<SwipeResultDto> {
    if (dto.targetId === me.id) throw new ApiException(400, 'CANNOT_SWIPE_SELF', 'Себе свайпнути не можна', 'targetId');
    if (!me.onboarded) throw new ApiException(403, 'PROFILE_INCOMPLETE', 'Спершу заповни анкету');

    const target = await this.prisma.user.findUnique({
      where: { id: dto.targetId },
      select: { ...MATCH_USER_SELECT, verified: true, onboarded: true },
    });
    if (!target?.verified || !target.onboarded) {
      throw new ApiException(404, 'USER_NOT_FOUND', 'Такого користувача немає', 'targetId');
    }

    const [userAId, userBId] = orderedPair(me.id, target.id);
    const match = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userAId}:${userBId}`}))`;

      // Checked under the pair lock: a block (ModerationService) takes the same lock, so no match slips past it.
      const blocked = await tx.block.findFirst({
        where: { OR: [{ fromId: me.id, userId: target.id }, { fromId: target.id, userId: me.id }] },
        select: { fromId: true },
      });
      if (blocked) throw new ApiException(404, 'USER_NOT_FOUND', 'Такого користувача немає', 'targetId');

      const already = await tx.swipe.findUnique({ where: { fromId_toId: { fromId: me.id, toId: target.id } } });
      if (already) throw new ApiException(409, 'ALREADY_SWIPED', 'Ти вже свайпнув цю людину', 'targetId');

      await tx.swipe.create({ data: { fromId: me.id, toId: target.id, liked: dto.liked } });
      if (!dto.liked) return null;

      const back = await tx.swipe.findUnique({ where: { fromId_toId: { fromId: target.id, toId: me.id } } });
      return back?.liked ? tx.match.create({ data: { userAId, userBId } }) : null;
    });

    if (!match) return { match: null };
    this.events.emitMatchNew({ matchId: match.id, userIds: [userAId, userBId] });
    return { match: { id: match.id, user: toMatchUser(target) } };
  }

  /**
   * My matches with the last message and how many of the other person's messages I haven't read.
   * Sorted by the newest activity: the last message, or the match itself while nobody has written.
   */
  async list(me: User): Promise<MatchListItemDto[]> {
    const matches = await this.prisma.match.findMany({
      where: { OR: [{ userAId: me.id }, { userBId: me.id }] },
      include: {
        userA: { select: MATCH_USER_SELECT },
        userB: { select: MATCH_USER_SELECT },
        messages: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { text: true, createdAt: true, authorId: true },
        },
        _count: { select: { messages: { where: { authorId: { not: me.id }, readAt: null } } } },
      },
    });

    const items: MatchListItemDto[] = matches.map((m) => {
      const last = m.messages[0];
      return {
        id: m.id,
        user: toMatchUser(m.userAId === me.id ? m.userB : m.userA),
        createdAt: m.createdAt,
        lastActivityAt: last?.createdAt ?? m.createdAt,
        lastMessage: last ? { text: last.text, createdAt: last.createdAt, mine: last.authorId === me.id } : null,
        unread: m._count.messages,
      };
    });
    // The database can't sort by "last message or match time", so sort here; equal times keep a stable order by id.
    return items.sort(
      (a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  }

  /**
   * Removes my match; its messages go with it (cascade on matchId). Both swipes stay, so the pair won't meet again in the feed.
   * If both people unmatch at the same moment, one gets 204 and the other 404, never a server error.
   */
  async remove(me: User, matchId: string): Promise<void> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) throw new ApiException(404, 'MATCH_NOT_FOUND', 'Такого метчу немає');
    if (match.userAId !== me.id && match.userBId !== me.id) {
      throw new ApiException(403, 'NOT_YOUR_MATCH', 'Це не твій метч');
    }
    // deleteMany doesn't throw when the row is already gone: the other person may have removed it a moment ago.
    const { count } = await this.prisma.match.deleteMany({ where: { id: matchId } });
    if (count === 0) throw new ApiException(404, 'MATCH_NOT_FOUND', 'Такого метчу немає');
    this.events.emitMatchRemoved({ matchId, userIds: [match.userAId, match.userBId] });
  }
}
