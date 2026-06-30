import { CharacterStats } from '../types/game';
import { UPGRADES } from '../config/upgrades';
import { getSkinConfig } from '../config/skins';

export const DEFAULT_COMBAT_STATS: CharacterStats = {
  maxHp: 100,
  moveSpeed: 200,
  attackDamage: 10,
  attackSpeed: 2,
  critRate: 0.05,
  critDamage: 1.5,
  bulletCount: 1,
  bulletSpeed: 400,
  armor: 0,
};

export interface CombatLoadout {
  stats: CharacterStats;
  hpRegen: number;
  skinId: string;
}

export function buildCombatLoadout(
  upgradeLevels: Record<string, number>,
  equippedSkin: string,
): CombatLoadout {
  const stats: CharacterStats = { ...DEFAULT_COMBAT_STATS };
  let hpRegen = 0;

  UPGRADES.forEach((config) => {
    const level = upgradeLevels[config.id] || 0;
    if (level <= 0) return;

    const totalValue = config.effect.valuePerLevel * level;
    const stat = config.effect.stat as keyof CharacterStats;

    if (stat === 'hpRegen') {
      hpRegen += totalValue;
      return;
    }

    if (stat in stats) {
      if (config.effect.isPercentage) {
        (stats as Record<string, number>)[stat] *= 1 + totalValue;
      } else {
        (stats as Record<string, number>)[stat] += totalValue;
      }
    }
  });

  const skin = getSkinConfig(equippedSkin);
  if (skin?.statBonus) {
    Object.entries(skin.statBonus).forEach(([key, value]) => {
      if (value == null || !(key in stats)) return;
      (stats as Record<string, number>)[key] += value;
    });
  }

  stats.maxHp = Math.max(1, Math.floor(stats.maxHp));
  stats.attackDamage = Math.max(1, Math.floor(stats.attackDamage));
  stats.bulletCount = Math.max(1, Math.floor(stats.bulletCount));
  stats.moveSpeed = Math.max(50, stats.moveSpeed);
  stats.attackSpeed = Math.max(0.5, stats.attackSpeed);
  stats.critRate = Math.min(0.95, Math.max(0, stats.critRate));
  stats.critDamage = Math.max(1, stats.critDamage);

  return { stats, hpRegen, skinId: equippedSkin };
}
