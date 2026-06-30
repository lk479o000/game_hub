import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class AuditMediaDto {
  @ApiProperty({ description: '媒体资源 URL' })
  @IsString()
  media_url: string;

  @ApiProperty({ description: '媒体类型', enum: ['video', 'audio'] })
  @IsIn(['video', 'audio'])
  media_type: string;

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
