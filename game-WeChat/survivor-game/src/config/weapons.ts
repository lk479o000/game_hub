// ============================================
// 武器配置 - M4武器多样性
// ============================================

export type WeaponPattern = 'single' | 'spread' | 'burst' | 'beam' | 'homing' | 'chain';

export interface WeaponConfig {
  id: string;
  name: string;
  description: string;
  icon: string;
  rarity: 'N' | 'R' | 'E' | 'L';
  // Base stats
  damage: number;
  attackSpeed: number; // shots per second
  bulletSpeed: number;
  bulletCount: number; // bullets per shot
  spread: number; // angle spread in radians (for spread pattern)
  pierce: number;
  // Special
  pattern: WeaponPattern;
  burstCount?: number; // for burst pattern
  burstInterval?: number; // time between burst shots
  chainCount?: number; // for chain pattern
  chainRange?: number;
  // Visual
  bulletRadius: number;
  bulletColor: string;
  trailColor: string;
  // Loot weight (higher = more common)
  weight: number;
}

export const WEAPONS: WeaponConfig[] = [
  // ===== N级武器 =====
  {
    id: 'w_pistol',
    name: '能量手枪',
    description: '均衡的初始武器',
    icon: '🔫',
    rarity: 'N',
    damage: 10,
    attackSpeed: 2.5,
    bulletSpeed: 300,
    bulletCount: 1,
    spread: 0,
    pierce: 0,
    pattern: 'single',
    bulletRadius: 4,
    bulletColor: '#f1c40f',
    trailColor: 'rgba(241,196,15,0.3)',
    weight: 20,
  },
  {
    id: 'w_machinegun',
    name: '突击步枪',
    description: '高射速，低伤害',
    icon: '🔫',
    rarity: 'N',
    damage: 6,
    attackSpeed: 5.0,
    bulletSpeed: 350,
    bulletCount: 1,
    spread: 0.1,
    pierce: 0,
    pattern: 'single',
    bulletRadius: 3,
    bulletColor: '#f39c12',
    trailColor: 'rgba(243,156,18,0.3)',
    weight: 18,
  },

  // ===== R级武器 =====
  {
    id: 'w_shotgun',
    name: '霰弹枪',
    description: '扇形射击，近距离高伤害',
    icon: '💥',
    rarity: 'R',
    damage: 15,
    attackSpeed: 1.2,
    bulletSpeed: 250,
    bulletCount: 5,
    spread: 0.5,
    pierce: 0,
    pattern: 'spread',
    bulletRadius: 3,
    bulletColor: '#e74c3c',
    trailColor: 'rgba(231,76,60,0.3)',
    weight: 12,
  },
  {
    id: 'w_sniper',
    name: '狙击枪',
    description: '超远射程，穿透敌人',
    icon: '🎯',
    rarity: 'R',
    damage: 40,
    attackSpeed: 0.8,
    bulletSpeed: 500,
    bulletCount: 1,
    spread: 0,
    pierce: 3,
    pattern: 'single',
    bulletRadius: 3,
    bulletColor: '#3498db',
    trailColor: 'rgba(52,152,219,0.4)',
    weight: 10,
  },

  // ===== E级武器 =====
  {
    id: 'w_laser',
    name: '激光炮',
    description: '穿透所有敌人',
    icon: '⚡',
    rarity: 'E',
    damage: 8,
    attackSpeed: 6.0,
    bulletSpeed: 600,
    bulletCount: 1,
    spread: 0,
    pierce: 999,
    pattern: 'single',
    bulletRadius: 2,
    bulletColor: '#00d4ff',
    trailColor: 'rgba(0,212,255,0.5)',
    weight: 6,
  },
  {
    id: 'w_burst',
    name: '三连发',
    description: '每次发射三发子弹',
    icon: '🔹',
    rarity: 'E',
    damage: 12,
    attackSpeed: 1.5,
    bulletSpeed: 320,
    bulletCount: 3,
    spread: 0.15,
    pierce: 0,
    pattern: 'burst',
    burstCount: 3,
    burstInterval: 0.08,
    bulletRadius: 4,
    bulletColor: '#2ecc71',
    trailColor: 'rgba(46,204,113,0.3)',
    weight: 8,
  },

  // ===== L级武器 =====
  {
    id: 'w_chain',
    name: '雷电枪',
    description: '攻击会连锁闪电',
    icon: '⚡',
    rarity: 'L',
    damage: 18,
    attackSpeed: 1.8,
    bulletSpeed: 280,
    bulletCount: 1,
    spread: 0,
    pierce: 0,
    pattern: 'chain',
    chainCount: 3,
    chainRange: 150,
    bulletRadius: 5,
    bulletColor: '#9b59b6',
    trailColor: 'rgba(155,89,182,0.5)',
    weight: 4,
  },
  {
    id: 'w_missile',
    name: '导弹发射器',
    description: '慢速弹药，范围爆炸',
    icon: '🚀',
    rarity: 'L',
    damage: 50,
    attackSpeed: 0.6,
    bulletSpeed: 150,
    bulletCount: 1,
    spread: 0,
    pierce: 0,
    pattern: 'homing',
    bulletRadius: 6,
    bulletColor: '#e67e22',
    trailColor: 'rgba(230,126,34,0.5)',
    weight: 3,
  },
];

export const getWeaponConfig = (id: string): WeaponConfig | undefined => {
  return WEAPONS.find(w => w.id === id);
};

export const getRandomWeapon = (excludeIds: string[] = []): WeaponConfig => {
  const available = WEAPONS.filter(w => !excludeIds.includes(w.id));
  const totalWeight = available.reduce((sum, w) => sum + w.weight, 0);
  let r = Math.random() * totalWeight;
  for (const weapon of available) {
    r -= weapon.weight;
    if (r <= 0) return weapon;
  }
  return available[0];
};

export const getRarityColor = (rarity: string): string => {
  switch (rarity) {
    case 'N': return '#b0b0b0';
    case 'R': return '#3498db';
    case 'E': return '#9b59b6';
    case 'L': return '#f1c40f';
    default: return '#fff';
  }
};

export const getRarityName = (rarity: string): string => {
  switch (rarity) {
    case 'N': return '普通';
    case 'R': return '稀有';
    case 'E': return '史诗';
    case 'L': return '传说';
    default: return '';
  }
};
