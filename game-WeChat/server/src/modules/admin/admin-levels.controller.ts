import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { PaginationDto } from '@common/dto/pagination.dto';
import { AdminLevelsService } from './admin-levels.service';
import { CreateLevelDto, UpdateLevelDto, BatchLevelDto } from './dto/admin-levels.dto';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin/levels')
export class AdminLevelsController {
  constructor(private readonly adminLevelsService: AdminLevelsService) {}

  @Get()
  @ApiOperation({ summary: '关卡配置列表' })
  async list(@Query() query: PaginationDto & { game_code?: string }) {
    return this.adminLevelsService.list(query);
  }

  @Post()
  @ApiOperation({ summary: '创建关卡配置' })
  async create(@Body() dto: CreateLevelDto, @CurrentUser() user: JwtPayload) {
    return this.adminLevelsService.create(dto, user.adminId!, user.username!);
  }

  @Post('batch')
  @ApiOperation({ summary: '批量导入关卡' })
  async batch(@Body() dto: BatchLevelDto, @CurrentUser() user: JwtPayload) {
    return this.adminLevelsService.batch(dto, user.adminId!, user.username!);
  }

  @Get(':id')
  @ApiOperation({ summary: '关卡配置详情' })
  async detail(@Param('id') id: string) {
    return this.adminLevelsService.detail(id);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新关卡配置' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateLevelDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminLevelsService.update(id, dto, user.adminId!, user.username!);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除关卡配置' })
  async remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminLevelsService.remove(id, user.adminId!, user.username!);
  }
}
