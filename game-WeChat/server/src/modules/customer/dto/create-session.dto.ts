import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateSessionDto {
  @ApiPropertyOptional({ description: '入口标识' })
  @IsOptional()
  @IsString()
  entry?: string;

  @ApiPropertyOptional({ description: '上下文信息' })
  @IsOptional()
  @IsString()
  context?: string;
}
