import { requestClient } from '#/api/request';

export namespace OperationsApi {
  // ============ Announcements ============
  export interface Announcement {
    announcement_id: string;
    game_code: string;
    title: string;
    content: string;
    image_url: string;
    priority: number;
    start_time: string;
    end_time: string;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateAnnouncementParams {
    game_code: string;
    title: string;
    content: string;
    image_url?: string;
    priority?: number;
    start_time: string;
    end_time: string;
    is_enabled?: boolean;
  }

  export interface UpdateAnnouncementParams {
    title?: string;
    content?: string;
    image_url?: string;
    priority?: number;
    start_time?: string;
    end_time?: string;
    is_enabled?: boolean;
  }

  // ============ Mails ============
  export interface SendMailParams {
    game_code: string;
    user_ids: string[];
    title: string;
    content: string;
    reward?: any;
  }

  // ============ Versions ============
  export interface VersionConfig {
    version_id: string;
    game_code: string;
    platform: string;
    min_version: string;
    latest_version: string;
    update_title: string;
    update_content: string;
    force_update: boolean;
    hot_update_url: string;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateVersionParams {
    game_code: string;
    platform: string;
    min_version: string;
    latest_version: string;
    update_title?: string;
    update_content?: string;
    force_update?: boolean;
    hot_update_url?: string;
    is_enabled?: boolean;
  }

  export interface UpdateVersionParams {
    min_version?: string;
    latest_version?: string;
    update_title?: string;
    update_content?: string;
    force_update?: boolean;
    hot_update_url?: string;
    is_enabled?: boolean;
  }

  // ============ AB Experiments ============
  export interface AbExperiment {
    experiment_id: string;
    game_code: string;
    experiment_code: string;
    experiment_name: string;
    groups: any;
    start_time: string;
    end_time: string;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateAbExperimentParams {
    game_code: string;
    experiment_code: string;
    experiment_name?: string;
    groups: any;
    start_time: string;
    end_time: string;
    is_enabled?: boolean;
  }

  export interface UpdateAbExperimentParams {
    experiment_name?: string;
    groups?: any;
    start_time?: string;
    end_time?: string;
    is_enabled?: boolean;
  }

  // ============ Gray Rules ============
  export interface GrayRule {
    rule_id: string;
    game_code: string;
    rule_name: string;
    target_type: string;
    target_version: string;
    dimension: string;
    dimension_value: any;
    gray_percent: number;
    is_enabled: boolean;
    start_time: string;
    end_time: string;
    created_at: string;
    updated_at: string;
  }

  export interface CreateGrayRuleParams {
    game_code: string;
    rule_name: string;
    target_type: string;
    target_version?: string;
    dimension: string;
    dimension_value?: any;
    gray_percent?: number;
    is_enabled?: boolean;
    start_time?: string;
    end_time?: string;
  }

  export interface UpdateGrayRuleParams {
    rule_name?: string;
    target_type?: string;
    target_version?: string;
    dimension?: string;
    dimension_value?: any;
    gray_percent?: number;
    is_enabled?: boolean;
    start_time?: string;
    end_time?: string;
  }

  // ============ Resources ============
  export interface Resource {
    resource_id: string;
    game_code: string;
    resource_type: string;
    resource_name: string;
    version: string;
    download_url: string;
    md5: string;
    size_bytes: number;
    min_client_version: string;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateResourceParams {
    game_code: string;
    resource_type: string;
    resource_name?: string;
    version: string;
    download_url: string;
    md5: string;
    size_bytes?: number;
    min_client_version?: string;
    is_enabled?: boolean;
  }

  export interface UpdateResourceParams {
    resource_type?: string;
    resource_name?: string;
    version?: string;
    download_url?: string;
    md5?: string;
    size_bytes?: number;
    min_client_version?: string;
    is_enabled?: boolean;
  }

  // ============ Live Tasks ============
  export interface LiveTask {
    live_task_id: string;
    game_code: string;
    task_name: string;
    task_type: string;
    target_value: number;
    reward: any;
    start_time: string;
    end_time: string;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateLiveTaskParams {
    game_code: string;
    task_name: string;
    task_type: string;
    target_value: number;
    reward: any;
    start_time: string;
    end_time: string;
    is_enabled?: boolean;
  }

  export interface UpdateLiveTaskParams {
    task_name?: string;
    task_type?: string;
    target_value?: number;
    reward?: any;
    start_time?: string;
    end_time?: string;
    is_enabled?: boolean;
  }

  // ============ Subscribe Templates ============
  export interface SubscribeTemplate {
    template_id: string;
    game_code: string;
    template_code: string;
    template_name: string;
    scene: string;
    is_long_term: boolean;
    is_enabled: boolean;
    created_at: string;
    updated_at: string;
  }

  export interface CreateSubscribeTemplateParams {
    game_code: string;
    template_code: string;
    template_name: string;
    scene?: string;
    is_long_term?: boolean;
    is_enabled?: boolean;
  }

  export interface UpdateSubscribeTemplateParams {
    template_name?: string;
    scene?: string;
    is_long_term?: boolean;
    is_enabled?: boolean;
  }
}

// ============ Announcements ============
export function listAnnouncementsApi(params: { game_code?: string }) {
  return requestClient.get<OperationsApi.Announcement[]>(
    '/admin/operations/announcements',
    { params },
  );
}

export function createAnnouncementApi(data: OperationsApi.CreateAnnouncementParams) {
  return requestClient.post<OperationsApi.Announcement>(
    '/admin/operations/announcements',
    data,
  );
}

export function updateAnnouncementApi(id: string, data: OperationsApi.UpdateAnnouncementParams) {
  return requestClient.put<OperationsApi.Announcement>(
    `/admin/operations/announcements/${id}`,
    data,
  );
}

export function deleteAnnouncementApi(id: string) {
  return requestClient.delete<{ success: boolean }>(
    `/admin/operations/announcements/${id}`,
  );
}

// ============ Mails ============
export function sendMailApi(data: OperationsApi.SendMailParams) {
  return requestClient.post<{ success: boolean }>(
    '/admin/operations/mails/send',
    data,
  );
}

// ============ Versions ============
export function listVersionsApi(params: { game_code?: string }) {
  return requestClient.get<OperationsApi.VersionConfig[]>(
    '/admin/operations/versions',
    { params },
  );
}

export function createVersionApi(data: OperationsApi.CreateVersionParams) {
  return requestClient.post<OperationsApi.VersionConfig>(
    '/admin/operations/versions',
    data,
  );
}

export function updateVersionApi(id: string, data: OperationsApi.UpdateVersionParams) {
  return requestClient.put<OperationsApi.VersionConfig>(
    `/admin/operations/versions/${id}`,
    data,
  );
}

// ============ AB Experiments ============
export function listAbExperimentsApi(params: { game_code?: string }) {
  return requestClient.get<OperationsApi.AbExperiment[]>(
    '/admin/operations/ab-experiments',
    { params },
  );
}

export function createAbExperimentApi(data: OperationsApi.CreateAbExperimentParams) {
  return requestClient.post<OperationsApi.AbExperiment>(
    '/admin/operations/ab-experiments',
    data,
  );
}

export function updateAbExperimentApi(id: string, data: OperationsApi.UpdateAbExperimentParams) {
  return requestClient.put<OperationsApi.AbExperiment>(
    `/admin/operations/ab-experiments/${id}`,
    data,
  );
}

// ============ Gray Rules ============
export function listGrayRulesApi(params: { game_code?: string }) {
  return requestClient.get<OperationsApi.GrayRule[]>(
    '/admin/operations/gray-rules',
    { params },
  );
}

export function createGrayRuleApi(data: OperationsApi.CreateGrayRuleParams) {
  return requestClient.post<OperationsApi.GrayRule>(
    '/admin/operations/gray-rules',
    data,
  );
}

export function updateGrayRuleApi(id: string, data: OperationsApi.UpdateGrayRuleParams) {
  return requestClient.put<OperationsApi.GrayRule>(
    `/admin/operations/gray-rules/${id}`,
    data,
  );
}

// ============ Resources ============
export function listResourcesApi(params: { game_code?: string }) {
  return requestClient.get<OperationsApi.Resource[]>(
    '/admin/operations/resources',
    { params },
  );
}

export function createResourceApi(data: OperationsApi.CreateResourceParams) {
  return requestClient.post<OperationsApi.Resource>(
    '/admin/operations/resources',
    data,
  );
}

export function updateResourceApi(id: string, data: OperationsApi.UpdateResourceParams) {
  return requestClient.put<OperationsApi.Resource>(
    `/admin/operations/resources/${id}`,
    data,
  );
}

export function deleteResourceApi(id: string) {
  return requestClient.delete<{ success: boolean }>(
    `/admin/operations/resources/${id}`,
  );
}

// ============ Live Tasks ============
export function listLiveTasksApi(params: { game_code?: string }) {
  return requestClient.get<OperationsApi.LiveTask[]>(
    '/admin/operations/live-tasks',
    { params },
  );
}

export function createLiveTaskApi(data: OperationsApi.CreateLiveTaskParams) {
  return requestClient.post<OperationsApi.LiveTask>(
    '/admin/operations/live-tasks',
    data,
  );
}

export function updateLiveTaskApi(id: string, data: OperationsApi.UpdateLiveTaskParams) {
  return requestClient.put<OperationsApi.LiveTask>(
    `/admin/operations/live-tasks/${id}`,
    data,
  );
}

// ============ Subscribe Templates ============
export function listSubscribeTemplatesApi(params: { game_code?: string }) {
  return requestClient.get<OperationsApi.SubscribeTemplate[]>(
    '/admin/operations/subscribe-templates',
    { params },
  );
}

export function createSubscribeTemplateApi(data: OperationsApi.CreateSubscribeTemplateParams) {
  return requestClient.post<OperationsApi.SubscribeTemplate>(
    '/admin/operations/subscribe-templates',
    data,
  );
}

export function updateSubscribeTemplateApi(id: string, data: OperationsApi.UpdateSubscribeTemplateParams) {
  return requestClient.put<OperationsApi.SubscribeTemplate>(
    `/admin/operations/subscribe-templates/${id}`,
    data,
  );
}
