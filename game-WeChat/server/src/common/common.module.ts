import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CryptoUtil } from './utils/crypto.util';
import { SignatureUtil } from './utils/signature.util';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('jwt.accessSecret'),
        signOptions: { expiresIn: config.get<number>('jwt.accessExpires') },
      }),
    }),
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    {
      provide: 'CryptoUtilInit',
      useFactory: (config: ConfigService) => {
        CryptoUtil.init(config);
        SignatureUtil.init(config);
        return null;
      },
      inject: [ConfigService],
    },
  ],
  exports: [JwtModule],
})
export class CommonModule {}
