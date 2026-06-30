import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { PaginationDto } from '@common/dto/pagination.dto';
import { AdminGameUsersService } from './admin-game-users.service';
import { UpdateGameUserDto, BanUserDto } from './dto/admin-game-users.dto';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin/users')
export class AdminGameUsersController {
  constructor(private readonly adminGameUsersService: AdminGameUsersService) {}

  @Get()
  @ApiOperation({ summary: '游戏用户列表' })
  async list(
    @Query() query: PaginationDto & {
      game_code?: string;
      keyword?: string;
      status?: string;
      is_minor?: string;
    },
  ) {
    return this.adminGameUsersService.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '游戏用户详情' })
  async detail(@Param('id') id: string) {
    return this.adminGameUsersService.detail(id);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新游戏用户' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateGameUserDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminGameUsersService.update(id, dto, user.adminId!, user.username!);
  }

  @Post(':id/ban')
  @ApiOperation({ summary: '封禁用户' })
  async ban(
    @Param('id') id: string,
    @Body() dto: BanUserDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminGameUsersService.ban(id, dto, user.adminId!, user.username!);
  }

  @Post(':id/unban')
  @ApiOperation({ summary: '解封用户' })
  async unban(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminGameUsersService.unban(id, user.adminId!, user.username!);
  }
}
