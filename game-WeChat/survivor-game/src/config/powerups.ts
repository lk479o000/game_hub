// ============================================
// 道具配置
// ============================================

import { PowerUpConfig } from '../types/game';

export const POWERUP_POOL: PowerUpConfig[] = [
  // 属性增益 - N级
  { id: 'pu_atk_up', name: '攻击强化', description: '攻击力 +20%', type: 'stat_buff', rarity: 'N', icon: '⚔️', statEffect: { stat: 'attackDamage', value: 0.2, isPercentage: true } },
  { id: 'pu_spd_up', name: '攻速提升', description: '攻速 +25%', type: 'stat_buff', rarity: 'N', icon: '⚡', statEffect: { stat: 'attackSpeed', value: 0.25, isPercentage: true } },
  { id: 'pu_crit_up', name: '暴击增幅', description: '暴击率 +15%', type: 'stat_buff', rarity: 'N', icon: '💥', statEffect: { stat: 'critRate', value: 0.15, isPercentage: true } },
  { id: 'pu_hp_up', name: '生命强化', description: '最大生命 +30%', type: 'stat_buff', rarity: 'N', icon: '❤️', statEffect: { stat: 'maxHp', value: 0.3, isPercentage: true } },
  { id: 'pu_move_up', name: '疾风步', description: '移速 +20%', type: 'stat_buff', rarity: 'N', icon: '👟', statEffect: { stat: 'moveSpeed', value: 0.2, isPercentage: true } },
  { id: 'pu_armor_up', name: '铁壁', description: '护甲 +3', type: 'stat_buff', rarity: 'N', icon: '🛡️', statEffect: { stat: 'armor', value: 3, isPercentage: false } },
  { id: 'pu_heal', name: '治疗包', description: '恢复 30% 生命', type: 'instant', rarity: 'N', icon: '💚', instantEffect: { type: 'heal', value: 0.3 } },

  // R级
  { id: 'pu_bullet_add', name: '弹幕扩展', description: '子弹数 +1', type: 'stat_buff', rarity: 'R', icon: '🔵', statEffect: { stat: 'bulletCount', value: 1, isPercentage: false } },
  { id: 'pu_shield', name: '能量护盾', description: '获得 5 点护盾', type: 'instant', rarity: 'R', icon: '🛡️', instantEffect: { type: 'shield', value: 5 } },
  { id: 'pu_bullet_speed', name: '弹速提升', description: '弹速 +30%', type: 'stat_buff', rarity: 'R', icon: '💨', statEffect: { stat: 'bulletSpeed', value: 0.3, isPercentage: true } },
  { id: 'pu_crit_dmg', name: '致命打击', description: '暴击伤害 +50%', type: 'stat_buff', rarity: 'R', icon: '🗡️', statEffect: { stat: 'critDamage', value: 0.5, isPercentage: true } },

  // E级
  { id: 'pu_meteor', name: '流星雨', description: '对全屏敌人造成伤害', type: 'instant', rarity: 'E', icon: '☄️', instantEffect: { type: 'damage_all', value: 3 } },
  { id: 'pu_full_heal', name: '圣光术', description: '完全恢复生命', type: 'instant', rarity: 'E', icon: '✨', instantEffect: { type: 'heal', value: 1 } },
  { id: 'pu_fortify', name: '钢铁之躯', description: '最大生命 +50%, 护甲 +5', type: 'stat_buff', rarity: 'E', icon: '🏰', statEffect: { stat: 'maxHp', value: 0.5, isPercentage: true } },
];

export const getPowerUpById = (id: string): PowerUpConfig | undefined =>
  POWERUP_POOL.find(p => p.id === id);

export const getPowerUpsByRarity = (rarity: PowerUpConfig['rarity']): PowerUpConfig[] =>
  POWERUP_POOL.filter(p => p.rarity === rarity);

export const getRandomPowerUps = (count: number = 3): PowerUpConfig[] => {
  const pool = [...POWERUP_POOL];
  const selected: PowerUpConfig[] = [];
  const used = new Set<string>();

  while (selected.length < count && used.size < pool.length) {
    const available = pool.filter(p => !used.has(p.id));
    if (available.length === 0) break;

    const totalWeight = available.reduce((sum, p) => {
      const w = p.rarity === 'E' ? 2 : p.rarity === 'R' ? 4 : 6;
      return sum + w;
    }, 0);
    let roll = Math.random() * totalWeight;

    for (const item of available) {
      const w = item.rarity === 'E' ? 2 : item.rarity === 'R' ? 4 : 6;
      roll -= w;
      if (roll <= 0) {
        selected.push(item);
        used.add(item.id);
        break;
      }
    }
  }

  return selected;
};
