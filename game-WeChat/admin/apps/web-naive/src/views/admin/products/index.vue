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
  listProductsApi,
  createProductApi,
  updateProductApi,
  deleteProductApi,
  GAME_CODES,
} from '#/api';
import type { ItemsApi } from '#/api';

const loading = ref(false);
const dataList = ref<ItemsApi.Product[]>([]);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchGameCode = ref<string | null>(null);
const searchProductType = ref('');

const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  product_id: string;
  game_code: string;
  product_name: string;
  product_type: string;
  pay_mode: string;
  mp_product_id: string;
  price: string;
  amount_fen: number;
  item_rewards: string;
  sort_order: number;
  is_enabled: boolean;
}>({
  product_id: '',
  game_code: '',
  product_name: '',
  product_type: '',
  pay_mode: '',
  mp_product_id: '',
  price: '0',
  amount_fen: 0,
  item_rewards: '[]',
  sort_order: 0,
  is_enabled: true,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listProductsApi({
      game_code: searchGameCode.value || undefined,
      product_type: searchProductType.value || undefined,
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
  searchProductType.value = '';
  fetchData();
}

function resetForm() {
  Object.assign(formModel, {
    product_id: '',
    game_code: '',
    product_name: '',
    product_type: '',
    pay_mode: '',
    mp_product_id: '',
    price: '0',
    amount_fen: 0,
    item_rewards: '[]',
    sort_order: 0,
    is_enabled: true,
  });
}

function openCreate() {
  isEdit.value = false;
  resetForm();
  showModal.value = true;
}

function openEdit(row: ItemsApi.Product) {
  isEdit.value = true;
  Object.assign(formModel, {
    product_id: row.product_id,
    game_code: row.game_code,
    product_name: row.product_name,
    product_type: row.product_type,
    pay_mode: row.pay_mode || '',
    mp_product_id: row.mp_product_id || '',
    price: row.price ?? '0',
    amount_fen: row.amount_fen ?? 0,
    item_rewards: JSON.stringify(row.item_rewards ?? [], null, 2),
    sort_order: row.sort_order ?? 0,
    is_enabled: row.is_enabled,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    let itemRewards: any = [];
    try {
      itemRewards = JSON.parse(formModel.item_rewards || '[]');
    } catch {
      message.error('item_rewards JSON 格式错误');
      submitLoading.value = false;
      return;
    }
    if (isEdit.value) {
      await updateProductApi(formModel.product_id, {
        product_name: formModel.product_name,
        product_type: formModel.product_type,
        pay_mode: formModel.pay_mode,
        mp_product_id: formModel.mp_product_id,
        price: formModel.price,
        amount_fen: formModel.amount_fen,
        item_rewards: itemRewards,
        sort_order: formModel.sort_order,
        is_enabled: formModel.is_enabled,
      });
      message.success('更新成功');
    } else {
      await createProductApi({
        product_id: formModel.product_id,
        game_code: formModel.game_code,
        product_name: formModel.product_name,
        product_type: formModel.product_type,
        pay_mode: formModel.pay_mode,
        mp_product_id: formModel.mp_product_id,
        price: formModel.price,
        amount_fen: formModel.amount_fen,
        item_rewards: itemRewards,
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

async function handleDelete(row: ItemsApi.Product) {
  await deleteProductApi(row.product_id);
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
  { title: '商品ID', key: 'product_id' },
  {
    title: '游戏',
    key: 'game_code',
    render: (row: ItemsApi.Product) => gameLabel(row.game_code),
  },
  { title: '商品名称', key: 'product_name' },
  { title: '商品类型', key: 'product_type' },
  { title: '价格', key: 'price' },
  {
    title: '金额(分)',
    key: 'amount_fen',
    render: (row: ItemsApi.Product) => row.amount_fen,
  },
  {
    title: '启用状态',
    key: 'is_enabled',
    render: (row: ItemsApi.Product) =>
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
    render: (row: ItemsApi.Product) =>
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
                default: () => '确认删除该商品？',
              },
            ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="商品管理" description="管理游戏内购商品配置">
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
          v-model:value="searchProductType"
          placeholder="商品类型"
          clearable
          style="width: 160px"
          @keyup.enter="handleSearch"
        />
        <NButton type="primary" @click="handleSearch">搜索</NButton>
        <NButton @click="handleReset">重置</NButton>
        <NButton type="primary" @click="openCreate">新增商品</NButton>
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
      :title="isEdit ? '编辑商品' : '新增商品'"
      preset="card"
      style="width: 640px"
    >
      <NForm label-placement="left" label-width="100">
        <NFormItem label="商品ID" required>
          <NInput
            v-model:value="formModel.product_id"
            placeholder="请输入商品ID"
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
        <NFormItem label="商品名称" required>
          <NInput
            v-model:value="formModel.product_name"
            placeholder="请输入商品名称"
          />
        </NFormItem>
        <NFormItem label="商品类型" required>
          <NInput
            v-model:value="formModel.product_type"
            placeholder="请输入商品类型"
          />
        </NFormItem>
        <NFormItem label="支付方式">
          <NInput
            v-model:value="formModel.pay_mode"
            placeholder="请输入支付方式"
          />
        </NFormItem>
        <NFormItem label="小程序商品ID">
          <NInput
            v-model:value="formModel.mp_product_id"
            placeholder="请输入小程序商品ID"
          />
        </NFormItem>
        <NFormItem label="价格">
          <NInput v-model:value="formModel.price" placeholder="请输入价格" />
        </NFormItem>
        <NFormItem label="金额(分)">
          <NInputNumber
            v-model:value="formModel.amount_fen"
            :min="0"
            style="width: 100%"
          />
        </NFormItem>
        <NFormItem label="道具奖励">
          <NInput
            v-model:value="formModel.item_rewards"
            type="textarea"
            :rows="4"
            placeholder='请输入 JSON 数组，例如 [{"item_id":"coin","quantity":100}]'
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
