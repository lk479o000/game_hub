<script setup lang="ts">
import { reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  NButton,
  NCard,
  NEmpty,
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NSpace,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import { GAME_CODES, sendMailApi } from '#/api';

const submitLoading = ref(false);

interface SentRecord {
  game_code: string;
  user_ids: string[];
  title: string;
  content: string;
  reward: any;
  sent_at: string;
}

const sentHistory = ref<SentRecord[]>([]);

const formModel = reactive<{
  game_code: string;
  user_ids: string;
  title: string;
  content: string;
  reward: string;
}>({
  game_code: GAME_CODES[0].value,
  user_ids: '',
  title: '',
  content: '',
  reward: '{\n  "coins": 100\n}',
});

function parseUserIds(input: string): string[] {
  return input
    .split(/[\n,，\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function handleSend() {
  const user_ids = parseUserIds(formModel.user_ids);
  if (user_ids.length === 0) {
    message.warning('请输入至少一个用户ID');
    return;
  }
  if (!formModel.title) {
    message.warning('请输入邮件标题');
    return;
  }
  if (!formModel.content) {
    message.warning('请输入邮件内容');
    return;
  }

  let reward: any = undefined;
  if (formModel.reward.trim()) {
    try {
      reward = JSON.parse(formModel.reward);
    } catch {
      message.error('奖励JSON格式错误');
      return;
    }
  }

  submitLoading.value = true;
  try {
    await sendMailApi({
      game_code: formModel.game_code,
      user_ids,
      title: formModel.title,
      content: formModel.content,
      reward,
    });
    message.success('邮件发送成功');
    sentHistory.value.unshift({
      game_code: formModel.game_code,
      user_ids,
      title: formModel.title,
      content: formModel.content,
      reward,
      sent_at: new Date().toISOString(),
    });
    formModel.user_ids = '';
    formModel.title = '';
    formModel.content = '';
  } finally {
    submitLoading.value = false;
  }
}
</script>

<template>
  <Page title="邮件发送" description="向游戏用户发送邮件">
    <NCard title="发送邮件" class="mb-4">
      <NForm label-placement="left" label-width="100">
        <NFormItem label="游戏">
          <NSelect
            v-model:value="formModel.game_code"
            :options="GAME_CODES as any"
            placeholder="选择游戏"
          />
        </NFormItem>
        <NFormItem label="用户ID">
          <NInput
            type="textarea"
            v-model:value="formModel.user_ids"
            :rows="4"
            placeholder="每行一个用户ID，或用逗号分隔"
          />
        </NFormItem>
        <NFormItem label="标题">
          <NInput v-model:value="formModel.title" placeholder="请输入标题" />
        </NFormItem>
        <NFormItem label="内容">
          <NInput
            type="textarea"
            v-model:value="formModel.content"
            :rows="4"
            placeholder="请输入内容"
          />
        </NFormItem>
        <NFormItem label="奖励(JSON)">
          <NInput
            type="textarea"
            v-model:value="formModel.reward"
            :rows="6"
            placeholder='{"coins": 100}'
          />
        </NFormItem>
        <NFormItem label=" ">
          <NButton
            :loading="submitLoading"
            type="primary"
            @click="handleSend"
          >
            发送邮件
          </NButton>
        </NFormItem>
      </NForm>
    </NCard>

    <NCard title="发送历史">
      <NEmpty v-if="sentHistory.length === 0" description="暂无发送记录" />
      <NSpace v-else vertical>
        <NCard
          v-for="(item, index) in sentHistory"
          :key="index"
          size="small"
          :title="item.title"
        >
          <div>游戏: {{ item.game_code }}</div>
          <div>用户数: {{ item.user_ids.length }}</div>
          <div>内容: {{ item.content }}</div>
          <div>奖励: {{ JSON.stringify(item.reward) }}</div>
          <div>发送时间: {{ item.sent_at }}</div>
        </NCard>
      </NSpace>
    </NCard>
  </Page>
</template>
