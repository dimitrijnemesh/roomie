import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { ApiErrorDto } from '../auth/dto/responses.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { FeedDto } from './dto/feed.dto';
import { FeedQueryDto } from './dto/feed-query.dto';
import { FeedService } from './feed.service';

@ApiTags('feed')
@ApiBearerAuth()
@Controller('feed')
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  @Get()
  @ApiOperation({
    summary: 'Стрічка кандидатів',
    description: [
      'Хто потрапляє: не я; підтверджена пошта і заповнена анкета з усіма 4 звичками; ще не свайпнуті мною;',
      'стать відповідає тому, кого шукаю я, і моя — тому, кого шукає кандидат; тип житла сумісний («any» підходить усім);',
      'бюджети перетинаються (межа включно: 4000 і 4000 — підходить).',
      '',
      '**compatibility** = 25 % за кожну звичку, що збіглась (0–100):',
      '- sleep — однаково, або в когось «flexible»;',
      '- clean — різниця не більше 1 за шкалою 1–5;',
      '- smoking, guests — однаково.',
      '',
      'Бюджет і житло — фільтри, а не бали. Порядок: спершу з активним Бустом, далі за compatibility, при рівності — за id.',
      'Фільтри в запиті замінюють відповідні налаштування з анкети на цей запит.',
    ].join('\n'),
  })
  @ApiResponse({ status: 200, type: FeedDto })
  @ApiResponse({ status: 400, type: ApiErrorDto, description: 'VALIDATION_ERROR' })
  @ApiResponse({ status: 401, type: ApiErrorDto })
  @ApiResponse({ status: 403, type: ApiErrorDto, description: 'PROFILE_INCOMPLETE — фронт веде на /onboarding' })
  getFeed(@CurrentUser() user: User, @Query() query: FeedQueryDto) {
    return this.feed.getFeed(user, query);
  }
}
