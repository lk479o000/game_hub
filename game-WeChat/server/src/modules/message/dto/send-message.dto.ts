import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString } from 'class-validator';

export class SendMessageDto {
  @ApiProperty({ description: '接收用户 ID' })
  @IsString()
  user_id: string;

  @ApiProperty({ description: '订阅模板 ID' })
  @IsString()
  template_id: string;

  @ApiProperty({ description: '消息内容' })
  @IsObject()
  content: Record<string, any>;

  @ApiPropertyOptional({ description: '跳转页面' })
  @IsOptional()
  @IsString()
  page?: string;
}
