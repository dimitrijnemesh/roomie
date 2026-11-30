import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { ProfileDto } from '../../profile/dto/profile.dto';
import { HABIT_KEYS } from '../compatibility';

export class FeedItemDto extends OmitType(ProfileDto, ['birthDate', 'onboarded'] as const) {
  @ApiProperty({ example: 75, minimum: 0, maximum: 100, description: '25 % за кожну звичку, що збіглась' })
  compatibility: number;

  @ApiProperty({ enum: HABIT_KEYS, isArray: true, example: ['sleep', 'clean', 'smoking'], description: 'Які звички збіглись' })
  matchedHabits: string[];

  @ApiProperty({ description: 'Має активний Буст' })
  boosted: boolean;
}

export class FeedDto {
  @ApiProperty({ type: [FeedItemDto] })
  items: FeedItemDto[];

  @ApiPropertyOptional({ example: 'Поки що нікого не знайшли — спробуй змінити фільтри', description: 'Лише коли items порожній' })
  message?: string;
}
