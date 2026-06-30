import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateOrderDto {
  @ApiProperty({ description: '商品ID', example: 'coin_60' })
  @IsString()
  product_id: string;

  @ApiProperty({ description: '幂等键（防重复下单）' })
  @IsString()
  idempotent_key: string;

  @ApiPropertyOptional({ description: '支付模式（覆盖商品默认）', example: 'goods' })
  @IsOptional()
  @IsString()
  pay_mode?: string;
}
