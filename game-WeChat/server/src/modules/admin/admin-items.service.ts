import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { AuditLogService } from './audit-log.service';
import { ItemsService } from '../items/items.service';
import {
  CreateItemDto,
  UpdateItemDto,
  GrantItemDto,
  CreateProductDto,
  UpdateProductDto,
} from './dto/admin-items.dto';

@Injectable()
export class AdminItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly itemsService: ItemsService,
  ) {}

  // ============ Items ============

  async listItems(query: { game_code?: string; item_type?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    if (query.item_type) where.itemType = query.item_type;

    const list = await this.prisma.item.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { itemType: 'asc' }, { itemId: 'asc' }],
    });

    return list.map((i) => this.formatItem(i));
  }

  async createItem(dto: CreateItemDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.item.findUnique({
      where: { gameCode_itemId: { gameCode: dto.game_code, itemId: dto.item_id } },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '道具已存在');

    const item = await this.prisma.item.create({
      data: {
        itemId: dto.item_id,
        gameCode: dto.game_code,
        itemName: dto.item_name,
        itemType: dto.item_type,
        rarity: dto.rarity,
        description: dto.description,
        iconUrl: dto.icon_url,
        maxStack: dto.max_stack ?? 999999,
        isSellable: dto.is_sellable ? 1 : 0,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'item',
      `${item.gameCode}:${item.itemId}`,
      null,
      this.formatItem(item),
      dto.game_code,
    );

    return this.formatItem(item);
  }

  async updateItem(id: string, dto: UpdateItemDto, operatorId: string, operatorName: string) {
    const [gameCode, itemId] = id.split(':');
    const before = await this.prisma.item.findUnique({
      where: { gameCode_itemId: { gameCode, itemId } },
    });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '道具不存在');

    const data: any = {};
    if (dto.item_name !== undefined) data.itemName = dto.item_name;
    if (dto.rarity !== undefined) data.rarity = dto.rarity;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.icon_url !== undefined) data.iconUrl = dto.icon_url;
    if (dto.max_stack !== undefined) data.maxStack = dto.max_stack;
    if (dto.is_sellable !== undefined) data.isSellable = dto.is_sellable ? 1 : 0;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const item = await this.prisma.item.update({
      where: { gameCode_itemId: { gameCode, itemId } },
      data,
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'item',
      id,
      this.formatItem(before),
      this.formatItem(item),
      gameCode,
    );

    return this.formatItem(item);
  }

  async removeItem(id: string, operatorId: string, operatorName: string) {
    const [gameCode, itemId] = id.split(':');
    const before = await this.prisma.item.findUnique({
      where: { gameCode_itemId: { gameCode, itemId } },
    });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '道具不存在');

    await this.prisma.item.delete({ where: { gameCode_itemId: { gameCode, itemId } } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'item',
      id,
      this.formatItem(before),
      null,
      gameCode,
    );

    return { success: true };
  }

  async grantItem(dto: GrantItemDto, operatorId: string, operatorName: string) {
    const result = await this.itemsService.grantItem(
      dto.user_id,
      dto.game_code,
      dto.item_id,
      dto.quantity,
      'admin',
      operatorId,
    );

    await this.auditLog.log(
      operatorId,
      operatorName,
      'grant_item',
      'user_item',
      dto.user_id,
      null,
      { item_id: dto.item_id, quantity: dto.quantity, reason: dto.reason, balance: result.balance },
      dto.game_code,
    );

    return { ...result, reason: dto.reason };
  }

  // ============ Products ============

  async listProducts(query: { game_code?: string; product_type?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    if (query.product_type) where.productType = query.product_type;

    const list = await this.prisma.product.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { sortOrder: 'asc' }, { productId: 'asc' }],
    });

    return list.map((p) => this.formatProduct(p));
  }

  async createProduct(dto: CreateProductDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.product.findUnique({
      where: { gameCode_productId: { gameCode: dto.game_code, productId: dto.product_id } },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '商品已存在');

    const product = await this.prisma.product.create({
      data: {
        productId: dto.product_id,
        gameCode: dto.game_code,
        productName: dto.product_name,
        productType: dto.product_type,
        payMode: dto.pay_mode ?? 'goods',
        mpProductId: dto.mp_product_id,
        price: dto.price,
        amountFen: dto.amount_fen,
        itemRewards: dto.item_rewards as any,
        sortOrder: dto.sort_order ?? 0,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'product',
      `${product.gameCode}:${product.productId}`,
      null,
      this.formatProduct(product),
      dto.game_code,
    );

    return this.formatProduct(product);
  }

  async updateProduct(id: string, dto: UpdateProductDto, operatorId: string, operatorName: string) {
    const [gameCode, productId] = id.split(':');
    const before = await this.prisma.product.findUnique({
      where: { gameCode_productId: { gameCode, productId } },
    });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '商品不存在');

    const data: any = {};
    if (dto.product_name !== undefined) data.productName = dto.product_name;
    if (dto.product_type !== undefined) data.productType = dto.product_type;
    if (dto.pay_mode !== undefined) data.payMode = dto.pay_mode;
    if (dto.mp_product_id !== undefined) data.mpProductId = dto.mp_product_id;
    if (dto.price !== undefined) data.price = dto.price;
    if (dto.amount_fen !== undefined) data.amountFen = dto.amount_fen;
    if (dto.item_rewards !== undefined) data.itemRewards = dto.item_rewards;
    if (dto.sort_order !== undefined) data.sortOrder = dto.sort_order;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const product = await this.prisma.product.update({
      where: { gameCode_productId: { gameCode, productId } },
      data,
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'product',
      id,
      this.formatProduct(before),
      this.formatProduct(product),
      gameCode,
    );

    return this.formatProduct(product);
  }

  async removeProduct(id: string, operatorId: string, operatorName: string) {
    const [gameCode, productId] = id.split(':');
    const before = await this.prisma.product.findUnique({
      where: { gameCode_productId: { gameCode, productId } },
    });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '商品不存在');

    await this.prisma.product.delete({ where: { gameCode_productId: { gameCode, productId } } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'product',
      id,
      this.formatProduct(before),
      null,
      gameCode,
    );

    return { success: true };
  }

  private formatItem(i: any) {
    return {
      item_id: i.itemId,
      game_code: i.gameCode,
      item_name: i.itemName,
      item_type: i.itemType,
      rarity: i.rarity,
      description: i.description,
      icon_url: i.iconUrl,
      max_stack: i.maxStack,
      is_sellable: i.isSellable,
      is_enabled: i.isEnabled,
      created_at: i.createdAt,
      updated_at: i.updatedAt,
    };
  }

  private formatProduct(p: any) {
    return {
      product_id: p.productId,
      game_code: p.gameCode,
      product_name: p.productName,
      product_type: p.productType,
      pay_mode: p.payMode,
      mp_product_id: p.mpProductId,
      price: p.price,
      amount_fen: p.amountFen,
      item_rewards: p.itemRewards,
      sort_order: p.sortOrder,
      is_enabled: p.isEnabled,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
    };
  }
}
