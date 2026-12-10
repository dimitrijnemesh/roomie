import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ApiAuthErrors, ApiErrorExamples, COMMON_ERRORS } from '../common/swagger/api-error-examples';
import { BlockDto, BlockResultDto, ReportDto, ReportResultDto } from './dto/moderation.dto';
import { BLOCK_REQUEST_EXAMPLES, MODERATION_ERRORS as E, REPORT_REQUEST_EXAMPLES } from './moderation.examples';
import { ModerationService } from './moderation.service';

@ApiTags('moderation')
@ApiBearerAuth()
@Controller()
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Post('reports')
  // Complaints are rare; a burst of them is abuse of the button.
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Поскаржитись на користувача', description: 'Скарга зберігається для команди. Сама по собі не блокує.' })
  @ApiBody({ schema: { $ref: getSchemaPath(ReportDto) }, examples: REPORT_REQUEST_EXAMPLES })
  @ApiResponse({ status: 201, type: ReportResultDto })
  @ApiErrorExamples(400, E.reportSelf, E.reason)
  @ApiAuthErrors()
  @ApiErrorExamples(404, E.userNotFound)
  @ApiErrorExamples(429, COMMON_ERRORS.tooManyRequests)
  report(@CurrentUser() user: User, @Body() dto: ReportDto) {
    return this.moderation.report(user, dto.userId, dto.reason);
  }

  @Post('blocks')
  @ApiOperation({
    summary: 'Заблокувати користувача',
    description:
      'Прибирає ваш метч разом із перепискою (обидва отримують `match:removed` через WebSocket) і ховає вас ' +
      'одне від одного в стрічці; свайпнути заблокованого теж не можна. Повторне блокування — не помилка.',
  })
  @ApiBody({ schema: { $ref: getSchemaPath(BlockDto) }, examples: BLOCK_REQUEST_EXAMPLES })
  @ApiResponse({ status: 201, type: BlockResultDto })
  @ApiErrorExamples(400, E.blockSelf)
  @ApiAuthErrors()
  @ApiErrorExamples(404, E.userNotFound)
  block(@CurrentUser() user: User, @Body() dto: BlockDto) {
    return this.moderation.block(user, dto.userId);
  }
}
