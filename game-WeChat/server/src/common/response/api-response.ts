export class ApiResponse<T = any> {
  code: number;
  message: string;
  data: T | null;
  trace_id: string;

  constructor(code: number, message: string, data: T | null = null, traceId?: string) {
    this.code = code;
    this.message = message;
    this.data = data;
    this.trace_id = traceId || '';
  }

  static success<T>(data: T, message = 'success'): ApiResponse<T> {
    return new ApiResponse(200, message, data);
  }

  static error(code: number, message: string): ApiResponse<null> {
    return new ApiResponse(code, message, null);
  }
}

export const ErrorCode = {
  SUCCESS: 200,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_ERROR: 500,

  // Auth
  LOGIN_FAILED: 40001,
  TOKEN_INVALID: 40002,
  REFRESH_TOKEN_INVALID: 40003,
  ACCOUNT_BOUND: 40004,

  // Payment
  ORDER_CREATE_FAILED: 50001,
  PAY_CALLBACK_ERROR: 50002,
  DUPLICATE_DELIVERY: 50003,
  MINOR_PAYMENT_LIMIT: 50004,
  MIDAS_SIGN_FAILED: 50005,
  MIDAS_ORDER_MISSING: 50006,

  // Ads
  ADS_REWARD_FAILED: 60001,
  ADS_COOLDOWN: 60002,
  ADS_LIMIT_REACHED: 60003,

  // Items
  ITEM_INSUFFICIENT: 70001,
  ITEM_EXPIRED: 70002,

  // Events
  EVENT_TRIGGER_FAILED: 80001,
  TASK_NOT_COMPLETED: 80002,
  ACHIEVEMENT_NOT_COMPLETED: 80003,

  // Game
  CONFIG_LOAD_FAILED: 90001,
  LEVEL_LOCKED: 90002,
  SCORE_ABNORMAL: 90003,

  // Rank
  RANK_NO_DATA: 10001,
  SHARE_REWARD_LIMIT: 10002,

  // Realname & Anti-addiction
  REALNAME_REQUIRED: 11001,
  ANTI_ADDICTION_LIMIT: 11002,

  // Content audit
  CONTENT_AUDIT_REJECTED: 12001,
  CONTENT_AUDIT_PROCESSING: 12002,

  // Subscribe message
  SUBSCRIBE_INSUFFICIENT: 13001,
  SUBSCRIBE_SEND_FAILED: 13002,

  // Resource
  RESOURCE_VERSION_NOT_FOUND: 14001,
  RESOURCE_MD5_MISMATCH: 14002,

  // Gray release
  GRAY_NOT_HIT: 15001,

  // Privacy
  PRIVACY_NOT_AUTHORIZED: 16001,
  PRIVACY_REVOKED: 16002,

  // Admin
  ADMIN_LOGIN_FAILED: 20001,
  ADMIN_PERMISSION_DENIED: 20002,
} as const;

export type ErrorCodeType = typeof ErrorCode[keyof typeof ErrorCode];

export const ErrorMessage: Record<number, string> = {
  [ErrorCode.SUCCESS]: 'success',
  [ErrorCode.BAD_REQUEST]: '参数错误',
  [ErrorCode.UNAUTHORIZED]: '未授权',
  [ErrorCode.FORBIDDEN]: '禁止访问',
  [ErrorCode.NOT_FOUND]: '资源不存在',
  [ErrorCode.TOO_MANY_REQUESTS]: '请求过于频繁',
  [ErrorCode.INTERNAL_ERROR]: '服务端内部错误',
  [ErrorCode.LOGIN_FAILED]: '登录失败',
  [ErrorCode.TOKEN_INVALID]: 'Token 无效或已过期',
  [ErrorCode.REFRESH_TOKEN_INVALID]: 'Refresh Token 无效或已过期',
  [ErrorCode.ACCOUNT_BOUND]: '账号已被绑定',
  [ErrorCode.ORDER_CREATE_FAILED]: '订单生成失败',
  [ErrorCode.PAY_CALLBACK_ERROR]: '支付回调异常',
  [ErrorCode.DUPLICATE_DELIVERY]: '重复发货',
  [ErrorCode.MINOR_PAYMENT_LIMIT]: '未成年人支付限额',
  [ErrorCode.MIDAS_SIGN_FAILED]: '米大师支付签名校验失败',
  [ErrorCode.MIDAS_ORDER_MISSING]: '米大师订单掉单',
  [ErrorCode.ADS_REWARD_FAILED]: '广告奖励发放失败',
  [ErrorCode.ADS_COOLDOWN]: '广告冷却中',
  [ErrorCode.ADS_LIMIT_REACHED]: '广告次数已达上限',
  [ErrorCode.ITEM_INSUFFICIENT]: '道具不足',
  [ErrorCode.ITEM_EXPIRED]: '道具已过期',
  [ErrorCode.EVENT_TRIGGER_FAILED]: '事件触发失败',
  [ErrorCode.TASK_NOT_COMPLETED]: '任务未完成',
  [ErrorCode.ACHIEVEMENT_NOT_COMPLETED]: '成就未达成',
  [ErrorCode.CONFIG_LOAD_FAILED]: '配置加载失败',
  [ErrorCode.LEVEL_LOCKED]: '关卡未解锁',
  [ErrorCode.SCORE_ABNORMAL]: '分数异常',
  [ErrorCode.RANK_NO_DATA]: '排行榜无数据',
  [ErrorCode.SHARE_REWARD_LIMIT]: '分享奖励已达上限',
  [ErrorCode.REALNAME_REQUIRED]: '实名认证未完成',
  [ErrorCode.ANTI_ADDICTION_LIMIT]: '防沉迷限制',
  [ErrorCode.CONTENT_AUDIT_REJECTED]: '内容审核未通过',
  [ErrorCode.CONTENT_AUDIT_PROCESSING]: '内容审核异步处理中',
  [ErrorCode.SUBSCRIBE_INSUFFICIENT]: '订阅消息次数不足',
  [ErrorCode.SUBSCRIBE_SEND_FAILED]: '订阅消息发送失败',
  [ErrorCode.RESOURCE_VERSION_NOT_FOUND]: '资源版本不存在',
  [ErrorCode.RESOURCE_MD5_MISMATCH]: '资源MD5校验失败',
  [ErrorCode.GRAY_NOT_HIT]: '灰度未命中',
  [ErrorCode.PRIVACY_NOT_AUTHORIZED]: '隐私授权未完成',
  [ErrorCode.PRIVACY_REVOKED]: '隐私授权已撤销',
  [ErrorCode.ADMIN_LOGIN_FAILED]: '管理员登录失败',
  [ErrorCode.ADMIN_PERMISSION_DENIED]: '无管理权限',
};
