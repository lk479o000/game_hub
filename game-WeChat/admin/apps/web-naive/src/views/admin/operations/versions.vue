<script setup lang="ts">
import { ref, reactive, onMounted, h } from 'vue';

import { Page } from '@vben/common-ui';

import {
  NButton,
  NDataTable,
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
  createVersionApi,
  listVersionsApi,
  updateVersionApi,
} from '#/api';
import type { OperationsApi } from '#/api';

const PLATFORM_OPTIONS = [
  { label: 'Android', value: 'android' },
  { label: 'iOS', value: 'ios' },
];

const loading = ref(false);
const dataList = ref<OperationsApi.VersionConfig[]>([]);
const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  version_id?: string;
  game_code: string;
  platform: string;
  min_version: string;
  latest_version: string;
  update_title: string;
  update_content: string;
  force_update: boolean;
  hot_update_url: string;
  is_enabled: boolean;
}>({
  game_code: '',
  platform: 'android',
  min_version: '',
  latest_version: '',
  update_title: '',
  update_content: '',
  force_update: false,
  hot_update_url: '',
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listVersionsApi({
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
    version_id: undefined,
    game_code: GAME_CODES[0].value,
    platform: 'android',
    min_version: '',
    latest_version: '',
    update_title: '',
    update_content: '',
    force_update: false,
    hot_update_url: '',
    is_enabled: true,
  });
  showModal.value = true;
}

function openEdit(row: OperationsApi.VersionConfig) {
  isEdit.value = true;
  Object.assign(formModel, {
    version_id: row.version_id,
    game_code: row.game_code,
    platform: row.platform,
    min_version: row.min_version || '',
    latest_version: row.latest_version || '',
    update_title: row.update_title || '',
    update_content: row.update_content || '',
    force_update: row.force_update,
    hot_update_url: row.hot_update_url || '',
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    if (isEdit.value && formModel.version_id) {
      await updateVersionApi(formModel.version_id, {
        min_version: formModel.min_version,
        latest_version: formModel.latest_version,
        update_title: formModel.update_title || undefined,
        update_content: formModel.update_content || undefined,
        force_update: formModel.force_update,
        hot_update_url: formModel.hot_update_url || undefined,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createVersionApi({
        game_code: formModel.game_code,
        platform: formModel.platform,
        min_version: formModel.min_version,
        latest_version: formModel.latest_version,
        update_title: formModel.update_title || undefined,
        update_content: formModel.update_content || undefined,
        force_update: formModel.force_update,
        hot_update_url: formModel.hot_update_url || undefined,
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
  { title: '游戏', key: 'game_code' },
  { title: '平台', key: 'platform' },
  { title: '最低版本', key: 'min_version' },
  { title: '最新版本', key: 'latest_version' },
  {
    title: '强制更新',
    key: 'force_update',
    render: (row: OperationsApi.VersionConfig) =>
      h(
        NTag,
        { type: row.force_update ? 'error' : 'default' },
        { default: () => (row.force_update ? '是' : '否') },
      ),
  },
  {
    title: '状态',
    key: 'is_enabled',
    render: (row: OperationsApi.VersionConfig) =>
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
    render: (row: OperationsApi.VersionConfig) =>
      h(
        NButton,
        { size: 'small', onClick: () => openEdit(row) },
        { default: () => '编辑' },
      ),
  },
];
</script>

<template>
  <Page title="版本管理" description="管理游戏版本配置">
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
        <NButton type="primary" @click="openCreate">新增版本</NButton>
      </NSpace>
    </div>
    <NDataTable :columns="columns" :data="dataList" :loading="loading" />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑版本' : '新增版本'"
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
        <NFormItem label="平台">
          <NSelect
            v-model:value="formModel.platform"
            :options="PLATFORM_OPTIONS"
            :disabled="isEdit"
            placeholder="选择平台"
          />
        </NFormItem>
        <NFormItem label="最低版本">
          <NInput
            v-model:value="formModel.min_version"
            placeholder="如 1.0.0"
          />
        </NFormItem>
        <NFormItem label="最新版本">
          <NInput
            v-model:value="formModel.latest_version"
            placeholder="如 1.2.0"
          />
        </NFormItem>
        <NFormItem label="更新标题">
          <NInput v-model:value="formModel.update_title" placeholder="更新标题" />
        </NFormItem>
        <NFormItem label="更新内容">
          <NInput
            type="textarea"
            v-model:value="formModel.update_content"
            :rows="4"
            placeholder="更新内容"
          />
        </NFormItem>
        <NFormItem label="强制更新">
          <NSwitch v-model:value="formModel.force_update" />
        </NFormItem>
        <NFormItem label="热更URL">
          <NInput
            v-model:value="formModel.hot_update_url"
            placeholder="热更新地址"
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
