-- ========================================================
-- 通用小游戏后端 - 数据库初始化脚本
-- 数据库: game_wechat
-- 字符集: utf8mb4
-- 支持方式: 手动执行 或 prisma migrate dev + npx prisma db seed
-- ========================================================

CREATE DATABASE IF NOT EXISTS `game_wechat`
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE `game_wechat`;

-- --------------------------------------------------------
-- 1. 用户相关
-- --------------------------------------------------------

-- 用户表
CREATE TABLE `g_users` (
    `userId` CHAR(36) NOT NULL COMMENT '用户唯一ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `openid` VARCHAR(128) NULL COMMENT '微信OpenID',
    `unionid` VARCHAR(128) NULL COMMENT '微信UnionID',
    `nickname` VARCHAR(64) NULL COMMENT '用户昵称',
    `avatarUrl` VARCHAR(255) NULL COMMENT '头像URL',
    `deviceId` VARCHAR(64) NULL COMMENT '设备指纹',
    `regionCode` VARCHAR(16) NULL COMMENT '地区编码',
    `lastLoginTime` DATETIME(3) NULL COMMENT '最后登录时间',
    `adFreeExpireTime` DATETIME(3) NULL COMMENT '免广告到期时间',
    `isGuest` TINYINT NOT NULL DEFAULT 1 COMMENT '是否游客账号',
    `realnameStatus` VARCHAR(16) NOT NULL DEFAULT 'unverified' COMMENT '实名状态',
    `isMinor` TINYINT NOT NULL DEFAULT 0 COMMENT '是否未成年',
    `ageGroup` VARCHAR(16) NOT NULL DEFAULT 'adult' COMMENT '年龄段',
    `privacyAuthorized` TINYINT NOT NULL DEFAULT 0 COMMENT '隐私授权状态',
    `privacyAuthorizedAt` DATETIME(3) NULL COMMENT '隐私授权时间',
    `status` TINYINT NOT NULL DEFAULT 1 COMMENT '账号状态',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_device`(`gameCode`, `deviceId`) COMMENT '游戏+设备索引',
    INDEX `idx_game_region`(`gameCode`, `regionCode`) COMMENT '游戏+地区索引',
    INDEX `idx_last_login`(`lastLoginTime`) COMMENT '登录时间索引',
    INDEX `idx_realname`(`gameCode`, `realnameStatus`, `isMinor`) COMMENT '实名状态索引',
    UNIQUE INDEX `uk_game_openid`(`gameCode`, `openid`) COMMENT '游戏+openid唯一键',
    PRIMARY KEY (`userId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户表';

-- 用户会话表
CREATE TABLE `g_user_sessions` (
    `sessionId` CHAR(36) NOT NULL COMMENT '会话ID',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `refreshTokenHash` VARCHAR(64) NOT NULL COMMENT 'refresh_token哈希',
    `expireTime` DATETIME(3) NOT NULL COMMENT '过期时间',
    `deviceId` VARCHAR(64) NULL COMMENT '设备ID',
    `ip` VARCHAR(64) NULL COMMENT '登录IP',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user`(`userId`) COMMENT '用户索引',
    INDEX `idx_refresh`(`refreshTokenHash`) COMMENT 'refresh_token索引',
    PRIMARY KEY (`sessionId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户会话表';

-- --------------------------------------------------------
-- 2. 关卡与进度
-- --------------------------------------------------------

-- 关卡配置表
CREATE TABLE `g_level_config` (
    `configId` CHAR(36) NOT NULL COMMENT '配置ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `levelId` VARCHAR(32) NOT NULL COMMENT '关卡ID',
    `levelName` VARCHAR(64) NOT NULL COMMENT '关卡名称',
    `levelIndex` INTEGER NOT NULL COMMENT '关卡顺序',
    `difficulty` INTEGER NOT NULL DEFAULT 1 COMMENT '难度等级',
    `levelData` JSON NOT NULL COMMENT '关卡静态数据',
    `scoreRules` JSON NULL COMMENT '计分规则',
    `starRules` JSON NULL COMMENT '星级规则',
    `version` INTEGER NOT NULL DEFAULT 1 COMMENT '配置版本',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_index`(`gameCode`, `levelIndex`) COMMENT '游戏+关卡顺序索引',
    UNIQUE INDEX `uk_game_level`(`gameCode`, `levelId`) COMMENT '游戏+关卡ID唯一键',
    PRIMARY KEY (`configId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='关卡配置表';

-- 游戏全局配置表
CREATE TABLE `g_game_config` (
    `configId` CHAR(36) NOT NULL COMMENT '配置ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `configKey` VARCHAR(64) NOT NULL COMMENT '配置键',
    `configValue` JSON NOT NULL COMMENT '配置值',
    `description` VARCHAR(255) NULL COMMENT '配置说明',
    `version` INTEGER NOT NULL DEFAULT 1 COMMENT '版本号',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `uk_game_key`(`gameCode`, `configKey`) COMMENT '游戏+配置键唯一键',
    PRIMARY KEY (`configId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='游戏全局配置表';

-- 用户关卡进度表
CREATE TABLE `g_user_level_progress` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `levelId` VARCHAR(32) NOT NULL COMMENT '关卡ID',
    `status` VARCHAR(16) NOT NULL DEFAULT 'locked' COMMENT '状态',
    `stars` TINYINT NOT NULL DEFAULT 0 COMMENT '星级 0-3',
    `bestScore` INTEGER NOT NULL DEFAULT 0 COMMENT '最高分',
    `bestMoves` INTEGER NOT NULL DEFAULT 0 COMMENT '最少步数',
    `bestTimeMs` INTEGER NOT NULL DEFAULT 0 COMMENT '最短用时毫秒',
    `passCount` INTEGER NOT NULL DEFAULT 0 COMMENT '通关次数',
    `lastPlayTime` DATETIME(3) NULL COMMENT '最近游玩时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_level`(`gameCode`, `userId`, `levelId`) COMMENT '用户+关卡唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户关卡进度表';

-- 用户游戏存档表
CREATE TABLE `g_user_game_save` (
    `saveId` CHAR(36) NOT NULL COMMENT '存档ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `levelId` VARCHAR(32) NOT NULL COMMENT '关卡ID',
    `saveData` JSON NOT NULL COMMENT '存档数据',
    `score` INTEGER NOT NULL DEFAULT 0 COMMENT '当前分数',
    `moves` INTEGER NOT NULL DEFAULT 0 COMMENT '当前步数',
    `timeMs` INTEGER NOT NULL DEFAULT 0 COMMENT '已用时间毫秒',
    `version` INTEGER NOT NULL DEFAULT 0 COMMENT '乐观锁',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_save`(`gameCode`, `userId`) COMMENT '用户存档唯一键',
    PRIMARY KEY (`saveId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户游戏存档表';

-- --------------------------------------------------------
-- 3. 道具与经济
-- --------------------------------------------------------

-- 道具定义表
CREATE TABLE `g_items` (
    `itemId` VARCHAR(64) NOT NULL COMMENT '道具ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `itemName` VARCHAR(64) NOT NULL COMMENT '道具名称',
    `itemType` VARCHAR(32) NOT NULL COMMENT '类型',
    `rarity` VARCHAR(32) NULL COMMENT '稀有度',
    `description` TEXT NULL COMMENT '道具描述',
    `iconUrl` VARCHAR(255) NULL COMMENT '图标URL',
    `maxStack` INTEGER NOT NULL DEFAULT 999999 COMMENT '最大堆叠数量',
    `isSellable` TINYINT NOT NULL DEFAULT 0 COMMENT '是否可出售',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_type`(`gameCode`, `itemType`) COMMENT '游戏+道具类型索引',
    PRIMARY KEY (`gameCode`, `itemId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='道具定义表';

-- 道具升级规则表
CREATE TABLE `g_item_upgrade_rules` (
    `ruleId` CHAR(36) NOT NULL COMMENT '规则ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `baseItemId` VARCHAR(64) NOT NULL COMMENT '基础道具ID',
    `requiredQuantity` INTEGER NOT NULL COMMENT '升级所需数量',
    `requiredOtherItemId` VARCHAR(64) NULL COMMENT '升级所需的其他道具',
    `targetItemId` VARCHAR(64) NOT NULL COMMENT '升级后生成的道具ID',
    `description` TEXT NULL COMMENT '规则描述',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_base`(`gameCode`, `baseItemId`) COMMENT '游戏+基础道具索引',
    PRIMARY KEY (`ruleId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='道具升级规则表';

-- 用户道具表
CREATE TABLE `g_user_items` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `itemId` VARCHAR(64) NOT NULL COMMENT '道具ID',
    `itemType` VARCHAR(32) NOT NULL COMMENT '道具类型',
    `quantity` INTEGER NOT NULL DEFAULT 0 COMMENT '数量',
    `expireTime` DATETIME(3) NULL COMMENT '过期时间',
    `version` INTEGER NOT NULL DEFAULT 0 COMMENT '乐观锁',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_item`(`gameCode`, `userId`, `itemId`) COMMENT '用户+道具唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户道具表';

-- 道具流水表
CREATE TABLE `g_item_transactions` (
    `transactionId` CHAR(36) NOT NULL COMMENT '流水ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `itemId` VARCHAR(64) NOT NULL COMMENT '道具ID',
    `changeAmount` INTEGER NOT NULL COMMENT '变动数量',
    `balanceAfter` INTEGER NOT NULL COMMENT '变动后余额',
    `sourceType` VARCHAR(32) NOT NULL COMMENT '来源',
    `sourceId` VARCHAR(64) NULL COMMENT '来源业务ID',
    `context` JSON NULL COMMENT '上下文',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user_time`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_source`(`sourceType`, `sourceId`) COMMENT '来源索引',
    PRIMARY KEY (`transactionId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='道具流水表';

-- --------------------------------------------------------
-- 4. 支付
-- --------------------------------------------------------

-- 商品配置表
CREATE TABLE `g_products` (
    `productId` VARCHAR(64) NOT NULL COMMENT '商品ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `productName` VARCHAR(128) NOT NULL COMMENT '商品名称',
    `productType` VARCHAR(32) NOT NULL COMMENT '类型',
    `payMode` VARCHAR(16) NOT NULL DEFAULT 'goods' COMMENT '付费模式',
    `mpProductId` VARCHAR(128) NULL COMMENT 'MP后台预注册商品ID',
    `price` DECIMAL(10,2) NOT NULL COMMENT '价格（元）',
    `amountFen` INTEGER NOT NULL COMMENT '价格（分）',
    `itemRewards` JSON NOT NULL COMMENT '奖励道具',
    `sortOrder` INTEGER NOT NULL DEFAULT 0 COMMENT '排序',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_type`(`gameCode`, `productType`) COMMENT '游戏+商品类型索引',
    INDEX `idx_pay_mode`(`gameCode`, `payMode`) COMMENT '游戏+付费模式索引',
    PRIMARY KEY (`gameCode`, `productId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='商品配置表';

-- 支付订单表
CREATE TABLE `g_payment_orders` (
    `orderId` CHAR(36) NOT NULL COMMENT '订单ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `productId` VARCHAR(64) NOT NULL COMMENT '商品ID',
    `payMode` VARCHAR(16) NOT NULL COMMENT '付费模式',
    `amount` DECIMAL(10,2) NOT NULL COMMENT '支付金额',
    `amountFen` INTEGER NOT NULL COMMENT '支付金额（分）',
    `status` VARCHAR(32) NOT NULL DEFAULT 'pending' COMMENT '状态',
    `idempotentKey` VARCHAR(64) NOT NULL COMMENT '幂等键',
    `billNo` VARCHAR(128) NULL COMMENT '米大师扣币流水号',
    `prepayId` VARCHAR(128) NULL COMMENT '微信预支付ID',
    `transactionId` VARCHAR(128) NULL COMMENT '微信/米大师支付订单号',
    `payChannel` TINYINT NULL COMMENT '支付渠道',
    `paidAt` DATETIME(3) NULL COMMENT '支付时间',
    `deliveredAt` DATETIME(3) NULL COMMENT '发货时间',
    `notifyResponse` TEXT NULL COMMENT '回调原始内容',
    `isMinorChecked` TINYINT NOT NULL DEFAULT 0 COMMENT '是否已校验未成年限额',
    `version` INTEGER NOT NULL DEFAULT 0 COMMENT '乐观锁',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    INDEX `idx_status_time`(`status`, `createdAt`) COMMENT '状态+时间索引',
    INDEX `idx_bill_no`(`billNo`) COMMENT '流水号索引',
    INDEX `idx_user_month`(`gameCode`, `userId`, `createdAt`) COMMENT '用户月度索引',
    UNIQUE INDEX `uk_idempotent`(`gameCode`, `userId`, `idempotentKey`) COMMENT '幂等唯一键',
    PRIMARY KEY (`orderId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='支付订单表';

-- --------------------------------------------------------
-- 5. 广告
-- --------------------------------------------------------

-- 广告配置表
CREATE TABLE `g_ads_config` (
    `configId` CHAR(36) NOT NULL COMMENT '配置ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `adSlot` VARCHAR(64) NOT NULL COMMENT '广告位ID',
    `adType` VARCHAR(32) NOT NULL COMMENT '广告类型',
    `cooldownSeconds` INTEGER NOT NULL DEFAULT 0 COMMENT '冷却时间（秒）',
    `dailyMax` INTEGER NOT NULL DEFAULT 0 COMMENT '每日上限',
    `reward` JSON NULL COMMENT '奖励内容',
    `weight` INTEGER NOT NULL DEFAULT 1 COMMENT '权重',
    `isAdFreeDisabled` TINYINT NOT NULL DEFAULT 0 COMMENT '免广告用户是否屏蔽',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_type`(`gameCode`, `adType`) COMMENT '游戏+广告类型索引',
    UNIQUE INDEX `uk_game_slot`(`gameCode`, `adSlot`) COMMENT '游戏+广告位唯一键',
    PRIMARY KEY (`configId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='广告配置表';

-- 广告会话表
CREATE TABLE `g_ads_sessions` (
    `sessionId` CHAR(36) NOT NULL COMMENT '会话ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `adSlot` VARCHAR(64) NOT NULL COMMENT '广告位ID',
    `status` VARCHAR(16) NOT NULL DEFAULT 'started' COMMENT '状态',
    `expireTime` DATETIME(3) NOT NULL COMMENT '过期时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user_slot`(`gameCode`, `userId`, `adSlot`, `createdAt`) COMMENT '用户+广告位索引',
    PRIMARY KEY (`sessionId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='广告会话表';

-- 广告日志表
CREATE TABLE `g_ads_log` (
    `logId` CHAR(36) NOT NULL COMMENT '日志ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `adSlot` VARCHAR(64) NOT NULL COMMENT '广告位ID',
    `sessionId` CHAR(36) NULL COMMENT '广告会话ID',
    `rewardItem` VARCHAR(64) NULL COMMENT '奖励道具',
    `rewardQuantity` INTEGER NOT NULL DEFAULT 0 COMMENT '奖励数量',
    `platformResponse` TEXT NULL COMMENT '广告平台回调内容',
    `status` VARCHAR(16) NOT NULL DEFAULT 'success' COMMENT '状态',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '观看时间',
    INDEX `idx_game_user_time`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_session`(`sessionId`) COMMENT '会话索引',
    PRIMARY KEY (`logId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='广告日志表';

-- --------------------------------------------------------
-- 6. 事件、任务、成就
-- --------------------------------------------------------

-- 事件定义表
CREATE TABLE `g_event_definitions` (
    `eventId` CHAR(36) NOT NULL COMMENT '事件ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `eventType` VARCHAR(64) NOT NULL COMMENT '事件类型',
    `eventName` VARCHAR(128) NULL COMMENT '事件名称',
    `paramsSchema` JSON NULL COMMENT '参数schema',
    `description` TEXT NULL COMMENT '说明',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    UNIQUE INDEX `uk_game_event`(`gameCode`, `eventType`) COMMENT '游戏+事件类型唯一键',
    PRIMARY KEY (`eventId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='事件定义表';

-- 事件日志表
CREATE TABLE `g_events_log` (
    `logId` CHAR(36) NOT NULL COMMENT '日志ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `eventType` VARCHAR(64) NOT NULL COMMENT '事件类型',
    `params` JSON NULL COMMENT '事件参数',
    `reward` JSON NULL COMMENT '奖励内容',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '事件触发时间',
    INDEX `idx_game_user_time`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_event_type`(`gameCode`, `eventType`, `createdAt`) COMMENT '事件类型索引',
    PRIMARY KEY (`logId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='事件日志表';

-- 任务定义表
CREATE TABLE `g_task_definitions` (
    `taskId` CHAR(36) NOT NULL COMMENT '任务ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `taskType` VARCHAR(32) NOT NULL COMMENT '类型',
    `taskCode` VARCHAR(64) NOT NULL COMMENT '任务编码',
    `taskName` VARCHAR(128) NOT NULL COMMENT '任务名称',
    `conditionType` VARCHAR(64) NOT NULL COMMENT '条件类型',
    `conditionValue` JSON NOT NULL COMMENT '条件值',
    `reward` JSON NOT NULL COMMENT '奖励',
    `startTime` DATETIME(3) NULL COMMENT '开始时间',
    `endTime` DATETIME(3) NULL COMMENT '结束时间',
    `sortOrder` INTEGER NOT NULL DEFAULT 0 COMMENT '排序',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `uk_game_code`(`gameCode`, `taskCode`) COMMENT '游戏+任务编码唯一键',
    PRIMARY KEY (`taskId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='任务定义表';

-- 用户任务表
CREATE TABLE `g_user_tasks` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `taskId` CHAR(36) NOT NULL COMMENT '任务ID',
    `progress` INTEGER NOT NULL DEFAULT 0 COMMENT '当前进度',
    `target` INTEGER NOT NULL DEFAULT 1 COMMENT '目标进度',
    `status` VARCHAR(16) NOT NULL DEFAULT 'in_progress' COMMENT '状态',
    `cycleKey` VARCHAR(32) NULL COMMENT '周期标识',
    `claimedAt` DATETIME(3) NULL COMMENT '领取时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_task_cycle`(`gameCode`, `userId`, `taskId`, `cycleKey`) COMMENT '用户+任务+周期唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户任务表';

-- 成就定义表
CREATE TABLE `g_achievement_definitions` (
    `achievementId` CHAR(36) NOT NULL COMMENT '成就ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `achievementCode` VARCHAR(64) NOT NULL COMMENT '成就编码',
    `achievementName` VARCHAR(128) NOT NULL COMMENT '成就名称',
    `description` TEXT NULL COMMENT '成就描述',
    `conditionType` VARCHAR(64) NOT NULL COMMENT '条件类型',
    `conditionValue` JSON NOT NULL COMMENT '条件值',
    `reward` JSON NOT NULL COMMENT '奖励',
    `iconUrl` VARCHAR(255) NULL COMMENT '图标',
    `sortOrder` INTEGER NOT NULL DEFAULT 0 COMMENT '排序',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `uk_game_code`(`gameCode`, `achievementCode`) COMMENT '游戏+成就编码唯一键',
    PRIMARY KEY (`achievementId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='成就定义表';

-- 用户成就表
CREATE TABLE `g_user_achievements` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `achievementId` CHAR(36) NOT NULL COMMENT '成就ID',
    `progress` INTEGER NOT NULL DEFAULT 0 COMMENT '当前进度',
    `target` INTEGER NOT NULL DEFAULT 1 COMMENT '目标进度',
    `status` VARCHAR(16) NOT NULL DEFAULT 'in_progress' COMMENT '状态',
    `claimedAt` DATETIME(3) NULL COMMENT '领取时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_achievement`(`gameCode`, `userId`, `achievementId`) COMMENT '用户+成就唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户成就表';

-- 用户签到表
CREATE TABLE `g_user_checkin` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `checkinDate` DATE NOT NULL COMMENT '签到日期',
    `consecutiveDays` INTEGER NOT NULL DEFAULT 1 COMMENT '连续签到天数',
    `reward` JSON NULL COMMENT '奖励',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user`(`gameCode`, `userId`, `checkinDate`) COMMENT '用户+日期索引',
    UNIQUE INDEX `uk_user_date`(`gameCode`, `userId`, `checkinDate`) COMMENT '用户+日期唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户签到表';

-- --------------------------------------------------------
-- 7. 排行榜
-- --------------------------------------------------------

-- 历史排行榜归档表
CREATE TABLE `g_rank_history` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `rankType` VARCHAR(32) NOT NULL COMMENT '榜单类型',
    `levelId` VARCHAR(32) NULL COMMENT '关卡ID',
    `cycleKey` VARCHAR(32) NULL COMMENT '周期标识',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `score` INTEGER NOT NULL COMMENT '分数',
    `rankNum` INTEGER NOT NULL COMMENT '排名',
    `snapshot` JSON NULL COMMENT '快照',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_game_type_cycle`(`gameCode`, `rankType`, `cycleKey`, `rankNum`) COMMENT '游戏+类型+周期索引',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='历史排行榜归档表';

-- --------------------------------------------------------
-- 8. 分享与邀请
-- --------------------------------------------------------

-- 分享配置表
CREATE TABLE `g_share_configs` (
    `configId` CHAR(36) NOT NULL COMMENT '配置ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `shareType` VARCHAR(64) NOT NULL COMMENT '分享类型',
    `title` VARCHAR(255) NOT NULL COMMENT '分享标题',
    `imageUrl` VARCHAR(255) NULL COMMENT '分享图片',
    `path` VARCHAR(255) NULL COMMENT '落地页路径',
    `dailyRewardLimit` INTEGER NOT NULL DEFAULT 0 COMMENT '每日奖励上限',
    `reward` JSON NULL COMMENT '奖励内容',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `uk_game_type`(`gameCode`, `shareType`) COMMENT '游戏+分享类型唯一键',
    PRIMARY KEY (`configId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='分享配置表';

-- 分享记录表
CREATE TABLE `g_share_records` (
    `recordId` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `shareType` VARCHAR(64) NOT NULL COMMENT '分享类型',
    `shareUserId` CHAR(36) NULL COMMENT '邀请人ID',
    `rewarded` TINYINT NOT NULL DEFAULT 0 COMMENT '是否已奖励',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user_time`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_share_user`(`shareUserId`) COMMENT '邀请人索引',
    PRIMARY KEY (`recordId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='分享记录表';

-- 邀请关系表
CREATE TABLE `g_user_invites` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `inviterId` CHAR(36) NOT NULL COMMENT '邀请人ID',
    `inviteeId` CHAR(36) NOT NULL COMMENT '被邀请人ID',
    `status` VARCHAR(16) NOT NULL DEFAULT 'pending' COMMENT '状态',
    `reward` JSON NULL COMMENT '奖励',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_inviter`(`gameCode`, `inviterId`) COMMENT '邀请人索引',
    UNIQUE INDEX `uk_invitee`(`gameCode`, `inviteeId`) COMMENT '被邀请人唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='邀请关系表';

-- --------------------------------------------------------
-- 9. 每日挑战
-- --------------------------------------------------------

-- 每日关卡表
CREATE TABLE `g_daily_levels` (
    `levelId` CHAR(36) NOT NULL COMMENT '关卡ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `challengeDate` DATE NOT NULL COMMENT '挑战日期',
    `levelData` JSON NOT NULL COMMENT '关卡数据',
    `reward` JSON NULL COMMENT '完成奖励',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    UNIQUE INDEX `uk_game_date`(`gameCode`, `challengeDate`) COMMENT '游戏+日期唯一键',
    PRIMARY KEY (`levelId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='每日关卡表';

-- 用户每日挑战记录表
CREATE TABLE `g_user_daily_challenge` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `challengeDate` DATE NOT NULL COMMENT '挑战日期',
    `bestScore` INTEGER NOT NULL DEFAULT 0 COMMENT '最佳分数',
    `challengeCount` INTEGER NOT NULL DEFAULT 0 COMMENT '挑战次数',
    `rewardClaimed` TINYINT NOT NULL DEFAULT 0 COMMENT '是否已领取奖励',
    `claimedAt` DATETIME(3) NULL COMMENT '领取时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_date`(`gameCode`, `userId`, `challengeDate`) COMMENT '用户+日期唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户每日挑战记录表';

-- --------------------------------------------------------
-- 10. 运营与系统
-- --------------------------------------------------------

-- 公告表
CREATE TABLE `g_announcements` (
    `announcementId` CHAR(36) NOT NULL COMMENT '公告ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `title` VARCHAR(255) NOT NULL COMMENT '标题',
    `content` TEXT NOT NULL COMMENT '内容',
    `imageUrl` VARCHAR(255) NULL COMMENT '图片URL',
    `priority` INTEGER NOT NULL DEFAULT 0 COMMENT '优先级',
    `startTime` DATETIME(3) NOT NULL COMMENT '开始时间',
    `endTime` DATETIME(3) NOT NULL COMMENT '结束时间',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_time`(`gameCode`, `startTime`, `endTime`) COMMENT '游戏+时间索引',
    PRIMARY KEY (`announcementId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='公告表';

-- 用户邮件表
CREATE TABLE `g_user_mails` (
    `mailId` CHAR(36) NOT NULL COMMENT '邮件ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `title` VARCHAR(255) NOT NULL COMMENT '标题',
    `content` TEXT NULL COMMENT '内容',
    `reward` JSON NULL COMMENT '附件奖励',
    `isRead` TINYINT NOT NULL DEFAULT 0 COMMENT '是否已读',
    `isClaimed` TINYINT NOT NULL DEFAULT 0 COMMENT '是否已领取',
    `expireTime` DATETIME(3) NULL COMMENT '过期时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user`(`gameCode`, `userId`, `isRead`) COMMENT '用户+已读状态索引',
    PRIMARY KEY (`mailId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户邮件表';

-- 版本配置表
CREATE TABLE `g_version_configs` (
    `configId` CHAR(36) NOT NULL COMMENT '配置ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `platform` VARCHAR(32) NOT NULL COMMENT '平台',
    `minVersion` VARCHAR(32) NOT NULL COMMENT '最低版本',
    `latestVersion` VARCHAR(32) NOT NULL COMMENT '最新版本',
    `updateTitle` VARCHAR(255) NULL COMMENT '更新标题',
    `updateContent` TEXT NULL COMMENT '更新内容',
    `forceUpdate` TINYINT NOT NULL DEFAULT 0 COMMENT '是否强制更新',
    `hotUpdateUrl` VARCHAR(255) NULL COMMENT '热更新包地址',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `uk_game_platform`(`gameCode`, `platform`) COMMENT '游戏+平台唯一键',
    PRIMARY KEY (`configId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='版本配置表';

-- AB实验表
CREATE TABLE `g_ab_experiments` (
    `experimentId` CHAR(36) NOT NULL COMMENT '实验ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `experimentCode` VARCHAR(64) NOT NULL COMMENT '实验编码',
    `experimentName` VARCHAR(128) NULL COMMENT '实验名称',
    `groups` JSON NOT NULL COMMENT '分组配置',
    `startTime` DATETIME(3) NOT NULL COMMENT '开始时间',
    `endTime` DATETIME(3) NOT NULL COMMENT '结束时间',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `uk_game_code`(`gameCode`, `experimentCode`) COMMENT '游戏+实验编码唯一键',
    PRIMARY KEY (`experimentId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='AB实验表';

-- 用户AB分组表
CREATE TABLE `g_user_ab_assignments` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `experimentId` CHAR(36) NOT NULL COMMENT '实验ID',
    `groupName` VARCHAR(64) NOT NULL COMMENT '分组名',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_exp`(`gameCode`, `userId`, `experimentId`) COMMENT '用户+实验唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户AB分组表';

-- --------------------------------------------------------
-- 11. 系统配置与字典
-- --------------------------------------------------------

-- 系统配置表（全局级）
CREATE TABLE `g_system_config` (
    `configId` CHAR(36) NOT NULL COMMENT '配置ID',
    `configKey` VARCHAR(128) NOT NULL COMMENT '配置键，全局唯一',
    `configValue` LONGTEXT NULL COMMENT '配置值',
    `configType` VARCHAR(32) NOT NULL DEFAULT 'string' COMMENT '值类型',
    `description` VARCHAR(255) NULL COMMENT '配置说明',
    `isSensitive` TINYINT NOT NULL DEFAULT 0 COMMENT '是否敏感',
    `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `g_system_config_configKey_key`(`configKey`) COMMENT '配置键唯一键',
    PRIMARY KEY (`configId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='系统配置表';

-- 字典表
CREATE TABLE `g_dict` (
    `dictId` CHAR(36) NOT NULL COMMENT '字典ID',
    `dictType` VARCHAR(64) NOT NULL COMMENT '字典类型',
    `dictCode` VARCHAR(64) NOT NULL COMMENT '字典编码',
    `dictLabel` VARCHAR(128) NOT NULL COMMENT '字典标签',
    `gameCode` VARCHAR(64) NULL COMMENT '所属游戏，NULL表示全局',
    `sortOrder` INTEGER NOT NULL DEFAULT 0 COMMENT '排序',
    `tagType` VARCHAR(32) NULL COMMENT '前端标签样式',
    `remark` VARCHAR(255) NULL COMMENT '备注',
    `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_dict_type`(`dictType`, `status`, `gameCode`) COMMENT '字典类型索引',
    UNIQUE INDEX `uk_dict_type_code_game`(`dictType`, `dictCode`, `gameCode`) COMMENT '类型+编码+游戏唯一键',
    PRIMARY KEY (`dictId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='字典表';

-- --------------------------------------------------------
-- 12. 日志与埋点
-- --------------------------------------------------------

-- 行为日志表
CREATE TABLE `g_behavior_logs` (
    `logId` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '日志ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NULL COMMENT '用户ID',
    `deviceId` VARCHAR(64) NULL COMMENT '设备ID',
    `eventName` VARCHAR(64) NOT NULL COMMENT '事件名',
    `params` JSON NULL COMMENT '事件参数',
    `clientVersion` VARCHAR(32) NULL COMMENT '客户端版本',
    `ip` VARCHAR(64) NULL COMMENT 'IP',
    `eventTime` DATETIME(3) NOT NULL COMMENT '事件发生时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '入库时间',
    INDEX `idx_event_time`(`gameCode`, `eventName`, `eventTime`) COMMENT '事件+时间索引',
    INDEX `idx_user_time`(`gameCode`, `userId`, `eventTime`) COMMENT '用户+时间索引',
    PRIMARY KEY (`logId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='行为日志表';

-- 关卡结果日志表
CREATE TABLE `g_level_result_logs` (
    `logId` CHAR(36) NOT NULL COMMENT '日志ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `levelId` VARCHAR(32) NOT NULL COMMENT '关卡ID',
    `status` VARCHAR(16) NOT NULL COMMENT '状态',
    `score` INTEGER NOT NULL DEFAULT 0 COMMENT '分数',
    `moves` INTEGER NOT NULL DEFAULT 0 COMMENT '步数',
    `timeMs` INTEGER NOT NULL DEFAULT 0 COMMENT '用时',
    `usedItems` JSON NULL COMMENT '使用道具',
    `snapshot` JSON NULL COMMENT '对局快照',
    `isCheatSuspected` TINYINT NOT NULL DEFAULT 0 COMMENT '是否疑似作弊',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user_time`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_level_time`(`gameCode`, `levelId`, `createdAt`) COMMENT '关卡+时间索引',
    PRIMARY KEY (`logId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='关卡结果日志表';

-- --------------------------------------------------------
-- 13. 实名认证与防沉迷
-- --------------------------------------------------------

-- 实名认证记录表
CREATE TABLE `g_realname_records` (
    `recordId` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `realnameStatus` VARCHAR(16) NOT NULL COMMENT '实名状态',
    `idCardHash` VARCHAR(64) NULL COMMENT '身份证哈希',
    `age` INTEGER NULL COMMENT '年龄',
    `ageGroup` VARCHAR(16) NULL COMMENT '年龄段',
    `verifySource` VARCHAR(32) NOT NULL DEFAULT 'platform' COMMENT '验证来源',
    `verifyTime` DATETIME(3) NULL COMMENT '验证时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    INDEX `idx_verify_time`(`verifyTime`) COMMENT '验证时间索引',
    PRIMARY KEY (`recordId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='实名认证记录表';

-- 防沉迷日志表
CREATE TABLE `g_anti_addiction_logs` (
    `logId` CHAR(36) NOT NULL COMMENT '日志ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `eventType` VARCHAR(32) NOT NULL COMMENT '事件类型',
    `isMinor` TINYINT NOT NULL COMMENT '是否未成年',
    `detail` JSON NULL COMMENT '事件详情',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user_time`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_event_type`(`gameCode`, `eventType`, `createdAt`) COMMENT '事件类型索引',
    PRIMARY KEY (`logId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='防沉迷日志表';

-- --------------------------------------------------------
-- 14. 内容安全审核
-- --------------------------------------------------------

-- 内容审核记录表
CREATE TABLE `g_content_audit_logs` (
    `logId` CHAR(36) NOT NULL COMMENT '日志ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NULL COMMENT '用户ID',
    `contentType` VARCHAR(32) NOT NULL COMMENT '内容类型',
    `contentHash` VARCHAR(64) NULL COMMENT '内容哈希',
    `auditApi` VARCHAR(32) NOT NULL COMMENT '审核接口',
    `scene` TINYINT NULL COMMENT '场景',
    `resultSuggest` VARCHAR(16) NULL COMMENT '建议',
    `resultDetail` JSON NULL COMMENT '审核结果详情',
    `traceId` VARCHAR(128) NULL COMMENT '异步审核trace_id',
    `isSync` TINYINT NOT NULL DEFAULT 1 COMMENT '是否同步审核',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `auditedAt` DATETIME(3) NULL COMMENT '审核完成时间',
    INDEX `idx_user_time`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_trace`(`traceId`) COMMENT 'trace_id索引',
    INDEX `idx_result`(`gameCode`, `resultSuggest`) COMMENT '结果索引',
    PRIMARY KEY (`logId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='内容审核记录表';

-- --------------------------------------------------------
-- 15. 订阅消息与客服消息
-- --------------------------------------------------------

-- 订阅消息模板表
CREATE TABLE `g_subscribe_templates` (
    `templateId` CHAR(36) NOT NULL COMMENT '模板ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `templateCode` VARCHAR(64) NOT NULL COMMENT 'MP后台模板ID',
    `templateName` VARCHAR(128) NOT NULL COMMENT '模板名称',
    `scene` VARCHAR(64) NULL COMMENT '场景',
    `isLongTerm` TINYINT NOT NULL DEFAULT 0 COMMENT '是否长期订阅',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `uk_game_template`(`gameCode`, `templateCode`) COMMENT '游戏+模板唯一键',
    PRIMARY KEY (`templateId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='订阅消息模板表';

-- 用户订阅记录表
CREATE TABLE `g_subscribe_records` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `templateId` CHAR(36) NOT NULL COMMENT '模板ID',
    `remainingCount` INTEGER NOT NULL DEFAULT 1 COMMENT '剩余可下发次数',
    `totalSubscribed` INTEGER NOT NULL DEFAULT 0 COMMENT '累计订阅次数',
    `lastSubscribedAt` DATETIME(3) NULL COMMENT '最近订阅时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_template`(`gameCode`, `userId`, `templateId`) COMMENT '用户+模板唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户订阅记录表';

-- 订阅消息发送记录表
CREATE TABLE `g_subscribe_messages` (
    `messageId` CHAR(36) NOT NULL COMMENT '消息ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `templateId` CHAR(36) NOT NULL COMMENT '模板ID',
    `sendStatus` VARCHAR(16) NOT NULL DEFAULT 'pending' COMMENT '状态',
    `content` JSON NULL COMMENT '消息内容',
    `page` VARCHAR(255) NULL COMMENT '跳转页面',
    `errorMsg` VARCHAR(255) NULL COMMENT '失败原因',
    `sentAt` DATETIME(3) NULL COMMENT '发送时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user_time`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_template`(`gameCode`, `templateId`, `sentAt`) COMMENT '模板+时间索引',
    PRIMARY KEY (`messageId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='订阅消息发送记录表';

-- 客服会话表
CREATE TABLE `g_customer_sessions` (
    `sessionId` CHAR(36) NOT NULL COMMENT '会话ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `status` VARCHAR(16) NOT NULL DEFAULT 'open' COMMENT '状态',
    `windowExpireTime` DATETIME(3) NULL COMMENT '48小时窗口过期时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    INDEX `idx_expire`(`windowExpireTime`) COMMENT '过期时间索引',
    PRIMARY KEY (`sessionId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='客服会话表';

-- 客服消息表
CREATE TABLE `g_customer_messages` (
    `messageId` CHAR(36) NOT NULL COMMENT '消息ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `sessionId` CHAR(36) NOT NULL COMMENT '会话ID',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `direction` VARCHAR(16) NOT NULL COMMENT '方向',
    `msgType` VARCHAR(32) NOT NULL DEFAULT 'text' COMMENT '消息类型',
    `content` TEXT NULL COMMENT '消息内容',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_session`(`sessionId`, `createdAt`) COMMENT '会话+时间索引',
    INDEX `idx_user`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    PRIMARY KEY (`messageId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='客服消息表';

-- --------------------------------------------------------
-- 16. 资源版本管理
-- --------------------------------------------------------

-- 资源版本表
CREATE TABLE `g_resource_versions` (
    `versionId` CHAR(36) NOT NULL COMMENT '版本ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `resourceType` VARCHAR(32) NOT NULL COMMENT '资源类型',
    `resourceName` VARCHAR(64) NULL COMMENT '资源名称',
    `version` VARCHAR(32) NOT NULL COMMENT '版本号',
    `downloadUrl` VARCHAR(512) NOT NULL COMMENT '下载地址',
    `md5` VARCHAR(64) NOT NULL COMMENT 'MD5校验值',
    `sizeBytes` BIGINT UNSIGNED NULL COMMENT '文件大小（字节）',
    `minClientVersion` VARCHAR(32) NULL COMMENT '最低客户端版本要求',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_game_type_version`(`gameCode`, `resourceType`, `version`) COMMENT '游戏+类型+版本索引',
    INDEX `idx_game_name`(`gameCode`, `resourceName`) COMMENT '游戏+资源名称索引',
    PRIMARY KEY (`versionId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='资源版本管理表';

-- --------------------------------------------------------
-- 17. 灰度发布
-- --------------------------------------------------------

-- 灰度发布规则表
CREATE TABLE `g_gray_rules` (
    `ruleId` CHAR(36) NOT NULL COMMENT '规则ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `ruleName` VARCHAR(128) NOT NULL COMMENT '规则名称',
    `targetType` VARCHAR(32) NOT NULL COMMENT '灰度目标',
    `targetVersion` VARCHAR(32) NULL COMMENT '目标版本',
    `dimension` VARCHAR(32) NOT NULL COMMENT '灰度维度',
    `dimensionValue` JSON NULL COMMENT '维度值',
    `grayPercent` INTEGER NOT NULL DEFAULT 0 COMMENT '灰度比例',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `startTime` DATETIME(3) NULL COMMENT '开始时间',
    `endTime` DATETIME(3) NULL COMMENT '结束时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game`(`gameCode`, `isEnabled`, `startTime`) COMMENT '游戏+状态+时间索引',
    PRIMARY KEY (`ruleId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='灰度发布规则表';

-- --------------------------------------------------------
-- 18. 直播任务
-- --------------------------------------------------------

-- 直播任务表
CREATE TABLE `g_live_tasks` (
    `taskId` CHAR(36) NOT NULL COMMENT '任务ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `taskName` VARCHAR(128) NOT NULL COMMENT '任务名称',
    `taskType` VARCHAR(32) NOT NULL COMMENT '任务类型',
    `targetValue` INTEGER NOT NULL COMMENT '目标值',
    `reward` JSON NOT NULL COMMENT '奖励内容',
    `startTime` DATETIME(3) NOT NULL COMMENT '开始时间',
    `endTime` DATETIME(3) NOT NULL COMMENT '结束时间',
    `isEnabled` TINYINT NOT NULL DEFAULT 1 COMMENT '是否启用',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_game_time`(`gameCode`, `startTime`, `endTime`) COMMENT '游戏+时间索引',
    PRIMARY KEY (`taskId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='直播任务表';

-- 用户直播任务记录表
CREATE TABLE `g_user_live_tasks` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `taskId` CHAR(36) NOT NULL COMMENT '任务ID',
    `progress` INTEGER NOT NULL DEFAULT 0 COMMENT '当前进度',
    `status` VARCHAR(16) NOT NULL DEFAULT 'in_progress' COMMENT '状态',
    `claimedAt` DATETIME(3) NULL COMMENT '领取时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`) COMMENT '游戏+用户索引',
    UNIQUE INDEX `uk_user_task`(`gameCode`, `userId`, `taskId`) COMMENT '用户+任务唯一键',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户直播任务记录表';

-- --------------------------------------------------------
-- 19. 隐私合规
-- --------------------------------------------------------

-- 隐私授权记录表
CREATE TABLE `g_privacy_consents` (
    `consentId` CHAR(36) NOT NULL COMMENT '授权ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `privacyVersion` VARCHAR(32) NOT NULL COMMENT '隐私政策版本',
    `scope` JSON NOT NULL COMMENT '授权范围',
    `status` VARCHAR(16) NOT NULL DEFAULT 'granted' COMMENT '状态',
    `grantedAt` DATETIME(3) NULL COMMENT '授权时间',
    `revokedAt` DATETIME(3) NULL COMMENT '撤销时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user`(`gameCode`, `userId`, `status`) COMMENT '用户+状态索引',
    INDEX `idx_status`(`gameCode`, `status`) COMMENT '状态索引',
    PRIMARY KEY (`consentId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='隐私授权记录表';

-- --------------------------------------------------------
-- 20. 审计日志
-- --------------------------------------------------------

-- 运营审计日志表
CREATE TABLE `g_audit_logs` (
    `logId` CHAR(36) NOT NULL COMMENT '日志ID',
    `gameCode` VARCHAR(64) NULL COMMENT '游戏代码',
    `operatorId` VARCHAR(64) NOT NULL COMMENT '操作人ID',
    `operatorName` VARCHAR(64) NULL COMMENT '操作人姓名',
    `operationType` VARCHAR(32) NOT NULL COMMENT '操作类型',
    `targetType` VARCHAR(32) NOT NULL COMMENT '目标类型',
    `targetId` VARCHAR(64) NULL COMMENT '目标ID',
    `beforeValue` JSON NULL COMMENT '变更前值',
    `afterValue` JSON NULL COMMENT '变更后值',
    `ip` VARCHAR(64) NULL COMMENT '操作IP',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '操作时间',
    INDEX `idx_operator`(`operatorId`, `createdAt`) COMMENT '操作人+时间索引',
    INDEX `idx_target`(`targetType`, `targetId`) COMMENT '目标索引',
    INDEX `idx_game_time`(`gameCode`, `createdAt`) COMMENT '游戏+时间索引',
    PRIMARY KEY (`logId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='运营审计日志表';

-- --------------------------------------------------------
-- 21. 用户反馈
-- --------------------------------------------------------

-- 用户反馈表
CREATE TABLE `g_user_feedback` (
    `feedbackId` CHAR(36) NOT NULL COMMENT '反馈ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `feedbackType` VARCHAR(32) NOT NULL COMMENT '类型',
    `title` VARCHAR(255) NULL COMMENT '标题',
    `content` TEXT NOT NULL COMMENT '内容',
    `images` JSON NULL COMMENT '图片URL列表',
    `contact` VARCHAR(128) NULL COMMENT '联系方式',
    `status` VARCHAR(16) NOT NULL DEFAULT 'pending' COMMENT '状态',
    `reply` TEXT NULL COMMENT '回复内容',
    `repliedBy` VARCHAR(64) NULL COMMENT '回复人',
    `repliedAt` DATETIME(3) NULL COMMENT '回复时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    INDEX `idx_user`(`gameCode`, `userId`, `createdAt`) COMMENT '用户+时间索引',
    INDEX `idx_status`(`gameCode`, `status`, `createdAt`) COMMENT '状态+时间索引',
    PRIMARY KEY (`feedbackId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='用户反馈表';

-- --------------------------------------------------------
-- 22. 开放数据域托管数据映射
-- --------------------------------------------------------

-- 托管数据同步记录表
CREATE TABLE `g_cloud_storage_sync` (
    `id` CHAR(36) NOT NULL COMMENT '记录ID',
    `gameCode` VARCHAR(64) NOT NULL COMMENT '游戏代码',
    `userId` CHAR(36) NOT NULL COMMENT '用户ID',
    `kvType` VARCHAR(32) NOT NULL COMMENT 'KV类型',
    `keyName` VARCHAR(128) NOT NULL COMMENT 'key名称',
    `value` VARCHAR(1024) NULL COMMENT 'value值',
    `syncStatus` VARCHAR(16) NOT NULL DEFAULT 'pending' COMMENT '同步状态',
    `syncedAt` DATETIME(3) NULL COMMENT '同步成功时间',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    INDEX `idx_user`(`gameCode`, `userId`, `kvType`) COMMENT '用户+KV类型索引',
    INDEX `idx_sync_status`(`syncStatus`, `createdAt`) COMMENT '同步状态索引',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='开放数据域托管数据同步记录表';

-- --------------------------------------------------------
-- 23. 管理员
-- --------------------------------------------------------

-- 管理员用户表
CREATE TABLE `g_admin_users` (
    `adminId` CHAR(36) NOT NULL COMMENT '管理员ID',
    `username` VARCHAR(64) NOT NULL COMMENT '用户名',
    `password` VARCHAR(255) NOT NULL COMMENT '密码哈希',
    `realName` VARCHAR(64) NULL COMMENT '真实姓名',
    `email` VARCHAR(128) NULL COMMENT '邮箱',
    `phone` VARCHAR(32) NULL COMMENT '手机号',
    `avatar` VARCHAR(255) NULL COMMENT '头像',
    `roles` JSON NULL COMMENT '角色列表',
    `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态',
    `lastLoginAt` DATETIME(3) NULL COMMENT '最后登录时间',
    `lastLoginIp` VARCHAR(64) NULL COMMENT '最后登录IP',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `g_admin_users_username_key`(`username`) COMMENT '用户名唯一键',
    PRIMARY KEY (`adminId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='管理员用户表';

-- 管理员角色表
CREATE TABLE `g_admin_roles` (
    `roleId` CHAR(36) NOT NULL COMMENT '角色ID',
    `roleCode` VARCHAR(64) NOT NULL COMMENT '角色编码',
    `roleName` VARCHAR(128) NOT NULL COMMENT '角色名称',
    `permissions` JSON NULL COMMENT '权限列表',
    `remark` VARCHAR(255) NULL COMMENT '备注',
    `status` TINYINT NOT NULL DEFAULT 1 COMMENT '状态',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间',
    `updatedAt` DATETIME(3) NOT NULL COMMENT '更新时间',
    UNIQUE INDEX `g_admin_roles_roleCode_key`(`roleCode`) COMMENT '角色编码唯一键',
    PRIMARY KEY (`roleId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT='管理员角色表';

-- --------------------------------------------------------
-- 24. 初始数据
-- --------------------------------------------------------

-- 管理员角色
INSERT INTO `g_admin_roles` (`roleId`, `roleCode`, `roleName`, `permissions`, `remark`, `status`, `createdAt`, `updatedAt`) VALUES
('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'super_admin', '超级管理员', '["*"]', '拥有所有权限', 1, NOW(3), NOW(3)),
('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'operator', '运营', '["admin:users:read","admin:levels:*","admin:items:*","admin:orders:read","admin:ads:*","admin:tasks:*","admin:operations:*","admin:logs:read"]', '运营人员', 1, NOW(3), NOW(3));

-- 管理员账号 (密码: admin123 / operator123)
INSERT INTO `g_admin_users` (`adminId`, `username`, `password`, `realName`, `email`, `phone`, `avatar`, `roles`, `status`, `lastLoginAt`, `lastLoginIp`, `createdAt`, `updatedAt`) VALUES
('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a21', 'admin', '$2a$10$OxHociTiAmiAzXL5rHTGyeVIAC6s.j1CUXN1RvdK0ir3x0iD1ZfN2', '超级管理员', NULL, NULL, NULL, '["super_admin"]', 1, NULL, NULL, NOW(3), NOW(3)),
('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'operator', '$2a$10$TYy/RSJZB7A758zczZ.3mu50xeIQ5ufkcf532b2dF1PjbLRsD/n5G', '运营人员', NULL, NULL, NULL, '["operator"]', 1, NULL, NULL, NOW(3), NOW(3));

-- 系统配置
INSERT INTO `g_system_config` (`configId`, `configKey`, `configValue`, `configType`, `description`, `isSensitive`, `status`, `createdAt`, `updatedAt`) VALUES
(UUID(), 'cdn_base_url', 'https://cdn.example.com', 'string', 'CDN 基础地址', 0, 1, NOW(3), NOW(3)),
(UUID(), 'rank_enabled', '1', 'boolean', '排行榜功能全局开关', 0, 1, NOW(3), NOW(3)),
(UUID(), 'realname_required', '1', 'boolean', '是否强制实名认证', 0, 1, NOW(3), NOW(3)),
(UUID(), 'maintenance_mode', '0', 'boolean', '系统维护模式', 0, 1, NOW(3), NOW(3)),
(UUID(), 'register_gift_coins', '100', 'number', '新用户注册赠送金币数量', 0, 1, NOW(3), NOW(3)),
(UUID(), 'default_ad_free_days', '0', 'number', '新用户默认免广告天数', 0, 1, NOW(3), NOW(3)),
(UUID(), 'feedback_auto_reply', '感谢您的反馈，我们会尽快处理。', 'string', '反馈自动回复文案', 0, 1, NOW(3), NOW(3)),
(UUID(), 'app_secret', 'change-me-in-production', 'string', 'APP 签名密钥', 1, 1, NOW(3), NOW(3)),
(UUID(), 'wx_api_proxy', '', 'string', '微信 API 代理地址', 0, 1, NOW(3), NOW(3)),
(UUID(), 'checkin_rewards', '[50,80,100,120,150,200,300]', 'json', '连续签到奖励金币数组', 0, 1, NOW(3), NOW(3));

-- 字典数据
INSERT INTO `g_dict` (`dictId`, `dictType`, `dictCode`, `dictLabel`, `gameCode`, `sortOrder`, `tagType`, `remark`, `status`, `createdAt`, `updatedAt`) VALUES
(UUID(), 'user_status', '1', '正常', NULL, 1, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'user_status', '0', '禁用', NULL, 2, 'error', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'user_status', '-1', '注销', NULL, 3, 'default', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'realname_status', 'unverified', '未认证', NULL, 1, 'warning', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'realname_status', 'verified', '已认证', NULL, 2, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'realname_status', 'processing', '认证中', NULL, 3, 'info', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'order_status', 'pending', '待支付', NULL, 1, 'warning', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'order_status', 'paid', '已支付', NULL, 2, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'order_status', 'refunded', '已退款', NULL, 3, 'default', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'order_status', 'closed', '已关闭', NULL, 4, 'error', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'ad_type', 'reward_video', '激励视频', NULL, 1, 'info', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'ad_type', 'interstitial', '插屏广告', NULL, 2, 'info', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'ad_type', 'banner', '横幅广告', NULL, 3, 'info', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'task_type', 'daily', '每日任务', NULL, 1, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'task_type', 'weekly', '每周任务', NULL, 2, 'warning', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'task_type', 'newbie', '新手任务', NULL, 3, 'info', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'item_type', 'currency', '货币', NULL, 1, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'item_type', 'consumable', '消耗品', NULL, 2, 'warning', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'item_type', 'buff', '增益', NULL, 3, 'info', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'item_type', 'skin', '皮肤', NULL, 4, 'default', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'pay_mode', 'goods', '米大师道具', NULL, 1, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'pay_mode', 'subscribe', '订阅', NULL, 2, 'info', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'feedback_status', 'pending', '待处理', NULL, 1, 'warning', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'feedback_status', 'replied', '已回复', NULL, 2, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'feedback_status', 'closed', '已关闭', NULL, 3, 'default', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'audit_result', 'pass', '通过', NULL, 1, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'audit_result', 'review', '需复审', NULL, 2, 'warning', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'audit_result', 'risk', '风险', NULL, 3, 'error', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'admin_status', '1', '启用', NULL, 1, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'admin_status', '0', '禁用', NULL, 2, 'error', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'yes_no', '1', '是', NULL, 1, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'yes_no', '0', '否', NULL, 2, 'error', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'yes_no', 'true', '是', NULL, 3, 'success', NULL, 1, NOW(3), NOW(3)),
(UUID(), 'yes_no', 'false', '否', NULL, 4, 'error', NULL, 1, NOW(3), NOW(3));