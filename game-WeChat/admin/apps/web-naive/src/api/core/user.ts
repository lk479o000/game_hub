import type { UserInfo } from '@vben/types';

import { requestClient } from '#/api/request';

/**
 * 获取当前管理员信息
 * 后端路由：GET /v1/admin/auth/profile
 * 后端返回 snake_case，这里转换为前端 UserInfo 结构
 */
export async function getUserInfoApi() {
  const raw = await requestClient.get<{
    admin_id: string;
    username: string;
    real_name: string;
    email: string;
    phone: string;
    avatar: string;
    roles: string[];
    status: number;
    last_login_at: string;
    created_at: string;
  }>('/admin/auth/profile');

  const userInfo: UserInfo = {
    userId: raw.admin_id,
    username: raw.username,
    realName: raw.real_name,
    avatar: raw.avatar || '',
    roles: raw.roles ?? [],
    desc: `管理员 · ${raw.username}`,
    homePath: '/analytics',
    token: '',
  };

  return userInfo;
}
