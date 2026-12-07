import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { MatchEvents } from '../swipes/match-events';
import { orderedPair } from '../swipes/match-user';
import { BlockResultDto, ReportReason, ReportResultDto } from './dto/moderation.dto';

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: MatchEvents,
  ) {}

  /** Saves a complaint for the team to review. Reporting does not block; the user can do both. */
  async report(me: User, userId: string, reason: ReportReason): Promise<ReportResultDto> {
    if (userId === me.id) throw new ApiException(400, 'CANNOT_REPORT_SELF', 'Поскаржитись на себе не можна', 'userId');
    await this.existingUser(userId);
    await this.prisma.report.create({ data: { fromId: me.id, userId, reason } });
    return { reported: true };
  }

  /**
   * Blocks a user: removes our match (with the chat) and hides us from each other's feed.
   * Blocking again is not an error. Runs in a transaction, so a match can't slip in between.
   */
  async block(me: User, userId: string): Promise<BlockResultDto> {
    if (userId === me.id) throw new ApiException(400, 'CANNOT_BLOCK_SELF', 'Заблокувати себе не можна', 'userId');
    await this.existingUser(userId);

    const [userAId, userBId] = orderedPair(me.id, userId);
    const removed = await this.prisma.$transaction(async (tx) => {
      // Same lock as swipes in this pair (SwipesService), so a like can't create a match mid-block.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userAId}:${userBId}`}))`;
      await tx.block.createMany({ data: [{ fromId: me.id, userId }], skipDuplicates: true });
      const match = await tx.match.findUnique({ where: { userAId_userBId: { userAId, userBId } } });
      if (match) await tx.match.delete({ where: { id: match.id } });
      return match;
    });

    if (removed) this.events.emitMatchRemoved({ matchId: removed.id, userIds: [userAId, userBId] });
    return { blocked: true, removedMatchId: removed?.id ?? null };
  }

  private async existingUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new ApiException(404, 'USER_NOT_FOUND', 'Такого користувача немає', 'userId');
  }
}
