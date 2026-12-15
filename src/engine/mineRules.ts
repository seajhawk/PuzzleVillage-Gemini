import type { GameConfig, ResourceId } from '../config/types';
import {
  GRID_SIZE,
  TILE_META,
  applyGravityAndRefill,
  cloneGrid,
  collectOrthoAdjacentToSet,
  getChainTierBonus,
  getNextEvolutionKind,
  getOrthoNeighbors,
  hasValidMove,
  initSolvableGrid,
  isValidChain,
  reshuffleGrid,
  resolveChainOnGrid,
  type TileSpawner,
} from './gridEngine';
import { applyXpGain } from './progression';
import type { SeededRng } from './rng';
import type { ChainPreview } from './farmRules';
import {
  addResources,
  createEmptyResources,
  type EvolvedSpawnEvent,
  type GameState,
  type GridCoord,
  type HazardFeedbackEvent,
  type MineResourceTileKind,
  type MineRunState,
  type PartialResources,
  type Tile,
  type TileKind,
  type TileMoveEvent,
  type TileSpawnEvent,
  type ToolId,
} from './types';

export const MINE_RESOURCE_KINDS: readonly MineResourceTileKind[] = [
  'dirt',
  'stone',
  'coal',
  'iron',
  'silver',
  'gold_ore',
  'gem',
  'chest',
] as const;

const CHEST_FREE_TOOLS: readonly ToolId[] = ['pickaxe', 'bomb', 'key', 'lantern', 'vent_fan', 'pitchfork'];

export function getMineEntryFoodCost(config: GameConfig): number {
  return config.economy.mineEntryFoodCost;
}

export function getMineStartingTurns(state: GameState, config: GameConfig): number {
  const bakeryBonus = state.buildings.bakery * 5;
  const torchbearerBonus = state.equippedMineWorkers.includes('torchbearer') ? 5 : 0;
  return config.economy.mineBaseTurns + bakeryBonus + torchbearerBonus;
}

export function createMineTileSpawner(
  state: GameState,
  config: GameConfig,
  rng: SeededRng,
  options: { allowHazards?: boolean } = {},
): TileSpawner {
  const allowHazards = options.allowHazards ?? true;
  const base = config.mineSpawns.weights;

  const hasGeologist = state.equippedMineWorkers.includes('geologist');
  const hasLocksmith = state.equippedMineWorkers.includes('locksmith');
  const hasTorchbearer = state.equippedMineWorkers.includes('torchbearer');

  const chapelBoost = 1 + state.buildings.chapel * 0.2;
  const geoBoost = hasGeologist ? 1.3 : 1;
  const lockBoost = hasLocksmith ? 1.35 : 1;
  const watchtowerBoulderMult = Math.max(0.2, 1 - state.buildings.watchtower * 0.2);

  const entries: [MineResourceTileKind, number][] = [
    ['dirt', base.dirt],
    ['stone', base.stone],
    ['coal', base.coal],
    ['iron', base.iron],
    ['silver', base.silver * geoBoost],
    ['gold_ore', base.gold_ore * geoBoost],
    ['gem', base.gem * chapelBoost * geoBoost],
    ['chest', base.chest * chapelBoost * lockBoost],
  ];

  const boulderChance = allowHazards ? config.mineSpawns.boulderChance * watchtowerBoulderMult : 0;
  const gasChance = allowHazards ? config.mineSpawns.gasChance : 0;
  const gasInterval = config.progression.gasSpreadInterval + (hasTorchbearer ? 2 : 0);

  return (): Tile => {
    const id = state.mine ? state.mine.nextTileId++ : Math.floor(rng.next() * 1e9);
    const roll = rng.next();
    if (roll < boulderChance) {
      return {
        id,
        kind: 'boulder',
        hp: config.progression.boulderHp,
        maxHp: config.progression.boulderHp,
      };
    }
    if (roll < boulderChance + gasChance) {
      return {
        id,
        kind: 'gas',
        countdown: gasInterval,
      };
    }

    const kind = rng.weightedPick(entries);
    if (kind === 'chest') {
      return {
        id,
        kind: 'chest',
        lockHits: config.progression.chestUnlockHits,
        maxLockHits: config.progression.chestUnlockHits,
      };
    }
    return { id, kind };
  };
}

export function startMineExpedition(
  state: GameState,
  config: GameConfig,
  rng: SeededRng,
): { ok: true; mine: MineRunState } | { ok: false; reason: string } {
  const foodCost = getMineEntryFoodCost(config);
  if (state.resources.food < foodCost) {
    return { ok: false, reason: `Need ${foodCost} Food to enter the Mine.` };
  }

  state.resources.food -= foodCost;
  const maxTurns = getMineStartingTurns(state, config);
  const mine: MineRunState = {
    active: true,
    grid: [],
    nextTileId: 1,
    turnsRemaining: maxTurns,
    maxTurns,
    turnsTaken: 0,
    depth: 1,
    runHarvest: createEmptyResources(),
    runXp: 0,
    chestsOpened: 0,
    bouldersBroken: 0,
    gasCleared: 0,
    toolsFound: {},
    caveInCounter: 0,
    freeBombGranted: false,
  };
  state.mine = mine;

  // Demolitionist grants 1 free Bomb at start of every Mine expedition
  if (state.equippedMineWorkers.includes('demolitionist')) {
    state.tools.bomb = (state.tools.bomb ?? 0) + 1;
    mine.freeBombGranted = true;
  }

  const spawner = createMineTileSpawner(state, config, rng, { allowHazards: true });
  mine.grid = initSolvableGrid(spawner, rng, config.grid.minChainLength, 'dirt');
  state.activeScreen = 'mine';
  state.rngState = rng.getState();

  return { ok: true, mine };
}

export function rollChestLoot(
  state: GameState,
  config: GameConfig,
  rng: SeededRng,
  bonusMultiplier = 1,
): { resources: PartialResources; xp: number; toolFound?: ToolId } {
  const locksmithMult = state.equippedMineWorkers.includes('locksmith') ? 1.3 : 1;
  const totalMult = bonusMultiplier * locksmithMult;

  const gold = Math.round(rng.int(28, 65) * totalMult * config.economy.yieldMultipliers.gold);
  const resources: PartialResources = { gold };

  const rareRoll = rng.next();
  if (rareRoll < 0.28) {
    resources.gems = Math.max(1, Math.round(1 * bonusMultiplier * config.economy.yieldMultipliers.gems));
  } else if (rareRoll < 0.62) {
    resources.silver = Math.max(1, Math.round(rng.int(3, 6) * totalMult * config.economy.yieldMultipliers.silver));
  } else {
    resources.iron = Math.max(1, Math.round(rng.int(4, 8) * totalMult * config.economy.yieldMultipliers.iron));
  }

  let toolFound: ToolId | undefined;
  if (rng.chance(0.28)) {
    toolFound = rng.pick(CHEST_FREE_TOOLS);
  }

  return {
    resources,
    xp: Math.round(35 * bonusMultiplier),
    toolFound,
  };
}

export function computeMineTileHarvest(
  state: GameState,
  kind: TileKind,
  count: number,
  chainMultiplier: number,
  config: GameConfig,
): { resources: PartialResources; xp: number } {
  const meta = TILE_META[kind];
  const hasMiner = state.equippedMineWorkers.includes('miner');
  const treasuryGoldMult = 1 + state.buildings.treasury * 0.1;

  const resources: PartialResources = {};
  for (const resKey of Object.keys(meta.baseYield) as ResourceId[]) {
    const basePerTile = meta.baseYield[resKey] ?? 0;
    if (basePerTile <= 0) continue;

    let amount = basePerTile * count * chainMultiplier * config.economy.yieldMultipliers[resKey];
    if ((resKey === 'stone' || resKey === 'iron') && hasMiner) {
      amount *= 1.25;
    }
    if (resKey === 'gold') {
      amount *= treasuryGoldMult;
    }

    const rounded = Math.round(amount);
    if (rounded > 0) {
      resources[resKey] = (resources[resKey] ?? 0) + rounded;
    }
  }

  const xp = Math.round(meta.baseXp * count * chainMultiplier);
  return { resources, xp };
}

export function previewMineChain(
  state: GameState,
  chain: readonly GridCoord[],
  config: GameConfig,
): ChainPreview {
  if (!state.mine || chain.length === 0) {
    return { valid: false, tileKind: null, length: 0, tier: 'normal', yield: {}, xp: 0, evolvedKind: null, evolvedCount: 0 };
  }
  const first = state.mine.grid[chain[0].row]?.[chain[0].col];
  if (!first) {
    return { valid: false, tileKind: null, length: 0, tier: 'normal', yield: {}, xp: 0, evolvedKind: null, evolvedCount: 0 };
  }
  const valid = isValidChain(state.mine.grid, chain, config.grid.minChainLength);
  const tierBonus = getChainTierBonus(chain.length, config, state.buildings.workshop);
  const { resources, xp } = computeMineTileHarvest(state, first.kind, chain.length, tierBonus.yieldMultiplier, config);
  const evolvedKind = getNextEvolutionKind(first.kind, tierBonus.skipTier);
  return {
    valid,
    tileKind: first.kind,
    length: chain.length,
    tier: tierBonus.tier,
    yield: resources,
    xp,
    evolvedKind,
    evolvedCount: evolvedKind ? tierBonus.evolvedSpawnCount : 0,
  };
}

export interface MineTurnResult {
  clearedKind: TileKind;
  clearedCoords: GridCoord[];
  evolvedSpawns: EvolvedSpawnEvent[];
  movedTiles: TileMoveEvent[];
  spawnedTiles: TileSpawnEvent[];
  gainedResources: PartialResources;
  toolsFound: ToolId[];
  xpAdded: number;
  leveledUp: boolean;
  newLevel: number;
  tier: 'normal' | 'medium' | 'long';
  hazardEvents: HazardFeedbackEvent[];
  megaChestTriggered: boolean;
  caveInTriggered: boolean;
  gasTurnDrained: boolean;
  reshuffled: boolean;
  expeditionEnded: boolean;
}

export function executeMineTurn(
  state: GameState,
  chain: readonly GridCoord[],
  config: GameConfig,
  rng: SeededRng,
): MineTurnResult {
  if (!state.mine || !state.mine.active) {
    throw new Error('No active Mine expedition');
  }
  const mine = state.mine;
  if (!isValidChain(mine.grid, chain, config.grid.minChainLength)) {
    throw new Error('Invalid Mine chain');
  }

  const hazardEvents: HazardFeedbackEvent[] = [];
  const toolsFound: ToolId[] = [];
  let bonusResources: PartialResources = {};
  let bonusXp = 0;

  const hasDemolitionist = state.equippedMineWorkers.includes('demolitionist');
  const hasGeologist = state.equippedMineWorkers.includes('geologist');
  const hasTorchbearer = state.equippedMineWorkers.includes('torchbearer');
  const gasInterval = config.progression.gasSpreadInterval + (hasTorchbearer ? 2 : 0);

  // Track pre-existing gas tiles so freshly spawned gas doesn't tick on turn 0
  const existingGasIds = new Set<number>();
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (mine.grid[r][c].kind === 'gas') existingGasIds.add(mine.grid[r][c].id);
    }
  }

  // 1. Pre-gravity orthogonal neighbor effects: disperse Gas, pry Chests, chip Boulders (if Demolitionist)
  const workingGrid = cloneGrid(mine.grid);
  const orthoNeighbors = collectOrthoAdjacentToSet(chain);
  const clearedNeighborIds = new Set<number>();

  for (const n of orthoNeighbors) {
    const t = workingGrid[n.row][n.col];
    if (t.kind === 'gas') {
      clearedNeighborIds.add(t.id);
      mine.gasCleared++;
      state.stats.gasCleared++;
      bonusXp += TILE_META.gas.baseXp;
      hazardEvents.push({ kind: 'defeat', coord: n, tileKind: 'gas', text: 'Gas dispersed!' });
    } else if (t.kind === 'chest') {
      t.lockHits = (t.lockHits ?? config.progression.chestUnlockHits) - 1;
      if (t.lockHits <= 0) {
        clearedNeighborIds.add(t.id);
        const loot = rollChestLoot(state, config, rng, 1);
        for (const rk of Object.keys(loot.resources) as ResourceId[]) {
          bonusResources[rk] = (bonusResources[rk] ?? 0) + (loot.resources[rk] ?? 0);
        }
        bonusXp += loot.xp;
        mine.chestsOpened++;
        state.stats.chestsOpened++;
        if (loot.toolFound) {
          state.tools[loot.toolFound] = (state.tools[loot.toolFound] ?? 0) + 1;
          mine.toolsFound[loot.toolFound] = (mine.toolsFound[loot.toolFound] ?? 0) + 1;
          toolsFound.push(loot.toolFound);
        }
        hazardEvents.push({
          kind: 'chest_open',
          coord: n,
          tileKind: 'chest',
          text: 'Chest opened!',
          resources: loot.resources,
          toolFound: loot.toolFound,
        });
      } else {
        hazardEvents.push({
          kind: 'chest_hit',
          coord: n,
          tileKind: 'chest',
          text: `Lock (${t.lockHits} left)`,
        });
      }
    } else if (t.kind === 'boulder' && hasDemolitionist) {
      t.hp = (t.hp ?? config.progression.boulderHp) - 1;
      if (t.hp <= 0) {
        clearedNeighborIds.add(t.id);
        mine.bouldersBroken++;
        state.stats.bouldersBroken++;
        bonusResources.stone = (bonusResources.stone ?? 0) + 2;
        bonusXp += TILE_META.boulder.baseXp;
        hazardEvents.push({ kind: 'defeat', coord: n, tileKind: 'boulder', text: 'Boulder shattered!' });
      } else {
        hazardEvents.push({ kind: 'damage', coord: n, tileKind: 'boulder', text: `Chipped (${t.hp} HP)` });
      }
    }
  }

  // 2. Resolve chain evolution, gravity & refill
  const spawner = createMineTileSpawner(state, config, rng, { allowHazards: true });
  const chainRes = resolveChainOnGrid(workingGrid, chain, config, spawner, {
    workshopLevel: state.buildings.workshop,
    allocateId: () => mine.nextTileId++,
  });

  let grid = chainRes.grid;
  const movedTiles = [...chainRes.movedTiles];
  const spawnedTiles = [...chainRes.spawnedTiles];

  if (clearedNeighborIds.size > 0) {
    const sparse: (Tile | null)[][] = grid.map(row =>
      row.map(t => (clearedNeighborIds.has(t.id) ? null : { ...t })),
    );
    const drop = applyGravityAndRefill(sparse, spawner);
    grid = drop.grid;
    movedTiles.push(...drop.movedTiles);
    spawnedTiles.push(...drop.spawnedTiles);
  }

  // 3. Calculate chain yields (+ Mega Chest jackpot / Dirt reveal bonus)
  const harvest = computeMineTileHarvest(
    state,
    chainRes.clearedKind,
    chain.length,
    chainRes.tierBonus.yieldMultiplier,
    config,
  );
  const gainedResources: PartialResources = { ...harvest.resources };

  let megaChestTriggered = false;
  if (chainRes.clearedKind === 'chest') {
    megaChestTriggered = true;
    const jackpot = rollChestLoot(state, config, rng, 2.5 + (chain.length - 3) * 0.5);
    for (const rk of Object.keys(jackpot.resources) as ResourceId[]) {
      gainedResources[rk] = (gainedResources[rk] ?? 0) + (jackpot.resources[rk] ?? 0);
    }
    bonusXp += jackpot.xp;
    mine.chestsOpened += chain.length;
    state.stats.chestsOpened += chain.length;
    state.stats.megaChestsOpened++;
    if (jackpot.toolFound) {
      state.tools[jackpot.toolFound] = (state.tools[jackpot.toolFound] ?? 0) + 1;
      mine.toolsFound[jackpot.toolFound] = (mine.toolsFound[jackpot.toolFound] ?? 0) + 1;
      toolsFound.push(jackpot.toolFound);
    }
    hazardEvents.push({
      kind: 'chest_open',
      coord: chain[chain.length - 1],
      tileKind: 'chest',
      text: 'MEGA CHEST JACKPOT!',
      resources: jackpot.resources,
      toolFound: jackpot.toolFound,
    });
  } else if (chainRes.clearedKind === 'dirt') {
    // Dirt clearing rolls bonus chance to reveal Coal
    const revealChance = hasGeologist ? 0.28 : 0.16;
    if (rng.chance(revealChance)) {
      gainedResources.coal = (gainedResources.coal ?? 0) + 2;
    }
  }

  for (const rk of Object.keys(bonusResources) as ResourceId[]) {
    gainedResources[rk] = (gainedResources[rk] ?? 0) + (bonusResources[rk] ?? 0);
  }

  if ((gainedResources.gems ?? 0) > 0) {
    state.stats.gemsUnearthed += gainedResources.gems ?? 0;
  }
  for (const ev of chainRes.evolvedSpawns) {
    if (ev.tile.kind === 'gem') state.stats.gemsUnearthed++;
  }

  state.resources = addResources(state.resources, gainedResources);
  mine.runHarvest = addResources(mine.runHarvest, gainedResources);
  state.stats.totalHarvested = addResources(state.stats.totalHarvested, gainedResources);

  // 4. Poison Gas tick & spread + drain check
  const spreadCoords: GridCoord[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const tile = grid[r][c];
      if (tile.kind !== 'gas' || !existingGasIds.has(tile.id)) continue;
      tile.countdown = (tile.countdown ?? gasInterval) - 1;
      if (tile.countdown <= 0) {
        tile.countdown = gasInterval;
        const dirtNeighbors = getOrthoNeighbors({ row: r, col: c }).filter(
          n => grid[n.row][n.col].kind === 'dirt',
        );
        if (dirtNeighbors.length > 0) {
          spreadCoords.push(rng.pick(dirtNeighbors));
        }
      }
    }
  }
  for (const sc of spreadCoords) {
    if (grid[sc.row][sc.col].kind === 'dirt') {
      grid[sc.row][sc.col] = {
        id: mine.nextTileId++,
        kind: 'gas',
        countdown: gasInterval,
      };
      hazardEvents.push({ kind: 'hazard_act', coord: sc, tileKind: 'gas', text: 'Gas spread!' });
    }
  }

  let gasCount = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c].kind === 'gas') gasCount++;
    }
  }

  // 5. Turn countdown, Gas drain, and Cave-In check
  mine.turnsTaken++;
  mine.turnsRemaining = Math.max(0, mine.turnsRemaining - 1);
  mine.depth = 1 + Math.floor(mine.turnsTaken / 5);

  let gasTurnDrained = false;
  if (gasCount >= config.progression.gasDrainThreshold && mine.turnsRemaining > 0) {
    mine.turnsRemaining = Math.max(0, mine.turnsRemaining - 1);
    gasTurnDrained = true;
    hazardEvents.push({
      kind: 'gas_drain',
      coord: { row: 0, col: 0 },
      tileKind: 'gas',
      text: `Toxic fumes! -1 Turn (${gasCount} Gas)`,
    });
  }

  let caveInTriggered = false;
  mine.caveInCounter++;
  const effectiveCaveInInterval = config.mineSpawns.caveInInterval + state.buildings.watchtower * 3;
  if (mine.turnsRemaining > 0 && mine.caveInCounter >= effectiveCaveInInterval) {
    mine.caveInCounter = 0;
    const watchtowerSave = state.buildings.watchtower * 0.2;
    if (!rng.chance(watchtowerSave) && config.mineSpawns.caveInMaxBoulders > 0) {
      caveInTriggered = true;
      const dropCount = rng.int(config.mineSpawns.caveInMinBoulders, config.mineSpawns.caveInMaxBoulders);
      const topCols = rng.shuffle([0, 1, 2, 3, 4, 5]);
      let dropped = 0;
      for (const col of topCols) {
        if (dropped >= dropCount) break;
        const cur = grid[0][col];
        if (cur.kind !== 'boulder' && cur.kind !== 'chest' && cur.kind !== 'gem') {
          grid[0][col] = {
            id: mine.nextTileId++,
            kind: 'boulder',
            hp: config.progression.boulderHp,
            maxHp: config.progression.boulderHp,
          };
          hazardEvents.push({
            kind: 'cave_in',
            coord: { row: 0, col },
            tileKind: 'boulder',
            text: 'Cave-In!',
          });
          dropped++;
        }
      }
    }
  }

  // 6. Deadlock auto-reshuffle
  let reshuffled = false;
  if (mine.turnsRemaining > 0 && !hasValidMove(grid, config.grid.minChainLength)) {
    const res = reshuffleGrid(grid, rng, config.grid.minChainLength, 'dirt');
    grid = res.grid;
    reshuffled = res.reshuffled;
  }

  mine.grid = grid;

  // 7. Apply XP & stats
  const xpResult = applyXpGain(state, harvest.xp + bonusXp, config);
  mine.runXp += xpResult.xpAdded;
  state.stats.totalTurnsPlayed++;
  state.stats.mineTurnsPlayed++;
  state.stats.chainsMade++;
  if (chain.length > state.stats.longestChain) {
    state.stats.longestChain = chain.length;
  }

  const expeditionEnded = mine.turnsRemaining <= 0;
  if (expeditionEnded) {
    mine.active = false;
    state.stats.mineExpeditionsCompleted++;
  }

  state.rngState = rng.getState();

  return {
    clearedKind: chainRes.clearedKind,
    clearedCoords: [...chain],
    evolvedSpawns: chainRes.evolvedSpawns,
    movedTiles,
    spawnedTiles,
    gainedResources,
    toolsFound,
    xpAdded: xpResult.xpAdded,
    leveledUp: xpResult.leveledUp,
    newLevel: xpResult.newLevel,
    tier: chainRes.tierBonus.tier,
    hazardEvents,
    megaChestTriggered,
    caveInTriggered,
    gasTurnDrained,
    reshuffled,
    expeditionEnded,
  };
}
