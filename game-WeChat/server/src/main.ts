import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });
  const configService = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  const port = configService.get<number>('app.port', 3008);
  const apiPrefix = configService.get<string>('app.apiPrefix', 'v1');
  const swaggerEnabled = configService.get<boolean>('swagger.enabled', true);
  const swaggerPath = configService.get<string>('swagger.path', 'api-docs');

  app.setGlobalPrefix(apiPrefix);

  app.use(json({ limit: '10mb' }));
  app.use(urlencoded({ extended: true, limit: '10mb' }));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  if (swaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle('通用小游戏后端服务 API')
      .setDescription('支持 arrow-game / color-sort-game / sheep-game 多租户小游戏后端')
      .setVersion('3.0.0')
      .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'JWT')
      .addTag('Auth', '认证模块')
      .addTag('User', '用户模块')
      .addTag('Level', '关卡模块')
      .addTag('Items', '道具模块')
      .addTag('Ads', '广告模块')
      .addTag('Payment', '米大师虚拟支付模块')
      .addTag('Rank', '排行榜模块')
      .addTag('Events', '事件/任务/成就模块')
      .addTag('Share', '分享模块')
      .addTag('DailyChallenge', '每日挑战模块')
      .addTag('System', '系统模块')
      .addTag('ContentAudit', '内容安全审核模块')
      .addTag('Message', '订阅消息模块')
      .addTag('Customer', '客服消息模块')
      .addTag('Resource', '资源版本模块')
      .addTag('Live', '直播任务模块')
      .addTag('Privacy', '隐私授权模块')
      .addTag('Feedback', '用户反馈模块')
      .addTag('CloudStorage', '开放数据域同步模块')
      .addTag('Admin', '管理后台模块')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup(swaggerPath, app, document);
    logger.log(`Swagger docs at: http://localhost:${port}/${swaggerPath}`);
  }

  await app.listen(port);
  logger.log(`Server running on http://localhost:${port}`);
  logger.log(`API base: http://localhost:${port}/${apiPrefix}`);
}
bootstrap();
