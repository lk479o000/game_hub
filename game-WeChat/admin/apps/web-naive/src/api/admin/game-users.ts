import { requestClient } from '#/api/request';
import type { PaginatedResult, PaginationParams } from './types';

export namespace GameUsersApi {
  export interface GameUser {
    user_id: string;
    game_code: string;
    openid_hash: string;
    unionid_hash: string;
    nickname: string;
    avatar_url: string;
    gender: number;
    country: string;
    province: string;
    city: string;
    region_code: string;
    is_minor: boolean;
    realname_status: string;
    status: number;
    ban_reason: string;
    ban_until: string;
    ad_free_expire_time: string;
    last_login_at: string;
    created_at: string;
    updated_at: string;
  }

  export interface UpdateGameUserParams {
    nickname?: string;
    avatar_url?: string;
    status?: number;
    ad_free_expire_time?: string;
    region_code?: string;
  }

  export interface ListParams extends PaginationParams {
    game_code?: string;
    keyword?: string;
    status?: string;
    is_minor?: string;
  }
}

/** 游戏用户列表 */
export function listGameUsersApi(params: GameUsersApi.ListParams) {
  return requestClient.get<PaginatedResult<GameUsersApi.GameUser>>(
    '/admin/users',
    { params },
  );
}

/** 游戏用户详情 */
export function getGameUserApi(id: string) {
  return requestClient.get<GameUsersApi.GameUser>(`/admin/users/${id}`);
}

/** 更新游戏用户 */
export function updateGameUserApi(id: string, data: GameUsersApi.UpdateGameUserParams) {
  return requestClient.put<GameUsersApi.GameUser>(`/admin/users/${id}`, data);
}

/** 封禁用户 */
export function banGameUserApi(id: string, reason?: string) {
  return requestClient.post<{ success: boolean }>(`/admin/users/${id}/ban`, {
    reason,
  });
}

/** 解封用户 */
export function unbanGameUserApi(id: string) {
  return requestClient.post<{ success: boolean }>(`/admin/users/${id}/unban`);
}
