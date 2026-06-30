import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { PaginationDto } from '@common/dto/pagination.dto';
import { AdminOrdersService } from './admin-orders.service';
import { RefundOrderDto } from './dto/admin-orders.dto';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly adminOrdersService: AdminOrdersService) {}

  @Get()
  @ApiOperation({ summary: '订单列表' })
  async list(
    @Query() query: PaginationDto & {
      game_code?: string;
      status?: string;
      user_id?: string;
      start_date?: string;
      end_date?: string;
    },
  ) {
    return this.adminOrdersService.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '订单详情' })
  async detail(@Param('id') id: string) {
    return this.adminOrdersService.detail(id);
  }

  @Post(':id/refund')
  @ApiOperation({ summary: '订单退款' })
  async refund(
    @Param('id') id: string,
    @Body() dto: RefundOrderDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminOrdersService.refund(id, dto, user.adminId!, user.username!);
  }
}
