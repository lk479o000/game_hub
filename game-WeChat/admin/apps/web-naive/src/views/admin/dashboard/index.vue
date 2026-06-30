<script setup lang="ts">
import { Page } from '@vben/common-ui';

import { NCard, NGrid, NGi, NStatistic, NSpace } from 'naive-ui';

const stats = [
  { label: '总用户数', value: 1280 },
  { label: '今日新增', value: 56 },
  { label: '订单总数', value: 348 },
  { label: '今日收入', value: 2380.5, precision: 2, prefix: '¥' },
];
</script>

<template>
  <Page title="数据概览" description="GameHub 管理后台数据概览">
    <NCard class="mb-4" title="欢迎">
      <p>欢迎使用 GameHub 管理后台，这里是您的数据概览，包含关键指标和实时数据。</p>
    </NCard>
    <NGrid :cols="4" :x-gap="16" :y-gap="16" responsive="screen" item-responsive>
      <NGi v-for="item in stats" :key="item.label" span="4 m:2 l:1">
        <NCard>
          <NStatistic
            :label="item.label"
            :value="item.value"
            :precision="'precision' in item ? item.precision : 0"
            :prefix="'prefix' in item ? item.prefix : undefined"
          />
        </NCard>
      </NGi>
    </NGrid>
    <NSpace vertical :size="16" class="mt-4">
      <NCard title="系统说明">
        <p>当前页面为静态占位数据，后续将接入实时统计接口。</p>
        <p>可通过左侧菜单进入各管理模块进行操作。</p>
      </NCard>
    </NSpace>
  </Page>
</template>
