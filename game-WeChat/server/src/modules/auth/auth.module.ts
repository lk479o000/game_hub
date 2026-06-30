import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { WxService } from './wx.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, WxService],
  exports: [AuthService, WxService],
})
export class AuthModule {}
