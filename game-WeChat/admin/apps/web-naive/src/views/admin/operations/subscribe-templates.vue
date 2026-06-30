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
  createSubscribeTemplateApi,
  listSubscribeTemplatesApi,
  updateSubscribeTemplateApi,
} from '#/api';
import type { OperationsApi } from '#/api';

const loading = ref(false);
const dataList = ref<OperationsApi.SubscribeTemplate[]>([]);
const searchGameCode = ref<string | null>(null);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  template_id?: string;
  game_code: string;
  template_code: string;
  template_name: string;
  scene: string;
  is_long_term: boolean;
  is_enabled: boolean;
}>({
  game_code: '',
  template_code: '',
  template_name: '',
  scene: '',
  is_long_term: false,
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listSubscribeTemplatesApi({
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
    template_id: undefined,
    game_code: GAME_CODES[0].value,
    template_code: '',
    template_name: '',
    scene: '',
    is_long_term: false,
    is_enabled: true,
  });
  showModal.value = true;
}

function openEdit(row: OperationsApi.SubscribeTemplate) {
  isEdit.value = true;
  Object.assign(formModel, {
    template_id: row.template_id,
    game_code: row.game_code,
    template_code: row.template_code,
    template_name: row.template_name,
    scene: row.scene || '',
    is_long_term: row.is_long_term,
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    if (isEdit.value && formModel.template_id) {
      await updateSubscribeTemplateApi(formModel.template_id, {
        template_name: formModel.template_name,
        scene: formModel.scene || undefined,
        is_long_term: formModel.is_long_term,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createSubscribeTemplateApi({
        game_code: formModel.game_code,
        template_code: formModel.template_code,
        template_name: formModel.template_name,
        scene: formModel.scene || undefined,
        is_long_term: formModel.is_long_term,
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
  { title: '模板编码', key: 'template_code' },
  { title: '游戏', key: 'game_code' },
  { title: '模板名称', key: 'template_name' },
  { title: '场景', key: 'scene' },
  {
    title: '长期',
    key: 'is_long_term',
    render: (row: OperationsApi.SubscribeTemplate) =>
      h(
        NTag,
        { type: row.is_long_term ? 'success' : 'default' },
        { default: () => (row.is_long_term ? '是' : '否') },
      ),
  },
  {
    title: '状态',
    key: 'is_enabled',
    render: (row: OperationsApi.SubscribeTemplate) =>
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
    render: (row: OperationsApi.SubscribeTemplate) =>
      h(
        NButton,
        { size: 'small', onClick: () => openEdit(row) },
        { default: () => '编辑' },
      ),
  },
];
</script>

<template>
  <Page title="订阅模板管理" description="管理订阅消息模板">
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
        <NButton type="primary" @click="openCreate">新增模板</NButton>
      </NSpace>
    </div>
    <NDataTable :columns="columns" :data="dataList" :loading="loading" />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑模板' : '新增模板'"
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
        <NFormItem label="模板编码">
          <NInput
            v-model:value="formModel.template_code"
            :disabled="isEdit"
            placeholder="模板唯一编码"
          />
        </NFormItem>
        <NFormItem label="模板名称">
          <NInput
            v-model:value="formModel.template_name"
            placeholder="模板名称"
          />
        </NFormItem>
        <NFormItem label="场景">
          <NInput v-model:value="formModel.scene" placeholder="使用场景" />
        </NFormItem>
        <NFormItem label="长期订阅">
          <NSwitch v-model:value="formModel.is_long_term" />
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
