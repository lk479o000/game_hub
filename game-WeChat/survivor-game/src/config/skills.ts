// ============================================
// 升级技能配置 - M3增强版
// ============================================

import { SkillConfig } from '../types/game';

export const SKILL_POOL: SkillConfig[] = [
  // ===== 属性增益 (可叠加) =====
  {
    id: 'sk_atk_up', name: '攻击强化', description: '攻击力 +12%', icon: '⚔️',
    type: 'stat_pct', stat: 'attackDamage', value: 0.12, weight: 10, maxLevel: 5,
    levelDescs: [
      { level: 1, description: '攻击力 +12%', value: 0.12 },
      { level: 2, description: '攻击力 +24%', value: 0.24 },
      { level: 3, description: '攻击力 +36%', value: 0.36 },
      { level: 4, description: '攻击力 +48%', value: 0.48 },
      { level: 5, description: '攻击力 +60%', value: 0.60 },
    ],
    tags: ['offense'],
  },
  {
    id: 'sk_spd_up', name: '攻速提升', description: '攻速 +18%', icon: '⚡',
    type: 'stat_pct', stat: 'attackSpeed', value: 0.18, weight: 10, maxLevel: 5,
    levelDescs: [
      { level: 1, description: '攻速 +18%', value: 0.18 },
      { level: 2, description: '攻速 +36%', value: 0.36 },
      { level: 3, description: '攻速 +54%', value: 0.54 },
      { level: 4, description: '攻速 +72%', value: 0.72 },
      { level: 5, description: '攻速 +90%', value: 0.90 },
    ],
    tags: ['offense'],
  },
  {
    id: 'sk_crit_up', name: '暴击增幅', description: '暴击率 +6%', icon: '💥',
    type: 'stat_add', stat: 'critRate', value: 0.06, weight: 8, maxLevel: 5,
    levelDescs: [
      { level: 1, description: '暴击率 +6%', value: 0.06 },
      { level: 2, description: '暴击率 +12%', value: 0.12 },
      { level: 3, description: '暴击率 +18%', value: 0.18 },
      { level: 4, description: '暴击率 +24%', value: 0.24 },
      { level: 5, description: '暴击率 +30%', value: 0.30 },
    ],
    tags: ['offense', 'crit'],
  },
  {
    id: 'sk_crit_dmg', name: '致命打击', description: '暴击伤害 +30%', icon: '🗡️',
    type: 'stat_pct', stat: 'critDamage', value: 0.30, weight: 6, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '暴击伤害 +30%', value: 0.30 },
      { level: 2, description: '暴击伤害 +60%', value: 0.60 },
      { level: 3, description: '暴击伤害 +100%', value: 1.00 },
    ],
    tags: ['offense', 'crit'],
  },
  {
    id: 'sk_hp_up', name: '生命强化', description: '最大生命 +20%', icon: '❤️',
    type: 'stat_pct', stat: 'maxHp', value: 0.20, weight: 6, maxLevel: 5,
    levelDescs: [
      { level: 1, description: '最大生命 +20%', value: 0.20 },
      { level: 2, description: '最大生命 +40%', value: 0.40 },
      { level: 3, description: '最大生命 +60%', value: 0.60 },
      { level: 4, description: '最大生命 +80%', value: 0.80 },
      { level: 5, description: '最大生命 +100%', value: 1.00 },
    ],
    tags: ['defense'],
  },
  {
    id: 'sk_armor_up', name: '铁壁', description: '护甲 +4', icon: '🛡️',
    type: 'stat_add', stat: 'armor', value: 4, weight: 5, maxLevel: 5,
    levelDescs: [
      { level: 1, description: '护甲 +4', value: 4 },
      { level: 2, description: '护甲 +8', value: 8 },
      { level: 3, description: '护甲 +12', value: 12 },
      { level: 4, description: '护甲 +16', value: 16 },
      { level: 5, description: '护甲 +20', value: 20 },
    ],
    tags: ['defense'],
  },
  {
    id: 'sk_move_up', name: '疾风步', description: '移速 +12%', icon: '👟',
    type: 'stat_pct', stat: 'moveSpeed', value: 0.12, weight: 7, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '移速 +12%', value: 0.12 },
      { level: 2, description: '移速 +24%', value: 0.24 },
      { level: 3, description: '移速 +36%', value: 0.36 },
    ],
    tags: ['utility'],
  },

  // ===== 弹幕效果 (可叠加) =====
  {
    id: 'sk_bullet_add', name: '弹幕扩展', description: '子弹数 +1', icon: '🔵',
    type: 'stat_add', stat: 'bulletCount', value: 1, weight: 8, maxLevel: 4,
    levelDescs: [
      { level: 1, description: '子弹数 +1', value: 1 },
      { level: 2, description: '子弹数 +2', value: 2 },
      { level: 3, description: '子弹数 +3', value: 3 },
      { level: 4, description: '子弹数 +4', value: 4 },
    ],
    tags: ['bullet'],
  },
  {
    id: 'sk_pierce', name: '穿透弹', description: '子弹穿透 +1', icon: '🗡️',
    type: 'skill', value: 1, weight: 7, maxLevel: 4,
    levelDescs: [
      { level: 1, description: '穿透 +1 个敌人', value: 1 },
      { level: 2, description: '穿透 +2 个敌人', value: 2 },
      { level: 3, description: '穿透 +3 个敌人', value: 3 },
      { level: 4, description: '穿透 +4 个敌人', value: 4 },
    ],
    tags: ['bullet'],
  },
  {
    id: 'sk_bounce', name: '反弹弹', description: '子弹反弹 +1', icon: '🔄',
    type: 'skill', value: 1, weight: 5, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '反弹 1 次', value: 1 },
      { level: 2, description: '反弹 2 次', value: 2 },
      { level: 3, description: '反弹 3 次', value: 3 },
    ],
    tags: ['bullet'],
  },
  {
    id: 'sk_bullet_speed', name: '弹速提升', description: '弹速 +25%', icon: '💨',
    type: 'stat_pct', stat: 'bulletSpeed', value: 0.25, weight: 6, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '弹速 +25%', value: 0.25 },
      { level: 2, description: '弹速 +50%', value: 0.50 },
      { level: 3, description: '弹速 +75%', value: 0.75 },
    ],
    tags: ['bullet'],
  },

  // ===== 特殊技能 (可叠加增强) =====
  {
    id: 'sk_frozen', name: '冰冻弹', description: '命中冻结敌人', icon: '❄️',
    type: 'skill', value: 1.0, weight: 5, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '冻结 1.0 秒, 25% 概率', value: 1.0 },
      { level: 2, description: '冻结 1.5 秒, 35% 概率', value: 1.5 },
      { level: 3, description: '冻结 2.0 秒, 50% 概率', value: 2.0 },
    ],
    tags: ['elemental', 'cc'],
  },
  {
    id: 'sk_poison', name: '毒液弹', description: '命中附带持续伤害', icon: '☠️',
    type: 'skill', value: 3, weight: 5, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '每秒 3 伤害, 持续 3 秒', value: 3 },
      { level: 2, description: '每秒 5 伤害, 持续 4 秒', value: 5 },
      { level: 3, description: '每秒 8 伤害, 持续 5 秒', value: 8 },
    ],
    tags: ['elemental', 'dot'],
  },
  {
    id: 'sk_chain', name: '连锁闪电', description: '攻击触发链式闪电', icon: '⚡',
    type: 'skill', value: 0.15, weight: 4, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '15% 概率, 链接 2 个目标', value: 0.15 },
      { level: 2, description: '25% 概率, 链接 3 个目标', value: 0.25 },
      { level: 3, description: '40% 概率, 链接 4 个目标', value: 0.40 },
    ],
    tags: ['elemental', 'aoe'],
  },
  {
    id: 'sk_burn', name: '烈焰弹', description: '命中点燃敌人', icon: '🔥',
    type: 'skill', value: 5, weight: 4, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '每秒 5 伤害, 持续 2 秒', value: 5 },
      { level: 2, description: '每秒 8 伤害, 持续 3 秒', value: 8 },
      { level: 3, description: '每秒 12 伤害, 持续 3 秒', value: 12 },
    ],
    tags: ['elemental', 'dot'],
  },

  // ===== 被动技能 =====
  {
    id: 'sk_shield', name: '能量护盾', description: '获得护盾值', icon: '🛡️',
    type: 'passive', value: 3, weight: 6, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '获得 3 点护盾', value: 3 },
      { level: 2, description: '获得 6 点护盾', value: 6 },
      { level: 3, description: '获得 10 点护盾', value: 10 },
    ],
    tags: ['defense'],
  },
  {
    id: 'sk_heal', name: '治愈光环', description: '恢复生命值', icon: '💚',
    type: 'passive', value: 0.15, weight: 5, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '恢复 15% 生命', value: 0.15 },
      { level: 2, description: '恢复 25% 生命', value: 0.25 },
      { level: 3, description: '恢复 40% 生命', value: 0.40 },
    ],
    tags: ['defense'],
  },
  {
    id: 'sk_regen', name: '生命回复', description: '每秒恢复生命', icon: '💖',
    type: 'passive', value: 1, weight: 4, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '每秒恢复 1 点生命', value: 1 },
      { level: 2, description: '每秒恢复 2 点生命', value: 2 },
      { level: 3, description: '每秒恢复 4 点生命', value: 4 },
    ],
    tags: ['defense'],
  },
  {
    id: 'sk_magnet', name: '经验磁铁', description: '拾取范围增大', icon: '🧲',
    type: 'passive', value: 0.3, weight: 5, maxLevel: 3,
    levelDescs: [
      { level: 1, description: '拾取范围 +30%', value: 0.3 },
      { level: 2, description: '拾取范围 +60%', value: 0.6 },
      { level: 3, description: '拾取范围 +100%', value: 1.0 },
    ],
    tags: ['utility'],
  },
];

// 获取随机技能（优先显示已有技能的升级）
export const getRandomSkills = (count: number = 3, activeSkills: { skillId: string; level: number }[] = []): SkillConfig[] => {
  const activeMap = new Map(activeSkills.map(s => [s.skillId, s.level]));
  const available = SKILL_POOL.filter(s => {
    const currentLevel = activeMap.get(s.id) || 0;
    return currentLevel < s.maxLevel;
  });

  if (available.length === 0) {
    // All skills maxed, return random from full pool
    return getRandomFromPool(SKILL_POOL, count);
  }

  // Weight boost for already-owned skills
  const weighted = available.map(s => {
    const currentLevel = activeMap.get(s.id) || 0;
    const boost = currentLevel > 0 ? 1.5 : 1.0;
    return { skill: s, weight: s.weight * boost };
  });

  const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
  const selected: SkillConfig[] = [];
  const used = new Set<string>();

  while (selected.length < count && used.size < weighted.length) {
    let r = Math.random() * totalWeight;
    for (const { skill, weight } of weighted) {
      if (used.has(skill.id)) continue;
      r -= weight;
      if (r <= 0) {
        selected.push(skill);
        used.add(skill.id);
        break;
      }
    }
  }

  return selected;
};

const getRandomFromPool = (pool: SkillConfig[], count: number): SkillConfig[] => {
  const totalWeight = pool.reduce((sum, s) => sum + s.weight, 0);
  const selected: SkillConfig[] = [];
  const used = new Set<string>();

  while (selected.length < count && used.size < pool.length) {
    let r = Math.random() * totalWeight;
    for (const skill of pool) {
      if (used.has(skill.id)) continue;
      r -= skill.weight;
      if (r <= 0) {
        selected.push(skill);
        used.add(skill.id);
        break;
      }
    }
  }
  return selected;
};

// 获取技能描述（根据等级）
export const getSkillConfig = (id: string): SkillConfig | undefined =>
  SKILL_POOL.find((s) => s.id === id);

export const getSkillDescription = (skill: SkillConfig, level: number): string => {
  if (skill.levelDescs && level <= skill.levelDescs.length) {
    return skill.levelDescs[level - 1]?.description || skill.description;
  }
  return skill.description;
};
