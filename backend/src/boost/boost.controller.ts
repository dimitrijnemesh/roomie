import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ApiAuthErrors, ApiErrorExamples, COMMON_ERRORS } from '../common/swagger/api-error-examples';
import { BOOST_ERRORS, BOOST_STATUS_EXAMPLES, BUY_BOOST_REQUEST_EXAMPLES } from './boost.examples';
import { BoostService } from './boost.service';
import { BoostStatusDto, BuyBoostDto } from './dto/boost.dto';

@ApiTags('boost')
@ApiBearerAuth()
@Controller('boost')
export class BoostController {
  constructor(private readonly boost: BoostService) {}

  @Get()
  @ApiOperation({ summary: 'Мій Буст', description: 'Чи діє зараз, до коли, і ціна тижня з конфігу.' })
  @ApiResponse({ status: 200, type: BoostStatusDto, examples: BOOST_STATUS_EXAMPLES })
  @ApiAuthErrors()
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
  @ApiBody({ schema: { $ref: getSchemaPath(BuyBoostDto) }, examples: BUY_BOOST_REQUEST_EXAMPLES })
  @ApiResponse({ status: 200, type: BoostStatusDto, examples: { active: BOOST_STATUS_EXAMPLES.active } })
  @ApiErrorExamples(400, BOOST_ERRORS.plan)
  @ApiAuthErrors()
  @ApiErrorExamples(403, COMMON_ERRORS.profileIncomplete)
  buy(@CurrentUser() user: User, @Body() dto: BuyBoostDto) {
    return this.boost.buy(user, dto.plan);
  }
}
