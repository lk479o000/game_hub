import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { AdminTasksService } from './admin-tasks.service';
import {
  CreateTaskDto,
  UpdateTaskDto,
  CreateAchievementDto,
  UpdateAchievementDto,
} from './dto/admin-tasks.dto';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminTasksController {
  constructor(private readonly adminTasksService: AdminTasksService) {}

  @Get('tasks')
  @ApiOperation({ summary: '任务定义列表' })
  async listTasks(@Query() query: { game_code?: string; task_type?: string }) {
    return this.adminTasksService.listTasks(query);
  }

  @Post('tasks')
  @ApiOperation({ summary: '创建任务定义' })
  async createTask(@Body() dto: CreateTaskDto, @CurrentUser() user: JwtPayload) {
    return this.adminTasksService.createTask(dto, user.adminId!, user.username!);
  }

  @Put('tasks/:id')
  @ApiOperation({ summary: '更新任务定义' })
  async updateTask(
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminTasksService.updateTask(id, dto, user.adminId!, user.username!);
  }

  @Delete('tasks/:id')
  @ApiOperation({ summary: '删除任务定义' })
  async removeTask(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminTasksService.removeTask(id, user.adminId!, user.username!);
  }

  @Get('achievements')
  @ApiOperation({ summary: '成就定义列表' })
  async listAchievements(@Query() query: { game_code?: string }) {
    return this.adminTasksService.listAchievements(query);
  }

  @Post('achievements')
  @ApiOperation({ summary: '创建成就定义' })
  async createAchievement(@Body() dto: CreateAchievementDto, @CurrentUser() user: JwtPayload) {
    return this.adminTasksService.createAchievement(dto, user.adminId!, user.username!);
  }

  @Put('achievements/:id')
  @ApiOperation({ summary: '更新成就定义' })
  async updateAchievement(
    @Param('id') id: string,
    @Body() dto: UpdateAchievementDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminTasksService.updateAchievement(id, dto, user.adminId!, user.username!);
  }

  @Delete('achievements/:id')
  @ApiOperation({ summary: '删除成就定义' })
  async removeAchievement(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminTasksService.removeAchievement(id, user.adminId!, user.username!);
  }
}
