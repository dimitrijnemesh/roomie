import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiParam, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ApiAuthErrors, ApiErrorExamples, COMMON_ERRORS } from '../common/swagger/api-error-examples';
import { MatchListItemDto, SwipeResultDto } from './dto/match.dto';
import { SwipeDto } from './dto/swipe.dto';
import {
  MATCH_ERRORS,
  MATCHES_RESPONSE_EXAMPLES,
  SWIPE_ERRORS,
  SWIPE_REQUEST_EXAMPLES,
  SWIPE_RESPONSE_EXAMPLES,
} from './swipes.examples';
import { SwipesService } from './swipes.service';

@ApiTags('swipes')
@ApiBearerAuth()
@Controller('swipes')
export class SwipesController {
  constructor(private readonly swipes: SwipesService) {}

  @Post()
  @ApiOperation({
    summary: 'Свайп «Так» / «Ні»',
    description:
      'Якщо це «Так» у відповідь на чуже «Так» — створюється метч і обидва отримують подію `match:new` через WebSocket. ' +
      'Метч створюється в транзакції: два одночасні взаємні лайки дають рівно один метч.',
  })
  @ApiBody({ schema: { $ref: getSchemaPath(SwipeDto) }, examples: SWIPE_REQUEST_EXAMPLES })
  @ApiResponse({ status: 201, type: SwipeResultDto, examples: SWIPE_RESPONSE_EXAMPLES })
  @ApiErrorExamples(400, SWIPE_ERRORS.self, SWIPE_ERRORS.noLiked)
  @ApiAuthErrors()
  @ApiErrorExamples(403, COMMON_ERRORS.profileIncomplete)
  @ApiErrorExamples(404, SWIPE_ERRORS.notFound)
  @ApiErrorExamples(409, SWIPE_ERRORS.already)
  swipe(@CurrentUser() user: User, @Body() dto: SwipeDto) {
    return this.swipes.swipe(user, dto);
  }
}

@ApiTags('matches')
@ApiBearerAuth()
@Controller('matches')
export class MatchesController {
  constructor(private readonly swipes: SwipesService) {}

  @Get()
  @ApiOperation({
    summary: 'Мої метчі',
    description: 'Людина, останнє повідомлення, кількість непрочитаних; спершу ті, де була найсвіжіша активність.',
  })
  @ApiResponse({ status: 200, type: [MatchListItemDto], examples: MATCHES_RESPONSE_EXAMPLES })
  @ApiAuthErrors()
  list(@CurrentUser() user: User) {
    return this.swipes.list(user);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Прибрати метч', description: 'Лише свій. Разом із метчем видаляється й переписка.' })
  @ApiParam({ name: 'id', example: 'cmhx9z1k30000abcd5678ijkl', description: 'id метчу з GET /matches' })
  @ApiResponse({ status: 204, description: 'Метч видалено, тіла відповіді немає' })
  @ApiAuthErrors()
  @ApiErrorExamples(403, MATCH_ERRORS.notYours)
  @ApiErrorExamples(404, MATCH_ERRORS.notFound)
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.swipes.remove(user, id);
  }
}
