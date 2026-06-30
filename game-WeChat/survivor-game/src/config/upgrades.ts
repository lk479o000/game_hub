// ============================================
// 永久升级配置 - M5 Meta-progression
// ============================================

export type UpgradeCategory = 'offense' | 'defense' | 'utility' | 'economy';

export interface UpgradeConfig {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: UpgradeCategory;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number; // cost = baseCost * multiplier^level
  effect: {
    stat: string;
    valuePerLevel: number;
    isPercentage: boolean;
  };
}

export const UPGRADES: UpgradeConfig[] = [
  // ===== Offense =====
  {
    id: 'up_atk', name: '攻击强化', description: '攻击力 +3',
    icon: '⚔️', category: 'offense', maxLevel: 20,
    baseCost: 80, costMultiplier: 1.35,
    effect: { stat: 'attackDamage', valuePerLevel: 3, isPercentage: false },
  },
  {
    id: 'up_spd', name: '疾风射击', description: '攻击速度 +8%',
    icon: '⚡', category: 'offense', maxLevel: 15,
    baseCost: 100, costMultiplier: 1.4,
    effect: { stat: 'attackSpeed', valuePerLevel: 0.08, isPercentage: true },
  },
  {
    id: 'up_crit', name: '致命精准', description: '暴击率 +1.5%',
    icon: '💥', category: 'offense', maxLevel: 15,
    baseCost: 120, costMultiplier: 1.45,
    effect: { stat: 'critRate', valuePerLevel: 0.015, isPercentage: false },
  },
  {
    id: 'up_crit_dmg', name: '暴伤增幅', description: '暴击伤害 +10%',
    icon: '🗡️', category: 'offense', maxLevel: 10,
    baseCost: 200, costMultiplier: 1.5,
    effect: { stat: 'critDamage', valuePerLevel: 0.10, isPercentage: true },
  },
  {
    id: 'up_bullet_cnt', name: '弹幕扩散', description: '子弹数 +1',
    icon: '🔵', category: 'offense', maxLevel: 3,
    baseCost: 500, costMultiplier: 2.0,
    effect: { stat: 'bulletCount', valuePerLevel: 1, isPercentage: false },
  },
  {
    id: 'up_bullet_spd', name: '弹速强化', description: '弹速 +15%',
    icon: '💨', category: 'offense', maxLevel: 10,
    baseCost: 100, costMultiplier: 1.35,
    effect: { stat: 'bulletSpeed', valuePerLevel: 0.15, isPercentage: true },
  },

  // ===== Defense =====
  {
    id: 'up_hp', name: '生命强化', description: '最大生命 +25',
    icon: '❤️', category: 'defense', maxLevel: 20,
    baseCost: 60, costMultiplier: 1.3,
    effect: { stat: 'maxHp', valuePerLevel: 25, isPercentage: false },
  },
  {
    id: 'up_armor', name: '铁壁防御', description: '护甲 +2',
    icon: '🛡️', category: 'defense', maxLevel: 15,
    baseCost: 80, costMultiplier: 1.35,
    effect: { stat: 'armor', valuePerLevel: 2, isPercentage: false },
  },
  {
    id: 'up_regen', name: '生命回复', description: '每秒回复 +0.5 HP',
    icon: '💚', category: 'defense', maxLevel: 10,
    baseCost: 150, costMultiplier: 1.45,
    effect: { stat: 'hpRegen', valuePerLevel: 0.5, isPercentage: false },
  },

  // ===== Utility =====
  {
    id: 'up_move', name: '疾风步', description: '移速 +8%',
    icon: '👟', category: 'utility', maxLevel: 10,
    baseCost: 80, costMultiplier: 1.35,
    effect: { stat: 'moveSpeed', valuePerLevel: 0.08, isPercentage: true },
  },
  {
    id: 'up_pickup', name: '磁力吸附', description: '拾取范围 +20%',
    icon: '🧲', category: 'utility', maxLevel: 8,
    baseCost: 100, costMultiplier: 1.4,
    effect: { stat: 'pickupRange', valuePerLevel: 0.20, isPercentage: true },
  },

  // ===== Economy =====
  {
    id: 'up_gold_find', name: '财富嗅觉', description: '金币获取 +15%',
    icon: '💰', category: 'economy', maxLevel: 10,
    baseCost: 150, costMultiplier: 1.5,
    effect: { stat: 'goldFind', valuePerLevel: 0.15, isPercentage: true },
  },
  {
    id: 'up_exp_boost', name: '经验增幅', description: '经验获取 +12%',
    icon: '📖', category: 'economy', maxLevel: 10,
    baseCost: 120, costMultiplier: 1.45,
    effect: { stat: 'expBoost', valuePerLevel: 0.12, isPercentage: true },
  },
];

export const getUpgradeConfig = (id: string): UpgradeConfig | undefined => {
  return UPGRADES.find(u => u.id === id);
};

export const getUpgradeCost = (config: UpgradeConfig, currentLevel: number): number => {
  return Math.floor(config.baseCost * Math.pow(config.costMultiplier, currentLevel));
};

export const getUpgradesByCategory = (category: UpgradeCategory): UpgradeConfig[] => {
  return UPGRADES.filter(u => u.category === category);
};
