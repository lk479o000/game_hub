import { baseRequestClient, requestClient } from '#/api/request';

export namespace AuthApi {
  /** 登录接口参数 */
  export interface LoginParams {
    password?: string;
    username?: string;
  }

  /** 登录接口返回值（后端 snake_case） */
  export interface LoginResult {
    access_token: string;
    expires_in: number;
    admin: {
      admin_id: string;
      username: string;
      real_name: string;
      roles: string[];
    };
  }

  /** 前端使用的登录返回值（camelCase） */
  export interface LoginResultNormalized {
    accessToken: string;
    expiresIn: number;
    admin: {
      adminId: string;
      username: string;
      realName: string;
      roles: string[];
    };
  }

  export interface RefreshTokenResult {
    data: string;
    status: number;
  }
}

/**
 * 管理员登录
 * 后端路由：POST /v1/admin/auth/login
 */
export async function loginApi(data: AuthApi.LoginParams) {
  const raw = await requestClient.post<AuthApi.LoginResult>(
    '/admin/auth/login',
    data,
  );
  // 后端返回 snake_case，转换为前端使用的 camelCase
  const normalized: AuthApi.LoginResultNormalized = {
    accessToken: raw.access_token,
    expiresIn: raw.expires_in,
    admin: {
      adminId: raw.admin.admin_id,
      username: raw.admin.username,
      realName: raw.admin.real_name,
      roles: raw.admin.roles,
    },
  };
  return normalized;
}

/**
 * 刷新 accessToken（管理端暂不启用 refresh token，保留接口占位）
 */
export async function refreshTokenApi() {
  return baseRequestClient.post<AuthApi.RefreshTokenResult>(
    '/admin/auth/refresh',
    {
      withCredentials: true,
    },
  );
}

/**
 * 退出登录
 */
export async function logoutApi() {
  return baseRequestClient.post('/admin/auth/logout', {
    withCredentials: true,
  });
}

/**
 * 获取当前管理员权限码（前端基于角色静态返回，不走后端）
 */
export async function getAccessCodesApi() {
  // 简化：返回 ['*'] 表示拥有全部权限
  return Promise.resolve(['AC_100100', 'AC_100110', 'AC_100120', 'AC_100010']);
}
