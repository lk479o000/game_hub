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
  listLevelsApi,
  createLevelApi,
  updateLevelApi,
  deleteLevelApi,
  GAME_CODES,
} from '#/api';
import type { LevelsApi } from '#/api';

const loading = ref(false);
const dataList = ref<LevelsApi.LevelConfig[]>([]);
const total = ref(0);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  game_code: string;
  level_id: string;
  level_name: string;
  level_index: number;
  difficulty: number;
  level_data: string;
  score_rules: string;
  star_rules: string;
  is_enabled: boolean;
}>({
  game_code: '',
  level_id: '',
  level_name: '',
  level_index: 0,
  difficulty: 1,
  level_data: '{}',
  score_rules: '{}',
  star_rules: '{}',
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listLevelsApi({
      page: pagination.page,
      pageSize: pagination.pageSize,
      game_code: searchGameCode.value || undefined,
    });
    dataList.value = res.list;
    total.value = res.total;
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  pagination.page = 1;
  fetchData();
}

function handleReset() {
  searchGameCode.value = null;
  pagination.page = 1;
  fetchData();
}

function resetForm() {
  Object.assign(formModel, {
    game_code: '',
    level_id: '',
    level_name: '',
    level_index: 0,
    difficulty: 1,
    level_data: '{}',
    score_rules: '{}',
    star_rules: '{}',
    is_enabled: true,
  });
}

function openCreate() {
  isEdit.value = false;
  resetForm();
  showModal.value = true;
}

function openEdit(row: LevelsApi.LevelConfig) {
  isEdit.value = true;
  Object.assign(formModel, {
    game_code: row.game_code,
    level_id: row.level_id,
    level_name: row.level_name,
    level_index: row.level_index,
    difficulty: row.difficulty,
    level_data: JSON.stringify(row.level_data ?? {}, null, 2),
    score_rules: JSON.stringify(row.score_rules ?? {}, null, 2),
    star_rules: JSON.stringify(row.star_rules ?? {}, null, 2),
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    let levelData: any = {};
    let scoreRules: any = {};
    let starRules: any = {};
    try {
      levelData = JSON.parse(formModel.level_data || '{}');
      scoreRules = JSON.parse(formModel.score_rules || '{}');
      starRules = JSON.parse(formModel.star_rules || '{}');
    } catch {
      message.error('JSON 格式错误，请检查 level_data / score_rules / star_rules');
      submitLoading.value = false;
      return;
    }
    if (isEdit.value) {
      await updateLevelApi(formModel.level_id, {
        level_name: formModel.level_name,
        level_index: formModel.level_index,
        difficulty: formModel.difficulty,
        level_data: levelData,
        score_rules: scoreRules,
        star_rules: starRules,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createLevelApi({
        game_code: formModel.game_code,
        level_id: formModel.level_id,
        level_name: formModel.level_name,
        level_index: formModel.level_index,
        difficulty: formModel.difficulty,
        level_data: levelData,
        score_rules: scoreRules,
        star_rules: starRules,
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

async function handleDelete(row: LevelsApi.LevelConfig) {
  await deleteLevelApi(row.level_id);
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
  { title: '关卡ID', key: 'level_id' },
  {
    title: '游戏',
    key: 'game_code',
    render: (row: LevelsApi.LevelConfig) => gameLabel(row.game_code),
  },
  { title: '关卡名称', key: 'level_name' },
  { title: '关卡序号', key: 'level_index' },
  { title: '难度', key: 'difficulty' },
  {
    title: '启用状态',
    key: 'is_enabled',
    render: (row: LevelsApi.LevelConfig) =>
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
    render: (row: LevelsApi.LevelConfig) =>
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
                default: () => '确认删除该关卡？',
              },
            ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="关卡配置管理" description="管理游戏关卡配置">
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
        <NButton type="primary" @click="openCreate">新增关卡</NButton>
      </NSpace>
    </div>
    <NDataTable
      :columns="columns"
      :data="dataList"
      :loading="loading"
      :pagination="{
        page: pagination.page,
        pageSize: pagination.pageSize,
        itemCount: total,
        showSizePicker: true,
        pageSizes: [10, 20, 50, 100],
      }"
      remote
      @update:page="
        (p: number) => {
          pagination.page = p;
          fetchData();
        }
      "
      @update:page-size="
        (s: number) => {
          pagination.pageSize = s;
          pagination.page = 1;
          fetchData();
        }
      "
    />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑关卡' : '新增关卡'"
      preset="card"
      style="width: 640px"
    >
      <NForm label-placement="left" label-width="100">
        <NFormItem label="游戏" required>
          <NSelect
            v-model:value="formModel.game_code"
            :options="[...GAME_CODES]"
            placeholder="请选择游戏"
            :disabled="isEdit"
          />
        </NFormItem>
        <NFormItem label="关卡ID" required>
          <NInput
            v-model:value="formModel.level_id"
            placeholder="请输入关卡ID"
            :disabled="isEdit"
          />
        </NFormItem>
        <NFormItem label="关卡名称" required>
          <NInput
            v-model:value="formModel.level_name"
            placeholder="请输入关卡名称"
          />
        </NFormItem>
        <NFormItem label="关卡序号">
          <NInputNumber
            v-model:value="formModel.level_index"
            :min="0"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="难度">
          <NInputNumber
            v-model:value="formModel.difficulty"
            :min="0"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="关卡数据">
          <NInput
            v-model:value="formModel.level_data"
            type="textarea"
            :rows="4"
            placeholder="请输入 JSON 格式数据"
          />
        </NFormItem>
        <NFormItem label="得分规则">
          <NInput
            v-model:value="formModel.score_rules"
            type="textarea"
            :rows="4"
            placeholder="请输入 JSON 格式数据"
          />
        </NFormItem>
        <NFormItem label="星级规则">
          <NInput
            v-model:value="formModel.star_rules"
            type="textarea"
            :rows="4"
            placeholder="请输入 JSON 格式数据"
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
