import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MatchUserDto {
  @ApiProperty({ example: 'cmhx1k2b40000abcd1234efgh' })
  id: string;

  @ApiProperty({ example: 'Олена' })
  name: string;

  @ApiPropertyOptional({ example: 18 })
  age: number | null;

  @ApiPropertyOptional({ example: 'lnu' })
  university: string | null;

  @ApiPropertyOptional({ example: 'http://localhost:3000/uploads/3f1c….webp', description: 'Головне фото' })
  photo: string | null;
}

export class NewMatchDto {
  @ApiProperty({ example: 'cmhx9z1k30000abcd5678ijkl' })
  id: string;

  @ApiProperty({ type: MatchUserDto })
  user: MatchUserDto;
}

export class SwipeResultDto {
  @ApiProperty({ type: NewMatchDto, nullable: true, description: 'null — метчу немає; об’єкт — лайк взаємний, «Це метч!»' })
  match: NewMatchDto | null;
}

export class LastMessageDto {
  @ApiProperty({ example: 'Привіт! Ти ще шукаєш сусіда?' })
  text: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ description: 'Моє повідомлення' })
  mine: boolean;
}

export class MatchListItemDto {
  @ApiProperty({ example: 'cmhx9z1k30000abcd5678ijkl' })
  id: string;

  @ApiProperty({ type: MatchUserDto })
  user: MatchUserDto;

  @ApiProperty({ description: 'Коли з’явився метч' })
  createdAt: Date;

  @ApiProperty({ description: 'Останнє повідомлення, а якщо його немає — час метчу; за ним сортується список' })
  lastActivityAt: Date;

  @ApiProperty({ type: LastMessageDto, nullable: true })
  lastMessage: LastMessageDto | null;

  @ApiProperty({ example: 0, description: 'Непрочитані повідомлення від цієї людини' })
  unread: number;
}
