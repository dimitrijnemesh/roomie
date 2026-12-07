import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { ApiErrorDto } from '../auth/dto/responses.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ChatService } from './chat.service';
import { MessageDto, MessagePageDto, MessagesQueryDto, ReadResultDto, SendMessageDto } from './dto/message.dto';
import { MESSAGES_PAGE_SIZE } from './message-text';

@ApiTags('chat')
@ApiBearerAuth()
@Controller('matches/:id')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('messages')
  @ApiOperation({
    summary: 'Історія чату',
    description:
      `По ${MESSAGES_PAGE_SIZE} повідомлень, нові знизу. Перша сторінка — без \`before\`; ` +
      'щоб підвантажити старіші, передай `before` = id першого повідомлення з `items`, поки `hasMore` = true.',
  })
  @ApiResponse({ status: 200, type: MessagePageDto })
  @ApiResponse({ status: 400, type: ApiErrorDto, description: 'VALIDATION_ERROR (field: before) — такого повідомлення в цьому чаті немає' })
  @ApiResponse({ status: 403, type: ApiErrorDto, description: 'NOT_YOUR_MATCH' })
  @ApiResponse({ status: 404, type: ApiErrorDto, description: 'MATCH_NOT_FOUND' })
  history(@CurrentUser() user: User, @Param('id') id: string, @Query() query: MessagesQueryDto) {
    return this.chat.history(user.id, id, query.before);
  }

  @Post('messages')
  @ApiOperation({
    summary: 'Надіслати повідомлення',
    description:
      'Запасний шлях, коли WebSocket недоступний. Повідомлення одразу приходить обом через WebSocket ' +
      '(`message:new`). Текст обрізається по краях; 1–2000 символів.',
  })
  @ApiResponse({ status: 201, type: MessageDto })
  @ApiResponse({ status: 400, type: ApiErrorDto, description: 'MESSAGE_EMPTY · MESSAGE_TOO_LONG (field: text)' })
  @ApiResponse({ status: 403, type: ApiErrorDto, description: 'NOT_YOUR_MATCH' })
  @ApiResponse({ status: 404, type: ApiErrorDto, description: 'MATCH_NOT_FOUND' })
  send(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: SendMessageDto) {
    return this.chat.send(user.id, id, dto.text);
  }

  @Post('read')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Прочитати чат',
    description:
      'Позначає прочитаними всі повідомлення співрозмовника; `unread` у `GET /matches` стає 0, ' +
      'а співрозмовник отримує `message:read` через WebSocket. Те саме робить подія `message:read` від клієнта.',
  })
  @ApiResponse({ status: 200, type: ReadResultDto })
  @ApiResponse({ status: 403, type: ApiErrorDto, description: 'NOT_YOUR_MATCH' })
  @ApiResponse({ status: 404, type: ApiErrorDto, description: 'MATCH_NOT_FOUND' })
  read(@CurrentUser() user: User, @Param('id') id: string) {
    return this.chat.markRead(user.id, id);
  }
}
