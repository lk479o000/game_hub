<script setup lang="ts">
import { ref, reactive, onMounted, h } from 'vue';

import { Page } from '@vben/common-ui';

import {
  NDataTable,
  NButton,
  NSpace,
  NInput,
  NSelect,
  NModal,
  NForm,
  NFormItem,
  NInputNumber,
  NSwitch,
  NTag,
  NPopconfirm,
  NDatePicker,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  listTasksApi,
  createTaskApi,
  updateTaskApi,
  deleteTaskApi,
  GAME_CODES,
} from '#/api';
import type { TasksApi } from '#/api';

const loading = ref(false);
const dataList = ref<TasksApi.Task[]>([]);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchGameCode = ref<string | null>(null);
const searchTaskType = ref('');

const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  game_code: string;
  task_type: string;
  task_code: string;
  task_name: string;
  condition_type: string;
  condition_value: string;
  reward: string;
  start_time: number | null;
  end_time: number | null;
  sort_order: number;
  is_enabled: boolean;
  task_id?: string;
}>({
  game_code: '',
  task_type: '',
  task_code: '',
  task_name: '',
  condition_type: '',
  condition_value: '{}',
  reward: '{}',
  start_time: null,
  end_time: null,
  sort_order: 0,
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listTasksApi({
      game_code: searchGameCode.value || undefined,
      task_type: searchTaskType.value || undefined,
    });
    dataList.value = res || [];
    pagination.page = 1;
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  fetchData();
}

function handleReset() {
  searchGameCode.value = null;
  searchTaskType.value = '';
  fetchData();
}

function resetForm() {
  Object.assign(formModel, {
    game_code: '',
    task_type: '',
    task_code: '',
    task_name: '',
    condition_type: '',
    condition_value: '{}',
    reward: '{}',
    start_time: null,
    end_time: null,
    sort_order: 0,
    is_enabled: true,
    task_id: undefined,
  });
}

function openCreate() {
  isEdit.value = false;
  resetForm();
  showModal.value = true;
}

function openEdit(row: TasksApi.Task) {
  isEdit.value = true;
  Object.assign(formModel, {
    game_code: row.game_code,
    task_type: row.task_type,
    task_code: row.task_code,
    task_name: row.task_name,
    condition_type: row.condition_type,
    condition_value: JSON.stringify(row.condition_value ?? {}, null, 2),
    reward: JSON.stringify(row.reward ?? {}, null, 2),
    start_time: row.start_time ? new Date(row.start_time).getTime() : null,
    end_time: row.end_time ? new Date(row.end_time).getTime() : null,
    sort_order: row.sort_order ?? 0,
    is_enabled: row.is_enabled,
    task_id: row.task_id,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    let conditionValue: any = {};
    let reward: any = {};
    try {
      conditionValue = JSON.parse(formModel.condition_value || '{}');
      reward = JSON.parse(formModel.reward || '{}');
    } catch {
      message.error('condition_value / reward JSON 格式错误');
      submitLoading.value = false;
      return;
    }
    const startTime = formModel.start_time
      ? new Date(formModel.start_time).toISOString()
      : undefined;
    const endTime = formModel.end_time
      ? new Date(formModel.end_time).toISOString()
      : undefined;
    if (isEdit.value && formModel.task_id) {
      await updateTaskApi(formModel.task_id, {
        task_name: formModel.task_name,
        condition_type: formModel.condition_type,
        condition_value: conditionValue,
        reward,
        start_time: startTime,
        end_time: endTime,
        sort_order: formModel.sort_order,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createTaskApi({
        game_code: formModel.game_code,
        task_type: formModel.task_type,
        task_code: formModel.task_code,
        task_name: formModel.task_name,
        condition_type: formModel.condition_type,
        condition_value: conditionValue,
        reward,
        start_time: startTime,
        end_time: endTime,
        sort_order: formModel.sort_order,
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

async function handleDelete(row: TasksApi.Task) {
  await deleteTaskApi(row.task_id);
  message.success('删除成功');
  fetchData();
}

onMounted(() => fetchData());

function gameLabel(code: string) {
  const found = (
    GAME_CODES as readonly { label: string; value: string }[]
  ).find((g) => g.value === code);
  return found ? found.label : code;
}

const columns = [
  { title: '任务编码', key: 'task_code' },
  {
    title: '游戏',
    key: 'game_code',
    render: (row: TasksApi.Task) => gameLabel(row.game_code),
  },
  { title: '任务类型', key: 'task_type' },
  { title: '任务名称', key: 'task_name' },
  { title: '条件类型', key: 'condition_type' },
  { title: '排序', key: 'sort_order' },
  {
    title: '启用状态',
    key: 'is_enabled',
    render: (row: TasksApi.Task) =>
      h(
        NTag,
        { type: row.is_enabled ? 'success' : 'error' },
        { default: () => (row.is_enabled ? '启用' : '禁用') },
      ),
  },
  {
    title: '操作',
    key: 'actions',
    render: (row: TasksApi.Task) =>
      h(
        NSpace,
        null,
        {
          default: () => [
            h(
              NButton,
              { size: 'small', onClick: () => openEdit(row) },
              { default: () => '编辑' },
            ),
            h(
              NPopconfirm,
              { onPositiveClick: () => handleDelete(row) },
              {
                trigger: () =>
                  h(
                    NButton,
                    { size: 'small', type: 'error' },
                    { default: () => '删除' },
                  ),
                default: () => '确认删除该任务？',
              },
            ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="任务管理" description="管理游戏任务配置">
    <div class="mb-4">
      <NSpace>
        <NSelect
          v-model:value="searchGameCode"
          :options="[...GAME_CODES]"
          placeholder="选择游戏"
          clearable
          style="width: 180px"
        />
        <NInput
          v-model:value="searchTaskType"
          placeholder="任务类型"
          clearable
          style="width: 160px"
          @keyup.enter="handleSearch"
        />
        <NButton type="primary" @click="handleSearch">搜索</NButton>
        <NButton @click="handleReset">重置</NButton>
        <NButton type="primary" @click="openCreate">新增任务</NButton>
      </NSpace>
    </div>
    <NDataTable
      :columns="columns"
      :data="dataList"
      :loading="loading"
      :pagination="{
        page: pagination.page,
        pageSize: pagination.pageSize,
        showSizePicker: true,
        pageSizes: [10, 20, 50, 100],
      }"
      @update:page="
        (p: number) => {
          pagination.page = p;
        }
      "
      @update:page-size="
        (s: number) => {
          pagination.pageSize = s;
          pagination.page = 1;
        }
      "
    />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑任务' : '新增任务'"
      preset="card"
      style="width: 640px"
    >
      <NForm label-placement="left" label-width="100">
        <NFormItem label="游戏" required>
          <NSelect
            v-model:value="formModel.game_code"
            :options="[...GAME_CODES]"
            placeholder="请选择游戏"
          />
        </NFormItem>
        <NFormItem label="任务类型" required>
          <NInput
            v-model:value="formModel.task_type"
            placeholder="请输入任务类型"
          />
        </NFormItem>
        <NFormItem label="任务编码" required>
          <NInput
            v-model:value="formModel.task_code"
            placeholder="请输入任务编码"
            :disabled="isEdit"
          />
        </NFormItem>
        <NFormItem label="任务名称" required>
          <NInput
            v-model:value="formModel.task_name"
            placeholder="请输入任务名称"
          />
        </NFormItem>
        <NFormItem label="条件类型" required>
          <NInput
            v-model:value="formModel.condition_type"
            placeholder="请输入条件类型"
          />
        </NFormItem>
        <NFormItem label="条件值">
          <NInput
            v-model:value="formModel.condition_value"
            type="textarea"
            :rows="4"
            placeholder="请输入 JSON 格式数据"
          />
        </NFormItem>
        <NFormItem label="奖励">
          <NInput
            v-model:value="formModel.reward"
            type="textarea"
            :rows="4"
            placeholder="请输入 JSON 格式数据"
          />
        </NFormItem>
        <NFormItem label="开始时间">
          <NDatePicker
            v-model:value="formModel.start_time"
            type="datetime"
            clearable
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="结束时间">
          <NDatePicker
            v-model:value="formModel.end_time"
            type="datetime"
            clearable
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="排序">
          <NInputNumber
            v-model:value="formModel.sort_order"
            :min="0"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="启用">
          <NSwitch v-model:value="formModel.is_enabled" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showModal = false">取消</NButton>
          <NButton
            type="primary"
            :loading="submitLoading"
            @click="handleSubmit"
          >
            确定
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </Page>
</template>
