import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { User } from '@prisma/client';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { extendUntil, parsePrice, type BoostPlan } from './boost-plan';
import { BoostStatusDto } from './dto/boost.dto';

@Injectable()
export class BoostService {
  private readonly price: number | null;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.price = parsePrice(config.get<string>('BOOST_PRICE_UAH'));
  }

  async status(user: User): Promise<BoostStatusDto> {
    const boost = await this.prisma.boost.findUnique({ where: { userId: user.id } });
    return this.toDto(boost?.until ?? null);
  }

  /**
   * Test payment for the MVP: no money is taken, the Boost is switched on or extended right away.
   * Purchases of one user run one at a time, so two quick clicks give two weeks, not one.
   */
  async buy(user: User, plan: BoostPlan): Promise<BoostStatusDto> {
    if (!user.onboarded) throw new ApiException(403, 'PROFILE_INCOMPLETE', 'Спершу заповни анкету');

    const until = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`boost:${user.id}`}))`;
      const current = await tx.boost.findUnique({ where: { userId: user.id } });
      const next = extendUntil(current?.until ?? null, plan);
      await tx.boost.upsert({
        where: { userId: user.id },
        create: { userId: user.id, plan, until: next },
        update: { plan, until: next },
      });
      return next;
    });
    return this.toDto(until);
  }

  private toDto(until: Date | null): BoostStatusDto {
    return { active: !!until && until > new Date(), until, price: this.price };
  }
}
