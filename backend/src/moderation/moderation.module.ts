import { Module } from '@nestjs/common';
import { SwipesModule } from '../swipes/swipes.module';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';

@Module({
  imports: [SwipesModule],
  controllers: [ModerationController],
  providers: [ModerationService],
})
export class ModerationModule {}
