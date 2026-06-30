import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class RefundOrderDto {
  @ApiProperty({ description: '退款原因' })
  @IsString()
  reason: string;
}
