import type { GameConfig, ResourceId } from '../config/types';
import { createInitialFarmRunState } from './farmRules';
import { applyXpGain } from './progression';
import { SeededRng } from './rng';
import { TOOL_CATALOG } from './toolsEngine';
import {
  addResources,
  createEmptyResources,
  hasResources,
  subtractResources,
  type BoardMode,
  type BuildingId,
  type GameState,
  type PartialResources,
  type ToolId,
  type WorkerId,
} from './types';

export interface BuildingDefinition {
  id: BuildingId;
  name: string;
  maxLevel: number;
  description: string;
  stageNames?: readonly string[];
  minRulerLevel: readonly number[];
  costs: readonly PartialResources[];
  plotPos: { x: number; y: number };
  bonusForLevel: (level: number) => string;
}

export const BUILDING_IDS: readonly BuildingId[] = [
  'cottage',
  'granary',
  'lumber_mill',
  'windmill',
  'bakery',
  'blacksmith',
  'market',
  'tavern',
  'watchtower',
  'chapel',
  'treasury',
  'workshop',
  'castle',
] as const;

export const BUILDING_CATALOG: Record<BuildingId, BuildingDefinition> = {
  cottage: {
    id: 'cottage',
    name: 'Cottage',
    maxLevel: 5,
    description: 'Expands active Worker slots (at Lv 1, 3, 5) and boosts all XP gain by +10% per level.',
    minRulerLevel: [1, 2, 4, 7, 10],
    costs: [
      { wood: 14, food: 10 },
      { wood: 26, stone: 14, gold: 25 },
      { wood: 42, stone: 28, iron: 6, gold: 60 },
      { wood: 65, stone: 48, iron: 14, gold: 120 },
      { wood: 95, stone: 75, iron: 24, silver: 8, gold: 220 },
    ],
    plotPos: { x: 0.17, y: 0.66 },
    bonusForLevel: lv => {
      const slots = (lv >= 1 ? 1 : 0) + (lv >= 3 ? 1 : 0) + (lv >= 5 ? 1 : 0);
      return `+${slots} Worker slot${slots === 1 ? '' : 's'}, +${lv * 10}% XP`;
    },
  },
  granary: {
    id: 'granary',
    name: 'Granary',
    maxLevel: 5,
    description: 'Stores harvests efficiently, increasing Farm Food yield by +15% per level.',
    minRulerLevel: [1, 2, 4, 6, 9],
    costs: [
      { wood: 16, food: 12 },
      { wood: 28, stone: 16, gold: 25 },
      { wood: 44, stone: 30, iron: 6, gold: 55 },
      { wood: 64, stone: 46, iron: 12, gold: 110 },
      { wood: 90, stone: 70, iron: 20, silver: 6, gold: 190 },
    ],
    plotPos: { x: 0.31, y: 0.72 },
    bonusForLevel: lv => `+${lv * 15}% Farm Food yield`,
  },
  lumber_mill: {
    id: 'lumber_mill',
    name: 'Lumber Mill',
    maxLevel: 5,
    description: 'Boosts Wood yield by +15% and Bush/Tree spawn weight by +10% per level.',
    minRulerLevel: [1, 3, 5, 7, 10],
    costs: [
      { wood: 18, stone: 8 },
      { wood: 30, stone: 20, gold: 30 },
      { wood: 48, stone: 34, iron: 8, gold: 65 },
      { wood: 70, stone: 52, iron: 16, gold: 125 },
      { wood: 100, stone: 78, iron: 26, silver: 6, gold: 210 },
    ],
    plotPos: { x: 0.13, y: 0.48 },
    bonusForLevel: lv => `+${lv * 15}% Wood yield, +${lv * 10}% Wood spawns`,
  },
  windmill: {
    id: 'windmill',
    name: 'Windmill',
    maxLevel: 3,
    description: 'Increases Grass→Wheat upgrade chance and adds +1 bonus Food per Wheat chain.',
    minRulerLevel: [2, 5, 8],
    costs: [
      { wood: 24, stone: 16, food: 18 },
      { wood: 44, stone: 34, iron: 8, gold: 60 },
      { wood: 72, stone: 58, iron: 18, silver: 6, gold: 150 },
    ],
    plotPos: { x: 0.25, y: 0.39 },
    bonusForLevel: lv => `+${lv * 12}% Grass→Wheat, +${lv} Food/Wheat chain`,
  },
  bakery: {
    id: 'bakery',
    name: 'Bakery',
    maxLevel: 5,
    description: 'Packs hearty rations: +5 starting turns per Mine expedition per level.',
    minRulerLevel: [1, 3, 5, 8, 11],
    costs: [
      { wood: 14, stone: 14, food: 16 },
      { wood: 26, stone: 26, coal: 10, gold: 35 },
      { wood: 40, stone: 42, coal: 20, iron: 8, gold: 75 },
      { wood: 60, stone: 62, coal: 32, iron: 16, gold: 140 },
      { wood: 88, stone: 90, coal: 48, iron: 26, silver: 8, gold: 230 },
    ],
    plotPos: { x: 0.45, y: 0.74 },
    bonusForLevel: lv => `+${lv * 5} Mine expedition turns`,
  },
  blacksmith: {
    id: 'blacksmith',
    name: 'Blacksmith',
    maxLevel: 5,
    description: 'Unlocks Tool crafting recipes and reduces crafting costs by 10% per level.',
    minRulerLevel: [1, 3, 5, 7, 10],
    costs: [
      { wood: 16, stone: 18, gold: 20 },
      { wood: 28, stone: 30, coal: 12, iron: 6, gold: 45 },
      { wood: 42, stone: 46, coal: 22, iron: 14, gold: 90 },
      { wood: 62, stone: 66, coal: 34, iron: 24, silver: 8, gold: 160 },
      { wood: 86, stone: 92, coal: 48, iron: 36, silver: 16, gems: 1, gold: 260 },
    ],
    plotPos: { x: 0.62, y: 0.69 },
    bonusForLevel: lv => `Unlocks Lv ${lv} Tools, -${Math.min(50, lv * 10)}% craft cost`,
  },
  market: {
    id: 'market',
    name: 'Market',
    maxLevel: 3,
    description: 'Unlocks buying & selling all resources for Gold; higher levels give fairer rates.',
    minRulerLevel: [2, 5, 9],
    costs: [
      { wood: 22, stone: 14, gold: 30 },
      { wood: 45, stone: 34, iron: 10, gold: 90 },
      { wood: 74, stone: 60, iron: 22, silver: 12, gold: 210 },
    ],
    plotPos: { x: 0.50, y: 0.56 },
    bonusForLevel: lv => (lv === 0 ? 'Locked' : `Trading unlocked (Tier ${lv} rates)`),
  },
  tavern: {
    id: 'tavern',
    name: 'Tavern',
    maxLevel: 5,
    description: 'Recruit skilled Farm & Mine Workers. Each level unlocks 2 new specialists.',
    minRulerLevel: [1, 3, 5, 8, 11],
    costs: [
      { wood: 20, stone: 12, food: 18, gold: 25 },
      { wood: 34, stone: 24, food: 30, gold: 60 },
      { wood: 52, stone: 40, iron: 10, food: 45, gold: 115 },
      { wood: 74, stone: 60, iron: 20, silver: 8, gold: 195 },
      { wood: 102, stone: 84, iron: 32, silver: 16, gems: 1, gold: 310 },
    ],
    plotPos: { x: 0.36, y: 0.54 },
    bonusForLevel: lv => `Unlocks ${lv * 2}/10 Tavern Workers`,
  },
  watchtower: {
    id: 'watchtower',
    name: 'Watchtower',
    maxLevel: 3,
    description: 'Reduces Rat, Wolf, Bandit & Cave-In rates by 20%/lv. Lv 2+ blocks Bandits completely.',
    minRulerLevel: [2, 5, 8],
    costs: [
      { wood: 22, stone: 24, gold: 35 },
      { wood: 40, stone: 48, iron: 12, gold: 85 },
      { wood: 66, stone: 78, iron: 26, silver: 10, gold: 185 },
    ],
    plotPos: { x: 0.82, y: 0.44 },
    bonusForLevel: lv => `-${lv * 20}% hazards${lv >= 2 ? ' (Bandits blocked!)' : ''}`,
  },
  chapel: {
    id: 'chapel',
    name: 'Chapel',
    maxLevel: 3,
    description: 'Blesses expeditions: +20% Treasure Chest and Gem spawn weights per level.',
    minRulerLevel: [3, 6, 10],
    costs: [
      { wood: 24, stone: 30, gold: 55 },
      { wood: 44, stone: 56, iron: 12, silver: 8, gold: 130 },
      { wood: 70, stone: 88, iron: 24, silver: 18, gems: 1, gold: 260 },
    ],
    plotPos: { x: 0.68, y: 0.45 },
    bonusForLevel: lv => `+${lv * 20}% Chest & Gem spawns`,
  },
  treasury: {
    id: 'treasury',
    name: 'Treasury',
    maxLevel: 3,
    description: 'Reduces Annual Taxes by 15%/lv and boosts Gold earned from matches by +10%/lv.',
    minRulerLevel: [3, 6, 9],
    costs: [
      { stone: 32, iron: 10, gold: 70 },
      { stone: 58, iron: 22, silver: 10, gold: 165 },
      { stone: 92, iron: 36, silver: 22, gems: 2, gold: 320 },
    ],
    plotPos: { x: 0.77, y: 0.64 },
    bonusForLevel: lv => `-${lv * 15}% Annual Taxes, +${lv * 10}% Gold`,
  },
  workshop: {
    id: 'workshop',
    name: 'Workshop',
    maxLevel: 3,
    description: 'Boosts 6+ chain multipliers by +15%/lv and adds +1 Toolbelt slot per level.',
    minRulerLevel: [3, 6, 10],
    costs: [
      { wood: 28, stone: 24, coal: 14, iron: 8, gold: 60 },
      { wood: 50, stone: 46, coal: 28, iron: 18, silver: 8, gold: 145 },
      { wood: 80, stone: 74, coal: 44, iron: 32, silver: 18, gems: 1, gold: 280 },
    ],
    plotPos: { x: 0.56, y: 0.42 },
    bonusForLevel: lv => `+${lv * 15}% long chains, +${lv} Toolbelt slot${lv === 1 ? '' : 's'}`,
  },
  castle: {
    id: 'castle',
    name: 'The Castle',
    maxLevel: 3,
    stageNames: ['Castle Keep', 'Grand Walls', 'Royal Castle'],
    description: 'The crowning monument of Puzzle Village. Complete all 3 stages to win the realm!',
    minRulerLevel: [5, 8, 12],
    costs: [
      { wood: 90, stone: 120, iron: 30, silver: 10, gold: 300 },
      { wood: 140, stone: 190, iron: 55, silver: 25, gems: 3, gold: 600 },
      { wood: 210, stone: 280, iron: 85, silver: 45, gems: 7, gold: 1000 },
    ],
    plotPos: { x: 0.49, y: 0.24 },
    bonusForLevel: lv =>
      lv === 0
        ? 'Unbuilt Monument'
        : lv === 1
          ? 'Stage 1/3: Keep Standing'
          : lv === 2
            ? 'Stage 2/3: Grand Walls Fortified'
            : 'Stage 3/3: Royal Castle Complete!',
  },
};

export interface WorkerDefinition {
  id: WorkerId;
  mode: BoardMode;
  name: string;
  title: string;
  description: string;
  tavernLevelRequired: number;
  hireCost: PartialResources;
}

export const WORKER_IDS: readonly WorkerId[] = [
  'farmer',
  'woodcutter',
  'shepherd',
  'hunter',
  'tax_advisor',
  'miner',
  'geologist',
  'demolitionist',
  'torchbearer',
  'locksmith',
] as const;

export const WORKER_CATALOG: Record<WorkerId, WorkerDefinition> = {
  farmer: {
    id: 'farmer',
    mode: 'farm',
    name: 'Farmer',
    title: 'Field Steward',
    description: '+20% Wheat spawn weight & +20% Food from Grass and Wheat.',
    tavernLevelRequired: 1,
    hireCost: { gold: 45, food: 25 },
  },
  woodcutter: {
    id: 'woodcutter',
    mode: 'farm',
    name: 'Woodcutter',
    title: 'Timber Foreman',
    description: '+25% Bush/Tree spawn weight & +25% Wood yield.',
    tavernLevelRequired: 2,
    hireCost: { gold: 75, food: 35 },
  },
  shepherd: {
    id: 'shepherd',
    mode: 'farm',
    name: 'Shepherd',
    title: 'Flock Keeper',
    description: '+25% Chicken/Pig/Cow Food yield & bonus direct Chicken spawns.',
    tavernLevelRequired: 3,
    hireCost: { gold: 120, food: 50 },
  },
  hunter: {
    id: 'hunter',
    mode: 'farm',
    name: 'Hunter',
    title: 'Border Warden',
    description: 'Automatically deals 1 damage to a random Rat, Wolf, or Bandit every 2 turns.',
    tavernLevelRequired: 4,
    hireCost: { gold: 175, food: 65 },
  },
  tax_advisor: {
    id: 'tax_advisor',
    mode: 'farm',
    name: 'Tax Advisor',
    title: 'Royal Scribe',
    description: '-15% Annual Tax bill & +15% Gold from Farm chains.',
    tavernLevelRequired: 5,
    hireCost: { gold: 240, food: 80 },
  },
  miner: {
    id: 'miner',
    mode: 'mine',
    name: 'Miner',
    title: 'Vein Digger',
    description: '+25% Stone & Iron yields on Mine expeditions.',
    tavernLevelRequired: 1,
    hireCost: { gold: 50, food: 30 },
  },
  geologist: {
    id: 'geologist',
    mode: 'mine',
    name: 'Geologist',
    title: 'Ore Assayer',
    description: '+30% Silver, Gold Ore & Gem spawns plus higher Dirt reveal chance.',
    tavernLevelRequired: 2,
    hireCost: { gold: 90, food: 40 },
  },
  demolitionist: {
    id: 'demolitionist',
    mode: 'mine',
    name: 'Demolitionist',
    title: 'Powder Sapper',
    description: 'Grants 1 free Bomb each Mine run; adjacent matches chip Boulders.',
    tavernLevelRequired: 3,
    hireCost: { gold: 145, food: 55 },
  },
  torchbearer: {
    id: 'torchbearer',
    mode: 'mine',
    name: 'Torchbearer',
    title: 'Deep Scout',
    description: '+5 Mine turns & slows Poison Gas spread by +2 turns.',
    tavernLevelRequired: 4,
    hireCost: { gold: 190, food: 65 },
  },
  locksmith: {
    id: 'locksmith',
    mode: 'mine',
    name: 'Locksmith',
    title: 'Vault Cracker',
    description: '+35% Treasure Chest spawn weight & +30% Chest loot value.',
    tavernLevelRequired: 5,
    hireCost: { gold: 250, food: 85 },
  },
};

export const TRADEABLE_RESOURCES: readonly Exclude<ResourceId, 'gold'>[] = [
  'food',
  'wood',
  'stone',
  'coal',
  'iron',
  'silver',
  'gems',
] as const;

const BASE_MARKET_VALUE: Record<Exclude<ResourceId, 'gold'>, number> = {
  food: 2,
  wood: 3,
  stone: 3,
  coal: 5,
  iron: 9,
  silver: 16,
  gems: 55,
};

export function createNewGameState(config: GameConfig, seed = Date.now() >>> 0): GameState {
  const rng = new SeededRng(seed);
  const buildings: Record<BuildingId, number> = {
    cottage: 0,
    granary: 0,
    lumber_mill: 0,
    windmill: 0,
    bakery: 0,
    blacksmith: 0,
    market: 0,
    tavern: 0,
    watchtower: 0,
    chapel: 0,
    treasury: 0,
    workshop: 0,
    castle: 0,
  };
  const tools: Record<ToolId, number> = {
    pitchfork: 1,
    sickle: 0,
    fertilizer: 0,
    shuffle_horn: 1,
    pickaxe: 1,
    bomb: 0,
    key: 0,
    lantern: 0,
    vent_fan: 0,
  };
  const farm = createInitialFarmRunState({ buildings, equippedFarmWorkers: [] }, config, rng);

  return {
    version: 1,
    seed,
    rngState: rng.getState(),
    resources: {
      food: 25,
      wood: 15,
      stone: 10,
      coal: 0,
      iron: 0,
      silver: 0,
      gems: 0,
      gold: 45,
    },
    xp: 0,
    rulerLevel: 1,
    buildings,
    hiredWorkers: [],
    equippedFarmWorkers: [],
    equippedMineWorkers: [],
    tools,
    equippedFarmTools: ['pitchfork', 'shuffle_horn'],
    equippedMineTools: ['pickaxe', 'bomb'],
    taxDebt: 0,
    everHadDebt: false,
    victoryAchieved: false,
    endlessMode: false,
    claimedQuests: [],
    unlockedTrophies: [],
    stats: {
      totalTurnsPlayed: 0,
      farmTurnsPlayed: 0,
      mineTurnsPlayed: 0,
      longestChain: 0,
      chainsMade: 0,
      totalHarvested: createEmptyResources(),
      cowsBred: 0,
      ancientTreesGrown: 0,
      gemsUnearthed: 0,
      chestsOpened: 0,
      megaChestsOpened: 0,
      ratsDefeated: 0,
      wolvesDefeated: 0,
      banditsDefeated: 0,
      bouldersBroken: 0,
      gasCleared: 0,
      toolsUsed: 0,
      toolsCrafted: 0,
      marketTrades: 0,
      mineExpeditionsCompleted: 0,
      yearsSurvived: 0,
      taxesPaidInFull: 0,
      buildingsConstructedOrUpgraded: 0,
    },
    farm,
    mine: null,
    activeScreen: 'title',
  };
}

export function getMaxWorkerSlots(state: GameState): number {
  const c = state.buildings.cottage;
  return 1 + (c >= 1 ? 1 : 0) + (c >= 3 ? 1 : 0) + (c >= 5 ? 1 : 0);
}

export function getMaxToolbeltSlots(state: GameState): number {
  return 2 + state.buildings.workshop;
}

function scaleCost(cost: PartialResources, mult: number): PartialResources {
  const out: PartialResources = {};
  for (const rk of Object.keys(cost) as ResourceId[]) {
    const val = cost[rk];
    if (typeof val === 'number' && val > 0) {
      out[rk] = Math.max(1, Math.round(val * mult));
    }
  }
  return out;
}

export function getBuildingUpgradeCost(
  buildingId: BuildingId,
  currentLevel: number,
  config: GameConfig,
): PartialResources | null {
  const def = BUILDING_CATALOG[buildingId];
  if (currentLevel >= def.maxLevel) return null;
  const base = def.costs[currentLevel];
  return scaleCost(base, config.economy.buildingCostMultiplier);
}

export function getBuildingMinRulerLevel(buildingId: BuildingId, currentLevel: number): number {
  const def = BUILDING_CATALOG[buildingId];
  return def.minRulerLevel[Math.min(currentLevel, def.minRulerLevel.length - 1)] ?? 1;
}

export function canUpgradeBuilding(
  state: GameState,
  buildingId: BuildingId,
  config: GameConfig,
): { ok: boolean; reason?: string; cost: PartialResources | null } {
  const def = BUILDING_CATALOG[buildingId];
  const level = state.buildings[buildingId];
  if (level >= def.maxLevel) return { ok: false, reason: 'Max level reached.', cost: null };

  const reqLevel = getBuildingMinRulerLevel(buildingId, level);
  const cost = getBuildingUpgradeCost(buildingId, level, config)!;
  if (state.rulerLevel < reqLevel) {
    return { ok: false, reason: `Requires Ruler Level ${reqLevel}.`, cost };
  }
  if (!hasResources(state.resources, cost)) {
    return { ok: false, reason: 'Not enough resources.', cost };
  }
  return { ok: true, cost };
}

export function upgradeBuilding(
  state: GameState,
  buildingId: BuildingId,
  config: GameConfig,
): { ok: boolean; reason?: string; newLevel?: number; xpAdded?: number; victoryTriggered?: boolean } {
  const check = canUpgradeBuilding(state, buildingId, config);
  if (!check.ok || !check.cost) {
    return { ok: false, reason: check.reason };
  }

  state.resources = subtractResources(state.resources, check.cost);
  const nextLevel = state.buildings[buildingId] + 1;
  state.buildings[buildingId] = nextLevel;
  state.stats.buildingsConstructedOrUpgraded++;

  const xpGrant = 25 + nextLevel * 20 + (buildingId === 'castle' ? 150 : 0);
  const xpRes = applyXpGain(state, xpGrant, config);

  let victoryTriggered = false;
  if (buildingId === 'castle' && nextLevel >= BUILDING_CATALOG.castle.maxLevel && !state.victoryAchieved) {
    state.victoryAchieved = true;
    victoryTriggered = true;
  }

  return {
    ok: true,
    newLevel: nextLevel,
    xpAdded: xpRes.xpAdded,
    victoryTriggered,
  };
}

export function getWorkerHireCost(workerId: WorkerId, config: GameConfig): PartialResources {
  return scaleCost(WORKER_CATALOG[workerId].hireCost, config.economy.workerCostMultiplier);
}

export function hireWorker(
  state: GameState,
  workerId: WorkerId,
  config: GameConfig,
): { ok: boolean; reason?: string } {
  const def = WORKER_CATALOG[workerId];
  if (state.hiredWorkers.includes(workerId)) {
    return { ok: false, reason: 'Already hired.' };
  }
  if (state.buildings.tavern < def.tavernLevelRequired) {
    return { ok: false, reason: `Requires Tavern Lv ${def.tavernLevelRequired}.` };
  }
  const cost = getWorkerHireCost(workerId, config);
  if (!hasResources(state.resources, cost)) {
    return { ok: false, reason: 'Not enough Gold or Food.' };
  }

  state.resources = subtractResources(state.resources, cost);
  state.hiredWorkers.push(workerId);

  // Auto-equip into the corresponding mode loadout if a slot is free
  const maxSlots = getMaxWorkerSlots(state);
  const targetList = def.mode === 'farm' ? state.equippedFarmWorkers : state.equippedMineWorkers;
  if (targetList.length < maxSlots && !targetList.includes(workerId)) {
    targetList.push(workerId);
  }
  applyXpGain(state, 20, config);
  return { ok: true };
}

export function toggleEquippedWorker(state: GameState, workerId: WorkerId): { ok: boolean; reason?: string; equipped: boolean } {
  if (!state.hiredWorkers.includes(workerId)) {
    return { ok: false, reason: 'Worker not hired yet.', equipped: false };
  }
  const def = WORKER_CATALOG[workerId];
  const list = def.mode === 'farm' ? state.equippedFarmWorkers : state.equippedMineWorkers;
  const idx = list.indexOf(workerId);
  if (idx >= 0) {
    list.splice(idx, 1);
    return { ok: true, equipped: false };
  }
  const maxSlots = getMaxWorkerSlots(state);
  if (list.length >= maxSlots) {
    return { ok: false, reason: `All ${maxSlots} Worker slots filled. Upgrade Cottage for more slots.`, equipped: false };
  }
  list.push(workerId);
  return { ok: true, equipped: true };
}

export function getToolCraftCost(toolId: ToolId, state: GameState, config: GameConfig): PartialResources {
  const smithDiscount = Math.max(0.5, 1 - state.buildings.blacksmith * 0.1);
  return scaleCost(TOOL_CATALOG[toolId].craftCost, smithDiscount * config.economy.toolCostMultiplier);
}

export function getToolBuyGoldPrice(toolId: ToolId, state: GameState, config: GameConfig): number {
  const smithDiscount = Math.max(0.75, 1 - state.buildings.blacksmith * 0.05);
  return Math.max(5, Math.round(TOOL_CATALOG[toolId].goldBuyPrice * smithDiscount * config.economy.toolCostMultiplier));
}

export function craftTool(
  state: GameState,
  toolId: ToolId,
  config: GameConfig,
): { ok: boolean; reason?: string } {
  const def = TOOL_CATALOG[toolId];
  if (state.buildings.blacksmith < def.smithLevelRequired) {
    return { ok: false, reason: `Requires Blacksmith Lv ${def.smithLevelRequired}.` };
  }
  const cost = getToolCraftCost(toolId, state, config);
  if (!hasResources(state.resources, cost)) {
    return { ok: false, reason: 'Not enough materials.' };
  }
  state.resources = subtractResources(state.resources, cost);
  state.tools[toolId] = (state.tools[toolId] ?? 0) + 1;
  state.stats.toolsCrafted++;

  const maxSlots = getMaxToolbeltSlots(state);
  const belt = def.mode === 'farm' ? state.equippedFarmTools : state.equippedMineTools;
  if (!belt.includes(toolId) && belt.length < maxSlots) {
    belt.push(toolId);
  }
  return { ok: true };
}

export function buyToolWithGold(
  state: GameState,
  toolId: ToolId,
  config: GameConfig,
): { ok: boolean; reason?: string } {
  const def = TOOL_CATALOG[toolId];
  if (state.buildings.blacksmith < def.smithLevelRequired) {
    return { ok: false, reason: `Requires Blacksmith Lv ${def.smithLevelRequired}.` };
  }
  const price = getToolBuyGoldPrice(toolId, state, config);
  if (state.resources.gold < price) {
    return { ok: false, reason: `Need ${price} Gold.` };
  }
  state.resources.gold -= price;
  state.tools[toolId] = (state.tools[toolId] ?? 0) + 1;
  state.stats.toolsCrafted++;

  const maxSlots = getMaxToolbeltSlots(state);
  const belt = def.mode === 'farm' ? state.equippedFarmTools : state.equippedMineTools;
  if (!belt.includes(toolId) && belt.length < maxSlots) {
    belt.push(toolId);
  }
  return { ok: true };
}

export function toggleEquippedTool(
  state: GameState,
  mode: BoardMode,
  toolId: ToolId,
): { ok: boolean; reason?: string; equipped: boolean } {
  if (TOOL_CATALOG[toolId].mode !== mode) {
    return { ok: false, reason: 'Tool belongs to the other mode.', equipped: false };
  }
  const belt = mode === 'farm' ? state.equippedFarmTools : state.equippedMineTools;
  const idx = belt.indexOf(toolId);
  if (idx >= 0) {
    belt.splice(idx, 1);
    return { ok: true, equipped: false };
  }
  const maxSlots = getMaxToolbeltSlots(state);
  if (belt.length >= maxSlots) {
    return { ok: false, reason: `All ${maxSlots} Toolbelt slots used. Upgrade Workshop for more.`, equipped: false };
  }
  belt.push(toolId);
  return { ok: true, equipped: true };
}

export interface MarketRate {
  resource: Exclude<ResourceId, 'gold'>;
  buyPrice: number;
  sellPrice: number;
}

export function getMarketRates(state: GameState, config: GameConfig): MarketRate[] {
  const lv = Math.max(1, state.buildings.market);
  const baseSpread = lv === 1 ? 0.35 : lv === 2 ? 0.24 : 0.14;
  const spread = Math.min(0.75, baseSpread * config.economy.marketSpreadMultiplier);
  const debtPenalty = state.taxDebt > 0 ? 0.8 : 1.0;

  return TRADEABLE_RESOURCES.map(resource => {
    const mid = BASE_MARKET_VALUE[resource];
    const buyPrice = Math.max(2, Math.ceil(mid * (1 + spread)));
    const sellPrice = Math.max(1, Math.floor(mid * (1 - spread) * debtPenalty));
    return { resource, buyPrice, sellPrice };
  });
}

export function tradeAtMarket(
  state: GameState,
  resource: Exclude<ResourceId, 'gold'>,
  action: 'buy' | 'sell',
  quantity: number,
  config: GameConfig,
): { ok: boolean; reason?: string; goldDelta: number } {
  if (state.buildings.market < 1) {
    return { ok: false, reason: 'Build the Market first.', goldDelta: 0 };
  }
  const qty = Math.max(1, Math.floor(quantity));
  const rate = getMarketRates(state, config).find(r => r.resource === resource)!;

  if (action === 'buy') {
    const totalCost = rate.buyPrice * qty;
    if (state.resources.gold < totalCost) {
      return { ok: false, reason: `Need ${totalCost} Gold.`, goldDelta: 0 };
    }
    state.resources.gold -= totalCost;
    state.resources = addResources(state.resources, { [resource]: qty });
    state.stats.marketTrades++;
    return { ok: true, goldDelta: -totalCost };
  }

  if (state.resources[resource] < qty) {
    return { ok: false, reason: `Not enough ${resource} to sell.`, goldDelta: 0 };
  }
  const totalGain = rate.sellPrice * qty;
  state.resources[resource] -= qty;
  state.resources.gold += totalGain;
  state.stats.marketTrades++;
  return { ok: true, goldDelta: totalGain };
}

export function resolveAnnualTaxDay(state: GameState): {
  ok: boolean;
  paidInFull: boolean;
  goldPaid: number;
  debtAdded: number;
} {
  const bill = state.farm.pendingTaxDay;
  if (!bill) {
    return { ok: false, paidInFull: false, goldPaid: 0, debtAdded: 0 };
  }

  if (state.resources.gold >= bill.amountDue) {
    state.resources.gold -= bill.amountDue;
    state.farm.royalBlessingActive = true;
    state.stats.taxesPaidInFull++;
    state.farm.pendingTaxDay = null;
    return { ok: true, paidInFull: true, goldPaid: bill.amountDue, debtAdded: 0 };
  }

  const paid = state.resources.gold;
  const remaining = bill.amountDue - paid;
  state.resources.gold = 0;
  state.taxDebt += remaining;
  state.everHadDebt = true;
  state.farm.royalBlessingActive = false;
  state.farm.pendingTaxDay = null;
  return { ok: true, paidInFull: false, goldPaid: paid, debtAdded: remaining };
}

export function payOffTaxDebt(state: GameState, maxAmount?: number): { ok: boolean; paid: number; remainingDebt: number } {
  if (state.taxDebt <= 0 || state.resources.gold <= 0) {
    return { ok: false, paid: 0, remainingDebt: state.taxDebt };
  }
  const cap = maxAmount !== undefined ? Math.min(maxAmount, state.taxDebt) : state.taxDebt;
  const paid = Math.min(state.resources.gold, cap);
  state.resources.gold -= paid;
  state.taxDebt -= paid;
  return { ok: true, paid, remainingDebt: state.taxDebt };
}
