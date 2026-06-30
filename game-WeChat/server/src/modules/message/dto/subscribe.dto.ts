import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Min } from 'class-validator';

export class SubscribeDto {
  @ApiProperty({ description: '订阅模板 ID' })
  @IsString()
  template_id: string;

  @ApiProperty({ description: '订阅次数' })
  @IsInt()
  @Min(1)
  subscribe_count: number;
}
