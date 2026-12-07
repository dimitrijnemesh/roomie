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
   * My matches, newest activity first. Until the messages table exists (KAN-55) the activity
   * is the time of the match, there is no last message and nothing is unread.
   */
  async list(me: User): Promise<MatchListItemDto[]> {
    const matches = await this.prisma.match.findMany({
      where: { OR: [{ userAId: me.id }, { userBId: me.id }] },
      include: { userA: { select: MATCH_USER_SELECT }, userB: { select: MATCH_USER_SELECT } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });

    return matches.map((m) => ({
      id: m.id,
      user: toMatchUser(m.userAId === me.id ? m.userB : m.userA),
      createdAt: m.createdAt,
      lastActivityAt: m.createdAt,
      lastMessage: null,
      unread: 0,
    }));
  }

  /**
   * Removes my match; its messages go with it (cascade on matchId). Both swipes stay, so the pair won't meet again in the feed.
   * One conditional delete instead of "find, then delete": if both people unmatch at the same moment,
   * one gets 204 and the other 404, never a server error.
   */
  async remove(me: User, matchId: string): Promise<void> {
    const { count } = await this.prisma.match.deleteMany({
      where: { id: matchId, OR: [{ userAId: me.id }, { userBId: me.id }] },
    });
    if (count > 0) return;

    const exists = await this.prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (exists) throw new ApiException(403, 'NOT_YOUR_MATCH', 'Це не твій метч');
    throw new ApiException(404, 'MATCH_NOT_FOUND', 'Такого метчу немає');
  }
}
