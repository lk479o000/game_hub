import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class MinorCheckDto {
  @ApiPropertyOptional({ description: '商品ID' })
  @IsOptional()
  @IsString()
  product_id?: string;
}
