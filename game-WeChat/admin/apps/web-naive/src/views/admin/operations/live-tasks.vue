<script setup lang="ts">
import { ref, reactive, onMounted, h } from 'vue';

import { Page } from '@vben/common-ui';

import {
  NButton,
  NDataTable,
  NDatePicker,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSpace,
  NSwitch,
  NTag,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  GAME_CODES,
  createLiveTaskApi,
  listLiveTasksApi,
  updateLiveTaskApi,
} from '#/api';
import type { OperationsApi } from '#/api';

const loading = ref(false);
const dataList = ref<OperationsApi.LiveTask[]>([]);
const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  live_task_id?: string;
  game_code: string;
  task_name: string;
  task_type: string;
  target_value: number;
  reward: string;
  start_time: number;
  end_time: number;
  is_enabled: boolean;
}>({
  game_code: '',
  task_name: '',
  task_type: '',
  target_value: 0,
  reward: '{\n  "coins": 100\n}',
  start_time: Date.now(),
  end_time: Date.now() + 7 * 24 * 3600 * 1000,
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listLiveTasksApi({
      game_code: searchGameCode.value || undefined,
    });
    dataList.value = res;
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  isEdit.value = false;
  Object.assign(formModel, {
    live_task_id: undefined,
    game_code: GAME_CODES[0].value,
    task_name: '',
    task_type: '',
    target_value: 0,
    reward: '{\n  "coins": 100\n}',
    start_time: Date.now(),
    end_time: Date.now() + 7 * 24 * 3600 * 1000,
    is_enabled: true,
  });
  showModal.value = true;
}

function openEdit(row: OperationsApi.LiveTask) {
  isEdit.value = true;
  Object.assign(formModel, {
    live_task_id: row.live_task_id,
    game_code: row.game_code,
    task_name: row.task_name,
    task_type: row.task_type,
    target_value: row.target_value || 0,
    reward: row.reward ? JSON.stringify(row.reward, null, 2) : '',
    start_time: new Date(row.start_time).getTime(),
    end_time: new Date(row.end_time).getTime(),
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  let reward: any = null;
  if (formModel.reward.trim()) {
    try {
      reward = JSON.parse(formModel.reward);
    } catch {
      message.error('奖励JSON格式错误');
      return;
    }
  }

  submitLoading.value = true;
  try {
    if (isEdit.value && formModel.live_task_id) {
      await updateLiveTaskApi(formModel.live_task_id, {
        task_name: formModel.task_name,
        task_type: formModel.task_type,
        target_value: formModel.target_value,
        reward,
        start_time: new Date(formModel.start_time).toISOString(),
        end_time: new Date(formModel.end_time).toISOString(),
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createLiveTaskApi({
        game_code: formModel.game_code,
        task_name: formModel.task_name,
        task_type: formModel.task_type,
        target_value: formModel.target_value,
        reward,
        start_time: new Date(formModel.start_time).toISOString(),
        end_time: new Date(formModel.end_time).toISOString(),
        is_enabled: formModel.is_enabled,
      });
      message.success('创建成功');
    }
    showModal.value = false;
    fetchData();
  } finally {
    submitLoading.value = false;
  }
}

onMounted(() => fetchData());

const columns = [
  { title: '任务名称', key: 'task_name' },
  { title: '游戏', key: 'game_code' },
  { title: '任务类型', key: 'task_type' },
  { title: '目标值', key: 'target_value' },
  { title: '开始时间', key: 'start_time' },
  { title: '结束时间', key: 'end_time' },
  {
    title: '状态',
    key: 'is_enabled',
    render: (row: OperationsApi.LiveTask) =>
      h(
        NTag,
        { type: row.is_enabled ? 'success' : 'error' },
        { default: () => (row.is_enabled ? '启用' : '禁用') },
      ),
  },
  {
    title: '操作',
    key: 'actions',
    render: (row: OperationsApi.LiveTask) =>
      h(
        NButton,
        { size: 'small', onClick: () => openEdit(row) },
        { default: () => '编辑' },
      ),
  },
];
</script>

<template>
  <Page title="直播任务管理" description="管理直播任务配置">
    <div class="mb-4">
      <NSpace>
        <NSelect
          v-model:value="searchGameCode"
          :options="GAME_CODES as any"
          clearable
          placeholder="选择游戏"
          style="width: 180px"
        />
        <NButton type="primary" @click="fetchData">搜索</NButton>
        <NButton type="primary" @click="openCreate">新增任务</NButton>
      </NSpace>
    </div>
    <NDataTable :columns="columns" :data="dataList" :loading="loading" />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑任务' : '新增任务'"
      preset="card"
      style="width: 600px"
    >
      <NForm label-placement="left" label-width="100">
        <NFormItem label="游戏">
          <NSelect
            v-model:value="formModel.game_code"
            :options="GAME_CODES as any"
            :disabled="isEdit"
            placeholder="选择游戏"
          />
        </NFormItem>
        <NFormItem label="任务名称">
          <NInput v-model:value="formModel.task_name" placeholder="任务名称" />
        </NFormItem>
        <NFormItem label="任务类型">
          <NInput v-model:value="formModel.task_type" placeholder="任务类型" />
        </NFormItem>
        <NFormItem label="目标值">
          <NInputNumber v-model:value="formModel.target_value" :min="0" />
        </NFormItem>
        <NFormItem label="奖励(JSON)">
          <NInput
            type="textarea"
            v-model:value="formModel.reward"
            :rows="6"
            placeholder='{"coins": 100}'
          />
        </NFormItem>
        <NFormItem label="开始时间">
          <NDatePicker v-model:value="formModel.start_time" type="datetime" />
        </NFormItem>
        <NFormItem label="结束时间">
          <NDatePicker v-model:value="formModel.end_time" type="datetime" />
        </NFormItem>
        <NFormItem label="启用">
          <NSwitch v-model:value="formModel.is_enabled" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showModal = false">取消</NButton>
          <NButton
            :loading="submitLoading"
            type="primary"
            @click="handleSubmit"
          >
            确定
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </Page>
</template>
