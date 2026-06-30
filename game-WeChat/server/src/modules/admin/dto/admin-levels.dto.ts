import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString, ValidateNested } from 'class-validator';

export class CreateLevelDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '关卡 ID' })
  @IsString()
  level_id: string;

  @ApiProperty({ description: '关卡名称' })
  @IsString()
  level_name: string;

  @ApiProperty({ description: '关卡序号' })
  @IsInt()
  level_index: number;

  @ApiPropertyOptional({ description: '难度' })
  @IsOptional()
  @IsInt()
  difficulty?: number;

  @ApiProperty({ description: '关卡数据' })
  @IsObject()
  level_data: any;

  @ApiPropertyOptional({ description: '分数规则' })
  @IsOptional()
  @IsObject()
  score_rules?: any;

  @ApiPropertyOptional({ description: '星级规则' })
  @IsOptional()
  @IsObject()
  star_rules?: any;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateLevelDto {
  @ApiPropertyOptional({ description: '关卡名称' })
  @IsOptional()
  @IsString()
  level_name?: string;

  @ApiPropertyOptional({ description: '关卡序号' })
  @IsOptional()
  @IsInt()
  level_index?: number;

  @ApiPropertyOptional({ description: '难度' })
  @IsOptional()
  @IsInt()
  difficulty?: number;

  @ApiPropertyOptional({ description: '关卡数据' })
  @IsOptional()
  @IsObject()
  level_data?: any;

  @ApiPropertyOptional({ description: '分数规则' })
  @IsOptional()
  @IsObject()
  score_rules?: any;

  @ApiPropertyOptional({ description: '星级规则' })
  @IsOptional()
  @IsObject()
  star_rules?: any;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class BatchLevelItemDto {
  @ApiProperty({ description: '关卡 ID' })
  @IsString()
  level_id: string;

  @ApiProperty({ description: '关卡名称' })
  @IsString()
  level_name: string;

  @ApiProperty({ description: '关卡序号' })
  @IsInt()
  level_index: number;

  @ApiPropertyOptional({ description: '难度' })
  @IsOptional()
  @IsInt()
  difficulty?: number;

  @ApiProperty({ description: '关卡数据' })
  @IsObject()
  level_data: any;

  @ApiPropertyOptional({ description: '分数规则' })
  @IsOptional()
  @IsObject()
  score_rules?: any;

  @ApiPropertyOptional({ description: '星级规则' })
  @IsOptional()
  @IsObject()
  star_rules?: any;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class BatchLevelDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '关卡列表', type: [BatchLevelItemDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => BatchLevelItemDto)
  levels: BatchLevelItemDto[];
}
