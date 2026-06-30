# 表字段 ↔ Redis Key 映射表

> 版本：v3.0  
> 更新日期：2026-06-18  
> Key 命名规范：
> - 用户相关：`g:{game_code}:u:{user_id}:{entity}`
> - 游戏全局：`g:{game_code}:{entity}`
> - 排行榜：`g:{game_code}:rank:{type}:{level_id?}`
> - 配置：`g:{game_code}:cfg:{name}`
> - 缓存 TTL：热数据 1-7 天，配置 30 天或持久化。
>
> **v3.0 变更**：新增实名认证、防沉迷、内容审核、订阅消息、客服、资源版本、灰度发布、直播、隐私授权、开放数据域等模块的 Redis 映射。

---

## 1. 用户相关

### 1.1 用户表 `g_users`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 用户资料 | Hash | `g:{game_code}:u:{user_id}:profile` | 缓存 nickname, avatar_url, ad_free_expire_time, region_code, realname_status, is_minor, age_group, privacy_authorized |
| access_token | String | `g:{game_code}:u:{user_id}:token` | 缓存当前有效 access_token，TTL 2h |
| refresh_token | String | `g:{game_code}:u:{user_id}:refresh` | refresh_token 哈希映射，TTL 30d |
| 登录状态 | String | `g:{game_code}:u:{user_id}:online` | 在线标记，TTL 5min |

**说明**：不把单个字段拆成独立 Key，统一用 Hash 减少 Key 数量。

---

## 2. 关卡与进度

### 2.1 关卡配置表 `g_level_config`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 关卡配置 | Hash | `g:{game_code}:cfg:level:{level_id}` | 缓存 level_name, level_data, score_rules, star_rules, version |
| 关卡列表 | Hash | `g:{game_code}:cfg:levels` | 缓存全部关卡元信息（level_id → level_name/index） |

### 2.2 用户关卡进度表 `g_user_level_progress`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 关卡进度 | Hash | `g:{game_code}:u:{user_id}:levels` | field=level_id, value=JSON(status, stars, best_score, best_moves, best_time_ms) |

### 2.3 用户游戏存档表 `g_user_game_save`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 游戏存档 | String | `g:{game_code}:u:{user_id}:save` | 保存 save_data JSON，TTL 7d |

---

## 3. 道具与经济

### 3.1 道具定义表 `g_items`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 道具定义 | Hash | `g:{game_code}:cfg:items` | field=item_id, value=JSON(item_name, item_type, icon_url, max_stack) |

### 3.2 用户道具表 `g_user_items`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 用户背包 | Hash | `g:{game_code}:u:{user_id}:items` | field=item_id, value=JSON(quantity, expire_time, version) |

**说明**：使用 Hash 聚合用户所有道具，避免每个道具一个 Key；写操作使用 `HINCRBY` 做原子数量扣减。

### 3.3 道具流水表 `g_item_transactions`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 流水队列 | List | `g:{game_code}:u:{user_id}:item_tx` | 缓存最近 100 条流水，异步批量落库 |

---

## 4. 支付

### 4.1 商品配置表 `g_products`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 商品配置 | Hash | `g:{game_code}:cfg:products` | field=product_id, value=JSON(name, price, item_rewards) |

### 4.2 支付订单表 `g_payment_orders`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 订单状态 | String | `g:{game_code}:u:{user_id}:order:{order_id}` | 缓存 status, amount, product_id，TTL 1d |
| 幂等键 | Set | `g:{game_code}:u:{user_id}:orders:idem` | 存储已用 idempotent_key，TTL 1d |
| 发货锁 | String | `g:{game_code}:u:{user_id}:order:{order_id}:lock` | 分布式锁，SET NX EX，TTL 30s |
| 游戏币余额 | String | `g:{game_code}:u:{user_id}:coins:balance` | 米大师游戏币余额缓存，TTL 5min |
| 支付掉单轮询锁 | String | `g:{game_code}:u:{user_id}:order:{order_id}:poll_lock` | 掉单轮询分布式锁，防止并发查询，TTL 5min |

---

## 5. 广告

### 5.1 广告配置表 `g_ads_config`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 广告配置 | Hash | `g:{game_code}:cfg:ads` | field=ad_slot, value=JSON(ad_type, cooldown_seconds, daily_max, reward) |

### 5.2 广告会话表 `g_ads_sessions`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 广告会话 | String | `g:{game_code}:u:{user_id}:ads:session:{session_id}` | 缓存 ad_slot, expire_time，TTL 2min |

### 5.3 广告日志表 `g_ads_log`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 广告冷却 | String | `g:{game_code}:u:{user_id}:ads:cooldown:{ad_slot}` | TTL = cooldown_seconds |
| 广告日计数 | String | `g:{game_code}:u:{user_id}:ads:count:{ad_slot}:{yyyyMMdd}` | 当日观看次数，TTL 48h |
| 广告奖励锁 | String | `g:{game_code}:u:{user_id}:ads:reward:{session_id}` | 分布式锁，保证幂等，TTL 30s |

---

## 6. 事件、任务、成就

### 6.1 事件定义表 `g_event_definitions`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 事件定义 | Hash | `g:{game_code}:cfg:events` | field=event_type, value=JSON(params_schema) |

### 6.2 事件日志表 `g_events_log`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 事件队列 | List | `g:{game_code}:u:{user_id}:events` | 缓存待处理事件，异步消费 |

### 6.3 任务定义表 `g_task_definitions`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 任务定义 | Hash | `g:{game_code}:cfg:tasks` | field=task_id, value=JSON(task_type, condition, reward) |

### 6.4 用户任务表 `g_user_tasks`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 用户任务进度 | Hash | `g:{game_code}:u:{user_id}:tasks:{cycle_key?}` | field=task_id, value=JSON(progress, target, status) |

### 6.5 成就定义表 `g_achievement_definitions`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 成就定义 | Hash | `g:{game_code}:cfg:achievements` | field=achievement_id, value=JSON(condition, reward) |

### 6.6 用户成就表 `g_user_achievements`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 用户成就进度 | Hash | `g:{game_code}:u:{user_id}:achievements` | field=achievement_id, value=JSON(progress, target, status) |

### 6.7 用户签到表 `g_user_checkin`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 今日签到 | String | `g:{game_code}:u:{user_id}:checkin:{yyyyMMdd}` | 标记今日已签到，TTL 48h |
| 连续签到 | String | `g:{game_code}:u:{user_id}:checkin:streak` | 缓存连续签到天数，TTL 7d |

---

## 7. 排行榜

### 7.1 历史排行榜归档表 `g_rank_history`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 世界排行榜 | Sorted Set | `g:{game_code}:rank:world` | member=user_id, score=best_score |
| 关卡排行榜 | Sorted Set | `g:{game_code}:rank:level:{level_id}` | member=user_id, score=best_score |
| 地区排行榜 | Sorted Set | `g:{game_code}:rank:region:{region_code}` | member=user_id, score=best_score |
| 周排行榜 | Sorted Set | `g:{game_code}:rank:weekly:{week_key}` | member=user_id, score=best_score |
| 每日挑战榜 | Sorted Set | `g:{game_code}:rank:daily:{yyyyMMdd}` | member=user_id, score=best_score |
| 好友排行榜 | Sorted Set | `g:{game_code}:u:{user_id}:rank:friends:{type}` | 与全局 ZSet 取交集 |

---

## 8. 分享与邀请

### 8.1 分享配置表 `g_share_configs`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 分享配置 | Hash | `g:{game_code}:cfg:share` | field=share_type, value=JSON(title, image_url, path, reward) |

### 8.2 分享记录表 `g_share_records`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 分享日计数 | String | `g:{game_code}:u:{user_id}:share:count:{yyyyMMdd}` | 当日分享次数，用于奖励上限，TTL 48h |
| 已奖励分享 | Set | `g:{game_code}:u:{user_id}:share:rewarded` | 记录已发放奖励的 share_type，TTL 48h |

### 8.3 邀请关系表 `g_user_invites`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 邀请关系 | Set | `g:{game_code}:u:{inviter_id}:invites` | 存储被邀请人 user_id 集合 |

---

## 9. 每日挑战

### 9.1 每日关卡表 `g_daily_levels`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 每日关卡 | String | `g:{game_code}:daily:level:{yyyyMMdd}` | 缓存 level_data JSON，TTL 48h |

### 9.2 用户每日挑战记录表 `g_user_daily_challenge`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 个人记录 | Hash | `g:{game_code}:u:{user_id}:daily:{yyyyMMdd}` | best_score, challenge_count, reward_claimed，TTL 48h |

---

## 10. 运营与系统

### 10.1 公告表 `g_announcements`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 公告列表 | String | `g:{game_code}:cfg:announcements` | 缓存当前有效公告 JSON 数组，TTL 1h |

### 10.2 版本配置表 `g_version_configs`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 版本配置 | Hash | `g:{game_code}:cfg:version` | field=platform, value=JSON(min_version, latest_version, hot_update_url) |

### 10.3 AB 实验表 `g_ab_experiments`

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 实验配置 | Hash | `g:{game_code}:cfg:ab:{experiment_code}` | 缓存 groups 配置 |
| 用户分组 | String | `g:{game_code}:u:{user_id}:ab:{experiment_code}` | 缓存用户所属 group_name，TTL 30d |

---

## 11. 安全与限流

| 用途 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 请求 nonce 防重放 | Set | `g:{game_code}:nonce:{nonce}` | TTL 5min |
| 接口限流计数 | String | `g:{game_code}:u:{user_id}:ratelimit:{api}` | 滑动窗口计数，TTL 窗口时长 |
| IP 黑名单 | Set | `g:blacklist:ip` | 全局 IP 黑名单 |
| 用户封禁 | String | `g:{game_code}:ban:u:{user_id}` | 标记封禁状态，TTL 按封禁时长 |

---

## 12. 实名认证与防沉迷

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 实名状态 | Hash | `g:{game_code}:u:{user_id}:realname` | realname_status, is_minor, age_group，TTL 1h |
| 防沉迷状态 | Hash | `g:{game_code}:u:{user_id}:anti_addiction` | is_allowed_time, play_time_remaining, last_check_time，TTL 10min |
| 今日游戏时长 | String | `g:{game_code}:u:{user_id}:play_time:{yyyyMMdd}` | 未成年人今日已玩时长（秒），TTL 25h |

---

## 13. 内容安全审核

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 审核结果缓存 | Hash | `g:{game_code}:content:audit:{content_hash}` | 缓存相同内容哈希的审核结果，避免重复审核，TTL 7d |
| 异步审核trace | String | `g:{game_code}:content:audit:trace:{trace_id}` | 异步审核中的trace_id标记，TTL 1h |
| access_token缓存 | String | `g:global:wx_access_token` | 微信 access_token 缓存（审核API需要），TTL 7000s |

---

## 14. 订阅消息

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 订阅次数计数 | Hash | `g:{game_code}:u:{user_id}:subscribe` | field=template_id, value=remaining_count，TTL 30d |
| 消息发送锁 | String | `g:{game_code}:u:{user_id}:subscribe:send_lock:{template_id}` | 防止并发发送，TTL 10s |

---

## 15. 客服消息

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 会话窗口状态 | String | `g:{game_code}:u:{user_id}:customer:session` | 标记48小时窗口是否有效，TTL 48h |

---

## 16. 资源版本管理

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 资源版本缓存 | Hash | `g:{game_code}:cfg:resource:{resource_type}` | field=resource_name, value=JSON(version, download_url, md5, size_bytes)，TTL 1h |
| 下载中标记 | String | `g:{game_code}:u:{user_id}:resource:downloading:{resource_name}` | 标记用户正在下载，防止重复下载，TTL 5min |

---

## 17. 灰度发布

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 灰度规则缓存 | Hash | `g:{game_code}:cfg:gray_rules` | 缓存所有生效中的灰度规则，TTL 5min |
| 用户灰度分组 | Hash | `g:{game_code}:u:{user_id}:gray` | field=rule_id, value=hit/miss，TTL 30min |

---

## 18. 直播任务

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 直播任务列表 | String | `g:{game_code}:cfg:live_tasks` | 缓存有效直播任务列表JSON，TTL 5min |
| 用户任务进度 | Hash | `g:{game_code}:u:{user_id}:live_tasks` | field=task_id, value=JSON(progress, status)，TTL 1h |

---

## 19. 隐私授权

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 隐私授权状态 | String | `g:{game_code}:u:{user_id}:privacy` | granted/revoked，TTL 1h |

---

## 20. 开放数据域同步

| 字段 | Redis 数据结构 | Key 示例 | 说明 |
|------|----------------|----------|------|
| 同步状态队列 | List | `g:{game_code}:u:{user_id}:cloud_storage:pending` | 待同步的托管数据key列表，异步消费 |
| 同步结果缓存 | Hash | `g:{game_code}:u:{user_id}:cloud_storage:synced` | field=key_name, value=sync_status，TTL 24h |

---

## 21. 缓存策略总结

| 数据类型 | Redis 结构 | 更新策略 | TTL |
|----------|------------|----------|-----|
| 用户资料 | Hash | 更新时删除/覆盖 | 7d |
| 用户背包 | Hash | 原子增减 HINCRBY | 7d |
| 关卡配置 | Hash | 后台修改时删除 | 30d |
| 用户关卡进度 | Hash | 通关后更新 | 7d |
| 广告配置 | Hash | 后台修改时删除 | 30d |
| 广告冷却/计数 | String | 每次观看时更新 | cooldown/48h |
| 排行榜 | ZSet | 成绩刷新时更新 | 实时/归档后删除 |
| 商品配置 | Hash | 后台修改时删除 | 30d |
| 订单状态 | String | 状态变更时更新 | 1d |
| 行为事件 | List | 入队后异步消费 | 1h |
| 系统配置 | Hash/String | 后台修改时删除 | 1h-30d |
| 实名状态 | Hash | 登录时写入 | 1h |
| 防沉迷状态 | Hash | 每10min刷新 | 10min |
| 内容审核结果 | Hash | 审核完成后写入 | 7d |
| 订阅次数 | Hash | 订阅/发送时更新 | 30d |
| 资源版本 | Hash | 后台修改时删除 | 1h |
| 灰度分组 | Hash | 首次查询时写入 | 30min |
| 隐私授权 | String | 授权/撤销时更新 | 1h |
| 开放数据域同步 | List/Hash | 同步时更新 | 24h |

---

## 22. Key 命名规则总结

```
g:{game_code}:u:{user_id}:{entity}:{id?}
g:{game_code}:cfg:{name}:{id?}
g:{game_code}:rank:{type}:{id?}
g:{game_code}:daily:{yyyyMMdd}
g:{game_code}:u:{user_id}:ab:{experiment_code}
g:blacklist:{type}:{value}
g:{game_code}:u:{user_id}:realname
g:{game_code}:u:{user_id}:anti_addiction
g:{game_code}:u:{user_id}:play_time:{yyyyMMdd}
g:{game_code}:content:audit:{content_hash}
g:{game_code}:u:{user_id}:subscribe
g:{game_code}:u:{user_id}:customer:session
g:{game_code}:cfg:resource:{resource_type}
g:{game_code}:cfg:gray_rules
g:{game_code}:u:{user_id}:gray
g:{game_code}:cfg:live_tasks
g:{game_code}:u:{user_id}:privacy
g:{game_code}:u:{user_id}:cloud_storage:pending
g:global:wx_access_token
```

**设计原则**：
1. 用户相关数据按 user_id 分桶，避免全局 Key 过大。
2. 配置类数据按 game_code 隔离，使用 Hash 聚合。
3. 高频计数使用 String 或 Hash field 原子操作。
4. 排行榜使用 ZSet，支持范围查询与排名计算。
5. 分布式锁、幂等、防重放使用 String/Set 并设置短 TTL。
