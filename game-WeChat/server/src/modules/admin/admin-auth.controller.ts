import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '@common/decorators/public.decorator';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { AdminAuthService } from './admin-auth.service';
import { AdminLoginDto } from './dto/admin-auth.dto';

@ApiTags('Admin')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly adminAuthService: AdminAuthService) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: '管理员登录' })
  async login(@Body() dto: AdminLoginDto, @Req() req: Request) {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip;
    return this.adminAuthService.login(dto, ip);
  }

  @UseGuards(AdminGuard)
  @Get('profile')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: '获取当前管理员信息' })
  async profile(@CurrentUser() user: JwtPayload) {
    return this.adminAuthService.getProfile(user.adminId!);
  }

  @UseGuards(AdminGuard)
  @Post('logout')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: '管理员登出' })
  async logout() {
    return this.adminAuthService.logout();
  }
}
