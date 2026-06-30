import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { PaginationDto } from '@common/dto/pagination.dto';
import { AdminUsersService } from './admin-users.service';
import {
  CreateAdminUserDto,
  UpdateAdminUserDto,
  ResetPasswordDto,
  CreateAdminRoleDto,
  UpdateAdminRoleDto,
} from './dto/admin-users.dto';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get('admin-users')
  @ApiOperation({ summary: '管理员列表' })
  async list(@Query() query: PaginationDto & { keyword?: string }) {
    return this.adminUsersService.list(query);
  }

  @Post('admin-users')
  @ApiOperation({ summary: '创建管理员' })
  async create(@Body() dto: CreateAdminUserDto, @CurrentUser() user: JwtPayload) {
    return this.adminUsersService.create(dto, user.adminId!, user.username!);
  }

  @Get('admin-users/:id')
  @ApiOperation({ summary: '管理员详情' })
  async detail(@Param('id') id: string) {
    return this.adminUsersService.detail(id);
  }

  @Put('admin-users/:id')
  @ApiOperation({ summary: '更新管理员' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateAdminUserDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminUsersService.update(id, dto, user.adminId!, user.username!);
  }

  @Delete('admin-users/:id')
  @ApiOperation({ summary: '删除管理员' })
  async remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminUsersService.remove(id, user.adminId!, user.username!);
  }

  @Put('admin-users/:id/password')
  @ApiOperation({ summary: '重置管理员密码' })
  async resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminUsersService.resetPassword(id, dto, user.adminId!, user.username!);
  }

  @Get('admin-roles')
  @ApiOperation({ summary: '角色列表' })
  async listRoles() {
    return this.adminUsersService.listRoles();
  }

  @Post('admin-roles')
  @ApiOperation({ summary: '创建角色' })
  async createRole(@Body() dto: CreateAdminRoleDto, @CurrentUser() user: JwtPayload) {
    return this.adminUsersService.createRole(dto, user.adminId!, user.username!);
  }

  @Put('admin-roles/:id')
  @ApiOperation({ summary: '更新角色' })
  async updateRole(
    @Param('id') id: string,
    @Body() dto: UpdateAdminRoleDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminUsersService.updateRole(id, dto, user.adminId!, user.username!);
  }

  @Delete('admin-roles/:id')
  @ApiOperation({ summary: '删除角色' })
  async removeRole(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminUsersService.removeRole(id, user.adminId!, user.username!);
  }
}
