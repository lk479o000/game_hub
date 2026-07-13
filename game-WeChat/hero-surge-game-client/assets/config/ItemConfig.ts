import { ItemType, ItemRarity, RARITY_CONFIG, rollRarity } from './GameConfig'

export interface ItemDefinition {
  type: ItemType
  label: string
  description: string
  icon: string
  value: number
  category: 'bullet' | 'upgrade' | 'defense' | 'recovery' | 'element' | 'summon' | 'economy' | 'debuff'
}

export interface RarityItem extends ItemDefinition {
  rarity: ItemRarity
  rarityMult: number
}

export function createItemWithRarity(type: ItemType, rarity?: ItemRarity): RarityItem {
  const base = ItemConfig.ITEMS[type]
  if (!base) return null as any
  const r = rarity ?? rollRarity()
  const cfg = RARITY_CONFIG[r]
  return { ...base, rarity: r, rarityMult: cfg.mult }
}

export class ItemConfig {
  static readonly ITEMS: Record<ItemType, ItemDefinition> = {
    bullet_add:      { type: 'bullet_add',      label: '弹道+1',      description: '增加 1 条弹道',          icon: 'item_bullet_add',      value: 1,  category: 'bullet' },
    hero_upgrade:    { type: 'hero_upgrade',    label: '角色升级',    description: '攻击力提升',              icon: 'item_hero_upgrade',    value: 0,  category: 'upgrade' },
    pierce_add:      { type: 'pierce_add',      label: '穿透+1',      description: '子弹穿透 1 个敌人',       icon: 'item_pierce_add',      value: 1,  category: 'bullet' },
    shield_add:      { type: 'shield_add',      label: '护盾+1',      description: '获得 1 层护盾',            icon: 'item_shield_add',      value: 1,  category: 'defense' },
    heal:            { type: 'heal',            label: '恢复 HP',     description: '恢复 25% 生命值',          icon: 'item_heal',            value: 25, category: 'recovery' },
    fire_rate_up:    { type: 'fire_rate_up',    label: '射速提升',    description: '射击间隔 -20%',            icon: 'item_fire_rate',       value: 20, category: 'bullet' },
    range_expand:    { type: 'range_expand',    label: '范围扩大',    description: '子弹范围 +30%',            icon: 'item_range_expand',    value: 30, category: 'bullet' },
    split_shot:      { type: 'split_shot',      label: '分裂弹',      description: '子弹命中后分裂为 3 颗',    icon: 'item_split_shot',      value: 3,  category: 'bullet' },
    explode_shot:    { type: 'explode_shot',    label: '爆炸弹',      description: '子弹造成范围爆炸伤害',     icon: 'item_explode_shot',    value: 1,  category: 'bullet' },
    chain_lightning: { type: 'chain_lightning', label: '链式闪电',    description: '子弹连锁弹射 3 个目标',    icon: 'item_chain_lightning', value: 3,  category: 'bullet' },
    crit_rate_up:    { type: 'crit_rate_up',    label: '暴击率提升',  description: '暴击率 +10%',              icon: 'item_crit_rate',       value: 10, category: 'bullet' },
    gold_boost:      { type: 'gold_boost',      label: '金币加成',    description: '金币掉落 +50%',            icon: 'item_gold_boost',      value: 50, category: 'economy' },
    diamond_rate_up: { type: 'diamond_rate_up', label: '钻石掉率',    description: '钻石掉率 +2%',            icon: 'item_diamond_rate',    value: 2,  category: 'economy' },
    corrosion:       { type: 'corrosion',       label: '腐蚀',        description: '子弹腐蚀敌人，攻击力 -30% 5 秒',  icon: 'item_corrosion',       value: 30, category: 'bullet' },
    slow_debuff:     { type: 'slow_debuff',     label: '减速',        description: '子弹减速敌人，移速 -30% 3 秒',    icon: 'item_slow_debuff',     value: 30, category: 'bullet' },
    fire_shot:       { type: 'fire_shot',       label: '火焰弹',      description: '子弹附加灼烧 DOT 3 秒',    icon: 'item_fire_shot',       value: 1,  category: 'element' },
    ice_shot:        { type: 'ice_shot',        label: '冰霜弹',      description: '子弹附加减速 30% 2 秒',    icon: 'item_ice_shot',        value: 1,  category: 'element' },
    shadow_shot:     { type: 'shadow_shot',     label: '暗影弹',      description: '子弹附加穿透 +1',          icon: 'item_shadow_shot',     value: 1,  category: 'element' },
    thunder_shot:    { type: 'thunder_shot',    label: '雷电弹',      description: '子弹连锁弹射 1 个目标',    icon: 'item_thunder_shot',    value: 1,  category: 'element' },
    water_shot:      { type: 'water_shot',      label: '水波弹',      description: '减速 20% + 易伤 10% 3 秒', icon: 'item_water_shot',      value: 1,  category: 'element' },
    light_shot:      { type: 'light_shot',      label: '光弹',        description: '对暗影 +50%，驱散 debuff',  icon: 'item_light_shot',      value: 1,  category: 'element' },
    summon_drone:    { type: 'summon_drone',    label: '召唤无人机',  description: '召唤 1 个自动攻击无人机',   icon: 'item_summon_drone',    value: 1,  category: 'summon' },
    summon_turret:   { type: 'summon_turret',   label: '召唤榴弹塔',  description: '召唤 1 座固定榴弹炮塔',    icon: 'item_summon_turret',   value: 1,  category: 'summon' },
    summon_shieldbot:{ type: 'summon_shieldbot',label: '护盾机器人',  description: '召唤 1 个拦截子弹机器人',  icon: 'item_summon_shieldbot',value: 1,  category: 'summon' },
    summon_swordsman:{ type: 'summon_swordsman',label: '剑士助手',    description: '召唤限时剑士助战 15 秒',   icon: 'item_summon_swordsman',value: 15, category: 'summon' },
    summon_archer:   { type: 'summon_archer',   label: '弓手助手',    description: '召唤限时弓手助战 20 秒',   icon: 'item_summon_archer',   value: 20, category: 'summon' },
    summon_mage:     { type: 'summon_mage',     label: '法师助手',    description: '召唤限时法师助战 15 秒',   icon: 'item_summon_mage',     value: 15, category: 'summon' },
    skill_shield:    { type: 'skill_shield',    label: '技能：护盾',  description: '按 2 键：3 秒无敌（CD 15 秒）',    icon: 'item_shield_add',    value: 0,  category: 'upgrade' },
    skill_time_slow: { type: 'skill_time_slow', label: '技能：时缓',  description: '按 3 键：敌人减速 5 秒（CD 20 秒）', icon: 'item_slow_debuff',   value: 0,  category: 'upgrade' },
    skill_ultimate:  { type: 'skill_ultimate',  label: '技能：大招',  description: '按 1 键：全场 50% 伤害（CD 30 秒）', icon: 'item_explode_shot',  value: 0,  category: 'upgrade' },
    life_steal:      { type: 'life_steal',      label: '生命偷取',    description: '伤害的 10% 转化为生命',         icon: 'item_heal',           value: 10, category: 'upgrade' },
    thorns:          { type: 'thorns',          label: '荆棘甲',      description: '反弹 20% 受到的伤害给敌人',     icon: 'item_shield_add',     value: 20, category: 'defense' },
    homing:          { type: 'homing',          label: '追踪弹',      description: '子弹自动追踪附近敌人',         icon: 'item_explode_shot',   value: 1,  category: 'bullet' },
    regen:           { type: 'regen',           label: '生命再生',    description: '每 5 秒恢复 1 HP',              icon: 'item_heal',           value: 1,  category: 'recovery' },
    magnet_up:       { type: 'magnet_up',       label: '磁铁增强',    description: '拾取范围 +50%',                icon: 'item_gold_boost',     value: 50, category: 'upgrade' },
    xp_boost:        { type: 'xp_boost',        label: '经验加成',    description: '经验获取 +50%',                icon: 'item_hero_upgrade',   value: 50, category: 'upgrade' },
    weapon_rapid_gun: { type: 'weapon_rapid_gun', label: '速射枪',     description: '高射速低伤害',                 icon: 'item_rapid_gun',      value: 0,  category: 'upgrade' },
    weapon_cannon:    { type: 'weapon_cannon',    label: '火炮',       description: '低射速范围爆炸',               icon: 'item_cannon',         value: 0,  category: 'upgrade' },
    weapon_shotgun:   { type: 'weapon_shotgun',   label: '散弹枪',     description: '散射多弹道',                   icon: 'item_shotgun',        value: 0,  category: 'upgrade' },
    weapon_lance:     { type: 'weapon_lance',     label: '穿刺矛',     description: '穿透所有敌人',                 icon: 'item_lance',          value: 0,  category: 'upgrade' },
    weapon_wand:      { type: 'weapon_wand',      label: '元素法杖',   description: '元素随动追踪弹',               icon: 'item_wand',           value: 0,  category: 'upgrade' },
  }
}
