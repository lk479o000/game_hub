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
  createGrayRuleApi,
  listGrayRulesApi,
  updateGrayRuleApi,
} from '#/api';
import type { OperationsApi } from '#/api';

const loading = ref(false);
const dataList = ref<OperationsApi.GrayRule[]>([]);
const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  rule_id?: string;
  game_code: string;
  rule_name: string;
  target_type: string;
  target_version: string;
  dimension: string;
  dimension_value: string;
  gray_percent: number;
  is_enabled: boolean;
  start_time: number;
  end_time: number;
}>({
  game_code: '',
  rule_name: '',
  target_type: '',
  target_version: '',
  dimension: '',
  dimension_value: '{}',
  gray_percent: 0,
  is_enabled: true,
  start_time: Date.now(),
  end_time: Date.now() + 7 * 24 * 3600 * 1000,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listGrayRulesApi({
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
    rule_id: undefined,
    game_code: GAME_CODES[0].value,
    rule_name: '',
    target_type: '',
    target_version: '',
    dimension: '',
    dimension_value: '{}',
    gray_percent: 0,
    is_enabled: true,
    start_time: Date.now(),
    end_time: Date.now() + 7 * 24 * 3600 * 1000,
  });
  showModal.value = true;
}

function openEdit(row: OperationsApi.GrayRule) {
  isEdit.value = true;
  Object.assign(formModel, {
    rule_id: row.rule_id,
    game_code: row.game_code,
    rule_name: row.rule_name,
    target_type: row.target_type,
    target_version: row.target_version || '',
    dimension: row.dimension,
    dimension_value: row.dimension_value
      ? JSON.stringify(row.dimension_value, null, 2)
      : '{}',
    gray_percent: row.gray_percent || 0,
    is_enabled: row.is_enabled,
    start_time: row.start_time
      ? new Date(row.start_time).getTime()
      : Date.now(),
    end_time: row.end_time ? new Date(row.end_time).getTime() : Date.now(),
  });
  showModal.value = true;
}

async function handleSubmit() {
  let dimension_value: any = undefined;
  if (formModel.dimension_value.trim()) {
    try {
      dimension_value = JSON.parse(formModel.dimension_value);
    } catch {
      message.error('维度值JSON格式错误');
      return;
    }
  }

  submitLoading.value = true;
  try {
    if (isEdit.value && formModel.rule_id) {
      await updateGrayRuleApi(formModel.rule_id, {
        rule_name: formModel.rule_name,
        target_type: formModel.target_type,
        target_version: formModel.target_version || undefined,
        dimension: formModel.dimension,
        dimension_value,
        gray_percent: formModel.gray_percent,
        is_enabled: formModel.is_enabled,
        start_time: new Date(formModel.start_time).toISOString(),
        end_time: new Date(formModel.end_time).toISOString(),
      });
      message.success('更新成功');
    } else {
      await createGrayRuleApi({
        game_code: formModel.game_code,
        rule_name: formModel.rule_name,
        target_type: formModel.target_type,
        target_version: formModel.target_version || undefined,
        dimension: formModel.dimension,
        dimension_value,
        gray_percent: formModel.gray_percent,
        is_enabled: formModel.is_enabled,
        start_time: new Date(formModel.start_time).toISOString(),
        end_time: new Date(formModel.end_time).toISOString(),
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
  { title: '规则名称', key: 'rule_name' },
  { title: '游戏', key: 'game_code' },
  { title: '目标类型', key: 'target_type' },
  { title: '目标版本', key: 'target_version' },
  { title: '维度', key: 'dimension' },
  { title: '灰度比例', key: 'gray_percent' },
  {
    title: '状态',
    key: 'is_enabled',
    render: (row: OperationsApi.GrayRule) =>
      h(
        NTag,
        { type: row.is_enabled ? 'success' : 'error' },
        { default: () => (row.is_enabled ? '启用' : '禁用') },
      ),
  },
  {
    title: '操作',
    key: 'actions',
    render: (row: OperationsApi.GrayRule) =>
      h(
        NButton,
        { size: 'small', onClick: () => openEdit(row) },
        { default: () => '编辑' },
      ),
  },
];
</script>

<template>
  <Page title="灰度规则管理" description="管理灰度发布规则">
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
        <NButton type="primary" @click="openCreate">新增规则</NButton>
      </NSpace>
    </div>
    <NDataTable :columns="columns" :data="dataList" :loading="loading" />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑规则' : '新增规则'"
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
        <NFormItem label="规则名称">
          <NInput v-model:value="formModel.rule_name" placeholder="规则名称" />
        </NFormItem>
        <NFormItem label="目标类型">
          <NInput v-model:value="formModel.target_type" placeholder="目标类型" />
        </NFormItem>
        <NFormItem label="目标版本">
          <NInput
            v-model:value="formModel.target_version"
            placeholder="目标版本"
          />
        </NFormItem>
        <NFormItem label="维度">
          <NInput v-model:value="formModel.dimension" placeholder="维度" />
        </NFormItem>
        <NFormItem label="维度值(JSON)">
          <NInput
            type="textarea"
            v-model:value="formModel.dimension_value"
            :rows="4"
            placeholder="{}"
          />
        </NFormItem>
        <NFormItem label="灰度比例">
          <NInputNumber
            v-model:value="formModel.gray_percent"
            :max="100"
            :min="0"
          />
        </NFormItem>
        <NFormItem label="启用">
          <NSwitch v-model:value="formModel.is_enabled" />
        </NFormItem>
        <NFormItem label="开始时间">
          <NDatePicker v-model:value="formModel.start_time" type="datetime" />
        </NFormItem>
        <NFormItem label="结束时间">
          <NDatePicker v-model:value="formModel.end_time" type="datetime" />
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
