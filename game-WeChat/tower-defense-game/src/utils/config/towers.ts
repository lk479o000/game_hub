import { TowerType } from '../../types';

export const TalismanTower: TowerType = {
  id: 'talisman',
  name: '符咒塔',
  emoji: '📜',
  description: '快速符咒，单体点杀',
  baseCost: 55,
  damage: 12,
  range: 2.2,
  attackSpeed: 1.6,
  projectileColor: '#ffd700',
  upgrades: [
    { level: 2, cost: 45, damageBonus: 10, rangeBonus: 0.4, speedBonus: 0.3 },
    { level: 3, cost: 90, damageBonus: 18, rangeBonus: 0.8, speedBonus: 0.5, special: '穿透' },
  ],
};

export const IceTower: TowerType = {
  id: 'ice',
  name: '冰符塔',
  emoji: '❄️',
  description: '寒冰符箓，减速控场',
  baseCost: 85,
  damage: 6,
  range: 2,
  attackSpeed: 0.9,
  projectileColor: '#7fdbff',
  special: '减速35%',
  upgrades: [
    { level: 2, cost: 65, damageBonus: 5, rangeBonus: 0.5, speedBonus: 0.2, special: '减速50%' },
    { level: 3, cost: 130, damageBonus: 10, rangeBonus: 0.8, speedBonus: 0.3, special: '冻结2秒' },
  ],
};

export const GhostFireTower: TowerType = {
  id: 'ghostfire',
  name: '鬼火炮',
  emoji: '🔥',
  description: '鬼火溅射，群体清场',
  baseCost: 110,
  damage: 28,
  range: 1.6,
  attackSpeed: 0.55,
  projectileColor: '#ff6b6b',
  special: '溅射伤害',
  upgrades: [
    { level: 2, cost: 85, damageBonus: 22, rangeBonus: 0.4, speedBonus: 0.1 },
    { level: 3, cost: 170, damageBonus: 40, rangeBonus: 0.6, speedBonus: 0.15, special: '燃烧' },
  ],
};

export const ThunderTower: TowerType = {
  id: 'thunder',
  name: '雷法塔',
  emoji: '⚡',
  description: '天雷连锁，多目标打击',
  baseCost: 155,
  damage: 20,
  range: 2.6,
  attackSpeed: 1.1,
  projectileColor: '#b388ff',
  special: '连锁3目标',
  upgrades: [
    { level: 2, cost: 125, damageBonus: 16, rangeBonus: 0.5, speedBonus: 0.2, special: '连锁4目标' },
    { level: 3, cost: 250, damageBonus: 28, rangeBonus: 0.8, speedBonus: 0.3, special: '眩晕' },
  ],
};

export const TOWER_TYPES: TowerType[] = [
  TalismanTower,
  IceTower,
  GhostFireTower,
  ThunderTower,
];

export const getTowerType = (id: string): TowerType | undefined =>
  TOWER_TYPES.find((t) => t.id === id);

export const calculateUpgradeCost = (towerType: TowerType, currentLevel: number): number => {
  const upgrade = towerType.upgrades.find((u) => u.level === currentLevel + 1);
  return upgrade?.cost ?? 0;
};

export const calculateSellPrice = (towerType: TowerType, currentLevel: number): number => {
  let totalCost = towerType.baseCost;
  for (let i = 0; i < currentLevel - 1; i++) {
    const upgrade = towerType.upgrades.find((u) => u.level === i + 2);
    if (upgrade) totalCost += upgrade.cost;
  }
  return Math.floor(totalCost * 0.65);
};
