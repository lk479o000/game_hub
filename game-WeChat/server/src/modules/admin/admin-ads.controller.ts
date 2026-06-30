import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { AdminAdsService } from './admin-ads.service';
import { CreateAdsDto, UpdateAdsDto } from './dto/admin-ads.dto';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin/ads')
export class AdminAdsController {
  constructor(private readonly adminAdsService: AdminAdsService) {}

  @Get()
  @ApiOperation({ summary: '广告配置列表' })
  async list(@Query() query: { game_code?: string }) {
    return this.adminAdsService.list(query);
  }

  @Post()
  @ApiOperation({ summary: '创建广告配置' })
  async create(@Body() dto: CreateAdsDto, @CurrentUser() user: JwtPayload) {
    return this.adminAdsService.create(dto, user.adminId!, user.username!);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新广告配置' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateAdsDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminAdsService.update(id, dto, user.adminId!, user.username!);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除广告配置' })
  async remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminAdsService.remove(id, user.adminId!, user.username!);
  }
}
