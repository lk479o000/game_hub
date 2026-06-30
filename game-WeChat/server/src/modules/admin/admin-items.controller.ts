import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { AdminItemsService } from './admin-items.service';
import {
  CreateItemDto,
  UpdateItemDto,
  GrantItemDto,
  CreateProductDto,
  UpdateProductDto,
} from './dto/admin-items.dto';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminItemsController {
  constructor(private readonly adminItemsService: AdminItemsService) {}

  @Get('items')
  @ApiOperation({ summary: '道具列表' })
  async listItems(@Query() query: { game_code?: string; item_type?: string }) {
    return this.adminItemsService.listItems(query);
  }

  @Post('items')
  @ApiOperation({ summary: '创建道具' })
  async createItem(@Body() dto: CreateItemDto, @CurrentUser() user: JwtPayload) {
    return this.adminItemsService.createItem(dto, user.adminId!, user.username!);
  }

  @Put('items/:id')
  @ApiOperation({ summary: '更新道具' })
  async updateItem(
    @Param('id') id: string,
    @Body() dto: UpdateItemDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminItemsService.updateItem(id, dto, user.adminId!, user.username!);
  }

  @Delete('items/:id')
  @ApiOperation({ summary: '删除道具' })
  async removeItem(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminItemsService.removeItem(id, user.adminId!, user.username!);
  }

  @Post('items/grant')
  @ApiOperation({ summary: '发放道具给用户' })
  async grantItem(@Body() dto: GrantItemDto, @CurrentUser() user: JwtPayload) {
    return this.adminItemsService.grantItem(dto, user.adminId!, user.username!);
  }

  @Get('products')
  @ApiOperation({ summary: '商品列表' })
  async listProducts(@Query() query: { game_code?: string; product_type?: string }) {
    return this.adminItemsService.listProducts(query);
  }

  @Post('products')
  @ApiOperation({ summary: '创建商品' })
  async createProduct(@Body() dto: CreateProductDto, @CurrentUser() user: JwtPayload) {
    return this.adminItemsService.createProduct(dto, user.adminId!, user.username!);
  }

  @Put('products/:id')
  @ApiOperation({ summary: '更新商品' })
  async updateProduct(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminItemsService.updateProduct(id, dto, user.adminId!, user.username!);
  }

  @Delete('products/:id')
  @ApiOperation({ summary: '删除商品' })
  async removeProduct(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminItemsService.removeProduct(id, user.adminId!, user.username!);
  }
}
