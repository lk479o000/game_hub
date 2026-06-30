/**
 * 通用分页参数
 */
export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

/**
 * 通用分页返回结果
 */
export interface PaginatedResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * 游戏编码常量
 */
export const GAME_CODES = [
  { label: '箭头射击', value: 'arrow-game' },
  { label: '颜色分类', value: 'color-sort-game' },
  { label: '羊了个羊', value: 'sheep-game' },
] as const;

/**
 * 通用状态选项
 */
export const STATUS_OPTIONS = [
  { label: '启用', value: 1 },
  { label: '禁用', value: 0 },
] as const;

/**
 * 是否启用选项
 */
export const ENABLED_OPTIONS = [
  { label: '启用', value: true },
  { label: '禁用', value: false },
] as const;
