import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ErrorCode } from '../response/api-response';
import { JwtPayload } from './jwt-auth.guard';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

    if (!token) {
      throw new UnauthorizedException({ code: ErrorCode.ADMIN_LOGIN_FAILED, message: '管理员 Token 缺失' });
    }

    try {
      const secret = this.configService.get<string>('jwt.adminSecret')!;
      const payload = this.jwtService.verify<JwtPayload>(token, { secret });
      if (payload.type !== 'admin') {
        throw new UnauthorizedException({ code: ErrorCode.ADMIN_PERMISSION_DENIED, message: '非管理员 Token' });
      }
      request.user = payload;
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException({ code: ErrorCode.ADMIN_LOGIN_FAILED, message: 'Token 无效或已过期' });
    }
  }
}
