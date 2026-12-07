import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';

export interface MatchNewEvent {
  matchId: string;
  userIds: [string, string];
}

/** Same shape: which match is gone and who was in it. */
export type MatchRemovedEvent = MatchNewEvent;

/**
 * Emits `match:new` after a match is saved and `match:removed` after one is deleted
 * (`DELETE /matches/:id` or a block). The chat WebSocket gateway subscribes, moves both users'
 * sockets in or out of the match room and forwards the event to them.
 */
@Injectable()
export class MatchEvents extends EventEmitter {
  emitMatchNew(event: MatchNewEvent) {
    this.emit('match:new', event);
  }

  emitMatchRemoved(event: MatchRemovedEvent) {
    this.emit('match:removed', event);
  }
}
