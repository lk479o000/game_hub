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
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  listAchievementsApi,
  createAchievementApi,
  updateAchievementApi,
  deleteAchievementApi,
  GAME_CODES,
} from '#/api';
import type { TasksApi } from '#/api';

const loading = ref(false);
const dataList = ref<TasksApi.Achievement[]>([]);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  game_code: string;
  achievement_code: string;
  achievement_name: string;
  description: string;
  condition_type: string;
  condition_value: string;
  reward: string;
  icon_url: string;
  sort_order: number;
  is_enabled: boolean;
  achievement_id?: string;
}>({
  game_code: '',
  achievement_code: '',
  achievement_name: '',
  description: '',
  condition_type: '',
  condition_value: '{}',
  reward: '{}',
  icon_url: '',
  sort_order: 0,
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listAchievementsApi({
      game_code: searchGameCode.value || undefined,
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
  fetchData();
}

function resetForm() {
  Object.assign(formModel, {
    game_code: '',
    achievement_code: '',
    achievement_name: '',
    description: '',
    condition_type: '',
    condition_value: '{}',
    reward: '{}',
    icon_url: '',
    sort_order: 0,
    is_enabled: true,
    achievement_id: undefined,
  });
}

function openCreate() {
  isEdit.value = false;
  resetForm();
  showModal.value = true;
}

function openEdit(row: TasksApi.Achievement) {
  isEdit.value = true;
  Object.assign(formModel, {
    game_code: row.game_code,
    achievement_code: row.achievement_code,
    achievement_name: row.achievement_name,
    description: row.description || '',
    condition_type: row.condition_type,
    condition_value: JSON.stringify(row.condition_value ?? {}, null, 2),
    reward: JSON.stringify(row.reward ?? {}, null, 2),
    icon_url: row.icon_url || '',
    sort_order: row.sort_order ?? 0,
    is_enabled: row.is_enabled,
    achievement_id: row.achievement_id,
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
    if (isEdit.value && formModel.achievement_id) {
      await updateAchievementApi(formModel.achievement_id, {
        achievement_name: formModel.achievement_name,
        description: formModel.description,
        condition_type: formModel.condition_type,
        condition_value: conditionValue,
        reward,
        icon_url: formModel.icon_url,
        sort_order: formModel.sort_order,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createAchievementApi({
        game_code: formModel.game_code,
        achievement_code: formModel.achievement_code,
        achievement_name: formModel.achievement_name,
        description: formModel.description,
        condition_type: formModel.condition_type,
        condition_value: conditionValue,
        reward,
        icon_url: formModel.icon_url,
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

async function handleDelete(row: TasksApi.Achievement) {
  await deleteAchievementApi(row.achievement_id);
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
  { title: '成就编码', key: 'achievement_code' },
  {
    title: '游戏',
    key: 'game_code',
    render: (row: TasksApi.Achievement) => gameLabel(row.game_code),
  },
  { title: '成就名称', key: 'achievement_name' },
  { title: '条件类型', key: 'condition_type' },
  { title: '排序', key: 'sort_order' },
  {
    title: '启用状态',
    key: 'is_enabled',
    render: (row: TasksApi.Achievement) =>
      h(
        NTag,
        { type: row.is_enabled ? 'success' : 'error' },
        { default: () => (row.is_enabled ? '启用' : '禁用') },
      ),
  },
  {
    title: '操作',
    key: 'actions',
    render: (row: TasksApi.Achievement) =>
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
                default: () => '确认删除该成就？',
              },
            ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="成就管理" description="管理游戏成就配置">
    <div class="mb-4">
      <NSpace>
        <NSelect
          v-model:value="searchGameCode"
          :options="[...GAME_CODES]"
          placeholder="选择游戏"
          clearable
          style="width: 180px"
        />
        <NButton type="primary" @click="handleSearch">搜索</NButton>
        <NButton @click="handleReset">重置</NButton>
        <NButton type="primary" @click="openCreate">新增成就</NButton>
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
      :title="isEdit ? '编辑成就' : '新增成就'"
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
        <NFormItem label="成就编码" required>
          <NInput
            v-model:value="formModel.achievement_code"
            placeholder="请输入成就编码"
            :disabled="isEdit"
          />
        </NFormItem>
        <NFormItem label="成就名称" required>
          <NInput
            v-model:value="formModel.achievement_name"
            placeholder="请输入成就名称"
          />
        </NFormItem>
        <NFormItem label="描述">
          <NInput
            v-model:value="formModel.description"
            type="textarea"
            :rows="2"
            placeholder="请输入描述"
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
        <NFormItem label="图标URL">
          <NInput
            v-model:value="formModel.icon_url"
            placeholder="请输入图标URL"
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
