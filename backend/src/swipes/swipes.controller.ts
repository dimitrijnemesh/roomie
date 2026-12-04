import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { ApiErrorDto } from '../auth/dto/responses.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MatchListItemDto, SwipeResultDto } from './dto/match.dto';
import { SwipeDto } from './dto/swipe.dto';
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
  @ApiResponse({ status: 201, type: SwipeResultDto })
  @ApiResponse({ status: 400, type: ApiErrorDto, description: 'CANNOT_SWIPE_SELF · VALIDATION_ERROR' })
  @ApiResponse({ status: 403, type: ApiErrorDto, description: 'PROFILE_INCOMPLETE' })
  @ApiResponse({ status: 404, type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiResponse({ status: 409, type: ApiErrorDto, description: 'ALREADY_SWIPED — цю людину вже свайпнули' })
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
  @ApiResponse({ status: 200, type: [MatchListItemDto] })
  list(@CurrentUser() user: User) {
    return this.swipes.list(user);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Прибрати метч', description: 'Лише свій. Разом із метчем видаляється й переписка.' })
  @ApiResponse({ status: 204, description: 'Метч видалено' })
  @ApiResponse({ status: 403, type: ApiErrorDto, description: 'NOT_YOUR_MATCH' })
  @ApiResponse({ status: 404, type: ApiErrorDto, description: 'MATCH_NOT_FOUND' })
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.swipes.remove(user, id);
  }
}
