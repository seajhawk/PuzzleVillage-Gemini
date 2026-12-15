import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_CONFIG } from '../src/config/defaultConfig';
import { sanitizeConfig } from '../src/config/configStore';
import {
  GRID_SIZE,
  canStartChain,
  hasValidMove,
  initSolvableGrid,
  isValidChain,
  isWithinDiagonalHitRadius,
  reshuffleGrid,
  resolveChainOnGrid,
  tryExtendChain,
} from '../src/engine/gridEngine';
import { SeededRng } from '../src/engine/rng';
import type { Grid, Tile, TileKind } from '../src/engine/types';

function makeGridFromKinds(rows: TileKind[][]): Grid {
  let id = 1;
  return rows.map(row => row.map(kind => ({ id: id++, kind })));
}

function constantSpawner(kind: TileKind, startId = 1000) {
  let nextId = startId;
  return (): Tile => ({ id: nextId++, kind });
}

describe('gridEngine core invariants', () => {
  it('supports 8-directional linking (horizontal, vertical, diagonal) and rejects non-adjacent or mismatched tiles', () => {
    const grid = makeGridFromKinds([
      ['grass', 'bush', 'grass', 'bush', 'bush', 'bush'],
      ['bush', 'grass', 'bush', 'bush', 'bush', 'bush'],
      ['grass', 'bush', 'grass', 'bush', 'bush', 'bush'],
      ['bush', 'bush', 'bush', 'bush', 'bush', 'bush'],
      ['bush', 'bush', 'bush', 'bush', 'bush', 'bush'],
      ['bush', 'bush', 'bush', 'bush', 'bush', 'bush'],
    ]);

    expect(canStartChain(grid, { row: 0, col: 0 })).toBe(true);
    let chain = [{ row: 0, col: 0 }];

    // Diagonal step to (1,1)
    let res = tryExtendChain(grid, chain, { row: 1, col: 1 });
    expect(res.action).toBe('append');
    chain = res.chain;

    // Mismatched tile (1,2) ignored
    res = tryExtendChain(grid, chain, { row: 1, col: 2 });
    expect(res.action).toBe('ignore');
    expect(res.chain).toHaveLength(2);

    // Diagonal step to (2,2)
    res = tryExtendChain(grid, chain, { row: 2, col: 2 });
    expect(res.action).toBe('append');
    chain = res.chain;

    expect(isValidChain(grid, chain, 3)).toBe(true);

    // Backtracking onto second-to-last tile (1,1) pops (2,2)
    res = tryExtendChain(grid, chain, { row: 1, col: 1 });
    expect(res.action).toBe('backtrack');
    expect(res.chain).toEqual([
      { row: 0, col: 0 },
      { row: 1, col: 1 },
    ]);
    expect(isValidChain(grid, res.chain, 3)).toBe(false);
  });

  it('rejects frozen tiles and hazard tiles from chains', () => {
    const grid = makeGridFromKinds(
      Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => 'grass' as TileKind)),
    );
    grid[0][1].frozen = true;
    grid[1][0] = { id: 99, kind: 'rat', hp: 1, maxHp: 1, countdown: 3 };

    expect(canStartChain(grid, { row: 0, col: 1 })).toBe(false);
    expect(canStartChain(grid, { row: 1, col: 0 })).toBe(false);
    expect(tryExtendChain(grid, [{ row: 0, col: 0 }], { row: 0, col: 1 }).action).toBe('ignore');
    expect(tryExtendChain(grid, [{ row: 0, col: 0 }], { row: 1, col: 0 }).action).toBe('ignore');
  });

  it('resolves normal (3-5), medium (6-8), and long (9+) chains with accurate evolved tile counts and 36-tile gravity invariant', () => {
    let allocId = 500;
    const base = makeGridFromKinds(
      Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => 'grass' as TileKind)),
    );

    // Normal 4-chain -> spawns 1 Wheat at final coordinate
    const normalChain = [
      { row: 5, col: 0 },
      { row: 5, col: 1 },
      { row: 5, col: 2 },
      { row: 5, col: 3 },
    ];
    const normalRes = resolveChainOnGrid(base, normalChain, DEFAULT_GAME_CONFIG, constantSpawner('bush', 1000), {
      allocateId: () => allocId++,
    });
    expect(normalRes.tierBonus.tier).toBe('normal');
    expect(normalRes.evolvedSpawns).toHaveLength(1);
    expect(normalRes.evolvedSpawns[0].tile.kind).toBe('wheat');
    expect(normalRes.grid[5][3].kind).toBe('wheat');
    // Verify 36 valid tiles
    expect(normalRes.grid.flat().filter(Boolean)).toHaveLength(36);

    // Medium 6-chain -> spawns 2 Wheat (at last two coords)
    const medChain = [
      { row: 5, col: 0 },
      { row: 5, col: 1 },
      { row: 5, col: 2 },
      { row: 5, col: 3 },
      { row: 5, col: 4 },
      { row: 5, col: 5 },
    ];
    const medRes = resolveChainOnGrid(base, medChain, DEFAULT_GAME_CONFIG, constantSpawner('bush', 2000), {
      allocateId: () => allocId++,
    });
    expect(medRes.tierBonus.tier).toBe('medium');
    expect(medRes.tierBonus.yieldMultiplier).toBe(1.5);
    expect(medRes.evolvedSpawns).toHaveLength(2);
    expect(medRes.grid[5][5].kind).toBe('wheat');
    expect(medRes.grid[5][4].kind).toBe('wheat');

    // Long 9-chain -> spawns 3 Wheat (default) or skips tier when configured
    const longChain = [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 2 },
      { row: 1, col: 1 },
      { row: 1, col: 0 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
      { row: 2, col: 2 },
    ];
    const longRes = resolveChainOnGrid(base, longChain, DEFAULT_GAME_CONFIG, constantSpawner('bush', 3000), {
      allocateId: () => allocId++,
    });
    expect(longRes.tierBonus.tier).toBe('long');
    expect(longRes.evolvedSpawns).toHaveLength(3);
    expect(longRes.evolvedSpawns.every(s => s.tile.kind === 'wheat')).toBe(true);
    expect(longRes.grid.flat().filter(Boolean)).toHaveLength(36);

    const skipCfg = sanitizeConfig({ grid: { chainLongSkipTier: true } });
    const skipRes = resolveChainOnGrid(base, longChain, skipCfg, constantSpawner('bush', 4000), {
      allocateId: () => allocId++,
    });
    expect(skipRes.evolvedSpawns[0].tile.kind).toBe('chicken'); // Skipped wheat -> chicken!
    expect(skipRes.evolvedSpawns[1].tile.kind).toBe('wheat');
  });

  it('detects deadlocks and reshuffles non-anchored tiles into a playable board without moving hazards', () => {
    // Construct a deadlocked 6x6 board where no 3 identical tiles are 8-adjacent
    const pattern: TileKind[][] = [
      ['grass', 'wheat', 'bush', 'tree', 'grass', 'wheat'],
      ['chicken', 'pig', 'cow', 'ancient_tree', 'chicken', 'pig'],
      ['bush', 'tree', 'grass', 'wheat', 'bush', 'tree'],
      ['cow', 'ancient_tree', 'chicken', 'pig', 'cow', 'ancient_tree'],
      ['grass', 'wheat', 'bush', 'tree', 'rat', 'wheat'],
      ['chicken', 'pig', 'cow', 'ancient_tree', 'chicken', 'pig'],
    ];
    const deadlocked = makeGridFromKinds(pattern);
    const ratId = deadlocked[4][4].id;
    expect(hasValidMove(deadlocked, 3)).toBe(false);

    const rng = new SeededRng(42);
    const { grid: fixed, reshuffled } = reshuffleGrid(deadlocked, rng, 3, 'grass');
    expect(reshuffled).toBe(true);
    expect(hasValidMove(fixed, 3)).toBe(true);
    // Hazard stayed anchored at (4,4)
    expect(fixed[4][4].id).toBe(ratId);
    expect(fixed[4][4].kind).toBe('rat');
    expect(fixed.flat().filter(Boolean)).toHaveLength(36);
  });

  it('initializes a solvable grid deterministically and respects diagonal hitbox radius', () => {
    const rng1 = new SeededRng(12345);
    const rng2 = new SeededRng(12345);
    const kinds: TileKind[] = ['grass', 'wheat', 'bush', 'tree', 'chicken'];
    let id1 = 1;
    let id2 = 1;
    const g1 = initSolvableGrid(() => ({ id: id1++, kind: rng1.pick(kinds) }), rng1, 3);
    const g2 = initSolvableGrid(() => ({ id: id2++, kind: rng2.pick(kinds) }), rng2, 3);

    expect(hasValidMove(g1, 3)).toBe(true);
    expect(g1).toEqual(g2);

    // Center is inside diagonal radius, corner is outside
    expect(isWithinDiagonalHitRadius(50, 50, 100, 0.38)).toBe(true);
    expect(isWithinDiagonalHitRadius(5, 5, 100, 0.38)).toBe(false);
    expect(isWithinDiagonalHitRadius(87, 50, 100, 0.38)).toBe(true); // 37px from center <= 38px
    expect(isWithinDiagonalHitRadius(89, 50, 100, 0.38)).toBe(false); // 39px > 38px
  });
});
