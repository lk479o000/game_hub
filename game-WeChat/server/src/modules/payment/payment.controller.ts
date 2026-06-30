import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { Public } from '@common/decorators/public.decorator';
import { PaymentService } from './payment.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { PaymentNotifyDto } from './dto/payment-notify.dto';
import { MinorCheckDto } from './dto/minor-check.dto';

@ApiTags('Payment')
@ApiBearerAuth('JWT')
@Controller('payment')
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly configService: ConfigService,
  ) {}

  @Post('order')
  @ApiOperation({ summary: '创建支付订单' })
  createOrder(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Body() dto: CreateOrderDto,
  ) {
    return this.paymentService.createOrder(gameCode, userId, dto);
  }

  @Get('order/:order_id')
  @ApiOperation({ summary: '查询订单详情' })
  getOrder(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Param('order_id') orderId: string,
  ) {
    return this.paymentService.getOrder(gameCode, userId, orderId);
  }

  @Post('balance')
  @ApiOperation({ summary: '查询游戏币余额' })
  getBalance(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
  ) {
    return this.paymentService.getBalance(gameCode, userId);
  }

  @Post('notify')
  @Public()
  @ApiOperation({ summary: '米大师支付回调（公开接口）' })
  notify(@Body() dto: PaymentNotifyDto) {
    return this.paymentService.notify(dto);
  }

  @Get('minor-check')
  @ApiOperation({ summary: '未成年人支付限额校验' })
  minorCheck(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Query() dto: MinorCheckDto,
  ) {
    return this.paymentService.minorCheck(gameCode, userId, dto);
  }
}
