import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ApiAuthErrors, ApiErrorExamples } from '../common/swagger/api-error-examples';
import { CHAT_ERRORS as E, SEND_MESSAGE_REQUEST_EXAMPLES } from './chat.examples';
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
  @ApiErrorExamples(400, E.badBefore)
  @ApiAuthErrors()
  @ApiErrorExamples(403, E.notYours)
  @ApiErrorExamples(404, E.notFound)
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
  @ApiBody({ schema: { $ref: getSchemaPath(SendMessageDto) }, examples: SEND_MESSAGE_REQUEST_EXAMPLES })
  @ApiResponse({ status: 201, type: MessageDto })
  @ApiErrorExamples(400, E.empty, E.tooLong)
  @ApiAuthErrors()
  @ApiErrorExamples(403, E.notYours)
  @ApiErrorExamples(404, E.notFound)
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
  @ApiAuthErrors()
  @ApiErrorExamples(403, E.notYours)
  @ApiErrorExamples(404, E.notFound)
  read(@CurrentUser() user: User, @Param('id') id: string) {
    return this.chat.markRead(user.id, id);
  }
}
