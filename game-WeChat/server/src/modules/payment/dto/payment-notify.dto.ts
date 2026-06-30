import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class PaymentNotifyDto {
  @ApiProperty({ description: '米大师订单号' })
  @IsString()
  bill_no: string;

  @ApiProperty({ description: '支付类型' })
  @IsString()
  pay_type: string;

  @ApiProperty({ description: '用户ID' })
  @IsString()
  user_id: string;

  @ApiProperty({ description: '签名' })
  @IsString()
  signature: string;
}
