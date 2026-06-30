import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class ReportTaskDto {
  @ApiProperty({ description: '当前进度（分钟）' })
  @IsInt()
  @Min(0)
  progress: number;

  @ApiPropertyOptional({ description: '直播会话 ID' })
  @IsOptional()
  @IsString()
  live_session_id?: string;
}
