<script setup lang="ts">
import { ref, reactive, onMounted, h } from 'vue';

import { Page } from '@vben/common-ui';

import {
  NButton,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NPopconfirm,
  NSelect,
  NSpace,
  NSwitch,
  NTag,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  GAME_CODES,
  createResourceApi,
  deleteResourceApi,
  listResourcesApi,
  updateResourceApi,
} from '#/api';
import type { OperationsApi } from '#/api';

const loading = ref(false);
const dataList = ref<OperationsApi.Resource[]>([]);
const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  resource_id?: string;
  game_code: string;
  resource_type: string;
  resource_name: string;
  version: string;
  download_url: string;
  md5: string;
  size_bytes: number;
  min_client_version: string;
  is_enabled: boolean;
}>({
  game_code: '',
  resource_type: '',
  resource_name: '',
  version: '',
  download_url: '',
  md5: '',
  size_bytes: 0,
  min_client_version: '',
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listResourcesApi({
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
    resource_id: undefined,
    game_code: GAME_CODES[0].value,
    resource_type: '',
    resource_name: '',
    version: '',
    download_url: '',
    md5: '',
    size_bytes: 0,
    min_client_version: '',
    is_enabled: true,
  });
  showModal.value = true;
}

function openEdit(row: OperationsApi.Resource) {
  isEdit.value = true;
  Object.assign(formModel, {
    resource_id: row.resource_id,
    game_code: row.game_code,
    resource_type: row.resource_type,
    resource_name: row.resource_name || '',
    version: row.version,
    download_url: row.download_url,
    md5: row.md5 || '',
    size_bytes: row.size_bytes || 0,
    min_client_version: row.min_client_version || '',
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    if (isEdit.value && formModel.resource_id) {
      await updateResourceApi(formModel.resource_id, {
        resource_type: formModel.resource_type,
        resource_name: formModel.resource_name || undefined,
        version: formModel.version,
        download_url: formModel.download_url,
        md5: formModel.md5,
        size_bytes: formModel.size_bytes,
        min_client_version: formModel.min_client_version || undefined,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createResourceApi({
        game_code: formModel.game_code,
        resource_type: formModel.resource_type,
        resource_name: formModel.resource_name || undefined,
        version: formModel.version,
        download_url: formModel.download_url,
        md5: formModel.md5,
        size_bytes: formModel.size_bytes,
        min_client_version: formModel.min_client_version || undefined,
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

function truncate(text: string, len = 16) {
  if (!text) return '';
  return text.length > len ? `${text.slice(0, len)}...` : text;
}

const columns = [
  { title: '资源类型', key: 'resource_type' },
  { title: '资源名称', key: 'resource_name' },
  { title: '游戏', key: 'game_code' },
  { title: '版本', key: 'version' },
  { title: '大小(bytes)', key: 'size_bytes' },
  {
    title: 'MD5',
    key: 'md5',
    render: (row: OperationsApi.Resource) => truncate(row.md5, 16),
  },
  {
    title: '状态',
    key: 'is_enabled',
    render: (row: OperationsApi.Resource) =>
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
    render: (row: OperationsApi.Resource) =>
      h(NSpace, null, {
        default: () => [
          h(
            NButton,
            { size: 'small', onClick: () => openEdit(row) },
            { default: () => '编辑' },
          ),
          h(
            NPopconfirm,
            {
              onPositiveClick: async () => {
                await deleteResourceApi(row.resource_id);
                message.success('删除成功');
                fetchData();
              },
            },
            {
              trigger: () =>
                h(
                  NButton,
                  { size: 'small', type: 'error' },
                  { default: () => '删除' },
                ),
              default: () => '确认删除？',
            },
          ),
        ],
      }),
  },
];
</script>

<template>
  <Page title="资源版本管理" description="管理游戏资源版本">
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
        <NButton type="primary" @click="openCreate">新增资源</NButton>
      </NSpace>
    </div>
    <NDataTable :columns="columns" :data="dataList" :loading="loading" />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑资源' : '新增资源'"
      preset="card"
      style="width: 600px"
    >
      <NForm label-placement="left" label-width="120">
        <NFormItem label="游戏">
          <NSelect
            v-model:value="formModel.game_code"
            :options="GAME_CODES as any"
            :disabled="isEdit"
            placeholder="选择游戏"
          />
        </NFormItem>
        <NFormItem label="资源类型">
          <NInput v-model:value="formModel.resource_type" placeholder="资源类型" />
        </NFormItem>
        <NFormItem label="资源名称">
          <NInput v-model:value="formModel.resource_name" placeholder="资源名称" />
        </NFormItem>
        <NFormItem label="版本">
          <NInput v-model:value="formModel.version" placeholder="如 1.0.0" />
        </NFormItem>
        <NFormItem label="下载URL">
          <NInput v-model:value="formModel.download_url" placeholder="下载地址" />
        </NFormItem>
        <NFormItem label="MD5">
          <NInput v-model:value="formModel.md5" placeholder="MD5校验值" />
        </NFormItem>
        <NFormItem label="大小(bytes)">
          <NInputNumber v-model:value="formModel.size_bytes" :min="0" />
        </NFormItem>
        <NFormItem label="最低客户端版本">
          <NInput
            v-model:value="formModel.min_client_version"
            placeholder="最低客户端版本"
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
