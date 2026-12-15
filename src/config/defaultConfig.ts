import type { GameConfig, NumericRange, ResourceId, Season } from './types';

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'] as const;

export const RESOURCE_IDS: readonly ResourceId[] = [
  'food',
  'wood',
  'stone',
  'coal',
  'iron',
  'silver',
  'gems',
  'gold',
] as const;

export const DEFAULT_GAME_CONFIG: GameConfig = {
  audio: {
    masterMute: false,
    sfxVolume: 0.75,
    musicVolume: 0.22,
  },
  display: {
    animationSpeed: 1,
    reducedMotion: false,
    hapticsEnabled: true,
  },
  grid: {
    minChainLength: 3,
    diagonalHitRadius: 0.38,
    chainMediumThreshold: 6,
    chainLongThreshold: 9,
    chainMediumMultiplier: 1.5,
    chainLongMultiplier: 2.0,
    chainLongSkipTier: false,
  },
  farmSpawns: {
    seasons: {
      spring: {
        grass: 42,
        wheat: 18,
        chicken: 6,
        pig: 1,
        cow: 0,
        bush: 25,
        tree: 8,
        ancient_tree: 0,
      },
      summer: {
        grass: 50,
        wheat: 24,
        chicken: 5,
        pig: 1,
        cow: 0,
        bush: 15,
        tree: 5,
        ancient_tree: 0,
      },
      autumn: {
        grass: 28,
        wheat: 16,
        chicken: 12,
        pig: 4,
        cow: 0,
        bush: 26,
        tree: 13,
        ancient_tree: 1,
      },
      winter: {
        grass: 24,
        wheat: 12,
        chicken: 10,
        pig: 4,
        cow: 1,
        bush: 31,
        tree: 16,
        ancient_tree: 2,
      },
    },
    ratChance: {
      spring: 0.03,
      summer: 0.055,
      autumn: 0.055,
      winter: 0.02,
    },
    wolfChance: {
      spring: 0.0,
      summer: 0.0,
      autumn: 0.015,
      winter: 0.06,
    },
    banditChance: {
      spring: 0.01,
      summer: 0.015,
      autumn: 0.015,
      winter: 0.01,
    },
    winterFreezeChance: 0.15,
  },
  mineSpawns: {
    weights: {
      dirt: 44,
      stone: 26,
      coal: 14,
      iron: 8,
      silver: 4,
      gold_ore: 2,
      gem: 0.5,
      chest: 1.5,
    },
    boulderChance: 0.06,
    gasChance: 0.04,
    caveInInterval: 12,
    caveInMinBoulders: 1,
    caveInMaxBoulders: 2,
  },
  economy: {
    turnsPerSeason: 20,
    mineEntryFoodCost: 15,
    mineBaseTurns: 30,
    buildingCostMultiplier: 1.0,
    toolCostMultiplier: 1.0,
    workerCostMultiplier: 1.0,
    marketSpreadMultiplier: 1.0,
    baseTaxPerLevel: 15,
    annualTaxGrowth: 0.25,
    yieldMultipliers: {
      food: 1.0,
      wood: 1.0,
      stone: 1.0,
      coal: 1.0,
      iron: 1.0,
      silver: 1.0,
      gems: 1.0,
      gold: 1.0,
    },
  },
  progression: {
    xpMultiplier: 1.0,
    levelXpBase: 80,
    levelXpExponent: 1.38,
    ratHp: 1,
    ratActionInterval: 3,
    wolfHp: 2,
    wolfActionInterval: 3,
    banditHp: 2,
    banditActionInterval: 3,
    boulderHp: 2,
    gasSpreadInterval: 3,
    gasDrainThreshold: 4,
    chestUnlockHits: 3,
  },
};

export const CONFIG_RANGES = {
  audio: {
    sfxVolume: { min: 0, max: 1, step: 0.05 },
    musicVolume: { min: 0, max: 1, step: 0.05 },
  },
  grid: {
    minChainLength: { min: 3, max: 5, step: 1, integer: true },
    diagonalHitRadius: { min: 0.25, max: 0.5, step: 0.01 },
    chainMediumThreshold: { min: 4, max: 8, step: 1, integer: true },
    chainLongThreshold: { min: 6, max: 14, step: 1, integer: true },
    chainMediumMultiplier: { min: 1.0, max: 3.0, step: 0.1 },
    chainLongMultiplier: { min: 1.2, max: 4.0, step: 0.1 },
  },
  spawnWeight: { min: 0, max: 100, step: 1 } as NumericRange,
  hazardChance: { min: 0, max: 0.35, step: 0.005 } as NumericRange,
  freezeChance: { min: 0, max: 0.6, step: 0.01 } as NumericRange,
  mine: {
    caveInInterval: { min: 4, max: 30, step: 1, integer: true },
    caveInMinBoulders: { min: 0, max: 3, step: 1, integer: true },
    caveInMaxBoulders: { min: 1, max: 4, step: 1, integer: true },
  },
  economy: {
    turnsPerSeason: { min: 6, max: 40, step: 1, integer: true },
    mineEntryFoodCost: { min: 0, max: 50, step: 1, integer: true },
    mineBaseTurns: { min: 10, max: 60, step: 1, integer: true },
    buildingCostMultiplier: { min: 0.25, max: 3.0, step: 0.05 },
    toolCostMultiplier: { min: 0.25, max: 3.0, step: 0.05 },
    workerCostMultiplier: { min: 0.25, max: 3.0, step: 0.05 },
    marketSpreadMultiplier: { min: 0.25, max: 2.5, step: 0.05 },
    baseTaxPerLevel: { min: 0, max: 50, step: 1, integer: true },
    annualTaxGrowth: { min: 0.0, max: 1.0, step: 0.05 },
    yieldMultiplier: { min: 0.25, max: 4.0, step: 0.05 },
  },
  progression: {
    xpMultiplier: { min: 0.25, max: 4.0, step: 0.05 },
    levelXpBase: { min: 30, max: 250, step: 5, integer: true },
    levelXpExponent: { min: 1.05, max: 2.0, step: 0.02 },
    ratHp: { min: 1, max: 4, step: 1, integer: true },
    ratActionInterval: { min: 1, max: 8, step: 1, integer: true },
    wolfHp: { min: 1, max: 5, step: 1, integer: true },
    wolfActionInterval: { min: 1, max: 8, step: 1, integer: true },
    banditHp: { min: 1, max: 5, step: 1, integer: true },
    banditActionInterval: { min: 1, max: 8, step: 1, integer: true },
    boulderHp: { min: 1, max: 5, step: 1, integer: true },
    gasSpreadInterval: { min: 1, max: 8, step: 1, integer: true },
    gasDrainThreshold: { min: 2, max: 10, step: 1, integer: true },
    chestUnlockHits: { min: 1, max: 5, step: 1, integer: true },
  },
} as const;

export function cloneConfig(cfg: GameConfig): GameConfig {
  return JSON.parse(JSON.stringify(cfg)) as GameConfig;
}

export function clampNumber(value: unknown, fallback: number, range: NumericRange): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(range.max, Math.max(range.min, value));
  return range.integer ? Math.round(clamped) : Math.round(clamped * 10000) / 10000;
}
