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
} from 'naive-ui';

import { message } from '#/adapter/naive';
import {
  listAdminUsersApi,
  createAdminUserApi,
  updateAdminUserApi,
  deleteAdminUserApi,
  resetAdminUserPasswordApi,
  listAdminRolesApi,
  STATUS_OPTIONS,
} from '#/api';
import type { AdminUsersApi } from '#/api';

const loading = ref(false);
const dataList = ref<AdminUsersApi.AdminUser[]>([]);
const total = ref(0);
const pagination = reactive({ page: 1, pageSize: 20 });

const searchKeyword = ref('');
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const roleOptions = ref<{ label: string; value: string }[]>([]);

const showResetModal = ref(false);
const resetLoading = ref(false);
const resetPassword = ref('');
const resetTargetId = ref('');

const formModel = reactive<{
  username: string;
  password: string;
  real_name: string;
  email: string;
  phone: string;
  roles: string[];
  status: number;
  admin_id?: string;
}>({
  username: '',
  password: '',
  real_name: '',
  email: '',
  phone: '',
  roles: [],
  status: 1,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listAdminUsersApi({
      page: pagination.page,
      pageSize: pagination.pageSize,
      keyword: searchKeyword.value || undefined,
    });
    dataList.value = res.list;
    total.value = res.total;
  } finally {
    loading.value = false;
  }
}

async function fetchRoles() {
  try {
    const res = await listAdminRolesApi();
    roleOptions.value = res.map((r) => ({
      label: r.role_name,
      value: r.role_code,
    }));
  } catch {
    // ignore
  }
}

function handleSearch() {
  pagination.page = 1;
  fetchData();
}

function handleReset() {
  searchKeyword.value = '';
  pagination.page = 1;
  fetchData();
}

function openCreate() {
  isEdit.value = false;
  Object.assign(formModel, {
    username: '',
    password: '',
    real_name: '',
    email: '',
    phone: '',
    roles: [],
    status: 1,
    admin_id: undefined,
  });
  showModal.value = true;
}

function openEdit(row: AdminUsersApi.AdminUser) {
  isEdit.value = true;
  Object.assign(formModel, {
    username: row.username,
    password: '',
    real_name: row.real_name,
    email: row.email,
    phone: row.phone,
    roles: row.roles || [],
    status: row.status,
    admin_id: row.admin_id,
  });
  showModal.value = true;
}

function openResetPassword(row: AdminUsersApi.AdminUser) {
  resetTargetId.value = row.admin_id;
  resetPassword.value = '';
  showResetModal.value = true;
}

async function handleResetPassword() {
  if (!resetPassword.value) {
    message.warning('请输入新密码');
    return;
  }
  resetLoading.value = true;
  try {
    await resetAdminUserPasswordApi(resetTargetId.value, resetPassword.value);
    message.success('密码重置成功');
    showResetModal.value = false;
  } finally {
    resetLoading.value = false;
  }
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    if (isEdit.value && formModel.admin_id) {
      await updateAdminUserApi(formModel.admin_id, {
        real_name: formModel.real_name,
        email: formModel.email,
        phone: formModel.phone,
        roles: formModel.roles,
        status: formModel.status,
      });
      message.success('更新成功');
    } else {
      await createAdminUserApi({
        username: formModel.username,
        password: formModel.password,
        real_name: formModel.real_name,
        email: formModel.email,
        phone: formModel.phone,
        roles: formModel.roles,
      });
      message.success('创建成功');
    }
    showModal.value = false;
    fetchData();
  } finally {
    submitLoading.value = false;
  }
}

async function handleDelete(row: AdminUsersApi.AdminUser) {
  await deleteAdminUserApi(row.admin_id);
  message.success('删除成功');
  fetchData();
}

onMounted(() => {
  fetchData();
  fetchRoles();
});

const columns = [
  { title: '用户名', key: 'username' },
  { title: '真实姓名', key: 'real_name' },
  { title: '邮箱', key: 'email' },
  { title: '手机号', key: 'phone' },
  {
    title: '角色',
    key: 'roles',
    render: (row: AdminUsersApi.AdminUser) =>
      h(
        NSpace,
        { size: 4 },
        {
          default: () =>
            (row.roles || []).map((r) =>
              h(
                NTag,
                { type: 'info', size: 'small' },
                { default: () => r },
              ),
            ),
        },
      ),
  },
  {
    title: '状态',
    key: 'status',
    render: (row: AdminUsersApi.AdminUser) =>
      h(
        NTag,
        { type: row.status === 1 ? 'success' : 'error' },
        { default: () => (row.status === 1 ? '启用' : '禁用') },
      ),
  },
  { title: '最后登录', key: 'last_login_at' },
  {
    title: '操作',
    key: 'actions',
    render: (row: AdminUsersApi.AdminUser) =>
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
                type: 'warning',
                onClick: () => openResetPassword(row),
              },
              { default: () => '重置密码' },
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
                default: () => '确认删除该管理员？',
              },
            ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="管理员管理" description="管理系统管理员账号">
    <div class="mb-4">
      <NSpace>
        <NInput
          v-model:value="searchKeyword"
          placeholder="搜索用户名/姓名/邮箱"
          clearable
          style="width: 250px"
          @keyup.enter="handleSearch"
        />
        <NButton type="primary" @click="handleSearch">搜索</NButton>
        <NButton @click="handleReset">重置</NButton>
        <NButton type="primary" @click="openCreate">新增管理员</NButton>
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
      :title="isEdit ? '编辑管理员' : '新增管理员'"
      preset="card"
      style="width: 500px"
    >
      <NForm label-placement="left" label-width="80">
        <NFormItem v-if="!isEdit" label="用户名">
          <NInput v-model:value="formModel.username" placeholder="请输入用户名" />
        </NFormItem>
        <NFormItem v-if="!isEdit" label="密码">
          <NInput
            v-model:value="formModel.password"
            type="password"
            placeholder="请输入密码"
          />
        </NFormItem>
        <NFormItem label="真实姓名">
          <NInput
            v-model:value="(formModel as any).real_name"
            placeholder="请输入真实姓名"
          />
        </NFormItem>
        <NFormItem label="邮箱">
          <NInput
            v-model:value="(formModel as any).email"
            placeholder="请输入邮箱"
          />
        </NFormItem>
        <NFormItem label="手机号">
          <NInput
            v-model:value="(formModel as any).phone"
            placeholder="请输入手机号"
          />
        </NFormItem>
        <NFormItem label="角色">
          <NSelect
            v-model:value="formModel.roles"
            multiple
            :options="roleOptions"
            placeholder="请选择角色"
          />
        </NFormItem>
        <NFormItem v-if="isEdit" label="状态">
          <NSelect v-model:value="formModel.status" :options="[...STATUS_OPTIONS]" />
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
      v-model:show="showResetModal"
      title="重置密码"
      preset="card"
      style="width: 420px"
    >
      <NForm label-placement="left" label-width="80">
        <NFormItem label="新密码">
          <NInput
            v-model:value="resetPassword"
            type="password"
            placeholder="请输入新密码"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showResetModal = false">取消</NButton>
          <NButton
            type="primary"
            :loading="resetLoading"
            @click="handleResetPassword"
          >
            确定
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </Page>
</template>
