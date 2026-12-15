import type { GameConfig, Season } from '../config/types';
import { SEASONS } from '../config/defaultConfig';
import type { BuildingId, GameState, TaxBill } from './types';

export function xpForNextLevel(level: number, config: GameConfig): number {
  const safeLevel = Math.max(1, level);
  return Math.round(config.progression.levelXpBase * Math.pow(safeLevel, config.progression.levelXpExponent));
}

export function totalXpForLevel(targetLevel: number, config: GameConfig): number {
  let total = 0;
  for (let lv = 1; lv < targetLevel; lv++) {
    total += xpForNextLevel(lv, config);
  }
  return total;
}

export function computeRulerLevelFromXp(xp: number, config: GameConfig): {
  level: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
} {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  while (level < 99) {
    const req = xpForNextLevel(level, config);
    if (remaining < req) {
      return { level, xpIntoLevel: remaining, xpNeededForNext: req };
    }
    remaining -= req;
    level++;
  }
  return { level: 99, xpIntoLevel: remaining, xpNeededForNext: xpForNextLevel(99, config) };
}

export function applyXpGain(state: GameState, rawXp: number, config: GameConfig): {
  xpAdded: number;
  leveledUp: boolean;
  newLevel: number;
} {
  const cottageBonus = 1 + state.buildings.cottage * 0.1;
  const xpAdded = Math.max(0, Math.round(rawXp * cottageBonus * config.progression.xpMultiplier));
  const prevLevel = state.rulerLevel;
  state.xp += xpAdded;
  const info = computeRulerLevelFromXp(state.xp, config);
  state.rulerLevel = info.level;
  return {
    xpAdded,
    leveledUp: state.rulerLevel > prevLevel,
    newLevel: state.rulerLevel,
  };
}

export function getTotalBuildingLevels(buildings: Record<BuildingId, number>): number {
  let sum = 0;
  for (const k of Object.keys(buildings) as BuildingId[]) {
    sum += buildings[k];
  }
  return sum;
}

export function getNextSeason(season: Season): Season {
  const idx = SEASONS.indexOf(season);
  return SEASONS[(idx + 1) % SEASONS.length];
}

export function calculateAnnualTaxBill(state: GameState, config: GameConfig): TaxBill {
  const totalBuildingLevels = getTotalBuildingLevels(state.buildings);
  const year = state.farm.year;
  const rawGross = Math.round(
    totalBuildingLevels * config.economy.baseTaxPerLevel * (1 + year * config.economy.annualTaxGrowth),
  );
  // Minimum token royal levy once year 1 ends even if village is tiny, unless baseTaxPerLevel is 0
  const grossAmount =
    config.economy.baseTaxPerLevel === 0 ? 0 : Math.max(10, rawGross);

  const treasuryDiscount = state.buildings.treasury * 0.15;
  const advisorDiscount = state.hiredWorkers.includes('tax_advisor') &&
    state.equippedFarmWorkers.includes('tax_advisor')
    ? 0.15
    : 0;
  const totalDiscount = Math.min(0.75, treasuryDiscount + advisorDiscount);
  const amountDue = Math.max(0, Math.round(grossAmount * (1 - totalDiscount)));

  return {
    year,
    totalBuildingLevels,
    grossAmount,
    discountPercent: Math.round(totalDiscount * 100),
    amountDue,
  };
}
