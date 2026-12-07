import { Injectable } from '@nestjs/common';
import { Prisma, User } from '@prisma/client';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { ageFrom } from '../profile/age';
import { PhotoDto } from '../profile/dto/profile.dto';
import { HabitsDto, LookingDto } from '../profile/dto/update-profile.dto';
import { publicUrl } from '../profile/photos.storage';
import { byFeedOrder, canBeRoommates, compatibility, hasAllHabits, matchedHabits } from './compatibility';
import { FeedDto, FeedItemDto } from './dto/feed.dto';
import { FeedQueryDto } from './dto/feed-query.dto';

const EMPTY_MESSAGE = 'Поки що нікого не знайшли — спробуй змінити фільтри';

@Injectable()
export class FeedService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Builds the feed in two steps: the database drops everyone who can't appear at all
   * (me, unverified or unfinished profiles, people I already swiped, wrong university/course/gender),
   * then the rest is checked for mutual fit, scored and sorted here.
   */
  async getFeed(user: User, query: FeedQueryDto): Promise<FeedDto> {
    const mine = await this.prisma.profile.findUnique({ where: { userId: user.id } });
    const myHabits = mine?.habits as HabitsDto | null;
    if (!user.onboarded || !mine || !hasAllHabits(myHabits)) {
      throw new ApiException(403, 'PROFILE_INCOMPLETE', 'Спершу заповни анкету');
    }

    const budget = this.budgetFilter(query);
    const me = { gender: mine.gender, looking: (mine.looking ?? {}) as LookingDto };
    const wantedGender = query.roommateGender ?? me.looking.roommateGender;

    const where: Prisma.ProfileWhereInput = {
      userId: { not: user.id },
      user: {
        verified: true,
        onboarded: true,
        swipesGot: { none: { fromId: user.id } },
        // Blocked in either direction: neither sees the other.
        blocksGot: { none: { fromId: user.id } },
        blocksMade: { none: { userId: user.id } },
      },
      ...(query.university && { university: query.university }),
      ...(query.course && { course: query.course }),
      ...(wantedGender && wantedGender !== 'any' && { gender: wantedGender }),
    };
    const candidates = await this.prisma.profile.findMany({
      where,
      include: { user: { select: { name: true, boost: { select: { until: true } } } } },
    });

    const now = new Date();
    const ranked = candidates
      .filter((c) => hasAllHabits(c.habits as HabitsDto | null))
      .filter((c) =>
        canBeRoommates(me, { gender: c.gender, looking: (c.looking ?? {}) as LookingDto }, { ...query, budget }),
      )
      .map((c) => {
        const theirs = c.habits as Required<HabitsDto>;
        return {
          profile: c,
          id: c.userId,
          matchedHabits: matchedHabits(myHabits, theirs),
          compatibility: compatibility(myHabits, theirs),
          boosted: !!c.user.boost && c.user.boost.until > now,
        };
      })
      .sort(byFeedOrder)
      .slice(0, query.limit);

    const photos = await this.photosByUser(ranked.map((r) => r.id));
    const items: FeedItemDto[] = ranked.map(({ profile: p, ...r }) => ({
      id: r.id,
      name: p.user.name,
      university: p.university,
      gender: p.gender,
      age: p.birthDate ? ageFrom(p.birthDate) : null,
      degree: p.degree,
      faculty: p.faculty,
      specialty: p.specialty,
      specialization: p.specialization,
      course: p.course,
      bio: p.bio,
      habits: p.habits as HabitsDto,
      looking: p.looking as LookingDto,
      photos: photos.get(r.id) ?? [],
      compatibility: r.compatibility,
      matchedHabits: r.matchedHabits,
      boosted: r.boosted,
    }));

    return items.length ? { items } : { items, message: EMPTY_MESSAGE };
  }

  private budgetFilter(query: FeedQueryDto): [number, number] | undefined {
    if (query.budgetFrom === undefined && query.budgetTo === undefined) return undefined;
    const range: [number, number] = [query.budgetFrom ?? 0, query.budgetTo ?? 100_000];
    if (range[0] > range[1]) {
      throw new ApiException(400, 'VALIDATION_ERROR', 'Бюджет «від» не може бути більшим за «до»', 'budgetFrom');
    }
    return range;
  }

  /** One query for the photos of the whole page instead of one per person. */
  private async photosByUser(userIds: string[]): Promise<Map<string, PhotoDto[]>> {
    const rows = await this.prisma.photo.findMany({ where: { userId: { in: userIds } }, orderBy: { position: 'asc' } });
    const byUser = new Map<string, PhotoDto[]>();
    for (const p of rows) byUser.set(p.userId, [...(byUser.get(p.userId) ?? []), { id: p.id, url: publicUrl(p.file) }]);
    return byUser;
  }
}
