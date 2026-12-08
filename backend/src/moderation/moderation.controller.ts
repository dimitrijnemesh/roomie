import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { User } from '@prisma/client';
import { ApiErrorDto } from '../auth/dto/responses.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BlockDto, BlockResultDto, ReportDto, ReportResultDto } from './dto/moderation.dto';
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
  @ApiResponse({ status: 201, type: ReportResultDto })
  @ApiResponse({ status: 400, type: ApiErrorDto, description: 'CANNOT_REPORT_SELF · VALIDATION_ERROR (field: userId або reason)' })
  @ApiResponse({ status: 404, type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiResponse({ status: 429, type: ApiErrorDto, description: 'Більше 10 скарг за хвилину' })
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
  @ApiResponse({ status: 201, type: BlockResultDto })
  @ApiResponse({ status: 400, type: ApiErrorDto, description: 'CANNOT_BLOCK_SELF · VALIDATION_ERROR (field: userId)' })
  @ApiResponse({ status: 404, type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  block(@CurrentUser() user: User, @Body() dto: BlockDto) {
    return this.moderation.block(user, dto.userId);
  }
}
