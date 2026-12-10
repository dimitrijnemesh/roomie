import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Length } from 'class-validator';

/** Why a user is reported; the reports table has the same CHECK. */
export const REPORT_REASONS = ['spam', 'fake', 'rude', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export class ReportDto {
  @ApiProperty({ example: 'cmhx1k2b40000abcd1234efgh', description: 'На кого скарга' })
  @IsString({ message: 'На кого скарга?' })
  @Length(1, 64, { message: 'На кого скарга?' })
  userId: string;

  @ApiProperty({ enum: REPORT_REASONS, example: 'spam', description: 'spam — реклама, fake — фейкова анкета, rude — грубість, other — інше' })
  @IsIn(REPORT_REASONS, { message: 'Вибери причину: spam, fake, rude або other' })
  reason: ReportReason;
}

export class BlockDto {
  @ApiProperty({ example: 'cmhx1k2b40000abcd1234efgh', description: 'Кого заблокувати' })
  @IsString({ message: 'Кого блокуєш?' })
  @Length(1, 64, { message: 'Кого блокуєш?' })
  userId: string;
}

export class ReportResultDto {
  @ApiProperty({ example: true })
  reported: boolean;
}

export class BlockResultDto {
  @ApiProperty({ example: true })
  blocked: boolean;

  @ApiProperty({ example: 'cmhx9z1k30000abcd5678ijkl', nullable: true, description: 'Метч, який прибрало блокування; null — метчу не було' })
  removedMatchId: string | null;
}
