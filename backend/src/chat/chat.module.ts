import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SwipesModule } from '../swipes/swipes.module';
import { ChatEvents } from './chat-events';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';

@Module({
  // AuthModule — JwtService for the socket handshake; SwipesModule — MatchEvents.
  imports: [AuthModule, SwipesModule],
  controllers: [ChatController],
  providers: [ChatService, ChatEvents, ChatGateway],
  exports: [ChatService, ChatEvents],
})
export class ChatModule {}
