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
  NTag,
  NPopconfirm,
  NGrid,
  NGi,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  listGameUsersApi,
  getGameUserApi,
  banGameUserApi,
  unbanGameUserApi,
  GAME_CODES,
} from '#/api';
import type { GameUsersApi } from '#/api';

const loading = ref(false);
const dataList = ref<GameUsersApi.GameUser[]>([]);
const total = ref(0);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchGameCode = ref<string | null>(null);
const searchKeyword = ref('');
const searchStatus = ref<string | null>(null);
const searchIsMinor = ref<string | null>(null);

const showDetailModal = ref(false);
const detailLoading = ref(false);
const detailData = ref<GameUsersApi.GameUser | null>(null);

const showBanModal = ref(false);
const banLoading = ref(false);
const banReason = ref('');
const banTargetId = ref('');

const STATUS_SEARCH_OPTIONS = [
  { label: '正常', value: '1' },
  { label: '已封禁', value: '0' },
];

const IS_MINOR_OPTIONS = [
  { label: '未成年', value: 'true' },
  { label: '成年', value: 'false' },
];

async function fetchData() {
  loading.value = true;
  try {
    const res = await listGameUsersApi({
      page: pagination.page,
      pageSize: pagination.pageSize,
      game_code: searchGameCode.value || undefined,
      keyword: searchKeyword.value || undefined,
      status: searchStatus.value || undefined,
      is_minor: searchIsMinor.value || undefined,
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
  searchKeyword.value = '';
  searchStatus.value = null;
  searchIsMinor.value = null;
  pagination.page = 1;
  fetchData();
}

async function openDetail(row: GameUsersApi.GameUser) {
  showDetailModal.value = true;
  detailLoading.value = true;
  detailData.value = null;
  try {
    const res = await getGameUserApi(row.user_id);
    detailData.value = res;
  } catch {
    detailData.value = row;
  } finally {
    detailLoading.value = false;
  }
}

function openBanModal(row: GameUsersApi.GameUser) {
  banTargetId.value = row.user_id;
  banReason.value = '';
  showBanModal.value = true;
}

async function handleBan() {
  banLoading.value = true;
  try {
    await banGameUserApi(banTargetId.value, banReason.value || undefined);
    message.success('封禁成功');
    showBanModal.value = false;
    fetchData();
  } finally {
    banLoading.value = false;
  }
}

async function handleUnban(row: GameUsersApi.GameUser) {
  await unbanGameUserApi(row.user_id);
  message.success('解封成功');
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
  {
    title: '头像',
    key: 'avatar_url',
    render: (row: GameUsersApi.GameUser) =>
      row.avatar_url
        ? h('img', {
            src: row.avatar_url,
            style:
              'width: 36px; height: 36px; border-radius: 50%; object-fit: cover;',
          })
        : h('span', { style: 'color: #999;' }, '无'),
  },
  { title: '昵称', key: 'nickname' },
  {
    title: '游戏',
    key: 'game_code',
    render: (row: GameUsersApi.GameUser) => gameLabel(row.game_code),
  },
  { title: '地区', key: 'region_code' },
  {
    title: '未成年',
    key: 'is_minor',
    render: (row: GameUsersApi.GameUser) =>
      h(
        NTag,
        { type: row.is_minor ? 'warning' : 'default', size: 'small' },
        { default: () => (row.is_minor ? '未成年' : '成年') },
      ),
  },
  {
    title: '实名状态',
    key: 'realname_status',
    render: (row: GameUsersApi.GameUser) =>
      h(
        NTag,
        {
          type: row.realname_status === 'verified' ? 'success' : 'default',
          size: 'small',
        },
        { default: () => row.realname_status || '未实名' },
      ),
  },
  {
    title: '状态',
    key: 'status',
    render: (row: GameUsersApi.GameUser) =>
      h(
        NTag,
        { type: row.status === 1 ? 'success' : 'error' },
        { default: () => (row.status === 1 ? '正常' : '已封禁') },
      ),
  },
  { title: '最后登录', key: 'last_login_at' },
  { title: '注册时间', key: 'created_at' },
  {
    title: '操作',
    key: 'actions',
    render: (row: GameUsersApi.GameUser) =>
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
            row.status === 1
              ? h(
                  NButton,
                  {
                    size: 'small',
                    type: 'error',
                    onClick: () => openBanModal(row),
                  },
                  { default: () => '封禁' },
                )
              : h(
                  NPopconfirm,
                  { onPositiveClick: () => handleUnban(row) },
                  {
                    trigger: () =>
                      h(
                        NButton,
                        { size: 'small', type: 'success' },
                        { default: () => '解封' },
                      ),
                    default: () => '确认解封该用户？',
                  },
                ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="游戏用户管理" description="管理游戏用户及封禁状态">
    <div class="mb-4">
      <NSpace>
        <NSelect
          v-model:value="searchGameCode"
          :options="[...GAME_CODES]"
          placeholder="选择游戏"
          clearable
          style="width: 160px"
        />
        <NInput
          v-model:value="searchKeyword"
          placeholder="搜索昵称"
          clearable
          style="width: 200px"
          @keyup.enter="handleSearch"
        />
        <NSelect
          v-model:value="searchStatus"
          :options="STATUS_SEARCH_OPTIONS"
          placeholder="状态"
          clearable
          style="width: 120px"
        />
        <NSelect
          v-model:value="searchIsMinor"
          :options="IS_MINOR_OPTIONS"
          placeholder="是否未成年"
          clearable
          style="width: 140px"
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
      title="用户详情"
      preset="card"
      style="width: 640px"
    >
      <div v-if="detailLoading" style="text-align: center; padding: 20px">
        加载中...
      </div>
      <div v-else-if="detailData">
        <NGrid :cols="2" :x-gap="16" :y-gap="12">
          <NGi><strong>用户ID：</strong>{{ detailData.user_id }}</NGi>
          <NGi><strong>昵称：</strong>{{ detailData.nickname }}</NGi>
          <NGi><strong>游戏：</strong>{{ gameLabel(detailData.game_code) }}</NGi>
          <NGi><strong>地区：</strong>{{ detailData.region_code }}</NGi>
          <NGi><strong>性别：</strong>{{ detailData.gender }}</NGi>
          <NGi>
            <strong>未成年：</strong>{{ detailData.is_minor ? '是' : '否' }}
          </NGi>
          <NGi>
            <strong>实名状态：</strong>{{ detailData.realname_status }}
          </NGi>
          <NGi>
            <strong>状态：</strong
            >{{ detailData.status === 1 ? '正常' : '已封禁' }}
          </NGi>
          <NGi><strong>国家：</strong>{{ detailData.country }}</NGi>
          <NGi><strong>省份：</strong>{{ detailData.province }}</NGi>
          <NGi><strong>城市：</strong>{{ detailData.city }}</NGi>
          <NGi>
            <strong>封禁原因：</strong>{{ detailData.ban_reason || '-' }}
          </NGi>
          <NGi>
            <strong>封禁至：</strong>{{ detailData.ban_until || '-' }}
          </NGi>
          <NGi>
            <strong>免广告到期：</strong
            >{{ detailData.ad_free_expire_time || '-' }}
          </NGi>
          <NGi><strong>最后登录：</strong>{{ detailData.last_login_at }}</NGi>
          <NGi><strong>注册时间：</strong>{{ detailData.created_at }}</NGi>
          <NGi><strong>更新时间：</strong>{{ detailData.updated_at }}</NGi>
          <NGi>
            <strong>OpenID：</strong>{{ detailData.openid_hash }}
          </NGi>
        </NGrid>
      </div>
    </NModal>

    <NModal
      v-model:show="showBanModal"
      title="封禁用户"
      preset="card"
      style="width: 420px"
    >
      <NForm label-placement="left" label-width="80">
        <NFormItem label="封禁原因">
          <NInput
            type="textarea"
            v-model:value="banReason"
            placeholder="请输入封禁原因（可选）"
            :rows="4"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showBanModal = false">取消</NButton>
          <NButton type="error" :loading="banLoading" @click="handleBan">
            确认封禁
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </Page>
</template>
