import { requestClient } from '#/api/request';

export namespace AdsApi {
  export interface AdsConfig {
    ad_id: string;
    game_code: string;
    ad_slot: string;
    ad_type: string;
    cooldown_seconds: number;
    daily_max: number;
    reward: any;
    weight: number;
    is_ad_free_disabled: boolean;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateAdsParams {
    game_code: string;
    ad_slot: string;
    ad_type: string;
    cooldown_seconds?: number;
    daily_max?: number;
    reward?: any;
    weight?: number;
    is_ad_free_disabled?: boolean;
    is_enabled?: boolean;
  }

  export interface UpdateAdsParams {
    ad_type?: string;
    cooldown_seconds?: number;
    daily_max?: number;
    reward?: any;
    weight?: number;
    is_ad_free_disabled?: boolean;
    is_enabled?: boolean;
  }
}

/** 广告配置列表 */
export function listAdsApi(params: { game_code?: string }) {
  return requestClient.get<AdsApi.AdsConfig[]>('/admin/ads', { params });
}

/** 创建广告配置 */
export function createAdsApi(data: AdsApi.CreateAdsParams) {
  return requestClient.post<AdsApi.AdsConfig>('/admin/ads', data);
}

/** 更新广告配置 */
export function updateAdsApi(id: string, data: AdsApi.UpdateAdsParams) {
  return requestClient.put<AdsApi.AdsConfig>(`/admin/ads/${id}`, data);
}

/** 删除广告配置 */
export function deleteAdsApi(id: string) {
  return requestClient.delete<{ success: boolean }>(`/admin/ads/${id}`);
}
