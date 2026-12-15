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
  const shuffled = [...LOOT_POOL];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}

export function getLootForChest(index: number): string {
  const ids = ['speed', 'damage', 'squad', 'heal', 'burst'];
  return ids[index % ids.length];
}

export const DEFAULT_STATS: PlayerStats = {
  squadCount: 3,
  attackSpeed: 4,
  bulletDamage: 12,
  bridgeHp: 100,
  bridgeMaxHp: 100,
};

// 关卡布局按关卡号取种子：同一关每次进入内容一致，难度才可校准，历史星级才有意义
function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 宝箱只在"入场(半屏)→ 滑过枪口(0.88 屏高)"这一段可打，可打时间 = 0.38*H / 滚动速度。
// 高等级滚动快、窗口短，血量必须跟着窗口缩；按关卡线性加价会让第一个宝箱开不出，
// 掉落经济断链，后面全是打不动的僵尸群，这一关直接变成不可通关。
function chestHpBase(level: number) {
  const windowSec = (0.38 * 667) / (55 + level * 3);
  const baseDps = DEFAULT_STATS.squadCount * DEFAULT_STATS.bulletDamage * DEFAULT_STATS.attackSpeed;
  return Math.round(baseDps * windowSec * 0.45);
}

function buildSegments(level: number): LevelSegment[] {
  const segments: LevelSegment[] = [];
  const count = 8 + level * 2;
  const rand = seededRand(level * 7919 + 13);
  const badBudget = Math.max(1, Math.floor(count * 0.18));
  let gateNo = 0;
  let badSeen = 0;

  for (let i = 0; i < count; i++) {
    const at = 400 + i * (320 - level * 8);
    const seg: LevelSegment = { at };

    // 左侧宝箱：血量必须在宝箱滑出屏幕前打得掉，否则掉落经济断链
    if (i % 2 === 0) {
      seg.chests = [{
        offsetY: 0,
        hp: Math.round(chestHpBase(level) * (0.8 + (i / count) * 1.6)),
        lootId: getLootForChest(i),
      }];
    }

    // 中间门：开局三个门先给增益，惩罚门晚些出现并且限量，玩家才有"要不要撞"的余地
    if (i % 3 !== 1) {
      gateNo++;
      const isGood = gateNo <= 3 || badSeen >= badBudget || rand() > 0.3 + level * 0.01;
      if (isGood) {
        const mult = [2, 3, 5, 10][Math.floor(rand() * Math.min(4, 1 + Math.floor(level / 3)))];
        const stat: 'attackSpeed' | 'bulletDamage' = rand() > 0.5 ? 'attackSpeed' : 'bulletDamage';
        seg.gates = [{ offsetY: 40, stat, op: 'multiply', value: mult, label: `x${mult}` }];
      } else {
        badSeen++;
        const late = i > count * 0.5;
        const div = late ? [2, 3][Math.floor(rand() * Math.min(2, 1 + Math.floor(level / 6)))] : 2;
        const stat: 'attackSpeed' | 'bulletDamage' = i % 2 === 0 ? 'attackSpeed' : 'bulletDamage';
        seg.gates = [{ offsetY: 40, stat, op: 'divide', value: div, label: `÷${div}` }];
      }
    }

    // 僵尸群：与倍增门错开段落，玩家才能自主决定是否开火撞门
    if (i > 1 && i % 3 === 1) {
      seg.enemies = [{
        offsetY: 120,
        count: 2 + Math.floor(level / 3) + (i % 4),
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
    chestHpBase: chestHpBase(level),
    enemyHp: 25 + level * 4,
    enemyDamage: 5 + level,
    enemySpeed: 28 + level * 1.2,
    segments: buildSegments(level),
  };
});

export function getLevelConfig(levelId: number): LevelConfig | undefined {
  return LEVELS.find((l) => l.levelId === levelId);
}

export function applyMetaBonus(stats: PlayerStats, bonus: { damage: number; speed: number; hp: number }): PlayerStats {
  return {
    ...stats,
    bulletDamage: Math.round(stats.bulletDamage * (1 + bonus.damage)),
    attackSpeed: stats.attackSpeed * (1 + bonus.speed),
    bridgeMaxHp: Math.round(stats.bridgeMaxHp * (1 + bonus.hp)),
    bridgeHp: Math.round(stats.bridgeHp * (1 + bonus.hp)),
  };
}
