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
  listAdminRolesApi,
  createAdminRoleApi,
  updateAdminRoleApi,
  deleteAdminRoleApi,
  STATUS_OPTIONS,
} from '#/api';
import type { AdminUsersApi } from '#/api';

const loading = ref(false);
const dataList = ref<AdminUsersApi.AdminRole[]>([]);
const showModal = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);

const formModel = reactive<{
  role_code: string;
  role_name: string;
  remark: string;
  status: number;
  role_id?: string;
}>({
  role_code: '',
  role_name: '',
  remark: '',
  status: 1,
});

async function fetchData() {
  loading.value = true;
  try {
    const res = await listAdminRolesApi();
    dataList.value = res;
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  isEdit.value = false;
  Object.assign(formModel, {
    role_code: '',
    role_name: '',
    remark: '',
    status: 1,
    role_id: undefined,
  });
  showModal.value = true;
}

function openEdit(row: AdminUsersApi.AdminRole) {
  isEdit.value = true;
  Object.assign(formModel, {
    role_code: row.role_code,
    role_name: row.role_name,
    remark: row.remark,
    status: row.status,
    role_id: row.role_id,
  });
  showModal.value = true;
}

async function handleSubmit() {
  submitLoading.value = true;
  try {
    if (isEdit.value && formModel.role_id) {
      await updateAdminRoleApi(formModel.role_id, {
        role_name: formModel.role_name,
        remark: formModel.remark,
        status: formModel.status,
      });
      message.success('更新成功');
    } else {
      await createAdminRoleApi({
        role_code: formModel.role_code,
        role_name: formModel.role_name,
        remark: formModel.remark,
      });
      message.success('创建成功');
    }
    showModal.value = false;
    fetchData();
  } finally {
    submitLoading.value = false;
  }
}

async function handleDelete(row: AdminUsersApi.AdminRole) {
  await deleteAdminRoleApi(row.role_id);
  message.success('删除成功');
  fetchData();
}

onMounted(() => fetchData());

const columns = [
  { title: '角色编码', key: 'role_code' },
  { title: '角色名称', key: 'role_name' },
  { title: '备注', key: 'remark' },
  {
    title: '状态',
    key: 'status',
    render: (row: AdminUsersApi.AdminRole) =>
      h(
        NTag,
        { type: row.status === 1 ? 'success' : 'error' },
        { default: () => (row.status === 1 ? '启用' : '禁用') },
      ),
  },
  { title: '创建时间', key: 'created_at' },
  {
    title: '操作',
    key: 'actions',
    render: (row: AdminUsersApi.AdminRole) =>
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
                default: () => '确认删除该角色？',
              },
            ),
          ],
        },
      ),
  },
];
</script>

<template>
  <Page title="角色管理" description="管理系统角色及权限">
    <div class="mb-4">
      <NSpace>
        <NButton type="primary" @click="openCreate">新增角色</NButton>
      </NSpace>
    </div>
    <NDataTable :columns="columns" :data="dataList" :loading="loading" />
    <NModal
      v-model:show="showModal"
      :title="isEdit ? '编辑角色' : '新增角色'"
      preset="card"
      style="width: 500px"
    >
      <NForm label-placement="left" label-width="80">
        <NFormItem v-if="!isEdit" label="角色编码">
          <NInput
            v-model:value="formModel.role_code"
            placeholder="请输入角色编码"
          />
        </NFormItem>
        <NFormItem label="角色名称">
          <NInput
            v-model:value="formModel.role_name"
            placeholder="请输入角色名称"
          />
        </NFormItem>
        <NFormItem label="备注">
          <NInput
            v-model:value="formModel.remark"
            type="textarea"
            placeholder="请输入备注"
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
  </Page>
</template>
