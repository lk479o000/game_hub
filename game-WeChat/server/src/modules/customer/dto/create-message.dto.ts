import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateMessageDto {
  @ApiProperty({ description: '会话 ID' })
  @IsString()
  session_id: string;

  @ApiProperty({ description: '消息内容' })
  @IsString()
  content: string;

  @ApiPropertyOptional({ description: '消息类型 (默认 text)' })
  @IsOptional()
  @IsString()
  msg_type?: string;
}
