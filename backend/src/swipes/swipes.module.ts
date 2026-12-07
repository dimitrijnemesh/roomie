import { Module } from '@nestjs/common';
import { MatchEvents } from './match-events';
import { MatchesController, SwipesController } from './swipes.controller';
import { SwipesService } from './swipes.service';

@Module({
  controllers: [SwipesController, MatchesController],
  providers: [SwipesService, MatchEvents],
  exports: [MatchEvents],
})
export class SwipesModule {}
