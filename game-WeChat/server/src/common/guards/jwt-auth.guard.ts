import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ErrorCode } from '../response/api-response';

export interface JwtPayload {
  userId: string;
  gameCode: string;
  openid?: string;
  isMinor: boolean;
  realnameStatus: string;
  type: 'user' | 'admin';
  adminId?: string;
  username?: string;
  roles?: string[];
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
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
      throw new UnauthorizedException({ code: ErrorCode.UNAUTHORIZED, message: 'Token 缺失' });
    }

    try {
      const secret = this.configService.get<string>('jwt.accessSecret')!;
      const payload = this.jwtService.verify<JwtPayload>(token, { secret });
      request.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException({ code: ErrorCode.TOKEN_INVALID, message: 'Token 无效或已过期' });
    }
  }
}
