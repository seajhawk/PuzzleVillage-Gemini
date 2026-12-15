import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_CONFIG } from '../src/config/defaultConfig';
import { sanitizeConfig } from '../src/config/configStore';
import { createInitialFarmRunState, executeFarmTurn } from '../src/engine/farmRules';
import { GRID_SIZE, findAnyValidChain } from '../src/engine/gridEngine';
import { executeMineTurn, startMineExpedition } from '../src/engine/mineRules';
import { SeededRng } from '../src/engine/rng';
import { useToolOnBoard } from '../src/engine/toolsEngine';
import {
  createEmptyResources,
  type BuildingId,
  type GameState,
  type Grid,
  type TileKind,
  type ToolId,
} from '../src/engine/types';

function makeBaseState(seed = 101): GameState {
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
    pitchfork: 2,
    sickle: 2,
    fertilizer: 2,
    shuffle_horn: 2,
    pickaxe: 2,
    bomb: 2,
    key: 2,
    lantern: 2,
    vent_fan: 2,
  };
  const farm = createInitialFarmRunState({ buildings, equippedFarmWorkers: [] }, DEFAULT_GAME_CONFIG, rng);
  return {
    version: 1,
    seed,
    rngState: rng.getState(),
    resources: { ...createEmptyResources(), food: 50, wood: 20, gold: 100 },
    xp: 0,
    rulerLevel: 1,
    buildings,
    hiredWorkers: [],
    equippedFarmWorkers: [],
    equippedMineWorkers: [],
    tools,
    equippedFarmTools: ['pitchfork', 'sickle'],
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
    activeScreen: 'farm',
  };
}

function fillGrid(kind: TileKind): Grid {
  let id = 1;
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => ({ id: id++, kind })),
  );
}

describe('Farm rules: seasons, freezing, hazards, hunter', () => {
  it('cycles through all 4 seasons and triggers Tax Day after Winter', () => {
    const cfg = sanitizeConfig({ economy: { turnsPerSeason: 6 } });
    const state = makeBaseState(77);
    state.buildings.cottage = 2;
    state.buildings.granary = 1;
    const rng = new SeededRng(state.rngState);

    const seenSeasons = [state.farm.season];
    let taxBill = null;

    for (let i = 0; i < 24; i++) {
      const chain = findAnyValidChain(state.farm.grid, 3);
      expect(chain).not.toBeNull();
      const res = executeFarmTurn(state, chain!, cfg, rng);
      if (res.seasonChanged) {
        seenSeasons.push(res.newSeason);
      }
      if (res.taxBill) {
        taxBill = res.taxBill;
      }
    }

    expect(seenSeasons).toEqual(['spring', 'summer', 'autumn', 'winter', 'spring']);
    expect(state.farm.year).toBe(2);
    expect(state.stats.yearsSurvived).toBe(1);
    expect(taxBill).not.toBeNull();
    expect(taxBill!.amountDue).toBeGreaterThan(0);
    expect(state.farm.pendingTaxDay).toEqual(taxBill);
  });

  it('thaws adjacent frozen tiles and damages/defeats adjacent farm hazards', () => {
    const state = makeBaseState(99);
    const rng = new SeededRng(99);
    state.farm.season = 'winter';
    state.farm.grid = fillGrid('grass');
    state.farm.nextTileId = 100;

    // Place frozen tile at (0,3), rat at (1,0), wolf (2 HP) at (1,1), bandit (2 HP) at (5,5)
    state.farm.grid[0][3].frozen = true;
    state.farm.grid[1][0] = { id: 50, kind: 'rat', hp: 1, maxHp: 1, countdown: 3 };
    state.farm.grid[1][1] = { id: 51, kind: 'wolf', hp: 2, maxHp: 2, countdown: 3 };
    state.farm.grid[5][5] = { id: 52, kind: 'bandit', hp: 2, maxHp: 2, countdown: 1 };

    const startGold = state.resources.gold;
    const res = executeFarmTurn(
      state,
      [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
      ],
      DEFAULT_GAME_CONFIG,
      rng,
    );

    expect(res.hazardEvents.some(e => e.kind === 'thaw')).toBe(true);
    expect(state.farm.grid[0][3].frozen).toBe(false);
    expect(state.stats.ratsDefeated).toBe(1);
    // Wolf took 1 hit and survived with 1 HP
    const wolfTile = state.farm.grid.flat().find(t => t.id === 51);
    expect(wolfTile?.hp).toBe(1);
    // Bandit acted on countdown 1 -> stole 5 gold
    expect(state.resources.gold).toBeLessThan(startGold);
    expect(res.hazardEvents.some(e => e.tileKind === 'bandit' && e.kind === 'hazard_act')).toBe(true);
  });

  it('triggers Hunter worker passive attack every 2 turns', () => {
    const state = makeBaseState(12);
    const rng = new SeededRng(12);
    state.equippedFarmWorkers = ['hunter'];
    state.farm.grid = fillGrid('grass');
    state.farm.nextTileId = 100;
    state.farm.grid[5][5] = { id: 88, kind: 'rat', hp: 1, maxHp: 1, countdown: 5 };

    // Turn 1: hunter counter -> 1
    executeFarmTurn(state, [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }], DEFAULT_GAME_CONFIG, rng);
    expect(state.stats.ratsDefeated).toBe(0);

    // Turn 2: hunter counter -> 2 -> fires and kills rat at (5,5)
    const res2 = executeFarmTurn(
      state,
      [{ row: 0, col: 3 }, { row: 0, col: 4 }, { row: 0, col: 5 }],
      DEFAULT_GAME_CONFIG,
      rng,
    );
    expect(res2.hazardEvents.some(e => e.kind === 'hunter_shot')).toBe(true);
    expect(state.stats.ratsDefeated).toBe(1);
  });
});

describe('Mine rules: entry cost, turns, chests, gas, cave-in, boulders', () => {
  it('enforces Food entry cost, applies Bakery/Torchbearer turn bonuses, and grants Demolitionist Bomb', () => {
    const state = makeBaseState(55);
    const rng = new SeededRng(55);
    state.resources.food = 10;
    const failed = startMineExpedition(state, DEFAULT_GAME_CONFIG, rng);
    expect(failed.ok).toBe(false);

    state.resources.food = 30;
    state.buildings.bakery = 2; // +10 turns
    state.equippedMineWorkers = ['torchbearer', 'demolitionist']; // +5 turns, +1 free bomb
    const bombsBefore = state.tools.bomb;
    const started = startMineExpedition(state, DEFAULT_GAME_CONFIG, rng);
    expect(started.ok).toBe(true);
    expect(state.resources.food).toBe(15);
    expect(state.mine?.turnsRemaining).toBe(45);
    expect(state.tools.bomb).toBe(bombsBefore + 1);
  });

  it('disperses adjacent gas, pries chests open after 3 hits, supports Mega Chest 3-chains, and drains turns with 4+ gas', () => {
    const state = makeBaseState(66);
    const rng = new SeededRng(66);
    startMineExpedition(state, DEFAULT_GAME_CONFIG, rng);
    const mine = state.mine!;
    mine.grid = fillGrid('stone');
    mine.nextTileId = 200;

    // Put chest with 1 lock hit left at (1,0), gas at (1,1), plus 4 extra gas tiles at bottom to test drain
    mine.grid[1][0] = { id: 90, kind: 'chest', lockHits: 1, maxLockHits: 3 };
    mine.grid[1][1] = { id: 91, kind: 'gas', countdown: 3 };
    mine.grid[5][0] = { id: 92, kind: 'gas', countdown: 3 };
    mine.grid[5][1] = { id: 93, kind: 'gas', countdown: 3 };
    mine.grid[5][2] = { id: 94, kind: 'gas', countdown: 3 };
    mine.grid[5][3] = { id: 95, kind: 'gas', countdown: 3 };

    const turnsBefore = mine.turnsRemaining;
    const res = executeMineTurn(
      state,
      [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }],
      DEFAULT_GAME_CONFIG,
      rng,
    );

    expect(mine.chestsOpened).toBe(1);
    expect(mine.gasCleared).toBe(1);
    expect(res.gasTurnDrained).toBe(true);
    expect(mine.turnsRemaining).toBe(turnsBefore - 2); // 1 normal turn + 1 gas drain

    // Now test Mega Chest 3-chain!
    mine.grid[0][0] = { id: 300, kind: 'chest', lockHits: 3, maxLockHits: 3 };
    mine.grid[0][1] = { id: 301, kind: 'chest', lockHits: 3, maxLockHits: 3 };
    mine.grid[0][2] = { id: 302, kind: 'chest', lockHits: 3, maxLockHits: 3 };
    const megaRes = executeMineTurn(
      state,
      [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }],
      DEFAULT_GAME_CONFIG,
      rng,
    );
    expect(megaRes.megaChestTriggered).toBe(true);
    expect(state.stats.megaChestsOpened).toBe(1);
    expect((megaRes.gainedResources.gold ?? 0)).toBeGreaterThan(80);
  });

  it('triggers Cave-In dropping boulders into row 0 on configured interval', () => {
    const cfg = sanitizeConfig({ mineSpawns: { caveInInterval: 4, caveInMinBoulders: 2, caveInMaxBoulders: 2 } });
    const state = makeBaseState(123);
    const rng = new SeededRng(123);
    startMineExpedition(state, cfg, rng);
    state.mine!.grid = fillGrid('dirt');
    state.mine!.nextTileId = 500;

    let caveIn = false;
    for (let i = 0; i < 4; i++) {
      const chain = findAnyValidChain(state.mine!.grid, 3)!;
      const r = executeMineTurn(state, chain, cfg, rng);
      if (r.caveInTriggered) caveIn = true;
    }
    expect(caveIn).toBe(true);
    const topBoulders = state.mine!.grid[0].filter(t => t.kind === 'boulder').length;
    expect(topBoulders).toBeGreaterThanOrEqual(2);
  });
});

describe('Tools engine: all 9 tools execute with zero turn cost', () => {
  it('executes all 4 Farm tools cleanly without advancing turns', () => {
    const state = makeBaseState(44);
    const rng = new SeededRng(44);
    state.farm.grid = fillGrid('grass');
    state.farm.nextTileId = 200;
    state.farm.grid[0][0].frozen = true;
    state.farm.grid[0][1] = { id: 150, kind: 'wolf', hp: 2, maxHp: 2, countdown: 3 };
    state.farm.grid[2][2] = { id: 151, kind: 'wheat' };

    const turnBefore = state.farm.turnInSeason;

    // 1. Pitchfork breaks ice
    let res = useToolOnBoard(state, 'farm', 'pitchfork', { row: 0, col: 0 }, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(state.farm.grid[0][0].frozen).toBe(false);

    // 2. Pitchfork slays Wolf instantly
    res = useToolOnBoard(state, 'farm', 'pitchfork', { row: 0, col: 1 }, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(state.stats.wolvesDefeated).toBe(1);

    // 3. Fertilizer upgrades Wheat -> Chicken
    res = useToolOnBoard(state, 'farm', 'fertilizer', { row: 2, col: 2 }, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(state.farm.grid[2][2].kind).toBe('chicken');

    // 4. Sickle harvests 3x3
    const foodBefore = state.resources.food;
    res = useToolOnBoard(state, 'farm', 'sickle', { row: 2, col: 2 }, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(state.resources.food).toBeGreaterThan(foodBefore);

    // 5. Shuffle Horn reshuffles board
    res = useToolOnBoard(state, 'farm', 'shuffle_horn', null, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(res.reshuffled).toBe(true);

    // Zero Farm turns consumed!
    expect(state.farm.turnInSeason).toBe(turnBefore);
    expect(state.farm.grid.flat().filter(Boolean)).toHaveLength(36);
  });

  it('executes all 5 Mine tools cleanly without deducting Mine turns', () => {
    const state = makeBaseState(88);
    const rng = new SeededRng(88);
    startMineExpedition(state, DEFAULT_GAME_CONFIG, rng);
    const mine = state.mine!;
    mine.grid = fillGrid('stone');
    mine.nextTileId = 300;
    mine.grid[0][0] = { id: 201, kind: 'boulder', hp: 2, maxHp: 2 };
    mine.grid[1][1] = { id: 202, kind: 'chest', lockHits: 3, maxLockHits: 3 };
    mine.grid[4][4] = { id: 203, kind: 'boulder', hp: 2, maxHp: 2 };
    mine.grid[4][5] = { id: 204, kind: 'gas', countdown: 3 };
    mine.grid[5][0] = { id: 205, kind: 'gas', countdown: 3 };
    mine.grid[5][1] = { id: 206, kind: 'gas', countdown: 3 };

    const turnsBefore = mine.turnsRemaining;

    // 1. Pickaxe destroys Boulder
    let res = useToolOnBoard(state, 'mine', 'pickaxe', { row: 0, col: 0 }, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(mine.bouldersBroken).toBe(1);

    // 2. Key opens Chest with +25% bonus
    res = useToolOnBoard(state, 'mine', 'key', { row: 1, col: 1 }, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(mine.chestsOpened).toBe(1);

    // 3. Bomb blasts 3x3 destroying Boulder + Gas + harvesting Ores
    res = useToolOnBoard(state, 'mine', 'bomb', { row: 4, col: 4 }, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(res.shake).toBe(true);
    expect(mine.bouldersBroken).toBe(2);

    // 4. Vent Fan clears all remaining Gas
    res = useToolOnBoard(state, 'mine', 'vent_fan', null, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(mine.grid.flat().filter(t => t.kind === 'gas')).toHaveLength(0);

    // 5. Lantern adds +6 turns
    res = useToolOnBoard(state, 'mine', 'lantern', null, DEFAULT_GAME_CONFIG, rng);
    expect(res.ok).toBe(true);
    expect(mine.turnsRemaining).toBe(turnsBefore + 6);
    expect(mine.grid.flat().filter(Boolean)).toHaveLength(36);
  });
});
