import type { ConfigPreset } from './types';

export const CONFIG_PRESETS: readonly ConfigPreset[] = [
  {
    id: 'classic',
    name: 'Classic Baseline',
    description: 'Faithful balanced village economy, seasonal rhythm, taxes, and hazards.',
    overrides: {},
  },
  {
    id: 'cozy',
    name: 'Cozy / Relaxed',
    description: 'Generous yields (1.5×), longer expeditions, gentler hazards, and lighter taxes.',
    overrides: {
      farmSpawns: {
        ratChance: { spring: 0.015, summer: 0.025, autumn: 0.025, winter: 0.01 },
        wolfChance: { spring: 0, summer: 0, autumn: 0.005, winter: 0.025 },
        banditChance: { spring: 0.005, summer: 0.005, autumn: 0.005, winter: 0.005 },
        winterFreezeChance: 0.08,
      },
      mineSpawns: {
        boulderChance: 0.035,
        gasChance: 0.02,
        caveInInterval: 18,
      },
      economy: {
        turnsPerSeason: 24,
        mineEntryFoodCost: 10,
        mineBaseTurns: 38,
        buildingCostMultiplier: 0.85,
        toolCostMultiplier: 0.8,
        workerCostMultiplier: 0.85,
        baseTaxPerLevel: 10,
        annualTaxGrowth: 0.15,
        yieldMultipliers: {
          food: 1.5,
          wood: 1.5,
          stone: 1.5,
          coal: 1.5,
          iron: 1.5,
          silver: 1.5,
          gems: 1.5,
          gold: 1.5,
        },
      },
      progression: {
        xpMultiplier: 1.25,
        ratActionInterval: 4,
        wolfActionInterval: 4,
        banditActionInterval: 4,
        gasSpreadInterval: 4,
      },
    },
  },
  {
    id: 'hardcore',
    name: 'Hardcore Taxman',
    description: 'Steeper annual taxes, tighter Mine turns, bolder predators, and harsher winters.',
    overrides: {
      farmSpawns: {
        ratChance: { spring: 0.045, summer: 0.08, autumn: 0.08, winter: 0.035 },
        wolfChance: { spring: 0.01, summer: 0.01, autumn: 0.03, winter: 0.095 },
        banditChance: { spring: 0.02, summer: 0.025, autumn: 0.025, winter: 0.02 },
        winterFreezeChance: 0.24,
      },
      mineSpawns: {
        boulderChance: 0.09,
        gasChance: 0.065,
        caveInInterval: 9,
        caveInMinBoulders: 1,
        caveInMaxBoulders: 3,
      },
      economy: {
        turnsPerSeason: 18,
        mineEntryFoodCost: 20,
        mineBaseTurns: 25,
        buildingCostMultiplier: 1.15,
        marketSpreadMultiplier: 1.3,
        baseTaxPerLevel: 24,
        annualTaxGrowth: 0.35,
      },
      progression: {
        ratActionInterval: 2,
        wolfHp: 3,
        wolfActionInterval: 2,
        banditActionInterval: 2,
        gasSpreadInterval: 2,
        gasDrainThreshold: 3,
      },
    },
  },
] as const;

export function getPresetById(id: ConfigPreset['id']): ConfigPreset {
  return CONFIG_PRESETS.find(p => p.id === id) ?? CONFIG_PRESETS[0];
}
