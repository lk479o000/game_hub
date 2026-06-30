import { requestClient } from '#/api/request';
import type { PaginatedResult, PaginationParams } from './types';

export namespace LogsApi {
  export interface AuditLog {
    log_id: string;
    game_code: string;
    operator_id: string;
    operator_name: string;
    action: string;
    target_type: string;
    target_id: string;
    before_data: any;
    after_data: any;
    ip: string;
    user_agent: string;
    created_at: string;
  }

  export interface ContentAuditLog {
    log_id: string;
    game_code: string;
    user_id: string;
    content_type: string;
    content: string;
    result_suggest: string;
    detail: any;
    created_at: string;
  }

  export interface BehaviorLog {
    log_id: string;
    game_code: string;
    user_id: string;
    event_name: string;
    event_data: any;
    device_info: any;
    ip: string;
    created_at: string;
  }

  export interface Feedback {
    feedback_id: string;
    game_code: string;
    user_id: string;
    feedback_type: string;
    content: string;
    contact: string;
    images: string[];
    status: string;
    reply: string;
    replied_by: string;
    replied_at: string;
    created_at: string;
    updated_at: string;
  }

  export interface AuditLogListParams extends PaginationParams {
    game_code?: string;
    operator_id?: string;
    target_type?: string;
    start_date?: string;
    end_date?: string;
  }

  export interface ContentAuditListParams extends PaginationParams {
    game_code?: string;
    result_suggest?: string;
    start_date?: string;
    end_date?: string;
  }

  export interface BehaviorLogListParams extends PaginationParams {
    game_code?: string;
    event_name?: string;
    user_id?: string;
    start_date?: string;
    end_date?: string;
  }

  export interface FeedbackListParams extends PaginationParams {
    game_code?: string;
    status?: string;
    feedback_type?: string;
  }
}

/** 审计日志列表 */
export function listAuditLogsApi(params: LogsApi.AuditLogListParams) {
  return requestClient.get<PaginatedResult<LogsApi.AuditLog>>(
    '/admin/logs/audit',
    { params },
  );
}

/** 内容审核日志列表 */
export function listContentAuditLogsApi(params: LogsApi.ContentAuditListParams) {
  return requestClient.get<PaginatedResult<LogsApi.ContentAuditLog>>(
    '/admin/logs/content-audit',
    { params },
  );
}

/** 行为日志列表 */
export function listBehaviorLogsApi(params: LogsApi.BehaviorLogListParams) {
  return requestClient.get<PaginatedResult<LogsApi.BehaviorLog>>(
    '/admin/logs/behavior',
    { params },
  );
}

/** 反馈列表 */
export function listFeedbackApi(params: LogsApi.FeedbackListParams) {
  return requestClient.get<PaginatedResult<LogsApi.Feedback>>(
    '/admin/logs/feedback',
    { params },
  );
}

/** 反馈详情 */
export function getFeedbackApi(id: string) {
  return requestClient.get<LogsApi.Feedback>(`/admin/logs/feedback/${id}`);
}

/** 回复反馈 */
export function replyFeedbackApi(id: string, reply: string, status?: string) {
  return requestClient.put<{ success: boolean }>(
    `/admin/logs/feedback/${id}/reply`,
    { reply, status },
  );
}
