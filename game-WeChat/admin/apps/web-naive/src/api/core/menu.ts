import type { RouteRecordStringComponent } from '@vben/types';

/**
 * 获取用户所有菜单
 * 当前使用前端权限模式（accessMode: 'frontend'），菜单由路由文件生成。
 * 这里返回空数组，让 generateAccessible 走 frontend 分支，从 accessRoutes 生成菜单。
 */
export async function getAllMenusApi() {
  return Promise.resolve([] as RouteRecordStringComponent[]);
}
