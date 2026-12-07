import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';
import { MAX_MESSAGE_LENGTH, MESSAGES_PAGE_SIZE } from '../message-text';

export class MessageDto {
  @ApiProperty({ example: 'cmhy2a7q10000abcdmsg00001' })
  id: string;

  @ApiProperty({ example: 'cmhx9z1k30000abcd5678ijkl' })
  matchId: string;

  @ApiProperty({ example: 'cmhx1k2b40000abcd1234efgh', description: 'Хто написав; порівняй зі своїм id з `GET /auth/me`' })
  authorId: string;

  @ApiProperty({ example: 'Привіт! Ти ще шукаєш сусіда?' })
  text: string;

  @ApiProperty({ example: '2026-12-07T18:30:00.000Z' })
  createdAt: Date;

  @ApiPropertyOptional({ example: null, nullable: true, description: 'Коли співрозмовник прочитав; null — ще не прочитав' })
  readAt: Date | null;
}

export class MessagePageDto {
  @ApiProperty({
    type: [MessageDto],
    description: `До ${MESSAGES_PAGE_SIZE} повідомлень від старішого до новішого — нові знизу, як у месенджері`,
  })
  items: MessageDto[];

  @ApiProperty({ example: true, description: 'Є старіші: попроси наступну сторінку з `before` = id першого в items' })
  hasMore: boolean;
}

export class MessagesQueryDto {
  @ApiPropertyOptional({
    example: 'cmhy2a7q10000abcdmsg00001',
    description: 'id найстарішого повідомлення, яке вже показано; без нього — найновіші',
  })
  @IsOptional()
  @IsString({ message: 'before — id повідомлення' })
  @Length(1, 64, { message: 'before — id повідомлення' })
  before?: string;
}

export class SendMessageDto {
  @ApiProperty({ example: 'Привіт! Ти ще шукаєш сусіда?', minLength: 1, maxLength: MAX_MESSAGE_LENGTH })
  // Length is checked in the service (messageText), the same way for REST and the WebSocket.
  @IsString({ message: 'Напиши щось' })
  text: string;
}

export class ReadResultDto {
  @ApiProperty({ example: 2, description: 'Скільки повідомлень щойно позначено прочитаними' })
  read: number;
}
