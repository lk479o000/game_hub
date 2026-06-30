import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString, ValidateNested } from 'class-validator';

class ItemRewardDto {
  @ApiProperty({ description: '道具 ID' })
  @IsString()
  item_id: string;

  @ApiProperty({ description: '数量' })
  @IsInt()
  quantity: number;
}

export class CreateItemDto {
  @ApiProperty({ description: '道具 ID' })
  @IsString()
  item_id: string;

  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '道具名称' })
  @IsString()
  item_name: string;

  @ApiProperty({ description: '道具类型' })
  @IsString()
  item_type: string;

  @ApiPropertyOptional({ description: '稀有度' })
  @IsOptional()
  @IsString()
  rarity?: string;

  @ApiPropertyOptional({ description: '描述' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: '图标 URL' })
  @IsOptional()
  @IsString()
  icon_url?: string;

  @ApiPropertyOptional({ description: '最大堆叠' })
  @IsOptional()
  @IsInt()
  max_stack?: number;

  @ApiPropertyOptional({ description: '是否可出售' })
  @IsOptional()
  @IsBoolean()
  is_sellable?: boolean;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateItemDto {
  @ApiPropertyOptional({ description: '道具名称' })
  @IsOptional()
  @IsString()
  item_name?: string;

  @ApiPropertyOptional({ description: '稀有度' })
  @IsOptional()
  @IsString()
  rarity?: string;

  @ApiPropertyOptional({ description: '描述' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: '图标 URL' })
  @IsOptional()
  @IsString()
  icon_url?: string;

  @ApiPropertyOptional({ description: '最大堆叠' })
  @IsOptional()
  @IsInt()
  max_stack?: number;

  @ApiPropertyOptional({ description: '是否可出售' })
  @IsOptional()
  @IsBoolean()
  is_sellable?: boolean;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class GrantItemDto {
  @ApiProperty({ description: '用户 ID' })
  @IsString()
  user_id: string;

  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '道具 ID' })
  @IsString()
  item_id: string;

  @ApiProperty({ description: '数量' })
  @IsInt()
  quantity: number;

  @ApiPropertyOptional({ description: '原因' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CreateProductDto {
  @ApiProperty({ description: '商品 ID' })
  @IsString()
  product_id: string;

  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '商品名称' })
  @IsString()
  product_name: string;

  @ApiProperty({ description: '商品类型' })
  @IsString()
  product_type: string;

  @ApiPropertyOptional({ description: '支付模式' })
  @IsOptional()
  @IsString()
  pay_mode?: string;

  @ApiPropertyOptional({ description: '米大师商品 ID' })
  @IsOptional()
  @IsString()
  mp_product_id?: string;

  @ApiProperty({ description: '价格' })
  @IsString()
  price: string;

  @ApiProperty({ description: '金额（分）' })
  @IsInt()
  amount_fen: number;

  @ApiProperty({ description: '道具奖励', type: [ItemRewardDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ItemRewardDto)
  item_rewards: ItemRewardDto[];

  @ApiPropertyOptional({ description: '排序' })
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateProductDto {
  @ApiPropertyOptional({ description: '商品名称' })
  @IsOptional()
  @IsString()
  product_name?: string;

  @ApiPropertyOptional({ description: '商品类型' })
  @IsOptional()
  @IsString()
  product_type?: string;

  @ApiPropertyOptional({ description: '支付模式' })
  @IsOptional()
  @IsString()
  pay_mode?: string;

  @ApiPropertyOptional({ description: '米大师商品 ID' })
  @IsOptional()
  @IsString()
  mp_product_id?: string;

  @ApiPropertyOptional({ description: '价格' })
  @IsOptional()
  @IsString()
  price?: string;

  @ApiPropertyOptional({ description: '金额（分）' })
  @IsOptional()
  @IsInt()
  amount_fen?: number;

  @ApiPropertyOptional({ description: '道具奖励', type: [ItemRewardDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ItemRewardDto)
  item_rewards?: ItemRewardDto[];

  @ApiPropertyOptional({ description: '排序' })
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
