import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';

export interface MatchNewEvent {
  matchId: string;
  userIds: [string, string];
}

/**
 * Emits `match:new` after a match is saved. The chat WebSocket gateway subscribes to it
 * and forwards the event to both users' sockets.
 */
@Injectable()
export class MatchEvents extends EventEmitter {
  emitMatchNew(event: MatchNewEvent) {
    this.emit('match:new', event);
  }
}
