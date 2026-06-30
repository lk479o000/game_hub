// ============================================
// 挑战模式配置 - M7
// ============================================

export type ChallengeType = 'endless' | 'timed' | 'speed' | 'glass_cannon' | 'no_skill';

export interface ChallengeConfig {
  id: string;
  name: string;
  description: string;
  icon: string;
  type: ChallengeType;
  modifiers: {
    enemyHealthMulti?: number;
    enemySpeedMulti?: number;
    enemyDamageMulti?: number;
    playerDamageMulti?: number;
    playerSpeedMulti?: number;
    goldMulti?: number;
    expMulti?: number;
    noSkillUpgrades?: boolean;
    oneHitKill?: boolean;
    timedWaves?: number;
  };
  rewards: {
    gold: number;
    gems: number;
  };
  unlockCondition?: {
    type: 'stars' | 'stage' | 'challenges';
    value: number;
  };
}

export const CHALLENGES: ChallengeConfig[] = [
  {
    id: 'ch_endless',
    name: '无尽模式',
    description: '无限波次，看你能撑多久',
    icon: '♾️',
    type: 'endless',
    modifiers: {
      goldMulti: 1.5,
      expMulti: 1.5,
    },
    rewards: { gold: 100, gems: 5 },
  },
  {
    id: 'ch_timed',
    name: '限时挑战',
    description: '3分钟内击杀尽可能多的敌人',
    icon: '⏱️',
    type: 'timed',
    modifiers: {
      timedWaves: 3,
      goldMulti: 1.3,
      expMulti: 1.3,
    },
    rewards: { gold: 80, gems: 3 },
  },
  {
    id: 'ch_speed',
    name: '急速冲刺',
    description: '敌人移速翻倍',
    icon: '💨',
    type: 'speed',
    modifiers: {
      enemySpeedMulti: 2.0,
      goldMulti: 1.8,
      expMulti: 1.8,
    },
    rewards: { gold: 120, gems: 5 },
    unlockCondition: { type: 'stars', value: 20 },
  },
  {
    id: 'ch_glass',
    name: '玻璃大炮',
    description: '伤害x3，但血量只有1',
    icon: '💎',
    type: 'glass_cannon',
    modifiers: {
      playerDamageMulti: 3.0,
      oneHitKill: true,
      goldMulti: 2.0,
      expMulti: 2.0,
    },
    rewards: { gold: 150, gems: 8 },
    unlockCondition: { type: 'stars', value: 40 },
  },
  {
    id: 'ch_no_skill',
    name: '纯手工',
    description: '无法使用技能升级',
    icon: '🚫',
    type: 'no_skill',
    modifiers: {
      noSkillUpgrades: true,
      enemyHealthMulti: 0.7,
      goldMulti: 2.5,
      expMulti: 2.5,
    },
    rewards: { gold: 200, gems: 10 },
    unlockCondition: { type: 'stars', value: 60 },
  },
];

export const getChallengeConfig = (id: string): ChallengeConfig | undefined => {
  return CHALLENGES.find(c => c.id === id);
};

export const getAvailableChallenges = (totalStars: number): ChallengeConfig[] => {
  return CHALLENGES.filter(c => {
    if (!c.unlockCondition) return true;
    if (c.unlockCondition.type === 'stars') {
      return totalStars >= c.unlockCondition.value;
    }
    return true;
  });
};
