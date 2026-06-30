import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@common/decorators/public.decorator';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { GuestLoginDto } from './dto/guest-login.dto';
import { BindWechatDto } from './dto/bind-wechat.dto';
import { RefreshDto } from './dto/refresh.dto';
import { RealnameVerifyDto } from './dto/realname-verify.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: '微信登录' })
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('login/guest')
  @ApiOperation({ summary: '游客登录' })
  async guestLogin(@Body() dto: GuestLoginDto) {
    return this.authService.guestLogin(dto);
  }

  @Post('bind/wechat')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: '绑定微信到游客账号' })
  async bindWechat(@CurrentUserId() userId: string, @Body() dto: BindWechatDto) {
    return this.authService.bindWechat(userId, dto.code);
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: '刷新 Token' })
  async refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refresh_token);
  }

  @Get('realname-status')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: '获取实名认证状态' })
  async realnameStatus(@CurrentUserId() userId: string) {
    return this.authService.getRealnameStatus(userId);
  }

  @Post('realname-verify')
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: '实名认证' })
  async realnameVerify(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: RealnameVerifyDto,
  ) {
    return this.authService.realnameVerify(userId, gameCode, dto);
  }
}
