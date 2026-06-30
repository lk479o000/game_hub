import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class AuditImageDto {
  @ApiProperty({ description: '图片 URL' })
  @IsString()
  image_url: string;

  @ApiProperty({ description: '场景值 (1-8)', example: 1 })
  @IsInt()
  @Min(1)
  @Max(8)
  scene: number;

  @ApiPropertyOptional({ description: '用户 openid' })
  @IsOptional()
  @IsString()
  openid?: string;
}
