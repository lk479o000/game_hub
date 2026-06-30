import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    name: 'Analytics',
    path: '/analytics',
    component: () => import('#/views/admin/dashboard/index.vue'),
    meta: {
      affixTab: true,
      icon: 'lucide:area-chart',
      order: 1,
      title: '数据概览',
    },
  },
  {
    meta: {
      icon: 'lucide:users',
      order: 2,
      title: '用户管理',
    },
    name: 'UserManagement',
    path: '/users',
    children: [
      {
        name: 'AdminUsers',
        path: '/users/admin-users',
        component: () => import('#/views/admin/admin-users/index.vue'),
        meta: {
          icon: 'lucide:user-cog',
          title: '管理员',
        },
      },
      {
        name: 'AdminRoles',
        path: '/users/admin-roles',
        component: () => import('#/views/admin/admin-roles/index.vue'),
        meta: {
          icon: 'lucide:shield',
          title: '角色管理',
        },
      },
      {
        name: 'GameUsers',
        path: '/users/game-users',
        component: () => import('#/views/admin/game-users/index.vue'),
        meta: {
          icon: 'lucide:gamepad-2',
          title: '游戏用户',
        },
      },
    ],
  },
  {
    meta: {
      icon: 'lucide:gamepad-2',
      order: 3,
      title: '游戏配置',
    },
    name: 'GameConfig',
    path: '/game-config',
    children: [
      {
        name: 'Levels',
        path: '/game-config/levels',
        component: () => import('#/views/admin/levels/index.vue'),
        meta: {
          icon: 'lucide:layers',
          title: '关卡配置',
        },
      },
      {
        name: 'Items',
        path: '/game-config/items',
        component: () => import('#/views/admin/items/index.vue'),
        meta: {
          icon: 'lucide:package',
          title: '道具管理',
        },
      },
      {
        name: 'Products',
        path: '/game-config/products',
        component: () => import('#/views/admin/products/index.vue'),
        meta: {
          icon: 'lucide:shopping-bag',
          title: '商品管理',
        },
      },
      {
        name: 'AdsConfig',
        path: '/game-config/ads',
        component: () => import('#/views/admin/ads/index.vue'),
        meta: {
          icon: 'lucide:megaphone',
          title: '广告配置',
        },
      },
      {
        name: 'Tasks',
        path: '/game-config/tasks',
        component: () => import('#/views/admin/tasks/index.vue'),
        meta: {
          icon: 'lucide:check-square',
          title: '任务配置',
        },
      },
      {
        name: 'Achievements',
        path: '/game-config/achievements',
        component: () => import('#/views/admin/achievements/index.vue'),
        meta: {
          icon: 'lucide:trophy',
          title: '成就配置',
        },
      },
    ],
  },
  {
    name: 'Orders',
    path: '/orders',
    component: () => import('#/views/admin/orders/index.vue'),
    meta: {
      icon: 'lucide:credit-card',
      order: 4,
      title: '订单列表',
    },
  },
  {
    meta: {
      icon: 'lucide:settings',
      order: 5,
      title: '运营管理',
    },
    name: 'Operations',
    path: '/operations',
    children: [
      {
        name: 'Announcements',
        path: '/operations/announcements',
        component: () => import('#/views/admin/operations/announcements.vue'),
        meta: {
          icon: 'lucide:bell',
          title: '公告管理',
        },
      },
      {
        name: 'Mails',
        path: '/operations/mails',
        component: () => import('#/views/admin/operations/mails.vue'),
        meta: {
          icon: 'lucide:mail',
          title: '邮件发送',
        },
      },
      {
        name: 'Versions',
        path: '/operations/versions',
        component: () => import('#/views/admin/operations/versions.vue'),
        meta: {
          icon: 'lucide:git-branch',
          title: '版本管理',
        },
      },
      {
        name: 'AbExperiments',
        path: '/operations/ab-experiments',
        component: () => import('#/views/admin/operations/ab-experiments.vue'),
        meta: {
          icon: 'lucide:flask-conical',
          title: 'AB 实验',
        },
      },
      {
        name: 'GrayRules',
        path: '/operations/gray-rules',
        component: () => import('#/views/admin/operations/gray-rules.vue'),
        meta: {
          icon: 'lucide:sliders-horizontal',
          title: '灰度规则',
        },
      },
      {
        name: 'Resources',
        path: '/operations/resources',
        component: () => import('#/views/admin/operations/resources.vue'),
        meta: {
          icon: 'lucide:folder',
          title: '资源版本',
        },
      },
      {
        name: 'LiveTasks',
        path: '/operations/live-tasks',
        component: () => import('#/views/admin/operations/live-tasks.vue'),
        meta: {
          icon: 'lucide:radio',
          title: '直播任务',
        },
      },
      {
        name: 'SubscribeTemplates',
        path: '/operations/subscribe-templates',
        component: () =>
          import('#/views/admin/operations/subscribe-templates.vue'),
        meta: {
          icon: 'lucide:message-square',
          title: '订阅模板',
        },
      },
    ],
  },
  {
    meta: {
      icon: 'lucide:file-text',
      order: 6,
      title: '日志审计',
    },
    name: 'Logs',
    path: '/logs',
    children: [
      {
        name: 'AuditLogs',
        path: '/logs/audit',
        component: () => import('#/views/admin/logs/audit.vue'),
        meta: {
          icon: 'lucide:shield-check',
          title: '审计日志',
        },
      },
      {
        name: 'ContentAuditLogs',
        path: '/logs/content-audit',
        component: () => import('#/views/admin/logs/content-audit.vue'),
        meta: {
          icon: 'lucide:scan-search',
          title: '内容审核',
        },
      },
      {
        name: 'BehaviorLogs',
        path: '/logs/behavior',
        component: () => import('#/views/admin/logs/behavior.vue'),
        meta: {
          icon: 'lucide:activity',
          title: '行为日志',
        },
      },
      {
        name: 'FeedbackLogs',
        path: '/logs/feedback',
        component: () => import('#/views/admin/logs/feedback.vue'),
        meta: {
          icon: 'lucide:feedback',
          title: '用户反馈',
        },
      },
    ],
  },
];

export default routes;
