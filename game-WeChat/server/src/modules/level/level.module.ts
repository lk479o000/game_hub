import { Module } from '@nestjs/common';
import { LevelController } from './level.controller';
import { GameSaveController } from './game-save.controller';
import { LevelService } from './level.service';
import { ItemsModule } from '../items/items.module';

@Module({
  imports: [ItemsModule],
  controllers: [LevelController, GameSaveController],
  providers: [LevelService],
  exports: [LevelService],
})
export class LevelModule {}
