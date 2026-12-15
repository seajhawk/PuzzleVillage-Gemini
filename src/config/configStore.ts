import {
  CONFIG_RANGES,
  DEFAULT_GAME_CONFIG,
  RESOURCE_IDS,
  SEASONS,
  clampNumber,
  cloneConfig,
} from './defaultConfig';
import type {
  AnimationSpeed,
  ConfigValidationResult,
  DeepPartial,
  FarmSeasonWeights,
  GameConfig,
  MineBaseWeights,
  Season,
} from './types';

export const CONFIG_STORAGE_KEY = 'puzzlevillage_config_v1';

const FARM_WEIGHT_KEYS: readonly (keyof FarmSeasonWeights)[] = [
  'grass',
  'wheat',
  'chicken',
  'pig',
  'cow',
  'bush',
  'tree',
  'ancient_tree',
];

const MINE_WEIGHT_KEYS: readonly (keyof MineBaseWeights)[] = [
  'dirt',
  'stone',
  'coal',
  'iron',
  'silver',
  'gold_ore',
  'gem',
  'chest',
];

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function normalizeAnimSpeed(v: unknown, fallback: AnimationSpeed): AnimationSpeed {
  if (v === 1 || v === 1.5 || v === 2) return v;
  return fallback;
}

/**
 * Deeply merges a partial config override onto DEFAULT_GAME_CONFIG and clamps every value
 * into safe bounds so spawn tables, economy multipliers, and turn math can never break.
 */
export function sanitizeConfig(
  input: DeepPartial<GameConfig> | unknown,
  base: GameConfig = DEFAULT_GAME_CONFIG,
): GameConfig {
  const out = cloneConfig(base);
  if (!isObject(input)) return out;

  const src = input as Record<string, unknown>;

  if (isObject(src.audio)) {
    const a = src.audio;
    if (typeof a.masterMute === 'boolean') out.audio.masterMute = a.masterMute;
    out.audio.sfxVolume = clampNumber(a.sfxVolume, out.audio.sfxVolume, CONFIG_RANGES.audio.sfxVolume);
    out.audio.musicVolume = clampNumber(a.musicVolume, out.audio.musicVolume, CONFIG_RANGES.audio.musicVolume);
  }

  if (isObject(src.display)) {
    const d = src.display;
    out.display.animationSpeed = normalizeAnimSpeed(d.animationSpeed, out.display.animationSpeed);
    if (typeof d.reducedMotion === 'boolean') out.display.reducedMotion = d.reducedMotion;
    if (typeof d.hapticsEnabled === 'boolean') out.display.hapticsEnabled = d.hapticsEnabled;
  }

  if (isObject(src.grid)) {
    const g = src.grid;
    out.grid.minChainLength = clampNumber(g.minChainLength, out.grid.minChainLength, CONFIG_RANGES.grid.minChainLength);
    out.grid.diagonalHitRadius = clampNumber(g.diagonalHitRadius, out.grid.diagonalHitRadius, CONFIG_RANGES.grid.diagonalHitRadius);
    out.grid.chainMediumThreshold = clampNumber(
      g.chainMediumThreshold,
      out.grid.chainMediumThreshold,
      CONFIG_RANGES.grid.chainMediumThreshold,
    );
    out.grid.chainLongThreshold = clampNumber(
      g.chainLongThreshold,
      out.grid.chainLongThreshold,
      CONFIG_RANGES.grid.chainLongThreshold,
    );
    if (out.grid.chainLongThreshold <= out.grid.chainMediumThreshold) {
      out.grid.chainLongThreshold = out.grid.chainMediumThreshold + 1;
    }
    out.grid.chainMediumMultiplier = clampNumber(
      g.chainMediumMultiplier,
      out.grid.chainMediumMultiplier,
      CONFIG_RANGES.grid.chainMediumMultiplier,
    );
    out.grid.chainLongMultiplier = clampNumber(
      g.chainLongMultiplier,
      out.grid.chainLongMultiplier,
      CONFIG_RANGES.grid.chainLongMultiplier,
    );
    if (typeof g.chainLongSkipTier === 'boolean') out.grid.chainLongSkipTier = g.chainLongSkipTier;
  }

  if (isObject(src.farmSpawns)) {
    const f = src.farmSpawns;
    if (isObject(f.seasons)) {
      for (const season of SEASONS) {
        const sw = f.seasons[season];
        if (isObject(sw)) {
          for (const key of FARM_WEIGHT_KEYS) {
            out.farmSpawns.seasons[season][key] = clampNumber(
              sw[key],
              out.farmSpawns.seasons[season][key],
              CONFIG_RANGES.spawnWeight,
            );
          }
          // Guarantee non-zero total weight so weighted selection never divides by zero
          const sum = FARM_WEIGHT_KEYS.reduce((acc, k) => acc + out.farmSpawns.seasons[season][k], 0);
          if (sum <= 0) out.farmSpawns.seasons[season].grass = 10;
        }
      }
    }
    for (const key of ['ratChance', 'wolfChance', 'banditChance'] as const) {
      const map = f[key];
      if (isObject(map)) {
        for (const season of SEASONS) {
          out.farmSpawns[key][season] = clampNumber(
            map[season],
            out.farmSpawns[key][season],
            CONFIG_RANGES.hazardChance,
          );
        }
      }
    }
    out.farmSpawns.winterFreezeChance = clampNumber(
      f.winterFreezeChance,
      out.farmSpawns.winterFreezeChance,
      CONFIG_RANGES.freezeChance,
    );
  }

  if (isObject(src.mineSpawns)) {
    const m = src.mineSpawns;
    if (isObject(m.weights)) {
      for (const key of MINE_WEIGHT_KEYS) {
        out.mineSpawns.weights[key] = clampNumber(
          m.weights[key],
          out.mineSpawns.weights[key],
          CONFIG_RANGES.spawnWeight,
        );
      }
      const sum = MINE_WEIGHT_KEYS.reduce((acc, k) => acc + out.mineSpawns.weights[k], 0);
      if (sum <= 0) out.mineSpawns.weights.dirt = 10;
    }
    out.mineSpawns.boulderChance = clampNumber(m.boulderChance, out.mineSpawns.boulderChance, CONFIG_RANGES.hazardChance);
    out.mineSpawns.gasChance = clampNumber(m.gasChance, out.mineSpawns.gasChance, CONFIG_RANGES.hazardChance);
    out.mineSpawns.caveInInterval = clampNumber(m.caveInInterval, out.mineSpawns.caveInInterval, CONFIG_RANGES.mine.caveInInterval);
    out.mineSpawns.caveInMinBoulders = clampNumber(
      m.caveInMinBoulders,
      out.mineSpawns.caveInMinBoulders,
      CONFIG_RANGES.mine.caveInMinBoulders,
    );
    out.mineSpawns.caveInMaxBoulders = clampNumber(
      m.caveInMaxBoulders,
      out.mineSpawns.caveInMaxBoulders,
      CONFIG_RANGES.mine.caveInMaxBoulders,
    );
    if (out.mineSpawns.caveInMaxBoulders < out.mineSpawns.caveInMinBoulders) {
      out.mineSpawns.caveInMaxBoulders = out.mineSpawns.caveInMinBoulders;
    }
  }

  if (isObject(src.economy)) {
    const e = src.economy;
    out.economy.turnsPerSeason = clampNumber(e.turnsPerSeason, out.economy.turnsPerSeason, CONFIG_RANGES.economy.turnsPerSeason);
    out.economy.mineEntryFoodCost = clampNumber(
      e.mineEntryFoodCost,
      out.economy.mineEntryFoodCost,
      CONFIG_RANGES.economy.mineEntryFoodCost,
    );
    out.economy.mineBaseTurns = clampNumber(e.mineBaseTurns, out.economy.mineBaseTurns, CONFIG_RANGES.economy.mineBaseTurns);
    out.economy.buildingCostMultiplier = clampNumber(
      e.buildingCostMultiplier,
      out.economy.buildingCostMultiplier,
      CONFIG_RANGES.economy.buildingCostMultiplier,
    );
    out.economy.toolCostMultiplier = clampNumber(
      e.toolCostMultiplier,
      out.economy.toolCostMultiplier,
      CONFIG_RANGES.economy.toolCostMultiplier,
    );
    out.economy.workerCostMultiplier = clampNumber(
      e.workerCostMultiplier,
      out.economy.workerCostMultiplier,
      CONFIG_RANGES.economy.workerCostMultiplier,
    );
    out.economy.marketSpreadMultiplier = clampNumber(
      e.marketSpreadMultiplier,
      out.economy.marketSpreadMultiplier,
      CONFIG_RANGES.economy.marketSpreadMultiplier,
    );
    out.economy.baseTaxPerLevel = clampNumber(e.baseTaxPerLevel, out.economy.baseTaxPerLevel, CONFIG_RANGES.economy.baseTaxPerLevel);
    out.economy.annualTaxGrowth = clampNumber(e.annualTaxGrowth, out.economy.annualTaxGrowth, CONFIG_RANGES.economy.annualTaxGrowth);
    if (isObject(e.yieldMultipliers)) {
      for (const r of RESOURCE_IDS) {
        out.economy.yieldMultipliers[r] = clampNumber(
          e.yieldMultipliers[r],
          out.economy.yieldMultipliers[r],
          CONFIG_RANGES.economy.yieldMultiplier,
        );
      }
    }
  }

  if (isObject(src.progression)) {
    const p = src.progression;
    out.progression.xpMultiplier = clampNumber(p.xpMultiplier, out.progression.xpMultiplier, CONFIG_RANGES.progression.xpMultiplier);
    out.progression.levelXpBase = clampNumber(p.levelXpBase, out.progression.levelXpBase, CONFIG_RANGES.progression.levelXpBase);
    out.progression.levelXpExponent = clampNumber(
      p.levelXpExponent,
      out.progression.levelXpExponent,
      CONFIG_RANGES.progression.levelXpExponent,
    );
    out.progression.ratHp = clampNumber(p.ratHp, out.progression.ratHp, CONFIG_RANGES.progression.ratHp);
    out.progression.ratActionInterval = clampNumber(
      p.ratActionInterval,
      out.progression.ratActionInterval,
      CONFIG_RANGES.progression.ratActionInterval,
    );
    out.progression.wolfHp = clampNumber(p.wolfHp, out.progression.wolfHp, CONFIG_RANGES.progression.wolfHp);
    out.progression.wolfActionInterval = clampNumber(
      p.wolfActionInterval,
      out.progression.wolfActionInterval,
      CONFIG_RANGES.progression.wolfActionInterval,
    );
    out.progression.banditHp = clampNumber(p.banditHp, out.progression.banditHp, CONFIG_RANGES.progression.banditHp);
    out.progression.banditActionInterval = clampNumber(
      p.banditActionInterval,
      out.progression.banditActionInterval,
      CONFIG_RANGES.progression.banditActionInterval,
    );
    out.progression.boulderHp = clampNumber(p.boulderHp, out.progression.boulderHp, CONFIG_RANGES.progression.boulderHp);
    out.progression.gasSpreadInterval = clampNumber(
      p.gasSpreadInterval,
      out.progression.gasSpreadInterval,
      CONFIG_RANGES.progression.gasSpreadInterval,
    );
    out.progression.gasDrainThreshold = clampNumber(
      p.gasDrainThreshold,
      out.progression.gasDrainThreshold,
      CONFIG_RANGES.progression.gasDrainThreshold,
    );
    out.progression.chestUnlockHits = clampNumber(
      p.chestUnlockHits,
      out.progression.chestUnlockHits,
      CONFIG_RANGES.progression.chestUnlockHits,
    );
  }

  return out;
}

/** Computes a minimal override diff object relative to DEFAULT_GAME_CONFIG for clean persistence. */
export function computeConfigDiff(current: GameConfig, baseline: GameConfig = DEFAULT_GAME_CONFIG): Record<string, unknown> {
  function diffObj(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> | undefined {
    const out: Record<string, unknown> = {};
    let hasKey = false;
    for (const key of Object.keys(a)) {
      const av = a[key];
      const bv = b[key];
      if (isObject(av) && isObject(bv)) {
        const sub = diffObj(av, bv);
        if (sub) {
          out[key] = sub;
          hasKey = true;
        }
      } else if (av !== bv) {
        out[key] = av;
        hasKey = true;
      }
    }
    return hasKey ? out : undefined;
  }
  return diffObj(current as unknown as Record<string, unknown>, baseline as unknown as Record<string, unknown>) ?? {};
}

export function validateConfigJson(rawJson: string): ConfigValidationResult {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`],
      config: cloneConfig(DEFAULT_GAME_CONFIG),
    };
  }
  if (!isObject(parsed)) {
    return {
      valid: false,
      errors: ['Config JSON must be a top-level object.'],
      config: cloneConfig(DEFAULT_GAME_CONFIG),
    };
  }

  const knownTopKeys = new Set([
    'audio',
    'display',
    'grid',
    'farmSpawns',
    'mineSpawns',
    'economy',
    'progression',
  ]);
  for (const key of Object.keys(parsed)) {
    if (!knownTopKeys.has(key)) {
      errors.push(`Unknown section "${key}" will be ignored.`);
    }
  }

  // Detect obvious type mistakes in top-level sections
  for (const key of knownTopKeys) {
    if (key in parsed && !isObject(parsed[key])) {
      errors.push(`Section "${key}" must be an object.`);
    }
  }

  const sanitized = sanitizeConfig(parsed, DEFAULT_GAME_CONFIG);
  return {
    valid: errors.every(e => e.includes('will be ignored')),
    errors,
    config: sanitized,
  };
}

export function exportConfigJson(config: GameConfig): string {
  return JSON.stringify(config, null, 2);
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadConfig(storage?: StorageLike): GameConfig {
  const s = getStorage(storage);
  if (!s) return cloneConfig(DEFAULT_GAME_CONFIG);
  try {
    const raw = s.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return cloneConfig(DEFAULT_GAME_CONFIG);
    return sanitizeConfig(JSON.parse(raw), DEFAULT_GAME_CONFIG);
  } catch {
    return cloneConfig(DEFAULT_GAME_CONFIG);
  }
}

export function saveConfig(config: GameConfig, storage?: StorageLike): void {
  const s = getStorage(storage);
  if (!s) return;
  try {
    const diff = computeConfigDiff(config, DEFAULT_GAME_CONFIG);
    if (Object.keys(diff).length === 0) {
      s.removeItem(CONFIG_STORAGE_KEY);
    } else {
      s.setItem(CONFIG_STORAGE_KEY, JSON.stringify(diff));
    }
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function resetConfigSection<K extends keyof GameConfig>(config: GameConfig, section: K): GameConfig {
  const next = cloneConfig(config);
  next[section] = cloneConfig(DEFAULT_GAME_CONFIG)[section];
  return next;
}

/** Utility for the Settings Studio: converts raw weight map into normalized percentages summing to 100%. */
export function computeNormalizedPercentages<T extends Record<string, number>>(weights: T): Record<keyof T, number> {
  const keys = Object.keys(weights) as (keyof T)[];
  const total = keys.reduce((acc, k) => acc + Math.max(0, weights[k]), 0);
  const out = {} as Record<keyof T, number>;
  for (const k of keys) {
    out[k] = total > 0 ? (Math.max(0, weights[k]) / total) * 100 : 0;
  }
  return out;
}

export function getSeasonWeights(config: GameConfig, season: Season): FarmSeasonWeights {
  return config.farmSpawns.seasons[season];
}
