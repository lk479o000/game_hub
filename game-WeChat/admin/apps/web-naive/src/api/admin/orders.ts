import { requestClient } from '#/api/request';
import type { PaginatedResult, PaginationParams } from './types';

export namespace OrdersApi {
  export interface Order {
    order_id: string;
    game_code: string;
    user_id: string;
    product_id: string;
    product_name: string;
    amount_fen: number;
    status: string;
    pay_mode: string;
    mp_order_id: string;
    paid_at: string;
    refund_amount_fen: number;
    refund_reason: string;
    refunded_at: string;
    created_at: string;
    updated_at: string;
  }

  export interface ListParams extends PaginationParams {
    game_code?: string;
    status?: string;
    user_id?: string;
    start_date?: string;
    end_date?: string;
  }
}

/** 订单列表 */
export function listOrdersApi(params: OrdersApi.ListParams) {
  return requestClient.get<PaginatedResult<OrdersApi.Order>>('/admin/orders', {
    params,
  });
}

/** 订单详情 */
export function getOrderApi(id: string) {
  return requestClient.get<OrdersApi.Order>(`/admin/orders/${id}`);
}

/** 订单退款 */
export function refundOrderApi(id: string, reason: string) {
  return requestClient.post<{ success: boolean }>(
    `/admin/orders/${id}/refund`,
    { reason },
  );
}
