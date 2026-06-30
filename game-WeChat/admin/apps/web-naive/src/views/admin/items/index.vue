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
  listItemsApi,
  createItemApi,
  updateItemApi,
  deleteItemApi,
  grantItemApi,
  GAME_CODES,
} from '#/api';
import type { ItemsApi } from '#/api';

const loading = ref(false);
const dataList = ref<ItemsApi.Item[]>([]);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchGameCode = ref<string | null>(null);
const searchItemType = ref('');

const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const showGrantModal = ref(false);
const grantLoading = ref(false);

const formModel = reactive<{
  item_id: string;
  game_code: string;
  item_name: string;
  item_type: string;
  rarity: string;
  description: string;
  icon_url: string;
  max_stack: number;
  is_sellable: boolean;
  is_enabled: boolean;
}>({
  item_id: '',
  game_code: '',
  item_name: '',
  item_type: '',
  rarity: '',
  description: '',
  icon_url: '',
  max_stack: 99,
  is_sellable: false,
  is_enabled: true,
});

const grantModel = reactive<{
  user_id: string;
  game_code: string;
  item_id: string;
  quantity: number;
  reason: string;
}>({
  user_id: '',
  game_code: '',
  item_id: '',
  quantity: 1,
  reason: '',
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listItemsApi({
      game_code: searchGameCode.value || undefined,
      item_type: searchItemType.value || undefined,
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
  searchItemType.value = '';
  fetchData();
}

function resetForm() {
  Object.assign(formModel, {
    item_id: '',
    game_code: '',
    item_name: '',
    item_type: '',
    rarity: '',
    description: '',
    icon_url: '',
    max_stack: 99,
    is_sellable: false,
    is_enabled: true,
  });
}

function openCreate() {
  isEdit.value = false;
  resetForm();
  showModal.value = true;
}

function openEdit(row: ItemsApi.Item) {
  isEdit.value = true;
  Object.assign(formModel, {
    item_id: row.item_id,
    game_code: row.game_code,
    item_name: row.item_name,
    item_type: row.item_type,
    rarity: row.rarity || '',
    description: row.description || '',
    icon_url: row.icon_url || '',
    max_stack: row.max_stack ?? 99,
    is_sellable: row.is_sellable,
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    if (isEdit.value) {
      await updateItemApi(formModel.item_id, {
        item_name: formModel.item_name,
        rarity: formModel.rarity,
        description: formModel.description,
        icon_url: formModel.icon_url,
        max_stack: formModel.max_stack,
        is_sellable: formModel.is_sellable,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createItemApi({
        item_id: formModel.item_id,
        game_code: formModel.game_code,
        item_name: formModel.item_name,
        item_type: formModel.item_type,
        rarity: formModel.rarity,
        description: formModel.description,
        icon_url: formModel.icon_url,
        max_stack: formModel.max_stack,
        is_sellable: formModel.is_sellable,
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

async function handleDelete(row: ItemsApi.Item) {
  await deleteItemApi(row.item_id);
  message.success('删除成功');
  fetchData();
}

function openGrant(row?: ItemsApi.Item) {
  Object.assign(grantModel, {
    user_id: '',
    game_code: row?.game_code || '',
    item_id: row?.item_id || '',
    quantity: 1,
    reason: '',
  });
  showGrantModal.value = true;
}

async function handleGrant() {
  if (!grantModel.user_id) {
    message.warning('请输入用户ID');
    return;
  }
  if (!grantModel.game_code) {
    message.warning('请选择游戏');
    return;
  }
  if (!grantModel.item_id) {
    message.warning('请输入道具ID');
    return;
  }
  grantLoading.value = true;
  try {
    await grantItemApi({
      user_id: grantModel.user_id,
      game_code: grantModel.game_code,
      item_id: grantModel.item_id,
      quantity: grantModel.quantity,
      reason: grantModel.reason || undefined,
    });
    message.success('发放成功');
    showGrantModal.value = false;
  } finally {
    grantLoading.value = false;
  }
}

onMounted(() => fetchData());

function gameLabel(code: string) {
  const found = (
    GAME_CODES as readonly { label: string; value: string }[]
  ).find((g) => g.value === code);
  return found ? found.label : code;
}

const columns = [
  { title: '道具ID', key: 'item_id' },
  {
    title: '游戏',
    key: 'game_code',
    render: (row: ItemsApi.Item) => gameLabel(row.game_code),
  },
  { title: '道具名称', key: 'item_name' },
  { title: '道具类型', key: 'item_type' },
  { title: '稀有度', key: 'rarity' },
  {
    title: '可出售',
    key: 'is_sellable',
    render: (row: ItemsApi.Item) =>
      h(
        NTag,
        { type: row.is_sellable ? 'success' : 'default', size: 'small' },
        { default: () => (row.is_sellable ? '是' : '否') },
      ),
  },
  {
    title: '启用状态',
    key: 'is_enabled',
    render: (row: ItemsApi.Item) =>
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
    render: (row: ItemsApi.Item) =>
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
              NButton,
              {
                size: 'small',
                type: 'info',
                onClick: () => openGrant(row),
              },
              { default: () => '发放' },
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
                default: () => '确认删除该道具？',
              },
            ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="道具管理" description="管理游戏道具配置">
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
          v-model:value="searchItemType"
          placeholder="道具类型"
          clearable
          style="width: 160px"
          @keyup.enter="handleSearch"
        />
        <NButton type="primary" @click="handleSearch">搜索</NButton>
        <NButton @click="handleReset">重置</NButton>
        <NButton type="primary" @click="openCreate">新增道具</NButton>
        <NButton type="info" @click="openGrant()">发放道具</NButton>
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
      :title="isEdit ? '编辑道具' : '新增道具'"
      preset="card"
      style="width: 600px"
    >
      <NForm label-placement="left" label-width="100">
        <NFormItem label="道具ID" required>
          <NInput
            v-model:value="formModel.item_id"
            placeholder="请输入道具ID"
            :disabled="isEdit"
          />
        </NFormItem>
        <NFormItem label="游戏" required>
          <NSelect
            v-model:value="formModel.game_code"
            :options="[...GAME_CODES]"
            placeholder="请选择游戏"
          />
        </NFormItem>
        <NFormItem label="道具名称" required>
          <NInput
            v-model:value="formModel.item_name"
            placeholder="请输入道具名称"
          />
        </NFormItem>
        <NFormItem label="道具类型" required>
          <NInput
            v-model:value="formModel.item_type"
            placeholder="请输入道具类型"
          />
        </NFormItem>
        <NFormItem label="稀有度">
          <NInput v-model:value="formModel.rarity" placeholder="请输入稀有度" />
        </NFormItem>
        <NFormItem label="描述">
          <NInput
            v-model:value="formModel.description"
            type="textarea"
            :rows="2"
            placeholder="请输入描述"
          />
        </NFormItem>
        <NFormItem label="图标URL">
          <NInput v-model:value="formModel.icon_url" placeholder="请输入图标URL" />
        </NFormItem>
        <NFormItem label="最大堆叠">
          <NInputNumber
            v-model:value="formModel.max_stack"
            :min="1"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="可出售">
          <NSwitch v-model:value="formModel.is_sellable" />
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
    <NModal
      v-model:show="showGrantModal"
      title="发放道具"
      preset="card"
      style="width: 480px"
    >
      <NForm label-placement="left" label-width="80">
        <NFormItem label="用户ID" required>
          <NInput v-model:value="grantModel.user_id" placeholder="请输入用户ID" />
        </NFormItem>
        <NFormItem label="游戏" required>
          <NSelect
            v-model:value="grantModel.game_code"
            :options="[...GAME_CODES]"
            placeholder="请选择游戏"
          />
        </NFormItem>
        <NFormItem label="道具ID" required>
          <NInput v-model:value="grantModel.item_id" placeholder="请输入道具ID" />
        </NFormItem>
        <NFormItem label="数量" required>
          <NInputNumber
            v-model:value="grantModel.quantity"
            :min="1"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="原因">
          <NInput
            v-model:value="grantModel.reason"
            type="textarea"
            :rows="2"
            placeholder="请输入发放原因（可选）"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showGrantModal = false">取消</NButton>
          <NButton type="primary" :loading="grantLoading" @click="handleGrant">
            确定
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </Page>
</template>
