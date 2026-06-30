import { Module } from '@nestjs/common';
import { ItemsModule } from '../items/items.module';
import { LiveController } from './live.controller';
import { LiveService } from './live.service';

@Module({
  imports: [ItemsModule],
  controllers: [LiveController],
  providers: [LiveService],
  exports: [LiveService],
})
export class LiveModule {}
