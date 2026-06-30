import { LevelConfig, LevelSegment, LootItem, PlayerStats } from '../types/game';

const LOOT_POOL: LootItem[] = [
  {
    id: 'speed',
    name: '疾风符',
    icon: '⚡',
    description: '攻速 +40%',
    apply: (s) => ({ ...s, attackSpeed: s.attackSpeed * 1.4 }),
  },
  {
    id: 'damage',
    name: '破邪咒',
    icon: '💥',
    description: '伤害 +50%',
    apply: (s) => ({ ...s, bulletDamage: Math.round(s.bulletDamage * 1.5) }),
  },
  {
    id: 'squad',
    name: '天师令',
    icon: '👥',
    description: '道士 +2',
    apply: (s) => ({ ...s, squadCount: Math.min(12, s.squadCount + 2) }),
  },
  {
    id: 'heal',
    name: '镇桥符',
    icon: '🛡️',
    description: '桥梁恢复 30%',
    apply: (s) => ({
      ...s,
      bridgeHp: Math.min(s.bridgeMaxHp, s.bridgeHp + Math.round(s.bridgeMaxHp * 0.3)),
    }),
  },
  {
    id: 'burst',
    name: '雷火符',
    icon: '🔥',
    description: '伤害 +80%，攻速 +20%',
    apply: (s) => ({
      ...s,
      bulletDamage: Math.round(s.bulletDamage * 1.8),
      attackSpeed: s.attackSpeed * 1.2,
    }),
  },
];

export function getLootById(id: string): LootItem | undefined {
  return LOOT_POOL.find((l) => l.id === id);
}

export function getRandomLoot(count = 3): LootItem[] {
  const shuffled = [...LOOT_POOL].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export function getLootForChest(index: number): string {
  const ids = ['speed', 'damage', 'squad', 'heal', 'burst'];
  return ids[index % ids.length];
}

function buildSegments(level: number): LevelSegment[] {
  const segments: LevelSegment[] = [];
  const count = 8 + level * 2;

  for (let i = 0; i < count; i++) {
    const at = 400 + i * (320 - level * 8);
    const seg: LevelSegment = { at };

    // 左侧宝箱
    if (i % 2 === 0) {
      seg.chests = [{
        offsetY: 0,
        hp: Math.round(800 * Math.pow(1.35, level - 1) * (1 + i * 0.15)),
        lootId: getLootForChest(i),
      }];
    }

    // 右侧门 - 好坏交替，越往后坏门越多
    if (i % 3 !== 1) {
      const isGood = Math.random() > 0.35 + level * 0.03;
      if (isGood) {
        const mult = [2, 3, 5, 10][Math.floor(Math.random() * Math.min(4, 1 + Math.floor(level / 3)))];
        seg.gates = [{
          offsetY: 40,
          stat: Math.random() > 0.5 ? 'attackSpeed' : 'bulletDamage',
          op: 'multiply',
          value: mult,
          label: `x${mult}`,
        }];
      } else {
        const div = [2, 3, 5, 9][Math.floor(Math.random() * Math.min(4, 1 + Math.floor(level / 4)))];
        seg.gates = [{
          offsetY: 40,
          stat: 'attackSpeed',
          op: 'divide',
          value: div,
          label: `÷${div}`,
        }];
      }
    }

    // 僵尸群
    if (i > 1 && i % 2 === 1) {
      seg.enemies = [{
        offsetY: 120,
        count: 2 + Math.floor(level / 2) + (i % 3),
      }];
    }

    segments.push(seg);
  }

  return segments;
}

export const LEVELS: LevelConfig[] = Array.from({ length: 20 }, (_, i) => {
  const level = i + 1;
  return {
    levelId: level,
    name: `第${level}关`,
    scrollDistance: 2800 + level * 400,
    scrollSpeed: 55 + level * 3,
    chestHpBase: 800 * Math.pow(1.3, level - 1),
    enemyHp: 30 + level * 15,
    enemyDamage: 8 + level * 2,
    enemySpeed: 40 + level * 4,
    segments: buildSegments(level),
  };
});

export function getLevelConfig(levelId: number): LevelConfig | undefined {
  return LEVELS.find((l) => l.levelId === levelId);
}

export const DEFAULT_STATS: PlayerStats = {
  squadCount: 3,
  attackSpeed: 4,
  bulletDamage: 12,
  bridgeHp: 100,
  bridgeMaxHp: 100,
};

export function applyMetaBonus(stats: PlayerStats, bonus: { damage: number; speed: number; hp: number }): PlayerStats {
  return {
    ...stats,
    bulletDamage: Math.round(stats.bulletDamage * (1 + bonus.damage)),
    attackSpeed: stats.attackSpeed * (1 + bonus.speed),
    bridgeMaxHp: Math.round(stats.bridgeMaxHp * (1 + bonus.hp)),
    bridgeHp: Math.round(stats.bridgeHp * (1 + bonus.hp)),
  };
}
