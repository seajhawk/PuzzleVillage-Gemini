import type { GameConfig, ResourceId } from '../config/types';
import {
  GRID_SIZE,
  TILE_META,
  applyGravityAndRefill,
  getNextEvolutionKind,
  hasValidMove,
  inBounds,
  reshuffleGrid,
} from './gridEngine';
import { computeFarmTileHarvest, createFarmTileSpawner } from './farmRules';
import { computeMineTileHarvest, createMineTileSpawner, rollChestLoot } from './mineRules';
import { applyXpGain } from './progression';
import type { SeededRng } from './rng';
import {
  addResources,
  type BoardMode,
  type GameState,
  type Grid,
  type GridCoord,
  type HazardFeedbackEvent,
  type PartialResources,
  type Tile,
  type TileMoveEvent,
  type TileSpawnEvent,
  type ToolId,
} from './types';

export interface ToolDefinition {
  id: ToolId;
  mode: BoardMode;
  name: string;
  description: string;
  needsTarget: boolean;
  smithLevelRequired: number;
  craftCost: PartialResources;
  goldBuyPrice: number;
}

export const TOOL_CATALOG: Record<ToolId, ToolDefinition> = {
  // Farm Tools
  pitchfork: {
    id: 'pitchfork',
    mode: 'farm',
    name: 'Pitchfork',
    description: 'Clears 1 tile, shatters ice, or slays any Rat, Wolf, or Bandit.',
    needsTarget: true,
    smithLevelRequired: 1,
    craftCost: { wood: 8, iron: 2 },
    goldBuyPrice: 35,
  },
  sickle: {
    id: 'sickle',
    mode: 'farm',
    name: 'Sickle',
    description: 'Harvests all crops, wood, and animals in a 3×3 area.',
    needsTarget: true,
    smithLevelRequired: 3,
    craftCost: { wood: 10, iron: 5 },
    goldBuyPrice: 65,
  },
  fertilizer: {
    id: 'fertilizer',
    mode: 'farm',
    name: 'Fertilizer',
    description: 'Upgrades any single Farm tile by +1 evolution tier immediately.',
    needsTarget: true,
    smithLevelRequired: 5,
    craftCost: { food: 18, coal: 4 },
    goldBuyPrice: 75,
  },
  shuffle_horn: {
    id: 'shuffle_horn',
    mode: 'farm',
    name: 'Shuffle Horn',
    description: 'Reshuffles all non-hazard tiles on the Farm board.',
    needsTarget: false,
    smithLevelRequired: 2,
    craftCost: { wood: 12, stone: 4 },
    goldBuyPrice: 40,
  },
  // Mine Tools
  pickaxe: {
    id: 'pickaxe',
    mode: 'mine',
    name: 'Pickaxe',
    description: 'Shatters 1 Boulder or immediately mines 1 Ore/Gem tile.',
    needsTarget: true,
    smithLevelRequired: 1,
    craftCost: { wood: 6, iron: 3 },
    goldBuyPrice: 35,
  },
  bomb: {
    id: 'bomb',
    mode: 'mine',
    name: 'Bomb',
    description: 'Blasts a 3×3 area, destroying Boulders & Gas and harvesting all Ores.',
    needsTarget: true,
    smithLevelRequired: 3,
    craftCost: { coal: 8, iron: 4 },
    goldBuyPrice: 70,
  },
  key: {
    id: 'key',
    mode: 'mine',
    name: 'Skeleton Key',
    description: 'Opens any Treasure Chest immediately with +25% bonus loot.',
    needsTarget: true,
    smithLevelRequired: 2,
    craftCost: { iron: 4, silver: 1 },
    goldBuyPrice: 55,
  },
  lantern: {
    id: 'lantern',
    mode: 'mine',
    name: 'Lantern',
    description: 'Adds +6 extra turns to your current Mine expedition.',
    needsTarget: false,
    smithLevelRequired: 4,
    craftCost: { coal: 6, iron: 3, gold: 15 },
    goldBuyPrice: 65,
  },
  vent_fan: {
    id: 'vent_fan',
    mode: 'mine',
    name: 'Vent Fan',
    description: 'Clears all Poison Gas clouds on the Mine board at once.',
    needsTarget: false,
    smithLevelRequired: 4,
    craftCost: { wood: 12, iron: 5 },
    goldBuyPrice: 60,
  },
};

export const FARM_TOOL_IDS: readonly ToolId[] = ['pitchfork', 'sickle', 'fertilizer', 'shuffle_horn'];
export const MINE_TOOL_IDS: readonly ToolId[] = ['pickaxe', 'bomb', 'key', 'lantern', 'vent_fan'];

export interface ToolUseResult {
  ok: boolean;
  error?: string;
  toolId: ToolId;
  affectedCoords: GridCoord[];
  movedTiles: TileMoveEvent[];
  spawnedTiles: TileSpawnEvent[];
  gainedResources: PartialResources;
  toolsFound: ToolId[];
  xpAdded: number;
  leveledUp: boolean;
  newLevel: number;
  feedbackEvents: HazardFeedbackEvent[];
  shake: boolean;
  reshuffled: boolean;
}

function failResult(toolId: ToolId, error: string): ToolUseResult {
  return {
    ok: false,
    error,
    toolId,
    affectedCoords: [],
    movedTiles: [],
    spawnedTiles: [],
    gainedResources: {},
    toolsFound: [],
    xpAdded: 0,
    leveledUp: false,
    newLevel: 1,
    feedbackEvents: [],
    shake: false,
    reshuffled: false,
  };
}

function get3x3Coords(center: GridCoord): GridCoord[] {
  const coords: GridCoord[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const c = { row: center.row + dr, col: center.col + dc };
      if (inBounds(c)) coords.push(c);
    }
  }
  return coords;
}

/**
 * Executes an active Tool on the Farm or Mine board WITHOUT consuming a turn.
 */
export function useToolOnBoard(
  state: GameState,
  mode: BoardMode,
  toolId: ToolId,
  target: GridCoord | null,
  config: GameConfig,
  rng: SeededRng,
): ToolUseResult {
  const def = TOOL_CATALOG[toolId];
  if (def.mode !== mode) {
    return failResult(toolId, `${def.name} can only be used in the ${def.mode === 'farm' ? 'Farm' : 'Mine'}.`);
  }
  if ((state.tools[toolId] ?? 0) <= 0) {
    return failResult(toolId, `No ${def.name} left in stock.`);
  }
  if (def.needsTarget && (!target || !inBounds(target))) {
    return failResult(toolId, `Tap a tile to use ${def.name}.`);
  }
  if (mode === 'mine' && (!state.mine || !state.mine.active)) {
    return failResult(toolId, 'No active Mine expedition.');
  }

  const gainedResources: PartialResources = {};
  const toolsFound: ToolId[] = [];
  const feedbackEvents: HazardFeedbackEvent[] = [];
  let rawXp = 0;
  let movedTiles: TileMoveEvent[] = [];
  let spawnedTiles: TileSpawnEvent[] = [];
  let affectedCoords: GridCoord[] = [];
  let shake = false;
  let reshuffled = false;

  const mergeRes = (delta: PartialResources) => {
    for (const rk of Object.keys(delta) as ResourceId[]) {
      gainedResources[rk] = (gainedResources[rk] ?? 0) + (delta[rk] ?? 0);
    }
  };

  if (mode === 'farm') {
    const spawner = createFarmTileSpawner(state, config, rng, { allowHazards: true });
    let grid: Grid = state.farm.grid.map(r => r.map(t => ({ ...t })));

    if (toolId === 'pitchfork' && target) {
      const tile = grid[target.row][target.col];
      affectedCoords = [target];
      if (tile.frozen) {
        tile.frozen = false;
        feedbackEvents.push({ kind: 'thaw', coord: target, tileKind: tile.kind, text: 'Ice shattered!' });
      } else if (tile.kind === 'rat' || tile.kind === 'wolf' || tile.kind === 'bandit') {
        const meta = TILE_META[tile.kind];
        rawXp += meta.baseXp;
        mergeRes(meta.baseYield);
        if (tile.kind === 'rat') state.stats.ratsDefeated++;
        if (tile.kind === 'wolf') state.stats.wolvesDefeated++;
        if (tile.kind === 'bandit') state.stats.banditsDefeated++;
        feedbackEvents.push({ kind: 'defeat', coord: target, tileKind: tile.kind, text: `${meta.name} slain!` });
        const sparse: (Tile | null)[][] = grid.map(r => r.map(t => ({ ...t })));
        sparse[target.row][target.col] = null;
        const drop = applyGravityAndRefill(sparse, spawner);
        grid = drop.grid;
        movedTiles = drop.movedTiles;
        spawnedTiles = drop.spawnedTiles;
      } else {
        const h = computeFarmTileHarvest(state, tile.kind, 1, 1, config);
        mergeRes(h.resources);
        rawXp += h.xp;
        const sparse: (Tile | null)[][] = grid.map(r => r.map(t => ({ ...t })));
        sparse[target.row][target.col] = null;
        const drop = applyGravityAndRefill(sparse, spawner);
        grid = drop.grid;
        movedTiles = drop.movedTiles;
        spawnedTiles = drop.spawnedTiles;
      }
    } else if (toolId === 'sickle' && target) {
      const area = get3x3Coords(target);
      affectedCoords = area;
      const sparse: (Tile | null)[][] = grid.map(r => r.map(t => ({ ...t })));
      let collectedAny = false;
      for (const c of area) {
        const tile = sparse[c.row][c.col]!;
        if (TILE_META[tile.kind].isHazard) continue;
        collectedAny = true;
        const h = computeFarmTileHarvest(state, tile.kind, 1, 1, config);
        mergeRes(h.resources);
        rawXp += h.xp;
        sparse[c.row][c.col] = null;
      }
      if (!collectedAny) {
        return failResult(toolId, 'No harvestable tiles in that 3×3 area.');
      }
      const drop = applyGravityAndRefill(sparse, spawner);
      grid = drop.grid;
      movedTiles = drop.movedTiles;
      spawnedTiles = drop.spawnedTiles;
    } else if (toolId === 'fertilizer' && target) {
      const tile = grid[target.row][target.col];
      const nextKind = getNextEvolutionKind(tile.kind, false);
      if (TILE_META[tile.kind].isHazard || !nextKind) {
        return failResult(toolId, `${TILE_META[tile.kind].name} cannot evolve further.`);
      }
      affectedCoords = [target];
      tile.kind = nextKind;
      tile.frozen = false;
      rawXp += 8;
      if (nextKind === 'cow') state.stats.cowsBred++;
      if (nextKind === 'ancient_tree') state.stats.ancientTreesGrown++;
      feedbackEvents.push({
        kind: 'thaw',
        coord: target,
        tileKind: nextKind,
        text: `Evolved to ${TILE_META[nextKind].name}!`,
      });
    } else if (toolId === 'shuffle_horn') {
      const res = reshuffleGrid(grid, rng, config.grid.minChainLength, 'grass');
      grid = res.grid;
      reshuffled = true;
      feedbackEvents.push({ kind: 'thaw', coord: { row: 2, col: 2 }, text: 'Board Reshuffled!' });
    }

    if (!hasValidMove(grid, config.grid.minChainLength)) {
      const res = reshuffleGrid(grid, rng, config.grid.minChainLength, 'grass');
      grid = res.grid;
      reshuffled = true;
    }

    state.farm.grid = grid;
    state.resources = addResources(state.resources, gainedResources);
    state.farm.seasonHarvest = addResources(state.farm.seasonHarvest, gainedResources);
    state.farm.yearHarvest = addResources(state.farm.yearHarvest, gainedResources);
  } else {
    // Mine mode
    const mine = state.mine!;
    const spawner = createMineTileSpawner(state, config, rng, { allowHazards: true });
    let grid: Grid = mine.grid.map(r => r.map(t => ({ ...t })));

    if (toolId === 'pickaxe' && target) {
      const tile = grid[target.row][target.col];
      if (tile.kind === 'gas') {
        return failResult(toolId, 'Use a Vent Fan or Bomb to clear Poison Gas.');
      }
      affectedCoords = [target];
      const sparse: (Tile | null)[][] = grid.map(r => r.map(t => ({ ...t })));

      if (tile.kind === 'boulder') {
        mine.bouldersBroken++;
        state.stats.bouldersBroken++;
        mergeRes({ stone: 3 });
        rawXp += TILE_META.boulder.baseXp;
        sparse[target.row][target.col] = null;
        feedbackEvents.push({ kind: 'defeat', coord: target, tileKind: 'boulder', text: 'Boulder smashed!' });
      } else if (tile.kind === 'chest') {
        const cur = sparse[target.row][target.col]!;
        cur.lockHits = (cur.lockHits ?? config.progression.chestUnlockHits) - 1;
        if (cur.lockHits <= 0) {
          const loot = rollChestLoot(state, config, rng, 1);
          mergeRes(loot.resources);
          rawXp += loot.xp;
          mine.chestsOpened++;
          state.stats.chestsOpened++;
          if (loot.toolFound) {
            state.tools[loot.toolFound] = (state.tools[loot.toolFound] ?? 0) + 1;
            mine.toolsFound[loot.toolFound] = (mine.toolsFound[loot.toolFound] ?? 0) + 1;
            toolsFound.push(loot.toolFound);
          }
          sparse[target.row][target.col] = null;
          feedbackEvents.push({ kind: 'chest_open', coord: target, tileKind: 'chest', text: 'Chest pried open!' });
        } else {
          feedbackEvents.push({ kind: 'chest_hit', coord: target, tileKind: 'chest', text: `Lock (${cur.lockHits} left)` });
        }
      } else {
        const h = computeMineTileHarvest(state, tile.kind, 1, 1, config);
        mergeRes(h.resources);
        rawXp += h.xp;
        sparse[target.row][target.col] = null;
      }

      const drop = applyGravityAndRefill(sparse, spawner);
      grid = drop.grid;
      movedTiles = drop.movedTiles;
      spawnedTiles = drop.spawnedTiles;
    } else if (toolId === 'bomb' && target) {
      shake = true;
      const area = get3x3Coords(target);
      affectedCoords = area;
      const sparse: (Tile | null)[][] = grid.map(r => r.map(t => ({ ...t })));

      for (const c of area) {
        const tile = sparse[c.row][c.col]!;
        if (tile.kind === 'boulder') {
          mine.bouldersBroken++;
          state.stats.bouldersBroken++;
          mergeRes({ stone: 2 });
          rawXp += TILE_META.boulder.baseXp;
          sparse[c.row][c.col] = null;
        } else if (tile.kind === 'gas') {
          mine.gasCleared++;
          state.stats.gasCleared++;
          rawXp += TILE_META.gas.baseXp;
          sparse[c.row][c.col] = null;
        } else if (tile.kind === 'chest') {
          const loot = rollChestLoot(state, config, rng, 1);
          mergeRes(loot.resources);
          rawXp += loot.xp;
          mine.chestsOpened++;
          state.stats.chestsOpened++;
          if (loot.toolFound) {
            state.tools[loot.toolFound] = (state.tools[loot.toolFound] ?? 0) + 1;
            mine.toolsFound[loot.toolFound] = (mine.toolsFound[loot.toolFound] ?? 0) + 1;
            toolsFound.push(loot.toolFound);
          }
          sparse[c.row][c.col] = null;
          feedbackEvents.push({ kind: 'chest_open', coord: c, tileKind: 'chest', text: 'Chest blasted open!' });
        } else {
          const h = computeMineTileHarvest(state, tile.kind, 1, 1, config);
          mergeRes(h.resources);
          rawXp += h.xp;
          sparse[c.row][c.col] = null;
        }
      }

      const drop = applyGravityAndRefill(sparse, spawner);
      grid = drop.grid;
      movedTiles = drop.movedTiles;
      spawnedTiles = drop.spawnedTiles;
    } else if (toolId === 'key' && target) {
      const tile = grid[target.row][target.col];
      if (tile.kind !== 'chest') {
        return failResult(toolId, 'Use a Skeleton Key on a Treasure Chest.');
      }
      affectedCoords = [target];
      const loot = rollChestLoot(state, config, rng, 1.25);
      mergeRes(loot.resources);
      rawXp += loot.xp;
      mine.chestsOpened++;
      state.stats.chestsOpened++;
      if (loot.toolFound) {
        state.tools[loot.toolFound] = (state.tools[loot.toolFound] ?? 0) + 1;
        mine.toolsFound[loot.toolFound] = (mine.toolsFound[loot.toolFound] ?? 0) + 1;
        toolsFound.push(loot.toolFound);
      }
      feedbackEvents.push({
        kind: 'chest_open',
        coord: target,
        tileKind: 'chest',
        text: 'Chest unlocked (+25%)!',
        resources: loot.resources,
        toolFound: loot.toolFound,
      });

      const sparse: (Tile | null)[][] = grid.map(r => r.map(t => ({ ...t })));
      sparse[target.row][target.col] = null;
      const drop = applyGravityAndRefill(sparse, spawner);
      grid = drop.grid;
      movedTiles = drop.movedTiles;
      spawnedTiles = drop.spawnedTiles;
    } else if (toolId === 'lantern') {
      mine.turnsRemaining += 6;
      mine.maxTurns += 6;
      feedbackEvents.push({ kind: 'thaw', coord: { row: 0, col: 0 }, text: '+6 Mine Turns!' });
    } else if (toolId === 'vent_fan') {
      const sparse: (Tile | null)[][] = grid.map(r => r.map(t => ({ ...t })));
      let cleared = 0;
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (sparse[r][c]?.kind === 'gas') {
            sparse[r][c] = null;
            affectedCoords.push({ row: r, col: c });
            cleared++;
          }
        }
      }
      if (cleared === 0) {
        return failResult(toolId, 'No Poison Gas on the board to clear.');
      }
      mine.gasCleared += cleared;
      state.stats.gasCleared += cleared;
      rawXp += cleared * TILE_META.gas.baseXp;
      feedbackEvents.push({ kind: 'defeat', coord: affectedCoords[0], tileKind: 'gas', text: `Cleared ${cleared} Gas!` });
      const drop = applyGravityAndRefill(sparse, spawner);
      grid = drop.grid;
      movedTiles = drop.movedTiles;
      spawnedTiles = drop.spawnedTiles;
    }

    if (!hasValidMove(grid, config.grid.minChainLength)) {
      const res = reshuffleGrid(grid, rng, config.grid.minChainLength, 'dirt');
      grid = res.grid;
      reshuffled = true;
    }

    mine.grid = grid;
    if ((gainedResources.gems ?? 0) > 0) {
      state.stats.gemsUnearthed += gainedResources.gems ?? 0;
    }
    state.resources = addResources(state.resources, gainedResources);
    mine.runHarvest = addResources(mine.runHarvest, gainedResources);
  }

  // Consume tool charge & update stats (no turn consumed!)
  state.tools[toolId] = Math.max(0, (state.tools[toolId] ?? 0) - 1);
  state.stats.toolsUsed++;
  state.stats.totalHarvested = addResources(state.stats.totalHarvested, gainedResources);

  const xpResult = applyXpGain(state, rawXp, config);
  if (mode === 'farm') state.farm.sessionXp += xpResult.xpAdded;
  if (mode === 'mine' && state.mine) state.mine.runXp += xpResult.xpAdded;

  state.rngState = rng.getState();

  return {
    ok: true,
    toolId,
    affectedCoords,
    movedTiles,
    spawnedTiles,
    gainedResources,
    toolsFound,
    xpAdded: xpResult.xpAdded,
    leveledUp: xpResult.leveledUp,
    newLevel: xpResult.newLevel,
    feedbackEvents,
    shake,
    reshuffled,
  };
}
