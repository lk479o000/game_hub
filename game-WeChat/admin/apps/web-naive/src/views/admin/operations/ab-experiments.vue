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
  NModal,
  NSelect,
  NSpace,
  NSwitch,
  NTag,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  GAME_CODES,
  createAbExperimentApi,
  listAbExperimentsApi,
  updateAbExperimentApi,
} from '#/api';
import type { OperationsApi } from '#/api';

const loading = ref(false);
const dataList = ref<OperationsApi.AbExperiment[]>([]);
const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  experiment_id?: string;
  game_code: string;
  experiment_code: string;
  experiment_name: string;
  groups: string;
  start_time: number;
  end_time: number;
  is_enabled: boolean;
}>({
  game_code: '',
  experiment_code: '',
  experiment_name: '',
  groups: '[\n  { "name": "A", "percent": 50 },\n  { "name": "B", "percent": 50 }\n]',
  start_time: Date.now(),
  end_time: Date.now() + 7 * 24 * 3600 * 1000,
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listAbExperimentsApi({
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
    experiment_id: undefined,
    game_code: GAME_CODES[0].value,
    experiment_code: '',
    experiment_name: '',
    groups: '[\n  { "name": "A", "percent": 50 },\n  { "name": "B", "percent": 50 }\n]',
    start_time: Date.now(),
    end_time: Date.now() + 7 * 24 * 3600 * 1000,
    is_enabled: true,
  });
  showModal.value = true;
}

function openEdit(row: OperationsApi.AbExperiment) {
  isEdit.value = true;
  Object.assign(formModel, {
    experiment_id: row.experiment_id,
    game_code: row.game_code,
    experiment_code: row.experiment_code,
    experiment_name: row.experiment_name || '',
    groups: row.groups ? JSON.stringify(row.groups, null, 2) : '',
    start_time: new Date(row.start_time).getTime(),
    end_time: new Date(row.end_time).getTime(),
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  let groups: any = null;
  try {
    groups = formModel.groups ? JSON.parse(formModel.groups) : null;
  } catch {
    message.error('分组JSON格式错误');
    return;
  }

  submitLoading.value = true;
  try {
    if (isEdit.value && formModel.experiment_id) {
      await updateAbExperimentApi(formModel.experiment_id, {
        experiment_name: formModel.experiment_name,
        groups,
        start_time: new Date(formModel.start_time).toISOString(),
        end_time: new Date(formModel.end_time).toISOString(),
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createAbExperimentApi({
        game_code: formModel.game_code,
        experiment_code: formModel.experiment_code,
        experiment_name: formModel.experiment_name || undefined,
        groups,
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
  { title: '实验编码', key: 'experiment_code' },
  { title: '游戏', key: 'game_code' },
  { title: '实验名称', key: 'experiment_name' },
  { title: '开始时间', key: 'start_time' },
  { title: '结束时间', key: 'end_time' },
  {
    title: '状态',
    key: 'is_enabled',
    render: (row: OperationsApi.AbExperiment) =>
      h(
        NTag,
        { type: row.is_enabled ? 'success' : 'error' },
        { default: () => (row.is_enabled ? '启用' : '禁用') },
      ),
  },
  { title: '创建时间', key: 'created_at' },
  {
    title: '操作',
    key: 'actions',
    render: (row: OperationsApi.AbExperiment) =>
      h(
        NButton,
        { size: 'small', onClick: () => openEdit(row) },
        { default: () => '编辑' },
      ),
  },
];
</script>

<template>
  <Page title="AB实验管理" description="管理AB实验配置">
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
        <NButton type="primary" @click="openCreate">新增实验</NButton>
      </NSpace>
    </div>
    <NDataTable :columns="columns" :data="dataList" :loading="loading" />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑实验' : '新增实验'"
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
        <NFormItem label="实验编码">
          <NInput
            v-model:value="formModel.experiment_code"
            :disabled="isEdit"
            placeholder="实验唯一编码"
          />
        </NFormItem>
        <NFormItem label="实验名称">
          <NInput
            v-model:value="formModel.experiment_name"
            placeholder="请输入实验名称"
          />
        </NFormItem>
        <NFormItem label="分组(JSON)">
          <NInput
            type="textarea"
            v-model:value="formModel.groups"
            :rows="6"
            placeholder='[{"name":"A","percent":50}]'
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
