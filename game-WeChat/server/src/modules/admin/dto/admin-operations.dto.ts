import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateAnnouncementDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '标题' })
  @IsString()
  title: string;

  @ApiProperty({ description: '内容' })
  @IsString()
  content: string;

  @ApiPropertyOptional({ description: '图片 URL' })
  @IsOptional()
  @IsString()
  image_url?: string;

  @ApiPropertyOptional({ description: '优先级' })
  @IsOptional()
  @IsInt()
  priority?: number;

  @ApiProperty({ description: '开始时间' })
  @IsString()
  start_time: string;

  @ApiProperty({ description: '结束时间' })
  @IsString()
  end_time: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateAnnouncementDto {
  @ApiPropertyOptional({ description: '标题' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ description: '内容' })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional({ description: '图片 URL' })
  @IsOptional()
  @IsString()
  image_url?: string;

  @ApiPropertyOptional({ description: '优先级' })
  @IsOptional()
  @IsInt()
  priority?: number;

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsString()
  start_time?: string;

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsString()
  end_time?: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class SendMailDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '用户 ID 列表', type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  user_ids: string[];

  @ApiProperty({ description: '标题' })
  @IsString()
  title: string;

  @ApiProperty({ description: '内容' })
  @IsString()
  content: string;

  @ApiPropertyOptional({ description: '奖励' })
  @IsOptional()
  @IsObject()
  reward?: any;
}

export class CreateVersionDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '平台' })
  @IsString()
  platform: string;

  @ApiProperty({ description: '最低版本' })
  @IsString()
  min_version: string;

  @ApiProperty({ description: '最新版本' })
  @IsString()
  latest_version: string;

  @ApiPropertyOptional({ description: '更新标题' })
  @IsOptional()
  @IsString()
  update_title?: string;

  @ApiPropertyOptional({ description: '更新内容' })
  @IsOptional()
  @IsString()
  update_content?: string;

  @ApiPropertyOptional({ description: '是否强制更新' })
  @IsOptional()
  @IsBoolean()
  force_update?: boolean;

  @ApiPropertyOptional({ description: '热更新 URL' })
  @IsOptional()
  @IsString()
  hot_update_url?: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateVersionDto {
  @ApiPropertyOptional({ description: '最低版本' })
  @IsOptional()
  @IsString()
  min_version?: string;

  @ApiPropertyOptional({ description: '最新版本' })
  @IsOptional()
  @IsString()
  latest_version?: string;

  @ApiPropertyOptional({ description: '更新标题' })
  @IsOptional()
  @IsString()
  update_title?: string;

  @ApiPropertyOptional({ description: '更新内容' })
  @IsOptional()
  @IsString()
  update_content?: string;

  @ApiPropertyOptional({ description: '是否强制更新' })
  @IsOptional()
  @IsBoolean()
  force_update?: boolean;

  @ApiPropertyOptional({ description: '热更新 URL' })
  @IsOptional()
  @IsString()
  hot_update_url?: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class CreateAbExperimentDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '实验编码' })
  @IsString()
  experiment_code: string;

  @ApiPropertyOptional({ description: '实验名称' })
  @IsOptional()
  @IsString()
  experiment_name?: string;

  @ApiProperty({ description: '分组配置' })
  @IsObject()
  groups: any;

  @ApiProperty({ description: '开始时间' })
  @IsString()
  start_time: string;

  @ApiProperty({ description: '结束时间' })
  @IsString()
  end_time: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateAbExperimentDto {
  @ApiPropertyOptional({ description: '实验名称' })
  @IsOptional()
  @IsString()
  experiment_name?: string;

  @ApiPropertyOptional({ description: '分组配置' })
  @IsOptional()
  @IsObject()
  groups?: any;

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsString()
  start_time?: string;

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsString()
  end_time?: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class CreateGrayRuleDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '规则名称' })
  @IsString()
  rule_name: string;

  @ApiProperty({ description: '目标类型' })
  @IsString()
  target_type: string;

  @ApiPropertyOptional({ description: '目标版本' })
  @IsOptional()
  @IsString()
  target_version?: string;

  @ApiProperty({ description: '维度' })
  @IsString()
  dimension: string;

  @ApiPropertyOptional({ description: '维度值' })
  @IsOptional()
  @IsObject()
  dimension_value?: any;

  @ApiPropertyOptional({ description: '灰度百分比' })
  @IsOptional()
  @IsInt()
  gray_percent?: number;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsString()
  start_time?: string;

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsString()
  end_time?: string;
}

export class UpdateGrayRuleDto {
  @ApiPropertyOptional({ description: '规则名称' })
  @IsOptional()
  @IsString()
  rule_name?: string;

  @ApiPropertyOptional({ description: '目标类型' })
  @IsOptional()
  @IsString()
  target_type?: string;

  @ApiPropertyOptional({ description: '目标版本' })
  @IsOptional()
  @IsString()
  target_version?: string;

  @ApiPropertyOptional({ description: '维度' })
  @IsOptional()
  @IsString()
  dimension?: string;

  @ApiPropertyOptional({ description: '维度值' })
  @IsOptional()
  @IsObject()
  dimension_value?: any;

  @ApiPropertyOptional({ description: '灰度百分比' })
  @IsOptional()
  @IsInt()
  gray_percent?: number;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsString()
  start_time?: string;

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsString()
  end_time?: string;
}

export class CreateResourceDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '资源类型' })
  @IsString()
  resource_type: string;

  @ApiPropertyOptional({ description: '资源名称' })
  @IsOptional()
  @IsString()
  resource_name?: string;

  @ApiProperty({ description: '版本' })
  @IsString()
  version: string;

  @ApiProperty({ description: '下载 URL' })
  @IsString()
  download_url: string;

  @ApiProperty({ description: 'MD5' })
  @IsString()
  md5: string;

  @ApiPropertyOptional({ description: '大小（字节）' })
  @IsOptional()
  @IsInt()
  size_bytes?: number;

  @ApiPropertyOptional({ description: '最低客户端版本' })
  @IsOptional()
  @IsString()
  min_client_version?: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateResourceDto {
  @ApiPropertyOptional({ description: '资源类型' })
  @IsOptional()
  @IsString()
  resource_type?: string;

  @ApiPropertyOptional({ description: '资源名称' })
  @IsOptional()
  @IsString()
  resource_name?: string;

  @ApiPropertyOptional({ description: '版本' })
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional({ description: '下载 URL' })
  @IsOptional()
  @IsString()
  download_url?: string;

  @ApiPropertyOptional({ description: 'MD5' })
  @IsOptional()
  @IsString()
  md5?: string;

  @ApiPropertyOptional({ description: '大小（字节）' })
  @IsOptional()
  @IsInt()
  size_bytes?: number;

  @ApiPropertyOptional({ description: '最低客户端版本' })
  @IsOptional()
  @IsString()
  min_client_version?: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class CreateLiveTaskDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '任务名称' })
  @IsString()
  task_name: string;

  @ApiProperty({ description: '任务类型' })
  @IsString()
  task_type: string;

  @ApiProperty({ description: '目标值' })
  @IsInt()
  target_value: number;

  @ApiProperty({ description: '奖励' })
  @IsObject()
  reward: any;

  @ApiProperty({ description: '开始时间' })
  @IsString()
  start_time: string;

  @ApiProperty({ description: '结束时间' })
  @IsString()
  end_time: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateLiveTaskDto {
  @ApiPropertyOptional({ description: '任务名称' })
  @IsOptional()
  @IsString()
  task_name?: string;

  @ApiPropertyOptional({ description: '任务类型' })
  @IsOptional()
  @IsString()
  task_type?: string;

  @ApiPropertyOptional({ description: '目标值' })
  @IsOptional()
  @IsInt()
  target_value?: number;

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

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class CreateSubscribeTemplateDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '模板编码' })
  @IsString()
  template_code: string;

  @ApiProperty({ description: '模板名称' })
  @IsString()
  template_name: string;

  @ApiPropertyOptional({ description: '场景' })
  @IsOptional()
  @IsString()
  scene?: string;

  @ApiPropertyOptional({ description: '是否长期' })
  @IsOptional()
  @IsBoolean()
  is_long_term?: boolean;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateSubscribeTemplateDto {
  @ApiPropertyOptional({ description: '模板名称' })
  @IsOptional()
  @IsString()
  template_name?: string;

  @ApiPropertyOptional({ description: '场景' })
  @IsOptional()
  @IsString()
  scene?: string;

  @ApiPropertyOptional({ description: '是否长期' })
  @IsOptional()
  @IsBoolean()
  is_long_term?: boolean;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
