import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { BOOST_PLANS, type BoostPlan } from '../boost-plan';

const PLANS = Object.keys(BOOST_PLANS) as BoostPlan[];

export class BuyBoostDto {
  @ApiProperty({ enum: PLANS, example: 'week', description: 'week — 7 днів' })
  @IsIn(PLANS, { message: 'Обери план: week' })
  plan: BoostPlan;
}

export class BoostStatusDto {
  @ApiProperty({ example: true, description: 'Буст діє зараз' })
  active: boolean;

  @ApiProperty({ example: '2026-12-09T18:00:00.000Z', nullable: true, type: Date, description: 'До коли діє; null — ще не купували' })
  until: Date | null;

  @ApiProperty({ example: null, nullable: true, type: Number, description: 'Ціна тижня, грн (BOOST_PRICE_UAH); null — ще не визначена' })
  price: number | null;
}
