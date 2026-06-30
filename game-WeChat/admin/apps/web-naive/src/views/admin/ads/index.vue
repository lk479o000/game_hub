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
  listAdsApi,
  createAdsApi,
  updateAdsApi,
  deleteAdsApi,
  GAME_CODES,
} from '#/api';
import type { AdsApi } from '#/api';

const loading = ref(false);
const dataList = ref<AdsApi.AdsConfig[]>([]);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  game_code: string;
  ad_slot: string;
  ad_type: string;
  cooldown_seconds: number;
  daily_max: number;
  reward: string;
  weight: number;
  is_ad_free_disabled: boolean;
  is_enabled: boolean;
  ad_id?: string;
}>({
  game_code: '',
  ad_slot: '',
  ad_type: '',
  cooldown_seconds: 0,
  daily_max: 0,
  reward: '{}',
  weight: 1,
  is_ad_free_disabled: false,
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listAdsApi({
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
    ad_slot: '',
    ad_type: '',
    cooldown_seconds: 0,
    daily_max: 0,
    reward: '{}',
    weight: 1,
    is_ad_free_disabled: false,
    is_enabled: true,
    ad_id: undefined,
  });
}

function openCreate() {
  isEdit.value = false;
  resetForm();
  showModal.value = true;
}

function openEdit(row: AdsApi.AdsConfig) {
  isEdit.value = true;
  Object.assign(formModel, {
    game_code: row.game_code,
    ad_slot: row.ad_slot,
    ad_type: row.ad_type,
    cooldown_seconds: row.cooldown_seconds ?? 0,
    daily_max: row.daily_max ?? 0,
    reward: JSON.stringify(row.reward ?? {}, null, 2),
    weight: row.weight ?? 1,
    is_ad_free_disabled: row.is_ad_free_disabled,
    is_enabled: row.is_enabled,
    ad_id: row.ad_id,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    let reward: any = {};
    try {
      reward = JSON.parse(formModel.reward || '{}');
    } catch {
      message.error('reward JSON 格式错误');
      submitLoading.value = false;
      return;
    }
    if (isEdit.value && formModel.ad_id) {
      await updateAdsApi(formModel.ad_id, {
        ad_type: formModel.ad_type,
        cooldown_seconds: formModel.cooldown_seconds,
        daily_max: formModel.daily_max,
        reward,
        weight: formModel.weight,
        is_ad_free_disabled: formModel.is_ad_free_disabled,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createAdsApi({
        game_code: formModel.game_code,
        ad_slot: formModel.ad_slot,
        ad_type: formModel.ad_type,
        cooldown_seconds: formModel.cooldown_seconds,
        daily_max: formModel.daily_max,
        reward,
        weight: formModel.weight,
        is_ad_free_disabled: formModel.is_ad_free_disabled,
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

async function handleDelete(row: AdsApi.AdsConfig) {
  await deleteAdsApi(row.ad_id);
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
  { title: '广告位', key: 'ad_slot' },
  {
    title: '游戏',
    key: 'game_code',
    render: (row: AdsApi.AdsConfig) => gameLabel(row.game_code),
  },
  { title: '广告类型', key: 'ad_type' },
  { title: '冷却(秒)', key: 'cooldown_seconds' },
  { title: '每日上限', key: 'daily_max' },
  { title: '权重', key: 'weight' },
  {
    title: '免广告禁用',
    key: 'is_ad_free_disabled',
    render: (row: AdsApi.AdsConfig) =>
      h(
        NTag,
        {
          type: row.is_ad_free_disabled ? 'warning' : 'default',
          size: 'small',
        },
        { default: () => (row.is_ad_free_disabled ? '是' : '否') },
      ),
  },
  {
    title: '启用状态',
    key: 'is_enabled',
    render: (row: AdsApi.AdsConfig) =>
      h(
        NTag,
        { type: row.is_enabled ? 'success' : 'error' },
        { default: () => (row.is_enabled ? '启用' : '禁用') },
      ),
  },
  {
    title: '操作',
    key: 'actions',
    render: (row: AdsApi.AdsConfig) =>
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
                default: () => '确认删除该广告配置？',
              },
            ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="广告配置管理" description="管理游戏广告位配置">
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
        <NButton type="primary" @click="openCreate">新增广告配置</NButton>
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
      :title="isEdit ? '编辑广告配置' : '新增广告配置'"
      preset="card"
      style="width: 600px"
    >
      <NForm label-placement="left" label-width="120">
        <NFormItem label="游戏" required>
          <NSelect
            v-model:value="formModel.game_code"
            :options="[...GAME_CODES]"
            placeholder="请选择游戏"
            :disabled="isEdit"
          />
        </NFormItem>
        <NFormItem label="广告位" required>
          <NInput
            v-model:value="formModel.ad_slot"
            placeholder="请输入广告位标识"
            :disabled="isEdit"
          />
        </NFormItem>
        <NFormItem label="广告类型" required>
          <NInput
            v-model:value="formModel.ad_type"
            placeholder="请输入广告类型"
          />
        </NFormItem>
        <NFormItem label="冷却(秒)">
          <NInputNumber
            v-model:value="formModel.cooldown_seconds"
            :min="0"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="每日上限">
          <NInputNumber
            v-model:value="formModel.daily_max"
            :min="0"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="奖励配置">
          <NInput
            v-model:value="formModel.reward"
            type="textarea"
            :rows="4"
            placeholder="请输入 JSON 格式数据"
          />
        </NFormItem>
        <NFormItem label="权重">
          <NInputNumber
            v-model:value="formModel.weight"
            :min="0"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="免广告禁用">
          <NSwitch v-model:value="formModel.is_ad_free_disabled" />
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
