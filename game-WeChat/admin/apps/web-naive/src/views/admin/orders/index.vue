<script setup lang="ts">
import { ref, reactive, computed, onMounted, h } from 'vue';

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
  NTag,
  NDatePicker,
  NCard,
  NGrid,
  NGi,
  NStatistic,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  listOrdersApi,
  getOrderApi,
  refundOrderApi,
  GAME_CODES,
} from '#/api';
import type { OrdersApi } from '#/api';

const loading = ref(false);
const dataList = ref<OrdersApi.Order[]>([]);
const total = ref(0);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchGameCode = ref<string | null>(null);
const searchStatus = ref<string | null>(null);
const searchUserId = ref('');
const dateRange = ref<[number, number] | null>(null);

const showDetailModal = ref(false);
const detailLoading = ref(false);
const detailData = ref<OrdersApi.Order | null>(null);

const showRefundModal = ref(false);
const refundLoading = ref(false);
const refundReason = ref('');
const refundTargetId = ref('');

const STATUS_OPTIONS = [
  { label: '待支付', value: 'pending' },
  { label: '已支付', value: 'paid' },
  { label: '已退款', value: 'refunded' },
  { label: '已关闭', value: 'closed' },
];

const totalAmountFen = computed(() =>
  dataList.value
    .filter((o) => o.status === 'paid')
    .reduce((sum, o) => sum + (o.amount_fen || 0), 0),
);

const totalAmountYuan = computed(() =>
  (totalAmountFen.value / 100).toFixed(2),
);

function statusTagType(status: string) {
  switch (status) {
    case 'paid': {
      return 'success';
    }
    case 'pending': {
      return 'warning';
    }
    case 'refunded': {
      return 'info';
    }
    case 'closed': {
      return 'error';
    }
    default: {
      return 'default';
    }
  }
}

function statusLabel(status: string) {
  const found = STATUS_OPTIONS.find((s) => s.value === status);
  return found ? found.label : status;
}

async function fetchData() {
  loading.value = true;
  try {
    let startDate: string | undefined;
    let endDate: string | undefined;
    if (dateRange.value && dateRange.value.length === 2) {
      startDate = new Date(dateRange.value[0]).toISOString();
      endDate = new Date(dateRange.value[1]).toISOString();
    }
    const res = await listOrdersApi({
      page: pagination.page,
      pageSize: pagination.pageSize,
      game_code: searchGameCode.value || undefined,
      status: searchStatus.value || undefined,
      user_id: searchUserId.value || undefined,
      start_date: startDate,
      end_date: endDate,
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
  searchStatus.value = null;
  searchUserId.value = '';
  dateRange.value = null;
  pagination.page = 1;
  fetchData();
}

async function openDetail(row: OrdersApi.Order) {
  showDetailModal.value = true;
  detailLoading.value = true;
  detailData.value = null;
  try {
    const res = await getOrderApi(row.order_id);
    detailData.value = res;
  } catch {
    detailData.value = row;
  } finally {
    detailLoading.value = false;
  }
}

function openRefund(row: OrdersApi.Order) {
  refundTargetId.value = row.order_id;
  refundReason.value = '';
  showRefundModal.value = true;
}

async function handleRefund() {
  if (!refundReason.value) {
    message.warning('请输入退款原因');
    return;
  }
  refundLoading.value = true;
  try {
    await refundOrderApi(refundTargetId.value, refundReason.value);
    message.success('退款成功');
    showRefundModal.value = false;
    fetchData();
  } finally {
    refundLoading.value = false;
  }
}

onMounted(() => fetchData());

function gameLabel(code: string) {
  const found = (
    GAME_CODES as readonly { label: string; value: string }[]
  ).find((g) => g.value === code);
  return found ? found.label : code;
}

function truncateUserId(userId: string) {
  if (!userId) return '-';
  return userId.length > 12 ? `${userId.slice(0, 8)}...${userId.slice(-4)}` : userId;
}

function fenToYuan(fen: number) {
  return `¥${(fen / 100).toFixed(2)}`;
}

const columns = [
  { title: '订单ID', key: 'order_id', ellipsis: { tooltip: true } },
  {
    title: '游戏',
    key: 'game_code',
    render: (row: OrdersApi.Order) => gameLabel(row.game_code),
  },
  {
    title: '用户ID',
    key: 'user_id',
    render: (row: OrdersApi.Order) => truncateUserId(row.user_id),
  },
  { title: '商品名称', key: 'product_name', ellipsis: { tooltip: true } },
  {
    title: '金额',
    key: 'amount_fen',
    render: (row: OrdersApi.Order) => fenToYuan(row.amount_fen),
  },
  {
    title: '状态',
    key: 'status',
    render: (row: OrdersApi.Order) =>
      h(
        NTag,
        { type: statusTagType(row.status), size: 'small' },
        { default: () => statusLabel(row.status) },
      ),
  },
  { title: '支付方式', key: 'pay_mode' },
  { title: '支付时间', key: 'paid_at' },
  { title: '创建时间', key: 'created_at' },
  {
    title: '操作',
    key: 'actions',
    render: (row: OrdersApi.Order) =>
      h(
        NSpace,
        null,
        {
          default: () => [
            h(
              NButton,
              { size: 'small', onClick: () => openDetail(row) },
              { default: () => '查看' },
            ),
            row.status === 'paid'
              ? h(
                  NButton,
                  {
                    size: 'small',
                    type: 'warning',
                    onClick: () => openRefund(row),
                  },
                  { default: () => '退款' },
                )
              : null,
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="订单管理" description="管理游戏订单及退款">
    <div class="mb-4">
      <NGrid :cols="4" :x-gap="16">
        <NGi>
          <NCard size="small">
            <NStatistic
              label="已支付订单总额（当前页）"
              :value="totalAmountYuan"
            />
          </NCard>
        </NGi>
      </NGrid>
    </div>
    <div class="mb-4">
      <NSpace>
        <NSelect
          v-model:value="searchGameCode"
          :options="[...GAME_CODES]"
          placeholder="选择游戏"
          clearable
          style="width: 180px"
        />
        <NSelect
          v-model:value="searchStatus"
          :options="STATUS_OPTIONS"
          placeholder="订单状态"
          clearable
          style="width: 140px"
        />
        <NInput
          v-model:value="searchUserId"
          placeholder="用户ID"
          clearable
          style="width: 200px"
          @keyup.enter="handleSearch"
        />
        <NDatePicker
          v-model:value="dateRange"
          type="datetimerange"
          clearable
          style="width: 380px"
        />
        <NButton type="primary" @click="handleSearch">搜索</NButton>
        <NButton @click="handleReset">重置</NButton>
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
      v-model:show="showDetailModal"
      title="订单详情"
      preset="card"
      style="width: 720px"
    >
      <div v-if="detailLoading" style="padding: 20px; text-align: center">
        加载中...
      </div>
      <div v-else-if="detailData">
        <NGrid :cols="2" :x-gap="16" :y-gap="12">
          <NGi><strong>订单ID：</strong>{{ detailData.order_id }}</NGi>
          <NGi>
            <strong>游戏：</strong>{{ gameLabel(detailData.game_code) }}
          </NGi>
          <NGi><strong>用户ID：</strong>{{ detailData.user_id }}</NGi>
          <NGi><strong>商品ID：</strong>{{ detailData.product_id }}</NGi>
          <NGi><strong>商品名称：</strong>{{ detailData.product_name }}</NGi>
          <NGi>
            <strong>金额：</strong>{{ fenToYuan(detailData.amount_fen) }}
          </NGi>
          <NGi>
            <strong>状态：</strong>
            <NTag
              :type="statusTagType(detailData.status)"
              size="small"
            >
              {{ statusLabel(detailData.status) }}
            </NTag>
          </NGi>
          <NGi><strong>支付方式：</strong>{{ detailData.pay_mode || '-' }}</NGi>
          <NGi>
            <strong>小程序订单ID：</strong>{{ detailData.mp_order_id || '-' }}
          </NGi>
          <NGi><strong>支付时间：</strong>{{ detailData.paid_at || '-' }}</NGi>
          <NGi>
            <strong>退款金额：</strong
            >{{ detailData.refund_amount_fen
              ? fenToYuan(detailData.refund_amount_fen)
              : '-' }}
          </NGi>
          <NGi>
            <strong>退款原因：</strong>{{ detailData.refund_reason || '-' }}
          </NGi>
          <NGi>
            <strong>退款时间：</strong>{{ detailData.refunded_at || '-' }}
          </NGi>
          <NGi>
            <strong>创建时间：</strong>{{ detailData.created_at }}
          </NGi>
          <NGi>
            <strong>更新时间：</strong>{{ detailData.updated_at }}
          </NGi>
        </NGrid>
      </div>
    </NModal>
    <NModal
      v-model:show="showRefundModal"
      title="订单退款"
      preset="card"
      style="width: 480px"
    >
      <NForm label-placement="left" label-width="80">
        <NFormItem label="退款原因" required>
          <NInput
            v-model:value="refundReason"
            type="textarea"
            :rows="4"
            placeholder="请输入退款原因"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showRefundModal = false">取消</NButton>
          <NButton
            type="warning"
            :loading="refundLoading"
            @click="handleRefund"
          >
            确认退款
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </Page>
</template>
