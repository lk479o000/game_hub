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
  NPopconfirm,
  NSelect,
  NSpace,
  NSwitch,
  NTag,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  GAME_CODES,
  createAnnouncementApi,
  deleteAnnouncementApi,
  listAnnouncementsApi,
  updateAnnouncementApi,
} from '#/api';
import type { OperationsApi } from '#/api';

const loading = ref(false);
const dataList = ref<OperationsApi.Announcement[]>([]);
const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  announcement_id?: string;
  game_code: string;
  title: string;
  content: string;
  image_url: string;
  priority: number;
  start_time: number;
  end_time: number;
  is_enabled: boolean;
}>({
  game_code: '',
  title: '',
  content: '',
  image_url: '',
  priority: 0,
  start_time: Date.now(),
  end_time: Date.now() + 7 * 24 * 3600 * 1000,
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listAnnouncementsApi({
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
    announcement_id: undefined,
    game_code: GAME_CODES[0].value,
    title: '',
    content: '',
    image_url: '',
    priority: 0,
    start_time: Date.now(),
    end_time: Date.now() + 7 * 24 * 3600 * 1000,
    is_enabled: true,
  });
  showModal.value = true;
}

function openEdit(row: OperationsApi.Announcement) {
  isEdit.value = true;
  Object.assign(formModel, {
    announcement_id: row.announcement_id,
    game_code: row.game_code,
    title: row.title,
    content: row.content,
    image_url: row.image_url || '',
    priority: row.priority || 0,
    start_time: new Date(row.start_time).getTime(),
    end_time: new Date(row.end_time).getTime(),
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    const data = {
      game_code: formModel.game_code,
      title: formModel.title,
      content: formModel.content,
      image_url: formModel.image_url || undefined,
      priority: formModel.priority,
      start_time: new Date(formModel.start_time).toISOString(),
      end_time: new Date(formModel.end_time).toISOString(),
      is_enabled: formModel.is_enabled,
    };
    if (isEdit.value && formModel.announcement_id) {
      await updateAnnouncementApi(formModel.announcement_id, data);
      message.success('更新成功');
    } else {
      await createAnnouncementApi(data);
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
  { title: '标题', key: 'title' },
  { title: '游戏', key: 'game_code' },
  { title: '优先级', key: 'priority' },
  { title: '开始时间', key: 'start_time' },
  { title: '结束时间', key: 'end_time' },
  {
    title: '状态',
    key: 'is_enabled',
    render: (row: OperationsApi.Announcement) =>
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
    render: (row: OperationsApi.Announcement) =>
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
                await deleteAnnouncementApi(row.announcement_id);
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
  <Page title="公告管理" description="管理游戏公告">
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
        <NButton type="primary" @click="openCreate">新增公告</NButton>
      </NSpace>
    </div>
    <NDataTable :columns="columns" :data="dataList" :loading="loading" />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑公告' : '新增公告'"
      preset="card"
      style="width: 600px"
    >
      <NForm label-placement="left" label-width="80">
        <NFormItem label="游戏">
          <NSelect
            v-model:value="formModel.game_code"
            :options="GAME_CODES as any"
            :disabled="isEdit"
            placeholder="选择游戏"
          />
        </NFormItem>
        <NFormItem label="标题">
          <NInput v-model:value="formModel.title" placeholder="请输入标题" />
        </NFormItem>
        <NFormItem label="内容">
          <NInput
            type="textarea"
            v-model:value="formModel.content"
            :rows="4"
            placeholder="请输入内容"
          />
        </NFormItem>
        <NFormItem label="图片URL">
          <NInput
            v-model:value="formModel.image_url"
            placeholder="请输入图片URL"
          />
        </NFormItem>
        <NFormItem label="优先级">
          <NInputNumber v-model:value="formModel.priority" />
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
