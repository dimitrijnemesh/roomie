import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';
import { MessageDto } from './dto/message.dto';

export interface MessageReadEvent {
  matchId: string;
  /** Who read the messages; the other person's messages up to `readAt` are now read */
  readerId: string;
  readAt: Date;
}

/**
 * Emits `message:new` and `message:read` after they are saved. The chat WebSocket gateway
 * subscribes and forwards them to the match room, so a message sent over REST reaches the
 * other person in real time too.
 */
@Injectable()
export class ChatEvents extends EventEmitter {
  emitMessageNew(message: MessageDto) {
    this.emit('message:new', message);
  }

  emitMessageRead(event: MessageReadEvent) {
    this.emit('message:read', event);
  }
}
