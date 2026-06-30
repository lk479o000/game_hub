import { requestClient } from '#/api/request';

export namespace ItemsApi {
  export interface Item {
    item_id: string;
    game_code: string;
    item_name: string;
    item_type: string;
    rarity: string;
    description: string;
    icon_url: string;
    max_stack: number;
    is_sellable: boolean;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateItemParams {
    item_id: string;
    game_code: string;
    item_name: string;
    item_type: string;
    rarity?: string;
    description?: string;
    icon_url?: string;
    max_stack?: number;
    is_sellable?: boolean;
    is_enabled?: boolean;
  }

  export interface UpdateItemParams {
    item_name?: string;
    rarity?: string;
    description?: string;
    icon_url?: string;
    max_stack?: number;
    is_sellable?: boolean;
    is_enabled?: boolean;
  }

  export interface GrantItemParams {
    user_id: string;
    game_code: string;
    item_id: string;
    quantity: number;
    reason?: string;
  }

  export interface ItemReward {
    item_id: string;
    quantity: number;
  }

  export interface Product {
    product_id: string;
    game_code: string;
    product_name: string;
    product_type: string;
    pay_mode: string;
    mp_product_id: string;
    price: string;
    amount_fen: number;
    item_rewards: ItemReward[];
    sort_order: number;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateProductParams {
    product_id: string;
    game_code: string;
    product_name: string;
    product_type: string;
    pay_mode?: string;
    mp_product_id?: string;
    price: string;
    amount_fen: number;
    item_rewards: ItemReward[];
    sort_order?: number;
    is_enabled?: boolean;
  }

  export interface UpdateProductParams {
    product_name?: string;
    product_type?: string;
    pay_mode?: string;
    mp_product_id?: string;
    price?: string;
    amount_fen?: number;
    item_rewards?: ItemReward[];
    sort_order?: number;
    is_enabled?: boolean;
  }
}

/** 道具列表 */
export function listItemsApi(params: { game_code?: string; item_type?: string }) {
  return requestClient.get<ItemsApi.Item[]>('/admin/items', { params });
}

/** 创建道具 */
export function createItemApi(data: ItemsApi.CreateItemParams) {
  return requestClient.post<ItemsApi.Item>('/admin/items', data);
}

/** 更新道具 */
export function updateItemApi(id: string, data: ItemsApi.UpdateItemParams) {
  return requestClient.put<ItemsApi.Item>(`/admin/items/${id}`, data);
}

/** 删除道具 */
export function deleteItemApi(id: string) {
  return requestClient.delete<{ success: boolean }>(`/admin/items/${id}`);
}

/** 发放道具给用户 */
export function grantItemApi(data: ItemsApi.GrantItemParams) {
  return requestClient.post<{ success: boolean }>('/admin/items/grant', data);
}

/** 商品列表 */
export function listProductsApi(params: {
  game_code?: string;
  product_type?: string;
}) {
  return requestClient.get<ItemsApi.Product[]>('/admin/products', { params });
}

/** 创建商品 */
export function createProductApi(data: ItemsApi.CreateProductParams) {
  return requestClient.post<ItemsApi.Product>('/admin/products', data);
}

/** 更新商品 */
export function updateProductApi(id: string, data: ItemsApi.UpdateProductParams) {
  return requestClient.put<ItemsApi.Product>(`/admin/products/${id}`, data);
}

/** 删除商品 */
export function deleteProductApi(id: string) {
  return requestClient.delete<{ success: boolean }>(`/admin/products/${id}`);
}
