import { requestClient } from '#/api/request';

export namespace TasksApi {
  export interface Task {
    task_id: string;
    game_code: string;
    task_type: string;
    task_code: string;
    task_name: string;
    condition_type: string;
    condition_value: any;
    reward: any;
    start_time: string;
    end_time: string;
    sort_order: number;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateTaskParams {
    game_code: string;
    task_type: string;
    task_code: string;
    task_name: string;
    condition_type: string;
    condition_value: any;
    reward: any;
    start_time?: string;
    end_time?: string;
    sort_order?: number;
    is_enabled?: boolean;
  }

  export interface UpdateTaskParams {
    task_name?: string;
    condition_type?: string;
    condition_value?: any;
    reward?: any;
    start_time?: string;
    end_time?: string;
    sort_order?: number;
    is_enabled?: boolean;
  }

  export interface Achievement {
    achievement_id: string;
    game_code: string;
    achievement_code: string;
    achievement_name: string;
    description: string;
    condition_type: string;
    condition_value: any;
    reward: any;
    icon_url: string;
    sort_order: number;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateAchievementParams {
    game_code: string;
    achievement_code: string;
    achievement_name: string;
    description?: string;
    condition_type: string;
    condition_value: any;
    reward: any;
    icon_url?: string;
    sort_order?: number;
    is_enabled?: boolean;
  }

  export interface UpdateAchievementParams {
    achievement_name?: string;
    description?: string;
    condition_type?: string;
    condition_value?: any;
    reward?: any;
    icon_url?: string;
    sort_order?: number;
    is_enabled?: boolean;
  }
}

/** 任务列表 */
export function listTasksApi(params: { game_code?: string; task_type?: string }) {
  return requestClient.get<TasksApi.Task[]>('/admin/tasks', { params });
}

/** 创建任务 */
export function createTaskApi(data: TasksApi.CreateTaskParams) {
  return requestClient.post<TasksApi.Task>('/admin/tasks', data);
}

/** 更新任务 */
export function updateTaskApi(id: string, data: TasksApi.UpdateTaskParams) {
  return requestClient.put<TasksApi.Task>(`/admin/tasks/${id}`, data);
}

/** 删除任务 */
export function deleteTaskApi(id: string) {
  return requestClient.delete<{ success: boolean }>(`/admin/tasks/${id}`);
}

/** 成就列表 */
export function listAchievementsApi(params: { game_code?: string }) {
  return requestClient.get<TasksApi.Achievement[]>('/admin/achievements', {
    params,
  });
}

/** 创建成就 */
export function createAchievementApi(data: TasksApi.CreateAchievementParams) {
  return requestClient.post<TasksApi.Achievement>('/admin/achievements', data);
}

/** 更新成就 */
export function updateAchievementApi(id: string, data: TasksApi.UpdateAchievementParams) {
  return requestClient.put<TasksApi.Achievement>(`/admin/achievements/${id}`, data);
}

/** 删除成就 */
export function deleteAchievementApi(id: string) {
  return requestClient.delete<{ success: boolean }>(`/admin/achievements/${id}`);
}
