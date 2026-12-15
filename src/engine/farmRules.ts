import type { GameConfig, ResourceId, Season } from '../config/types';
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
import { applyXpGain, calculateAnnualTaxBill, getNextSeason } from './progression';
import type { SeededRng } from './rng';
import {
  addResources,
  createEmptyResources,
  type EvolvedSpawnEvent,
  type FarmResourceTileKind,
  type FarmRunState,
  type GameState,
  type Grid,
  type GridCoord,
  type HazardFeedbackEvent,
  type PartialResources,
  type TaxBill,
  type Tile,
  type TileKind,
  type TileMoveEvent,
  type TileSpawnEvent,
} from './types';

export const FARM_RESOURCE_KINDS: readonly FarmResourceTileKind[] = [
  'grass',
  'wheat',
  'chicken',
  'pig',
  'cow',
  'bush',
  'tree',
  'ancient_tree',
] as const;

export function createFarmTileSpawner(
  state: GameState,
  config: GameConfig,
  rng: SeededRng,
  options: { allowHazards?: boolean; season?: Season } = {},
): TileSpawner {
  const season = options.season ?? state.farm.season;
  const allowHazards = options.allowHazards ?? true;
  const baseWeights = config.farmSpawns.seasons[season];

  const hasFarmer = state.equippedFarmWorkers.includes('farmer');
  const hasWoodcutter = state.equippedFarmWorkers.includes('woodcutter');
  const hasShepherd = state.equippedFarmWorkers.includes('shepherd');

  const lumberWeightBoost = 1 + state.buildings.lumber_mill * 0.1;
  const windmillUpgradeChance = state.buildings.windmill * 0.12;
  const watchtowerHazardMult = Math.max(0.2, 1 - state.buildings.watchtower * 0.2);

  const entries: [FarmResourceTileKind, number][] = [
    ['grass', baseWeights.grass],
    ['wheat', baseWeights.wheat * (hasFarmer ? 1.2 : 1)],
    ['chicken', baseWeights.chicken + (hasShepherd ? 5 : 0)],
    ['pig', baseWeights.pig],
    ['cow', baseWeights.cow],
    ['bush', baseWeights.bush * lumberWeightBoost * (hasWoodcutter ? 1.25 : 1)],
    ['tree', baseWeights.tree * lumberWeightBoost * (hasWoodcutter ? 1.25 : 1)],
    ['ancient_tree', baseWeights.ancient_tree * lumberWeightBoost],
  ];

  const ratChance = allowHazards ? config.farmSpawns.ratChance[season] * watchtowerHazardMult : 0;
  const wolfChance = allowHazards ? config.farmSpawns.wolfChance[season] * watchtowerHazardMult : 0;
  const banditChance =
    allowHazards && state.buildings.watchtower < 2
      ? config.farmSpawns.banditChance[season] * watchtowerHazardMult
      : 0;

  return (): Tile => {
    const id = state.farm.nextTileId++;
    const hazardRoll = rng.next();
    if (hazardRoll < ratChance) {
      return {
        id,
        kind: 'rat',
        hp: config.progression.ratHp,
        maxHp: config.progression.ratHp,
        countdown: config.progression.ratActionInterval,
      };
    }
    if (hazardRoll < ratChance + wolfChance) {
      return {
        id,
        kind: 'wolf',
        hp: config.progression.wolfHp,
        maxHp: config.progression.wolfHp,
        countdown: config.progression.wolfActionInterval,
      };
    }
    if (hazardRoll < ratChance + wolfChance + banditChance) {
      return {
        id,
        kind: 'bandit',
        hp: config.progression.banditHp,
        maxHp: config.progression.banditHp,
        countdown: config.progression.banditActionInterval,
      };
    }

    let kind = rng.weightedPick(entries);
    if (kind === 'grass' && windmillUpgradeChance > 0 && rng.chance(windmillUpgradeChance)) {
      kind = 'wheat';
    }

    const tile: Tile = { id, kind };
    if (season === 'winter' && allowHazards && rng.chance(config.farmSpawns.winterFreezeChance)) {
      tile.frozen = true;
    }
    return tile;
  };
}

export function createInitialFarmRunState(
  stateStub: Pick<GameState, 'buildings' | 'equippedFarmWorkers'>,
  config: GameConfig,
  rng: SeededRng,
): FarmRunState {
  const farm: FarmRunState = {
    grid: [],
    nextTileId: 1,
    year: 1,
    season: 'spring',
    turnInSeason: 0,
    totalFarmTurns: 0,
    royalBlessingActive: false,
    hunterTurnCounter: 0,
    seasonHarvest: createEmptyResources(),
    yearHarvest: createEmptyResources(),
    sessionXp: 0,
    pendingTaxDay: null,
  };

  const fakeState = {
    ...stateStub,
    farm,
  } as GameState;

  // Turn 1 starts hazard-free and unfrozen so onboarding feels crisp and welcoming
  const spawner = createFarmTileSpawner(fakeState, config, rng, { allowHazards: false, season: 'spring' });
  farm.grid = initSolvableGrid(spawner, rng, config.grid.minChainLength, 'grass');
  return farm;
}

export interface ChainPreview {
  valid: boolean;
  tileKind: TileKind | null;
  length: number;
  tier: 'normal' | 'medium' | 'long';
  yield: PartialResources;
  xp: number;
  evolvedKind: TileKind | null;
  evolvedCount: number;
}

export function computeFarmTileHarvest(
  state: GameState,
  kind: TileKind,
  count: number,
  chainMultiplier: number,
  config: GameConfig,
): { resources: PartialResources; xp: number } {
  const meta = TILE_META[kind];
  const season = state.farm.season;
  const hasFarmer = state.equippedFarmWorkers.includes('farmer');
  const hasWoodcutter = state.equippedFarmWorkers.includes('woodcutter');
  const hasShepherd = state.equippedFarmWorkers.includes('shepherd');
  const hasTaxAdvisor = state.equippedFarmWorkers.includes('tax_advisor');

  const granaryFoodMult = 1 + state.buildings.granary * 0.15;
  const lumberWoodMult = 1 + state.buildings.lumber_mill * 0.15;
  const treasuryGoldMult = 1 + state.buildings.treasury * 0.1;
  const royalBlessingMult = season === 'spring' && state.farm.royalBlessingActive ? 1.15 : 1;

  const summerFoodMult = season === 'summer' ? 1.15 : 1;
  const autumnWoodMult = season === 'autumn' ? 1.25 : 1;

  const cropWorkerMult = meta.category === 'crop' && hasFarmer ? 1.2 : 1;
  const animalWorkerMult = meta.category === 'animal' && hasShepherd ? 1.25 : 1;
  const woodWorkerMult = meta.category === 'wood' && hasWoodcutter ? 1.25 : 1;
  const goldWorkerMult = hasTaxAdvisor ? 1.15 : 1;

  const resources: PartialResources = {};
  for (const resKey of Object.keys(meta.baseYield) as ResourceId[]) {
    const basePerTile = meta.baseYield[resKey] ?? 0;
    if (basePerTile <= 0) continue;

    let amount = basePerTile * count * chainMultiplier * royalBlessingMult * config.economy.yieldMultipliers[resKey];

    if (resKey === 'food') {
      amount *= granaryFoodMult * summerFoodMult * cropWorkerMult * animalWorkerMult;
    } else if (resKey === 'wood') {
      amount *= lumberWoodMult * autumnWoodMult * woodWorkerMult;
    } else if (resKey === 'gold') {
      amount *= treasuryGoldMult * goldWorkerMult;
    }

    const rounded = Math.round(amount);
    if (rounded > 0) {
      resources[resKey] = (resources[resKey] ?? 0) + rounded;
    }
  }

  // Windmill bonus: +1 Food per Wheat chain per Windmill level
  if (kind === 'wheat' && state.buildings.windmill > 0) {
    resources.food = (resources.food ?? 0) + state.buildings.windmill;
  }

  const xp = Math.round(meta.baseXp * count * chainMultiplier);
  return { resources, xp };
}

export function previewFarmChain(
  state: GameState,
  chain: readonly GridCoord[],
  config: GameConfig,
): ChainPreview {
  if (chain.length === 0) {
    return { valid: false, tileKind: null, length: 0, tier: 'normal', yield: {}, xp: 0, evolvedKind: null, evolvedCount: 0 };
  }
  const first = state.farm.grid[chain[0].row]?.[chain[0].col];
  if (!first) {
    return { valid: false, tileKind: null, length: 0, tier: 'normal', yield: {}, xp: 0, evolvedKind: null, evolvedCount: 0 };
  }
  const valid = isValidChain(state.farm.grid, chain, config.grid.minChainLength);
  const tierBonus = getChainTierBonus(chain.length, config, state.buildings.workshop);
  const { resources, xp } = computeFarmTileHarvest(state, first.kind, chain.length, tierBonus.yieldMultiplier, config);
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

export interface FarmTurnResult {
  clearedKind: TileKind;
  clearedCoords: GridCoord[];
  evolvedSpawns: EvolvedSpawnEvent[];
  movedTiles: TileMoveEvent[];
  spawnedTiles: TileSpawnEvent[];
  gainedResources: PartialResources;
  xpAdded: number;
  leveledUp: boolean;
  newLevel: number;
  tier: 'normal' | 'medium' | 'long';
  hazardEvents: HazardFeedbackEvent[];
  reshuffled: boolean;
  seasonChanged: boolean;
  previousSeason: Season;
  newSeason: Season;
  yearEnded: boolean;
  taxBill: TaxBill | null;
}

function countKindOnGrid(grid: Grid, kind: TileKind): number {
  let count = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c].kind === kind) count++;
    }
  }
  return count;
}

/**
 * Executes one complete Farm turn on `state` (mutates `state` in place for clarity,
 * callers can clone before calling if immutability is needed).
 */
export function executeFarmTurn(
  state: GameState,
  chain: readonly GridCoord[],
  config: GameConfig,
  rng: SeededRng,
): FarmTurnResult {
  if (!isValidChain(state.farm.grid, chain, config.grid.minChainLength)) {
    throw new Error('Invalid Farm chain');
  }

  const hazardEvents: HazardFeedbackEvent[] = [];
  let bonusResources: PartialResources = {};
  let bonusXp = 0;

  // Record existing hazard IDs so newly dropped hazards don't immediately tick on the turn they spawn
  const existingHazardIds = new Set<number>();
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const t = state.farm.grid[r][c];
      if (TILE_META[t.kind].isHazard) existingHazardIds.add(t.id);
    }
  }

  // 1. Pre-gravity orthogonal neighbor effects (thaw Frozen tiles & damage adjacent Rats/Wolves/Bandits)
  const workingGrid = cloneGrid(state.farm.grid);
  const orthoNeighbors = collectOrthoAdjacentToSet(chain);
  const defeatedCoords: GridCoord[] = [];

  for (const n of orthoNeighbors) {
    const t = workingGrid[n.row][n.col];
    if (t.frozen) {
      t.frozen = false;
      hazardEvents.push({ kind: 'thaw', coord: n, tileKind: t.kind, text: 'Thawed!' });
    } else if (t.kind === 'rat' || t.kind === 'wolf' || t.kind === 'bandit') {
      t.hp = (t.hp ?? 1) - 1;
      if (t.hp <= 0) {
        defeatedCoords.push(n);
        const meta = TILE_META[t.kind];
        bonusXp += meta.baseXp;
        if (meta.baseYield.gold) {
          bonusResources.gold = (bonusResources.gold ?? 0) + meta.baseYield.gold;
        }
        if (t.kind === 'rat') state.stats.ratsDefeated++;
        if (t.kind === 'wolf') state.stats.wolvesDefeated++;
        if (t.kind === 'bandit') state.stats.banditsDefeated++;
        hazardEvents.push({
          kind: 'defeat',
          coord: n,
          tileKind: t.kind,
          text: `${meta.name} defeated!`,
          resources: meta.baseYield,
        });
      } else {
        hazardEvents.push({
          kind: 'damage',
          coord: n,
          tileKind: t.kind,
          text: `-1 HP (${t.hp} left)`,
        });
      }
    }
  }

  // 2. Resolve chain evolution, gravity, and refill (also clearing defeated hazards)
  const spawner = createFarmTileSpawner(state, config, rng, { allowHazards: true });
  const chainRes = resolveChainOnGrid(workingGrid, chain, config, spawner, {
    workshopLevel: state.buildings.workshop,
    allocateId: () => state.farm.nextTileId++,
  });

  // If hazards were defeated alongside the chain, remove them and re-apply gravity/refill cleanly
  let grid = chainRes.grid;
  const movedTiles = [...chainRes.movedTiles];
  const spawnedTiles = [...chainRes.spawnedTiles];

  if (defeatedCoords.length > 0) {
    // Locate defeated hazards by checking matching IDs from workingGrid
    const defeatedIds = new Set(defeatedCoords.map(c => workingGrid[c.row][c.col].id));
    const sparse: (Tile | null)[][] = grid.map(row =>
      row.map(t => (defeatedIds.has(t.id) ? null : { ...t })),
    );
    const secondDrop = applyGravityAndRefill(sparse, spawner);
    grid = secondDrop.grid;
    movedTiles.push(...secondDrop.movedTiles);
    spawnedTiles.push(...secondDrop.spawnedTiles);
  }

  // 3. Calculate chain harvest & XP
  const harvest = computeFarmTileHarvest(
    state,
    chainRes.clearedKind,
    chain.length,
    chainRes.tierBonus.yieldMultiplier,
    config,
  );

  const gainedResources: PartialResources = { ...harvest.resources };
  for (const k of Object.keys(bonusResources) as ResourceId[]) {
    gainedResources[k] = (gainedResources[k] ?? 0) + (bonusResources[k] ?? 0);
  }

  state.resources = addResources(state.resources, gainedResources);
  state.farm.seasonHarvest = addResources(state.farm.seasonHarvest, gainedResources);
  state.farm.yearHarvest = addResources(state.farm.yearHarvest, gainedResources);
  state.stats.totalHarvested = addResources(state.stats.totalHarvested, gainedResources);

  for (const ev of chainRes.evolvedSpawns) {
    if (ev.tile.kind === 'cow') state.stats.cowsBred++;
    if (ev.tile.kind === 'ancient_tree') state.stats.ancientTreesGrown++;
  }

  // 4. Hunter Worker passive: deals 1 damage to a random Rat/Wolf/Bandit every 2 turns
  if (state.equippedFarmWorkers.includes('hunter')) {
    state.farm.hunterTurnCounter++;
    if (state.farm.hunterTurnCounter >= 2) {
      state.farm.hunterTurnCounter = 0;
      const targets: GridCoord[] = [];
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const k = grid[r][c].kind;
          if (k === 'rat' || k === 'wolf' || k === 'bandit') {
            targets.push({ row: r, col: c });
          }
        }
      }
      if (targets.length > 0) {
        const pick = rng.pick(targets);
        const hTile = grid[pick.row][pick.col];
        hTile.hp = (hTile.hp ?? 1) - 1;
        if (hTile.hp <= 0) {
          const meta = TILE_META[hTile.kind];
          bonusXp += meta.baseXp;
          if (meta.baseYield.gold) {
            state.resources = addResources(state.resources, { gold: meta.baseYield.gold });
            gainedResources.gold = (gainedResources.gold ?? 0) + meta.baseYield.gold;
          }
          if (hTile.kind === 'rat') state.stats.ratsDefeated++;
          if (hTile.kind === 'wolf') state.stats.wolvesDefeated++;
          if (hTile.kind === 'bandit') state.stats.banditsDefeated++;
          hazardEvents.push({
            kind: 'hunter_shot',
            coord: pick,
            tileKind: hTile.kind,
            text: `Hunter slew ${meta.name}!`,
          });
          const sparse: (Tile | null)[][] = grid.map(row => row.map(t => ({ ...t })));
          sparse[pick.row][pick.col] = null;
          const drop = applyGravityAndRefill(sparse, spawner);
          grid = drop.grid;
          movedTiles.push(...drop.movedTiles);
          spawnedTiles.push(...drop.spawnedTiles);
        } else {
          hazardEvents.push({
            kind: 'hunter_shot',
            coord: pick,
            tileKind: hTile.kind,
            text: `Hunter hit ${TILE_META[hTile.kind].name}!`,
          });
        }
      }
    }
  }

  // 5. Tick surviving hazards that existed prior to this turn
  let needsDrop = false;
  const sparseAfterHazards: (Tile | null)[][] = grid.map(row => row.map(t => ({ ...t })));

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const tile = sparseAfterHazards[r][c];
      if (!tile || !existingHazardIds.has(tile.id)) continue;
      if (tile.kind !== 'rat' && tile.kind !== 'wolf' && tile.kind !== 'bandit') continue;

      tile.countdown = (tile.countdown ?? 3) - 1;
      if (tile.countdown > 0) continue;

      if (tile.kind === 'rat') {
        tile.countdown = config.progression.ratActionInterval;
        const crops = getOrthoNeighbors({ row: r, col: c }).filter(n => {
          const nt = sparseAfterHazards[n.row][n.col];
          return nt && (nt.kind === 'grass' || nt.kind === 'wheat');
        });
        if (crops.length > 0) {
          const target = rng.pick(crops);
          const ratCount = countKindOnGrid(grid, 'rat');
          if (ratCount < 3 && rng.chance(0.45)) {
            // Rat multiplies into consumed crop cell (capped at 3 Rats max)
            sparseAfterHazards[target.row][target.col] = {
              id: state.farm.nextTileId++,
              kind: 'rat',
              hp: config.progression.ratHp,
              maxHp: config.progression.ratHp,
              countdown: config.progression.ratActionInterval,
            };
            hazardEvents.push({ kind: 'hazard_act', coord: target, tileKind: 'rat', text: 'Rat multiplied!' });
          } else {
            sparseAfterHazards[target.row][target.col] = null;
            needsDrop = true;
            state.resources.food = Math.max(0, state.resources.food - 2);
            hazardEvents.push({ kind: 'hazard_act', coord: target, tileKind: 'rat', text: 'Rat ate crops (-2 Food)' });
          }
        }
      } else if (tile.kind === 'wolf') {
        tile.countdown = config.progression.wolfActionInterval;
        const animals = getOrthoNeighbors({ row: r, col: c }).filter(n => {
          const nt = sparseAfterHazards[n.row][n.col];
          return nt && (nt.kind === 'chicken' || nt.kind === 'pig' || nt.kind === 'cow');
        });
        if (animals.length > 0) {
          const target = rng.pick(animals);
          const eatenName = TILE_META[sparseAfterHazards[target.row][target.col]!.kind].name;
          sparseAfterHazards[target.row][target.col] = null;
          needsDrop = true;
          hazardEvents.push({ kind: 'hazard_act', coord: target, tileKind: 'wolf', text: `Wolf ate ${eatenName}!` });
        } else {
          const stolen = Math.min(state.resources.food, 5);
          state.resources.food -= stolen;
          hazardEvents.push({
            kind: 'hazard_act',
            coord: { row: r, col: c },
            tileKind: 'wolf',
            text: stolen > 0 ? `Wolf stole ${stolen} Food` : 'Wolf prowls!',
          });
        }
      } else if (tile.kind === 'bandit') {
        tile.countdown = config.progression.banditActionInterval;
        const stolen = Math.min(state.resources.gold, 5);
        state.resources.gold -= stolen;
        hazardEvents.push({
          kind: 'hazard_act',
          coord: { row: r, col: c },
          tileKind: 'bandit',
          text: stolen > 0 ? `Bandit stole ${stolen} Gold!` : 'Bandit lurks!',
        });
      }
    }
  }

  if (needsDrop) {
    const hazardDrop = applyGravityAndRefill(sparseAfterHazards, spawner);
    grid = hazardDrop.grid;
    movedTiles.push(...hazardDrop.movedTiles);
    spawnedTiles.push(...hazardDrop.spawnedTiles);
  } else {
    grid = sparseAfterHazards as Grid;
  }

  // 6. Deadlock auto-reshuffle (never costs an extra turn)
  let reshuffled = false;
  if (!hasValidMove(grid, config.grid.minChainLength)) {
    const res = reshuffleGrid(grid, rng, config.grid.minChainLength, 'grass');
    grid = res.grid;
    reshuffled = res.reshuffled;
  }

  state.farm.grid = grid;

  // 7. Apply XP & stats
  const xpResult = applyXpGain(state, harvest.xp + bonusXp, config);
  state.farm.sessionXp += xpResult.xpAdded;
  state.stats.totalTurnsPlayed++;
  state.stats.farmTurnsPlayed++;
  state.stats.chainsMade++;
  if (chain.length > state.stats.longestChain) {
    state.stats.longestChain = chain.length;
  }

  // 8. Advance Seasonal Calendar
  const previousSeason = state.farm.season;
  state.farm.turnInSeason++;
  state.farm.totalFarmTurns++;

  let seasonChanged = false;
  let yearEnded = false;
  let taxBill: TaxBill | null = null;

  if (state.farm.turnInSeason >= config.economy.turnsPerSeason) {
    seasonChanged = true;
    state.farm.turnInSeason = 0;
    const nextSeason = getNextSeason(previousSeason);
    state.farm.season = nextSeason;
    state.farm.seasonHarvest = createEmptyResources();

    if (previousSeason === 'spring') {
      state.farm.royalBlessingActive = false;
    }

    if (previousSeason === 'winter') {
      yearEnded = true;
      state.stats.yearsSurvived++;
      taxBill = calculateAnnualTaxBill(state, config);
      state.farm.pendingTaxDay = taxBill;
      state.farm.year++;
      state.farm.yearHarvest = createEmptyResources();
    }
  }

  state.rngState = rng.getState();

  return {
    clearedKind: chainRes.clearedKind,
    clearedCoords: [...chain],
    evolvedSpawns: chainRes.evolvedSpawns,
    movedTiles,
    spawnedTiles,
    gainedResources,
    xpAdded: xpResult.xpAdded,
    leveledUp: xpResult.leveledUp,
    newLevel: xpResult.newLevel,
    tier: chainRes.tierBonus.tier,
    hazardEvents,
    reshuffled,
    seasonChanged,
    previousSeason,
    newSeason: state.farm.season,
    yearEnded,
    taxBill,
  };
}
