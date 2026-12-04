import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { ApiErrorDto } from '../auth/dto/responses.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BoostService } from './boost.service';
import { BoostStatusDto, BuyBoostDto } from './dto/boost.dto';

@ApiTags('boost')
@ApiBearerAuth()
@Controller('boost')
export class BoostController {
  constructor(private readonly boost: BoostService) {}

  @Get()
  @ApiOperation({ summary: 'Мій Буст', description: 'Чи діє зараз, до коли, і ціна тижня з конфігу.' })
  @ApiResponse({ status: 200, type: BoostStatusDto })
  @ApiResponse({ status: 401, type: ApiErrorDto })
  status(@CurrentUser() user: User) {
    return this.boost.status(user);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Купити Буст (тестова оплата)',
    description:
      'У MVP гроші не списуються. `week` вмикає Буст на 7 днів; якщо він ще діє — продовжує від поточного кінця. ' +
      'Поки Буст активний, анкета йде першою в `GET /feed` інших людей і має `boosted: true`.',
  })
  @ApiResponse({ status: 200, type: BoostStatusDto })
  @ApiResponse({ status: 400, type: ApiErrorDto, description: 'VALIDATION_ERROR (field: plan)' })
  @ApiResponse({ status: 401, type: ApiErrorDto })
  @ApiResponse({ status: 403, type: ApiErrorDto, description: 'PROFILE_INCOMPLETE — Буст лише для заповненої анкети' })
  buy(@CurrentUser() user: User, @Body() dto: BuyBoostDto) {
    return this.boost.buy(user, dto.plan);
  }
}
