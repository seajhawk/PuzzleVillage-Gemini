import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_CONFIG } from '../src/config/defaultConfig';
import { CONFIG_PRESETS, getPresetById } from '../src/config/presets';
import {
  computeConfigDiff,
  computeNormalizedPercentages,
  exportConfigJson,
  loadConfig,
  resetConfigSection,
  sanitizeConfig,
  saveConfig,
  validateConfigJson,
  type StorageLike,
} from '../src/config/configStore';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => {
      map.delete(k);
    },
  };
}

describe('configStore & validation', () => {
  it('clamps extreme out-of-range values and guards zero spawn totals', () => {
    const cfg = sanitizeConfig({
      economy: {
        mineEntryFoodCost: -999,
        turnsPerSeason: 5000,
        buildingCostMultiplier: 99,
        yieldMultipliers: { food: -5, gold: 100 },
      },
      farmSpawns: {
        seasons: {
          spring: {
            grass: 0,
            wheat: 0,
            chicken: 0,
            pig: 0,
            cow: 0,
            bush: 0,
            tree: 0,
            ancient_tree: 0,
          },
        },
      },
      grid: {
        chainMediumThreshold: 7,
        chainLongThreshold: 5, // inverted: must be forced > medium
      },
    });

    expect(cfg.economy.mineEntryFoodCost).toBe(0);
    expect(cfg.economy.turnsPerSeason).toBe(40);
    expect(cfg.economy.buildingCostMultiplier).toBe(3.0);
    expect(cfg.economy.yieldMultipliers.food).toBe(0.25);
    expect(cfg.economy.yieldMultipliers.gold).toBe(4.0);
    expect(cfg.farmSpawns.seasons.spring.grass).toBeGreaterThan(0);
    expect(cfg.grid.chainLongThreshold).toBeGreaterThan(cfg.grid.chainMediumThreshold);
  });

  it('persists only diff overrides to storage and restores cleanly', () => {
    const storage = createMemoryStorage();
    const modified = sanitizeConfig({
      economy: { mineBaseTurns: 42 },
      audio: { masterMute: true },
    });

    const diff = computeConfigDiff(modified);
    expect(diff).toEqual({
      audio: { masterMute: true },
      economy: { mineBaseTurns: 42 },
    });

    saveConfig(modified, storage);
    const loaded = loadConfig(storage);
    expect(loaded.economy.mineBaseTurns).toBe(42);
    expect(loaded.audio.masterMute).toBe(true);
    expect(loaded.economy.turnsPerSeason).toBe(DEFAULT_GAME_CONFIG.economy.turnsPerSeason);

    const reset = resetConfigSection(loaded, 'economy');
    expect(reset.economy.mineBaseTurns).toBe(DEFAULT_GAME_CONFIG.economy.mineBaseTurns);
    expect(reset.audio.masterMute).toBe(true);
  });

  it('applies presets, exports JSON, and validates imports cleanly', () => {
    expect(CONFIG_PRESETS.length).toBe(3);
    const cozy = sanitizeConfig(getPresetById('cozy').overrides);
    expect(cozy.economy.yieldMultipliers.food).toBe(1.5);
    expect(cozy.economy.mineBaseTurns).toBe(38);

    const json = exportConfigJson(cozy);
    const parsed = validateConfigJson(json);
    expect(parsed.valid).toBe(true);
    expect(parsed.config.economy.mineBaseTurns).toBe(38);

    const bad = validateConfigJson('{ not valid json');
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);
  });

  it('computes normalized spawn percentages summing to 100', () => {
    const pct = computeNormalizedPercentages({ a: 25, b: 25, c: 50, d: 0 });
    expect(pct.a).toBeCloseTo(25, 5);
    expect(pct.c).toBeCloseTo(50, 5);
    expect(pct.d).toBe(0);
    expect(pct.a + pct.b + pct.c + pct.d).toBeCloseTo(100, 5);
  });
});
