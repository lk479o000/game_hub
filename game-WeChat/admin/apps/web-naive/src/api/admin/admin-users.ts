import { requestClient } from '#/api/request';
import type { PaginatedResult, PaginationParams } from './types';

export namespace AdminUsersApi {
  export interface AdminUser {
    admin_id: string;
    username: string;
    real_name: string;
    email: string;
    phone: string;
    avatar: string;
    roles: string[];
    status: number;
    last_login_at: string;
    last_login_ip: string;
    created_at: string;
    updated_at: string;
  }

  export interface CreateAdminUserParams {
    username: string;
    password: string;
    real_name?: string;
    email?: string;
    phone?: string;
    roles?: string[];
  }

  export interface UpdateAdminUserParams {
    real_name?: string;
    email?: string;
    phone?: string;
    roles?: string[];
    status?: number;
  }

  export interface AdminRole {
    role_id: string;
    role_code: string;
    role_name: string;
    permissions: any;
    remark: string;
    status: number;
    created_at: string;
    updated_at: string;
  }

  export interface CreateAdminRoleParams {
    role_code: string;
    role_name: string;
    permissions?: any;
    remark?: string;
  }

  export interface UpdateAdminRoleParams {
    role_name?: string;
    permissions?: any;
    remark?: string;
    status?: number;
  }
}

/** 管理员列表 */
export function listAdminUsersApi(params: PaginationParams & { keyword?: string }) {
  return requestClient.get<PaginatedResult<AdminUsersApi.AdminUser>>(
    '/admin/admin-users',
    { params },
  );
}

/** 创建管理员 */
export function createAdminUserApi(data: AdminUsersApi.CreateAdminUserParams) {
  return requestClient.post<AdminUsersApi.AdminUser>('/admin/admin-users', data);
}

/** 管理员详情 */
export function getAdminUserApi(id: string) {
  return requestClient.get<AdminUsersApi.AdminUser>(`/admin/admin-users/${id}`);
}

/** 更新管理员 */
export function updateAdminUserApi(id: string, data: AdminUsersApi.UpdateAdminUserParams) {
  return requestClient.put<AdminUsersApi.AdminUser>(`/admin/admin-users/${id}`, data);
}

/** 删除管理员 */
export function deleteAdminUserApi(id: string) {
  return requestClient.delete<{ success: boolean }>(`/admin/admin-users/${id}`);
}

/** 重置管理员密码 */
export function resetAdminUserPasswordApi(id: string, password: string) {
  return requestClient.put<{ success: boolean }>(
    `/admin/admin-users/${id}/password`,
    { password },
  );
}

/** 角色列表 */
export function listAdminRolesApi() {
  return requestClient.get<AdminUsersApi.AdminRole[]>('/admin/admin-roles');
}

/** 创建角色 */
export function createAdminRoleApi(data: AdminUsersApi.CreateAdminRoleParams) {
  return requestClient.post<AdminUsersApi.AdminRole>('/admin/admin-roles', data);
}

/** 更新角色 */
export function updateAdminRoleApi(id: string, data: AdminUsersApi.UpdateAdminRoleParams) {
  return requestClient.put<AdminUsersApi.AdminRole>(`/admin/admin-roles/${id}`, data);
}

/** 删除角色 */
export function deleteAdminRoleApi(id: string) {
  return requestClient.delete<{ success: boolean }>(`/admin/admin-roles/${id}`);
}
