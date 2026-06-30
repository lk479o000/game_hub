import { PrismaClient, Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  console.log('开始种子数据初始化...');

  // ===== 1. 创建管理员角色 =====
  const superRole = await prisma.adminRole.upsert({
    where: { roleCode: 'super_admin' },
    update: {},
    create: {
      roleId: uuidv4(),
      roleCode: 'super_admin',
      roleName: '超级管理员',
      permissions: JSON.stringify(['*']),
      remark: '拥有所有权限',
      status: 1,
    },
  });

  const operatorRole = await prisma.adminRole.upsert({
    where: { roleCode: 'operator' },
    update: {},
    create: {
      roleId: uuidv4(),
      roleCode: 'operator',
      roleName: '运营',
      permissions: JSON.stringify([
        'admin:users:read',
        'admin:levels:*',
        'admin:items:*',
        'admin:orders:read',
        'admin:ads:*',
        'admin:tasks:*',
        'admin:operations:*',
        'admin:logs:read',
      ]),
      remark: '运营人员',
      status: 1,
    },
  });

  // ===== 2. 创建超级管理员账号 =====
  const adminPassword = bcrypt.hashSync('admin123', 10);
  await prisma.adminUser.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      adminId: uuidv4(),
      username: 'admin',
      password: adminPassword,
      realName: '超级管理员',
      roles: JSON.stringify([superRole.roleCode]),
      status: 1,
    },
  });

  await prisma.adminUser.upsert({
    where: { username: 'operator' },
    update: {},
    create: {
      adminId: uuidv4(),
      username: 'operator',
      password: bcrypt.hashSync('operator123', 10),
      realName: '运营人员',
      roles: JSON.stringify([operatorRole.roleCode]),
      status: 1,
    },
  });

  console.log('管理员账号创建完成:');
  console.log('  admin / admin123 (超级管理员)');
  console.log('  operator / operator123 (运营)');

  // ===== 3. 创建游戏配置 =====
  const games = ['arrow-game', 'color-sort-game', 'sheep-game'];
  for (const gameCode of games) {
    // 版本配置
    await prisma.versionConfig.upsert({
      where: { gameCode_platform: { gameCode, platform: 'wechat_mp' } },
      update: {},
      create: {
        configId: uuidv4(),
        gameCode,
        platform: 'wechat_mp',
        minVersion: '1.0.0',
        latestVersion: '1.0.0',
        updateTitle: '欢迎使用',
        updateContent: '首版发布',
        forceUpdate: 0,
        isEnabled: 1,
      },
    });

    // 公告
    await prisma.announcement.create({
      data: {
        announcementId: uuidv4(),
        gameCode,
        title: '欢迎来到游戏',
        content: '欢迎来到游戏，祝您游戏愉快！',
        priority: 1,
        startTime: new Date(),
        endTime: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        isEnabled: 1,
      },
    });

    // 道具定义
    const items = [
      { itemId: 'coin', itemName: '金币', itemType: 'currency', iconUrl: '🪙', maxStack: 9999999 },
      { itemId: 'diamond', itemName: '钻石', itemType: 'currency', iconUrl: '💎', maxStack: 9999999 },
      { itemId: 'undo', itemName: '撤回', itemType: 'consumable', iconUrl: '↩️', maxStack: 99 },
      { itemId: 'shuffle', itemName: '洗牌', itemType: 'consumable', iconUrl: '🔀', maxStack: 99 },
      { itemId: 'add_tube', itemName: '加试管', itemType: 'consumable', iconUrl: '🧪', maxStack: 99 },
      { itemId: 'no_ads_month', itemName: '免广告月卡', itemType: 'buff', iconUrl: '🎫', maxStack: 1 },
    ];
    for (const item of items) {
      await prisma.item.upsert({
        where: { gameCode_itemId: { gameCode, itemId: item.itemId } },
        update: {},
        create: {
          ...item,
          gameCode,
          isEnabled: 1,
        },
      });
    }

    // 商品配置
    const products = [
      {
        productId: 'no_ads_month',
        productName: '免广告月卡',
        productType: 'no_ads',
        payMode: 'goods',
        price: 12.0,
        amountFen: 1200,
        itemRewards: { item_id: 'no_ads_month', duration_days: 30 },
        sortOrder: 1,
      },
      {
        productId: 'no_ads_season',
        productName: '免广告季卡',
        productType: 'no_ads',
        payMode: 'goods',
        price: 30.0,
        amountFen: 3000,
        itemRewards: { item_id: 'no_ads_month', duration_days: 90 },
        sortOrder: 2,
      },
      {
        productId: 'coin_pack_1',
        productName: '600金币',
        productType: 'coins',
        payMode: 'goods',
        price: 6.0,
        amountFen: 600,
        itemRewards: { item_id: 'coin', count: 600 },
        sortOrder: 10,
      },
      {
        productId: 'coin_pack_2',
        productName: '3300金币',
        productType: 'coins',
        payMode: 'goods',
        price: 30.0,
        amountFen: 3000,
        itemRewards: { item_id: 'coin', count: 3300 },
        sortOrder: 11,
      },
      {
        productId: 'diamond_pack_1',
        productName: '60钻石',
        productType: 'diamond',
        payMode: 'goods',
        price: 6.0,
        amountFen: 600,
        itemRewards: { item_id: 'diamond', count: 60 },
        sortOrder: 20,
      },
    ];
    for (const product of products) {
      await prisma.product.upsert({
        where: { gameCode_productId: { gameCode, productId: product.productId } },
        update: {},
        create: { ...product, gameCode, isEnabled: 1 },
      });
    }

    // 广告配置
    const adsConfigs = [
      {
        adSlot: 'reward_video',
        adType: 'reward_video',
        cooldownSeconds: 30,
        dailyMax: 10,
        reward: { item_id: 'coin', count: 50 },
        weight: 1,
        isAdFreeDisabled: 1,
      },
      {
        adSlot: 'interstitial',
        adType: 'interstitial',
        cooldownSeconds: 180,
        dailyMax: 5,
        reward: Prisma.JsonNull,
        weight: 1,
        isAdFreeDisabled: 1,
      },
      {
        adSlot: 'banner',
        adType: 'banner',
        cooldownSeconds: 0,
        dailyMax: 0,
        reward: Prisma.JsonNull,
        weight: 1,
        isAdFreeDisabled: 1,
      },
    ];
    for (const ad of adsConfigs) {
      await prisma.adsConfig.upsert({
        where: { gameCode_adSlot: { gameCode, adSlot: ad.adSlot } },
        update: {},
        create: {
          configId: uuidv4(),
          gameCode,
          ...ad,
          isEnabled: 1,
        },
      });
    }

    // 关卡配置（示例：每个游戏创建 5 个关卡）
    for (let i = 1; i <= 5; i++) {
      const levelData = generateLevelData(gameCode, i);
      await prisma.levelConfig.upsert({
        where: { gameCode_levelId: { gameCode, levelId: String(i) } },
        update: {},
        create: {
          configId: uuidv4(),
          gameCode,
          levelId: String(i),
          levelName: `第${i}关`,
          levelIndex: i,
          difficulty: Math.ceil(i / 2),
          levelData: levelData as any,
          scoreRules: getScoreRules(gameCode),
          starRules: { thresholds: [800, 600, 400] },
          version: 1,
          isEnabled: 1,
        },
      });
    }

    // 分享配置
    const shareTypes = ['level_pass', 'ask_help', 'rank_show'];
    for (const shareType of shareTypes) {
      await prisma.shareConfig.upsert({
        where: { gameCode_shareType: { gameCode, shareType } },
        update: {},
        create: {
          configId: uuidv4(),
          gameCode,
          shareType,
          title: '快来一起挑战吧！',
          imageUrl: '',
          path: '/pages/index/index',
          dailyRewardLimit: 3,
          reward: { item_id: 'coin', count: 30 },
          isEnabled: 1,
        },
      });
    }

    // 任务定义
    const tasks = [
      {
        taskType: 'daily',
        taskCode: 'daily_pass_2',
        taskName: '通关2关',
        conditionType: 'level_pass',
        conditionValue: { count: 2 },
        reward: { item_id: 'coin', count: 100 },
      },
      {
        taskType: 'daily',
        taskCode: 'daily_ad_3',
        taskName: '观看3次广告',
        conditionType: 'ad_watch',
        conditionValue: { count: 3 },
        reward: { item_id: 'coin', count: 150 },
      },
      {
        taskType: 'newbie',
        taskCode: 'newbie_pass_1',
        taskName: '通过第1关',
        conditionType: 'level_pass',
        conditionValue: { level_id: '1' },
        reward: { item_id: 'coin', count: 50 },
      },
    ];
    for (const task of tasks) {
      await prisma.taskDefinition.upsert({
        where: { gameCode_taskCode: { gameCode, taskCode: task.taskCode } },
        update: {},
        create: {
          taskId: uuidv4(),
          gameCode,
          ...task,
          isEnabled: 1,
        },
      });
    }

    // 成就定义
    const achievements = [
      {
        achievementCode: 'first_pass',
        achievementName: '初次通关',
        conditionType: 'level_pass',
        conditionValue: { count: 1 },
        reward: { item_id: 'diamond', count: 10 },
      },
      {
        achievementCode: 'pass_10',
        achievementName: '通关10次',
        conditionType: 'level_pass',
        conditionValue: { count: 10 },
        reward: { item_id: 'diamond', count: 50 },
      },
    ];
    for (const ach of achievements) {
      await prisma.achievementDefinition.upsert({
        where: { gameCode_achievementCode: { gameCode, achievementCode: ach.achievementCode } },
        update: {},
        create: {
          achievementId: uuidv4(),
          gameCode,
          ...ach,
          isEnabled: 1,
        },
      });
    }

    // 订阅消息模板
    const templates = [
      { templateCode: 'tmpl_energy', templateName: '体力恢复提醒', scene: 'energy_recover', isLongTerm: 0 },
      { templateCode: 'tmpl_activity', templateName: '活动开始提醒', scene: 'activity_start', isLongTerm: 0 },
      { templateCode: 'tmpl_checkin', templateName: '签到提醒', scene: 'checkin', isLongTerm: 0 },
    ];
    for (const tmpl of templates) {
      await prisma.subscribeTemplate.upsert({
        where: { gameCode_templateCode: { gameCode, templateCode: tmpl.templateCode } },
        update: {},
        create: {
          templateId: uuidv4(),
          gameCode,
          ...tmpl,
          isEnabled: 1,
        },
      });
    }
  }

  // ===== 4. 创建系统配置 =====
  const systemConfigs = [
    { configKey: 'cdn_base_url', configValue: 'https://cdn.example.com', configType: 'string', description: 'CDN 基础地址' },
    { configKey: 'rank_enabled', configValue: '1', configType: 'boolean', description: '排行榜功能全局开关' },
    { configKey: 'realname_required', configValue: '1', configType: 'boolean', description: '是否强制实名认证' },
    { configKey: 'maintenance_mode', configValue: '0', configType: 'boolean', description: '系统维护模式' },
    { configKey: 'register_gift_coins', configValue: '100', configType: 'number', description: '新用户注册赠送金币数量' },
    { configKey: 'default_ad_free_days', configValue: '0', configType: 'number', description: '新用户默认免广告天数' },
    { configKey: 'feedback_auto_reply', configValue: '感谢您的反馈，我们会尽快处理。', configType: 'string', description: '反馈自动回复文案' },
    { configKey: 'app_secret', configValue: 'change-me-in-production', configType: 'string', description: 'APP 签名密钥', isSensitive: 1 },
    { configKey: 'wx_api_proxy', configValue: '', configType: 'string', description: '微信 API 代理地址' },
    { configKey: 'checkin_rewards', configValue: '[50,80,100,120,150,200,300]', configType: 'json', description: '连续签到奖励金币数组' },
  ];
  for (const cfg of systemConfigs) {
    await prisma.systemConfig.upsert({
      where: { configKey: cfg.configKey },
      update: {},
      create: {
        configId: uuidv4(),
        ...cfg,
        status: 1,
      },
    });
  }
  console.log('系统配置创建完成');

  // ===== 5. 创建字典数据 =====
  const dictEntries = [
    // 用户状态
    { dictType: 'user_status', dictCode: '1', dictLabel: '正常', tagType: 'success' },
    { dictType: 'user_status', dictCode: '0', dictLabel: '禁用', tagType: 'error' },
    { dictType: 'user_status', dictCode: '-1', dictLabel: '注销', tagType: 'default' },
    // 实名认证状态
    { dictType: 'realname_status', dictCode: 'unverified', dictLabel: '未认证', tagType: 'warning' },
    { dictType: 'realname_status', dictCode: 'verified', dictLabel: '已认证', tagType: 'success' },
    { dictType: 'realname_status', dictCode: 'processing', dictLabel: '认证中', tagType: 'info' },
    // 订单状态
    { dictType: 'order_status', dictCode: 'pending', dictLabel: '待支付', tagType: 'warning' },
    { dictType: 'order_status', dictCode: 'paid', dictLabel: '已支付', tagType: 'success' },
    { dictType: 'order_status', dictCode: 'refunded', dictLabel: '已退款', tagType: 'default' },
    { dictType: 'order_status', dictCode: 'closed', dictLabel: '已关闭', tagType: 'error' },
    // 广告类型
    { dictType: 'ad_type', dictCode: 'reward_video', dictLabel: '激励视频', tagType: 'info' },
    { dictType: 'ad_type', dictCode: 'interstitial', dictLabel: '插屏广告', tagType: 'info' },
    { dictType: 'ad_type', dictCode: 'banner', dictLabel: '横幅广告', tagType: 'info' },
    // 任务类型
    { dictType: 'task_type', dictCode: 'daily', dictLabel: '每日任务', tagType: 'success' },
    { dictType: 'task_type', dictCode: 'weekly', dictLabel: '每周任务', tagType: 'warning' },
    { dictType: 'task_type', dictCode: 'newbie', dictLabel: '新手任务', tagType: 'info' },
    // 道具类型
    { dictType: 'item_type', dictCode: 'currency', dictLabel: '货币', tagType: 'success' },
    { dictType: 'item_type', dictCode: 'consumable', dictLabel: '消耗品', tagType: 'warning' },
    { dictType: 'item_type', dictCode: 'buff', dictLabel: '增益', tagType: 'info' },
    { dictType: 'item_type', dictCode: 'skin', dictLabel: '皮肤', tagType: 'default' },
    // 支付模式
    { dictType: 'pay_mode', dictCode: 'goods', dictLabel: '米大师道具', tagType: 'success' },
    { dictType: 'pay_mode', dictCode: 'subscribe', dictLabel: '订阅', tagType: 'info' },
    // 反馈状态
    { dictType: 'feedback_status', dictCode: 'pending', dictLabel: '待处理', tagType: 'warning' },
    { dictType: 'feedback_status', dictCode: 'replied', dictLabel: '已回复', tagType: 'success' },
    { dictType: 'feedback_status', dictCode: 'closed', dictLabel: '已关闭', tagType: 'default' },
    // 内容审核结果
    { dictType: 'audit_result', dictCode: 'pass', dictLabel: '通过', tagType: 'success' },
    { dictType: 'audit_result', dictCode: 'review', dictLabel: '需复审', tagType: 'warning' },
    { dictType: 'audit_result', dictCode: 'risk', dictLabel: '风险', tagType: 'error' },
    // 账号状态（管理后台）
    { dictType: 'admin_status', dictCode: '1', dictLabel: '启用', tagType: 'success' },
    { dictType: 'admin_status', dictCode: '0', dictLabel: '禁用', tagType: 'error' },
    // 是否
    { dictType: 'yes_no', dictCode: '1', dictLabel: '是', tagType: 'success' },
    { dictType: 'yes_no', dictCode: '0', dictLabel: '否', tagType: 'error' },
    { dictType: 'yes_no', dictCode: 'true', dictLabel: '是', tagType: 'success' },
    { dictType: 'yes_no', dictCode: 'false', dictLabel: '否', tagType: 'error' },
  ];
  for (const d of dictEntries) {
    await prisma.dict.upsert({
      where: {
        dictType_dictCode_gameCode: {
          dictType: d.dictType,
          dictCode: d.dictCode,
          gameCode: null,
        },
      },
      update: {},
      create: {
        dictId: uuidv4(),
        ...d,
        gameCode: null,
        status: 1,
      },
    });
  }
  console.log('字典数据创建完成');

  console.log('种子数据初始化完成！');
}

function generateLevelData(gameCode: string, level: number) {
  if (gameCode === 'arrow-game') {
    return {
      grid_size: 6,
      arrows: [
        { row: 0, col: 0, dir: 'right' },
        { row: level, col: level, dir: 'down' },
      ],
    };
  }
  if (gameCode === 'color-sort-game') {
    return {
      tube_count: 4 + level,
      tube_capacity: 4,
      colors: Array.from({ length: Math.min(4, level + 2) }, (_, i) => i + 1),
      initial_state: Array.from({ length: 4 + level }, (_, i) =>
        i < 4 ? [1, 2, 3, 4] : [],
      ),
    };
  }
  // sheep-game
  return {
    layers: 2 + Math.floor(level / 2),
    groups: 12,
    items_per_group: 3,
    grid: { rows: 7, cols: 7 },
    slot_capacity: 7,
  };
}

function getScoreRules(gameCode: string) {
  if (gameCode === 'sheep-game') {
    return {
      score_slot_in: 10,
      score_match_three: 30,
      score_undo: -5,
      score_shuffle: -10,
      star_thresholds: [500, 300, 100],
    };
  }
  return {
    score_base: 1000,
    score_per_move: -10,
    score_per_time_second: -5,
    star_thresholds: [800, 600, 400],
  };
}

main()
  .catch((e) => {
    console.error('种子数据初始化失败:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
