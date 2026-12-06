import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { UNIVERSITIES } from '../../config/universities';
import { HOUSING, ROOMMATE_GENDER } from '../../profile/dto/update-profile.dto';

const UNIVERSITY_CODES = UNIVERSITIES.map((u) => u.code);

export class FeedQueryDto {
  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit — число від 1 до 50' })
  @Min(1, { message: 'limit — число від 1 до 50' })
  @Max(50, { message: 'limit — число від 1 до 50' })
  limit: number = 10;

  @ApiPropertyOptional({ enum: UNIVERSITY_CODES, example: 'lnu', description: 'Лише студенти цього вишу' })
  @IsOptional()
  @IsIn(UNIVERSITY_CODES, { message: 'Такого вишу немає у списку' })
  university?: string;

  @ApiPropertyOptional({ enum: ROOMMATE_GENDER, example: 'any', description: 'Кого показувати; без параметра — як в анкеті' })
  @IsOptional()
  @IsIn(ROOMMATE_GENDER, { message: 'Обери: male, female або any' })
  roommateGender?: (typeof ROOMMATE_GENDER)[number];

  @ApiPropertyOptional({ enum: HOUSING, example: 'dorm', description: 'Тип житла; без параметра — як в анкеті' })
  @IsOptional()
  @IsIn(HOUSING, { message: 'Обери: dorm, flat або any' })
  housing?: (typeof HOUSING)[number];

  @ApiPropertyOptional({ example: 2000, description: 'Бюджет від, грн/міс; без параметра — як в анкеті' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Бюджет — ціле число від 0 до 100 000' })
  @Min(0, { message: 'Бюджет — ціле число від 0 до 100 000' })
  @Max(100_000, { message: 'Бюджет — ціле число від 0 до 100 000' })
  budgetFrom?: number;

  @ApiPropertyOptional({ example: 4000, description: 'Бюджет до, грн/міс' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Бюджет — ціле число від 0 до 100 000' })
  @Min(0, { message: 'Бюджет — ціле число від 0 до 100 000' })
  @Max(100_000, { message: 'Бюджет — ціле число від 0 до 100 000' })
  budgetTo?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 6, example: 1, description: 'Лише цей курс' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Курс — число від 1 до 6' })
  @Min(1, { message: 'Курс — число від 1 до 6' })
  @Max(6, { message: 'Курс — число від 1 до 6' })
  course?: number;
}
