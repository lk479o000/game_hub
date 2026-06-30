import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString } from 'class-validator';

export class CreateFeedbackDto {
  @ApiProperty({ description: '反馈类型' })
  @IsString()
  feedback_type: string;

  @ApiPropertyOptional({ description: '标题' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiProperty({ description: '反馈内容' })
  @IsString()
  content: string;

  @ApiPropertyOptional({ description: '图片列表', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional({ description: '联系方式' })
  @IsOptional()
  @IsString()
  contact?: string;
}
