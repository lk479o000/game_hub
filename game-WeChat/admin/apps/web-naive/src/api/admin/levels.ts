import { requestClient } from '#/api/request';
import type { PaginatedResult, PaginationParams } from './types';

export namespace LevelsApi {
  export interface LevelConfig {
    level_id: string;
    game_code: string;
    level_name: string;
    level_index: number;
    difficulty: number;
    level_data: any;
    score_rules: any;
    star_rules: any;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateLevelParams {
    game_code: string;
    level_id: string;
    level_name: string;
    level_index: number;
    difficulty?: number;
    level_data: any;
    score_rules?: any;
    star_rules?: any;
    is_enabled?: boolean;
  }

  export interface UpdateLevelParams {
    level_name?: string;
    level_index?: number;
    difficulty?: number;
    level_data?: any;
    score_rules?: any;
    star_rules?: any;
    is_enabled?: boolean;
  }

  export interface BatchLevelItem {
    level_id: string;
    level_name: string;
    level_index: number;
    difficulty?: number;
    level_data: any;
    score_rules?: any;
    star_rules?: any;
    is_enabled?: boolean;
  }

  export interface BatchLevelParams {
    game_code: string;
    levels: BatchLevelItem[];
  }
}

/** 关卡配置列表 */
export function listLevelsApi(params: PaginationParams & { game_code?: string }) {
  return requestClient.get<PaginatedResult<LevelsApi.LevelConfig>>(
    '/admin/levels',
    { params },
  );
}

/** 创建关卡配置 */
export function createLevelApi(data: LevelsApi.CreateLevelParams) {
  return requestClient.post<LevelsApi.LevelConfig>('/admin/levels', data);
}

/** 批量导入关卡 */
export function batchCreateLevelsApi(data: LevelsApi.BatchLevelParams) {
  return requestClient.post<{ success: boolean; count: number }>(
    '/admin/levels/batch',
    data,
  );
}

/** 关卡配置详情 */
export function getLevelApi(id: string) {
  return requestClient.get<LevelsApi.LevelConfig>(`/admin/levels/${id}`);
}

/** 更新关卡配置 */
export function updateLevelApi(id: string, data: LevelsApi.UpdateLevelParams) {
  return requestClient.put<LevelsApi.LevelConfig>(`/admin/levels/${id}`, data);
}

/** 删除关卡配置 */
export function deleteLevelApi(id: string) {
  return requestClient.delete<{ success: boolean }>(`/admin/levels/${id}`);
}
