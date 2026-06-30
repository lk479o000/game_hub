import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateTaskDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '任务类型' })
  @IsString()
  task_type: string;

  @ApiProperty({ description: '任务编码' })
  @IsString()
  task_code: string;

  @ApiProperty({ description: '任务名称' })
  @IsString()
  task_name: string;

  @ApiProperty({ description: '条件类型' })
  @IsString()
  condition_type: string;

  @ApiProperty({ description: '条件值' })
  @IsObject()
  condition_value: any;

  @ApiProperty({ description: '奖励' })
  @IsObject()
  reward: any;

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsString()
  start_time?: string;

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsString()
  end_time?: string;

  @ApiPropertyOptional({ description: '排序' })
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateTaskDto {
  @ApiPropertyOptional({ description: '任务名称' })
  @IsOptional()
  @IsString()
  task_name?: string;

  @ApiPropertyOptional({ description: '条件类型' })
  @IsOptional()
  @IsString()
  condition_type?: string;

  @ApiPropertyOptional({ description: '条件值' })
  @IsOptional()
  @IsObject()
  condition_value?: any;

  @ApiPropertyOptional({ description: '奖励' })
  @IsOptional()
  @IsObject()
  reward?: any;

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsString()
  start_time?: string;

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsString()
  end_time?: string;

  @ApiPropertyOptional({ description: '排序' })
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class CreateAchievementDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '成就编码' })
  @IsString()
  achievement_code: string;

  @ApiProperty({ description: '成就名称' })
  @IsString()
  achievement_name: string;

  @ApiPropertyOptional({ description: '描述' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ description: '条件类型' })
  @IsString()
  condition_type: string;

  @ApiProperty({ description: '条件值' })
  @IsObject()
  condition_value: any;

  @ApiProperty({ description: '奖励' })
  @IsObject()
  reward: any;

  @ApiPropertyOptional({ description: '图标 URL' })
  @IsOptional()
  @IsString()
  icon_url?: string;

  @ApiPropertyOptional({ description: '排序' })
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateAchievementDto {
  @ApiPropertyOptional({ description: '成就名称' })
  @IsOptional()
  @IsString()
  achievement_name?: string;

  @ApiPropertyOptional({ description: '描述' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: '条件类型' })
  @IsOptional()
  @IsString()
  condition_type?: string;

  @ApiPropertyOptional({ description: '条件值' })
  @IsOptional()
  @IsObject()
  condition_value?: any;

  @ApiPropertyOptional({ description: '奖励' })
  @IsOptional()
  @IsObject()
  reward?: any;

  @ApiPropertyOptional({ description: '图标 URL' })
  @IsOptional()
  @IsString()
  icon_url?: string;

  @ApiPropertyOptional({ description: '排序' })
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
