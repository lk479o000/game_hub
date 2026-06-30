import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { ItemsService } from './items.service';
import { UseItemDto } from './dto/use-item.dto';

@ApiTags('Items')
@ApiBearerAuth('JWT')
@Controller('items')
export class ItemsController {
  constructor(private readonly itemsService: ItemsService) {}

  @Get('list')
  @ApiOperation({ summary: '获取道具列表' })
  async list(@CurrentUserId() userId: string, @CurrentGameCode() gameCode: string) {
    return this.itemsService.getItemList(userId, gameCode);
  }

  @Post('use')
  @ApiOperation({ summary: '使用道具' })
  async use(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: UseItemDto,
  ) {
    return this.itemsService.useItem(userId, gameCode, dto);
  }
}
