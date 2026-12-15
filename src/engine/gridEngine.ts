import type { GameConfig } from '../config/types';
import type { SeededRng } from './rng';
import type {
  BoardMode,
  EvolvedSpawnEvent,
  Grid,
  GridCoord,
  PartialResources,
  Tile,
  TileKind,
  TileMoveEvent,
  TileSpawnEvent,
} from './types';

export const GRID_SIZE = 6;

export interface TileMeta {
  kind: TileKind;
  mode: BoardMode;
  name: string;
  shortLabel: string;
  isHazard: boolean;
  linkable: boolean;
  evolvesTo: TileKind | null;
  baseYield: PartialResources;
  baseXp: number;
  category: 'crop' | 'animal' | 'wood' | 'ore' | 'precious' | 'chest' | 'hazard';
}

export const TILE_META: Record<TileKind, TileMeta> = {
  // Farm Food Chain
  grass: {
    kind: 'grass',
    mode: 'farm',
    name: 'Grass',
    shortLabel: 'Grass',
    isHazard: false,
    linkable: true,
    evolvesTo: 'wheat',
    baseYield: { food: 0.5 },
    baseXp: 2,
    category: 'crop',
  },
  wheat: {
    kind: 'wheat',
    mode: 'farm',
    name: 'Wheat',
    shortLabel: 'Wheat',
    isHazard: false,
    linkable: true,
    evolvesTo: 'chicken',
    baseYield: { food: 3 },
    baseXp: 5,
    category: 'crop',
  },
  chicken: {
    kind: 'chicken',
    mode: 'farm',
    name: 'Chicken',
    shortLabel: 'Chick',
    isHazard: false,
    linkable: true,
    evolvesTo: 'pig',
    baseYield: { food: 8 },
    baseXp: 10,
    category: 'animal',
  },
  pig: {
    kind: 'pig',
    mode: 'farm',
    name: 'Pig',
    shortLabel: 'Pig',
    isHazard: false,
    linkable: true,
    evolvesTo: 'cow',
    baseYield: { food: 18 },
    baseXp: 20,
    category: 'animal',
  },
  cow: {
    kind: 'cow',
    mode: 'farm',
    name: 'Cow',
    shortLabel: 'Cow',
    isHazard: false,
    linkable: true,
    evolvesTo: null,
    baseYield: { food: 45, gold: 10 },
    baseXp: 40,
    category: 'animal',
  },
  // Farm Wood Chain
  bush: {
    kind: 'bush',
    mode: 'farm',
    name: 'Bush',
    shortLabel: 'Bush',
    isHazard: false,
    linkable: true,
    evolvesTo: 'tree',
    baseYield: { wood: 1 },
    baseXp: 3,
    category: 'wood',
  },
  tree: {
    kind: 'tree',
    mode: 'farm',
    name: 'Tree',
    shortLabel: 'Tree',
    isHazard: false,
    linkable: true,
    evolvesTo: 'ancient_tree',
    baseYield: { wood: 5 },
    baseXp: 10,
    category: 'wood',
  },
  ancient_tree: {
    kind: 'ancient_tree',
    mode: 'farm',
    name: 'Ancient Tree',
    shortLabel: 'Elder',
    isHazard: false,
    linkable: true,
    evolvesTo: null,
    baseYield: { wood: 18, gold: 5 },
    baseXp: 25,
    category: 'wood',
  },
  // Farm Hazards
  rat: {
    kind: 'rat',
    mode: 'farm',
    name: 'Rat',
    shortLabel: 'Rat',
    isHazard: true,
    linkable: false,
    evolvesTo: null,
    baseYield: {},
    baseXp: 6,
    category: 'hazard',
  },
  wolf: {
    kind: 'wolf',
    mode: 'farm',
    name: 'Wolf',
    shortLabel: 'Wolf',
    isHazard: true,
    linkable: false,
    evolvesTo: null,
    baseYield: { gold: 8 },
    baseXp: 14,
    category: 'hazard',
  },
  bandit: {
    kind: 'bandit',
    mode: 'farm',
    name: 'Bandit',
    shortLabel: 'Bandit',
    isHazard: true,
    linkable: false,
    evolvesTo: null,
    baseYield: { gold: 15 },
    baseXp: 18,
    category: 'hazard',
  },
  // Mine Ore & Mineral Chain
  dirt: {
    kind: 'dirt',
    mode: 'mine',
    name: 'Dirt',
    shortLabel: 'Dirt',
    isHazard: false,
    linkable: true,
    evolvesTo: 'stone',
    baseYield: { stone: 0.5 },
    baseXp: 2,
    category: 'ore',
  },
  stone: {
    kind: 'stone',
    mode: 'mine',
    name: 'Stone',
    shortLabel: 'Stone',
    isHazard: false,
    linkable: true,
    evolvesTo: 'coal',
    baseYield: { stone: 4 },
    baseXp: 5,
    category: 'ore',
  },
  coal: {
    kind: 'coal',
    mode: 'mine',
    name: 'Coal',
    shortLabel: 'Coal',
    isHazard: false,
    linkable: true,
    evolvesTo: 'iron',
    baseYield: { coal: 4 },
    baseXp: 8,
    category: 'ore',
  },
  iron: {
    kind: 'iron',
    mode: 'mine',
    name: 'Iron',
    shortLabel: 'Iron',
    isHazard: false,
    linkable: true,
    evolvesTo: 'silver',
    baseYield: { iron: 4 },
    baseXp: 14,
    category: 'ore',
  },
  silver: {
    kind: 'silver',
    mode: 'mine',
    name: 'Silver',
    shortLabel: 'Silver',
    isHazard: false,
    linkable: true,
    evolvesTo: 'gold_ore',
    baseYield: { silver: 4, gold: 8 },
    baseXp: 22,
    category: 'precious',
  },
  gold_ore: {
    kind: 'gold_ore',
    mode: 'mine',
    name: 'Gold Ore',
    shortLabel: 'Gold',
    isHazard: false,
    linkable: true,
    evolvesTo: 'gem',
    baseYield: { gold: 25 },
    baseXp: 35,
    category: 'precious',
  },
  gem: {
    kind: 'gem',
    mode: 'mine',
    name: 'Gem',
    shortLabel: 'Gem',
    isHazard: false,
    linkable: true,
    evolvesTo: null,
    baseYield: { gems: 1, gold: 50 },
    baseXp: 60,
    category: 'precious',
  },
  chest: {
    kind: 'chest',
    mode: 'mine',
    name: 'Treasure Chest',
    shortLabel: 'Chest',
    isHazard: false,
    linkable: true, // Linkable only with 3+ adjacent Chests for Mega Chest jackpot
    evolvesTo: null,
    baseYield: { gold: 45 },
    baseXp: 30,
    category: 'chest',
  },
  // Mine Hazards
  boulder: {
    kind: 'boulder',
    mode: 'mine',
    name: 'Boulder',
    shortLabel: 'Rock',
    isHazard: true,
    linkable: false,
    evolvesTo: null,
    baseYield: { stone: 2 },
    baseXp: 6,
    category: 'hazard',
  },
  gas: {
    kind: 'gas',
    mode: 'mine',
    name: 'Poison Gas',
    shortLabel: 'Gas',
    isHazard: true,
    linkable: false,
    evolvesTo: null,
    baseYield: {},
    baseXp: 4,
    category: 'hazard',
  },
};

export function inBounds(coord: GridCoord): boolean {
  return coord.row >= 0 && coord.row < GRID_SIZE && coord.col >= 0 && coord.col < GRID_SIZE;
}

export function coordsEqual(a: GridCoord, b: GridCoord): boolean {
  return a.row === b.row && a.col === b.col;
}

export function coordKey(c: GridCoord): string {
  return `${c.row},${c.col}`;
}

export function isAdjacent8Dir(a: GridCoord, b: GridCoord): boolean {
  const dr = Math.abs(a.row - b.row);
  const dc = Math.abs(a.col - b.col);
  return dr <= 1 && dc <= 1 && (dr !== 0 || dc !== 0);
}

export function isAdjacentOrtho(a: GridCoord, b: GridCoord): boolean {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

export function getOrthoNeighbors(coord: GridCoord): GridCoord[] {
  const dirs: readonly [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  const out: GridCoord[] = [];
  for (const [dr, dc] of dirs) {
    const next = { row: coord.row + dr, col: coord.col + dc };
    if (inBounds(next)) out.push(next);
  }
  return out;
}

export function get8DirNeighbors(coord: GridCoord): GridCoord[] {
  const out: GridCoord[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const next = { row: coord.row + dr, col: coord.col + dc };
      if (inBounds(next)) out.push(next);
    }
  }
  return out;
}

export function cloneGrid(grid: Grid): Grid {
  return grid.map(row => row.map(tile => ({ ...tile })));
}

export function isTileLinkable(tile: Tile | undefined): boolean {
  if (!tile) return false;
  if (tile.frozen) return false;
  return TILE_META[tile.kind].linkable;
}

export function canStartChain(grid: Grid, coord: GridCoord): boolean {
  if (!inBounds(coord)) return false;
  return isTileLinkable(grid[coord.row]?.[coord.col]);
}

export interface ExtendChainResult {
  action: 'append' | 'backtrack' | 'ignore';
  chain: GridCoord[];
}

/**
 * Evaluates dragging onto `nextCoord` from an existing active `chain`.
 * Supports 8-directional matching and single-step backtracking onto the second-to-last tile.
 */
export function tryExtendChain(grid: Grid, chain: readonly GridCoord[], nextCoord: GridCoord): ExtendChainResult {
  if (!inBounds(nextCoord) || chain.length === 0) {
    return { action: 'ignore', chain: [...chain] };
  }

  // Backtrack check: returning to the second-to-last tile cleanly pops the last tile.
  if (chain.length >= 2 && coordsEqual(chain[chain.length - 2], nextCoord)) {
    return { action: 'backtrack', chain: chain.slice(0, -1) };
  }

  // Reject already-visited tiles
  if (chain.some(c => coordsEqual(c, nextCoord))) {
    return { action: 'ignore', chain: [...chain] };
  }

  const last = chain[chain.length - 1];
  if (!isAdjacent8Dir(last, nextCoord)) {
    return { action: 'ignore', chain: [...chain] };
  }

  const firstTile = grid[chain[0].row][chain[0].col];
  const targetTile = grid[nextCoord.row][nextCoord.col];
  if (!isTileLinkable(firstTile) || !isTileLinkable(targetTile)) {
    return { action: 'ignore', chain: [...chain] };
  }

  if (targetTile.kind !== firstTile.kind) {
    return { action: 'ignore', chain: [...chain] };
  }

  return { action: 'append', chain: [...chain, nextCoord] };
}

export function isValidChain(grid: Grid, chain: readonly GridCoord[], minChainLength = 3): boolean {
  if (chain.length < minChainLength) return false;
  const seen = new Set<string>();
  let kind: TileKind | null = null;

  for (let i = 0; i < chain.length; i++) {
    const c = chain[i];
    if (!inBounds(c)) return false;
    const key = coordKey(c);
    if (seen.has(key)) return false;
    seen.add(key);

    const tile = grid[c.row][c.col];
    if (!isTileLinkable(tile)) return false;
    if (kind === null) {
      kind = tile.kind;
    } else if (tile.kind !== kind) {
      return false;
    }

    if (i > 0 && !isAdjacent8Dir(chain[i - 1], c)) {
      return false;
    }
  }

  return true;
}

export interface ChainTierBonus {
  tier: 'normal' | 'medium' | 'long';
  yieldMultiplier: number;
  evolvedSpawnCount: number;
  skipTier: boolean;
}

export function getChainTierBonus(
  chainLength: number,
  config: GameConfig,
  workshopLevel = 0,
): ChainTierBonus {
  const workshopBoost = Math.max(0, workshopLevel) * 0.15;
  if (chainLength >= config.grid.chainLongThreshold) {
    return {
      tier: 'long',
      yieldMultiplier: config.grid.chainLongMultiplier + workshopBoost,
      evolvedSpawnCount: config.grid.chainLongSkipTier ? 2 : 3,
      skipTier: config.grid.chainLongSkipTier,
    };
  }
  if (chainLength >= config.grid.chainMediumThreshold) {
    return {
      tier: 'medium',
      yieldMultiplier: config.grid.chainMediumMultiplier + workshopBoost,
      evolvedSpawnCount: 2,
      skipTier: false,
    };
  }
  return {
    tier: 'normal',
    yieldMultiplier: 1.0,
    evolvedSpawnCount: 1,
    skipTier: false,
  };
}

export function getNextEvolutionKind(kind: TileKind, skipOneTier = false): TileKind | null {
  const first = TILE_META[kind].evolvesTo;
  if (!first) return null;
  if (skipOneTier) {
    const second = TILE_META[first].evolvesTo;
    return second ?? first;
  }
  return first;
}

/** Collects all unique coordinates orthogonally adjacent to any cell in `cells` (excluding `cells` themselves). */
export function collectOrthoAdjacentToSet(cells: readonly GridCoord[]): GridCoord[] {
  const excluded = new Set(cells.map(coordKey));
  const found = new Map<string, GridCoord>();
  for (const c of cells) {
    for (const n of getOrthoNeighbors(c)) {
      const k = coordKey(n);
      if (!excluded.has(k) && !found.has(k)) {
        found.set(k, n);
      }
    }
  }
  return [...found.values()];
}

export type TileSpawner = (row: number, col: number) => Tile;

export interface GravityRefillResult {
  grid: Grid;
  movedTiles: TileMoveEvent[];
  spawnedTiles: TileSpawnEvent[];
}

/**
 * Drops all non-null tiles down each column and fills top vacancies with `spawnTile`.
 * Guarantees a complete 6x6 grid with 36 valid tiles.
 */
export function applyGravityAndRefill(
  sparseGrid: (Tile | null)[][],
  spawnTile: TileSpawner,
): GravityRefillResult {
  const nextGrid: Grid = Array.from({ length: GRID_SIZE }, () => new Array<Tile>(GRID_SIZE));
  const movedTiles: TileMoveEvent[] = [];
  const spawnedTiles: TileSpawnEvent[] = [];

  for (let col = 0; col < GRID_SIZE; col++) {
    let writeRow = GRID_SIZE - 1;
    for (let row = GRID_SIZE - 1; row >= 0; row--) {
      const tile = sparseGrid[row][col];
      if (tile !== null) {
        nextGrid[writeRow][col] = tile;
        if (writeRow !== row) {
          movedTiles.push({ tileId: tile.id, fromRow: row, toRow: writeRow, col });
        }
        writeRow--;
      }
    }

    const numSpawned = writeRow + 1;
    for (let row = writeRow; row >= 0; row--) {
      const tile = spawnTile(row, col);
      nextGrid[row][col] = tile;
      // Drop from above the board so visual fall animation staggers cleanly
      const dropFromRow = row - numSpawned;
      spawnedTiles.push({ tile, row, col, dropFromRow });
    }
  }

  return { grid: nextGrid, movedTiles, spawnedTiles };
}

export interface ChainResolutionResult {
  grid: Grid;
  clearedKind: TileKind;
  clearedTiles: { tile: Tile; coord: GridCoord }[];
  evolvedSpawns: EvolvedSpawnEvent[];
  orthoNeighbors: GridCoord[];
  movedTiles: TileMoveEvent[];
  spawnedTiles: TileSpawnEvent[];
  tierBonus: ChainTierBonus;
}

export interface ResolveChainOptions {
  workshopLevel?: number;
  overrideEvolvedKind?: TileKind | null;
  allocateId: () => number;
}

/**
 * Executes a validated chain: clears tiles, spawns evolved tile(s) at the chain's tail coordinates,
 * drops remaining tiles under gravity, and refills vacancies.
 */
export function resolveChainOnGrid(
  grid: Grid,
  chain: readonly GridCoord[],
  config: GameConfig,
  spawnTile: TileSpawner,
  options: ResolveChainOptions,
): ChainResolutionResult {
  if (!isValidChain(grid, chain, config.grid.minChainLength)) {
    throw new Error('Attempted to resolve an invalid chain');
  }

  const clearedKind = grid[chain[0].row][chain[0].col].kind;
  const clearedTiles = chain.map(coord => ({
    tile: { ...grid[coord.row][coord.col] },
    coord,
  }));
  const orthoNeighbors = collectOrthoAdjacentToSet(chain);
  const tierBonus = getChainTierBonus(chain.length, config, options.workshopLevel ?? 0);

  const sparse: (Tile | null)[][] = grid.map(row => row.map(t => ({ ...t })));
  for (const c of chain) {
    sparse[c.row][c.col] = null;
  }

  const evolvedSpawns: EvolvedSpawnEvent[] = [];
  const baseEvolved =
    options.overrideEvolvedKind !== undefined
      ? options.overrideEvolvedKind
      : getNextEvolutionKind(clearedKind, false);

  if (baseEvolved) {
    const count = Math.min(tierBonus.evolvedSpawnCount, chain.length);
    for (let i = 0; i < count; i++) {
      const targetCoord = chain[chain.length - 1 - i];
      const kindForSlot =
        i === 0 && tierBonus.skipTier
          ? (getNextEvolutionKind(clearedKind, true) ?? baseEvolved)
          : baseEvolved;
      const evolvedTile: Tile = {
        id: options.allocateId(),
        kind: kindForSlot,
      };
      sparse[targetCoord.row][targetCoord.col] = evolvedTile;
      evolvedSpawns.push({
        tile: evolvedTile,
        row: targetCoord.row,
        col: targetCoord.col,
      });
    }
  }

  const { grid: refilled, movedTiles, spawnedTiles } = applyGravityAndRefill(sparse, spawnTile);

  return {
    grid: refilled,
    clearedKind,
    clearedTiles,
    evolvedSpawns,
    orthoNeighbors,
    movedTiles,
    spawnedTiles,
    tierBonus,
  };
}

/**
 * Checks whether at least one valid chain of length >= `minChainLength` exists on the 6x6 board.
 * For `minChainLength <= 3`, an 8-connected component of size >= 3 always contains a valid path.
 * For larger `minChainLength`, runs an exact bounded DFS.
 */
export function hasValidMove(grid: Grid, minChainLength = 3): boolean {
  const targetLen = Math.max(2, minChainLength);

  if (targetLen <= 3) {
    const visited = new Set<string>();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const startKey = `${r},${c}`;
        if (visited.has(startKey)) continue;
        const tile = grid[r][c];
        if (!isTileLinkable(tile)) continue;

        const queue: GridCoord[] = [{ row: r, col: c }];
        visited.add(startKey);
        let count = 0;
        while (queue.length > 0) {
          const cur = queue.shift()!;
          count++;
          if (count >= targetLen) return true;
          for (const n of get8DirNeighbors(cur)) {
            const nk = coordKey(n);
            if (visited.has(nk)) continue;
            const nt = grid[n.row][n.col];
            if (isTileLinkable(nt) && nt.kind === tile.kind) {
              visited.add(nk);
              queue.push(n);
            }
          }
        }
      }
    }
    return false;
  }

  // Exact simple-path DFS for minChainLength >= 4
  const dfs = (cur: GridCoord, kind: TileKind, visited: Set<string>, depth: number): boolean => {
    if (depth >= targetLen) return true;
    for (const n of get8DirNeighbors(cur)) {
      const nk = coordKey(n);
      if (visited.has(nk)) continue;
      const nt = grid[n.row][n.col];
      if (isTileLinkable(nt) && nt.kind === kind) {
        visited.add(nk);
        if (dfs(n, kind, visited, depth + 1)) return true;
        visited.delete(nk);
      }
    }
    return false;
  };

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const tile = grid[r][c];
      if (!isTileLinkable(tile)) continue;
      const visited = new Set<string>([`${r},${c}`]);
      if (dfs({ row: r, col: c }, tile.kind, visited, 1)) return true;
    }
  }
  return false;
}

/**
 * Finds one valid hint chain of length >= `minChainLength` (useful for tests & optional player hints).
 */
export function findAnyValidChain(grid: Grid, minChainLength = 3): GridCoord[] | null {
  const targetLen = Math.max(2, minChainLength);
  const dfs = (path: GridCoord[], kind: TileKind, visited: Set<string>): GridCoord[] | null => {
    if (path.length >= targetLen) return path;
    const cur = path[path.length - 1];
    for (const n of get8DirNeighbors(cur)) {
      const nk = coordKey(n);
      if (visited.has(nk)) continue;
      const nt = grid[n.row][n.col];
      if (isTileLinkable(nt) && nt.kind === kind) {
        visited.add(nk);
        const found = dfs([...path, n], kind, visited);
        if (found) return found;
        visited.delete(nk);
      }
    }
    return null;
  };

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const tile = grid[r][c];
      if (!isTileLinkable(tile)) continue;
      const start = { row: r, col: c };
      const found = dfs([start], tile.kind, new Set([coordKey(start)]));
      if (found) return found;
    }
  }
  return null;
}

/**
 * Shuffles all non-anchored (non-hazard, non-frozen) tiles in place while preserving tile IDs.
 * Guarantees a solvable board if at least `minChainLength` non-anchored tiles exist.
 */
export function reshuffleGrid(
  grid: Grid,
  rng: SeededRng,
  minChainLength = 3,
  fallbackKind?: TileKind,
): { grid: Grid; reshuffled: boolean } {
  const working = cloneGrid(grid);
  const slots: GridCoord[] = [];
  const movableTiles: Tile[] = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const t = working[r][c];
      if (!TILE_META[t.kind].isHazard && !t.frozen) {
        slots.push({ row: r, col: c });
        movableTiles.push(t);
      }
    }
  }

  if (movableTiles.length < minChainLength) {
    return { grid: working, reshuffled: false };
  }

  for (let attempt = 0; attempt < 40; attempt++) {
    const shuffled = rng.shuffle([...movableTiles]);
    for (let i = 0; i < slots.length; i++) {
      working[slots[i].row][slots[i].col] = shuffled[i];
    }
    if (hasValidMove(working, minChainLength)) {
      return { grid: working, reshuffled: true };
    }
  }

  // Deterministic rescue: find an adjacent cluster of `minChainLength` movable slots and place matching tiles there
  const counts = new Map<TileKind, number>();
  for (const t of movableTiles) {
    counts.set(t.kind, (counts.get(t.kind) ?? 0) + 1);
  }
  let targetKind: TileKind | null = null;
  let bestCount = 0;
  for (const [k, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      targetKind = k;
    }
  }

  const slotSet = new Set(slots.map(coordKey));
  const findSlotPath = (): GridCoord[] | null => {
    const dfs = (path: GridCoord[], visited: Set<string>): GridCoord[] | null => {
      if (path.length >= minChainLength) return path;
      for (const n of get8DirNeighbors(path[path.length - 1])) {
        const nk = coordKey(n);
        if (slotSet.has(nk) && !visited.has(nk)) {
          visited.add(nk);
          const res = dfs([...path, n], visited);
          if (res) return res;
          visited.delete(nk);
        }
      }
      return null;
    };
    for (const s of slots) {
      const res = dfs([s], new Set([coordKey(s)]));
      if (res) return res;
    }
    return null;
  };

  const cluster = findSlotPath();
  if (cluster && targetKind) {
    const matching = movableTiles.filter(t => t.kind === targetKind);
    const others = movableTiles.filter(t => t.kind !== targetKind);
    // If fewer than minChainLength of the most common kind exist, convert extra movable tiles so the board is guaranteed playable
    while (matching.length < minChainLength && others.length > 0) {
      const converted = others.pop()!;
      converted.kind = fallbackKind ?? targetKind;
      matching.push(converted);
    }
    const clusterKeys = new Set(cluster.map(coordKey));
    const remainingSlots = slots.filter(s => !clusterKeys.has(coordKey(s)));
    for (let i = 0; i < cluster.length; i++) {
      working[cluster[i].row][cluster[i].col] = matching[i];
    }
    const leftoverTiles = [...matching.slice(cluster.length), ...others];
    for (let i = 0; i < remainingSlots.length; i++) {
      working[remainingSlots[i].row][remainingSlots[i].col] = leftoverTiles[i];
    }
    return { grid: working, reshuffled: true };
  }

  return { grid: working, reshuffled: true };
}

/** Initializes a fresh 6x6 board and guarantees at least one valid chain exists. */
export function initSolvableGrid(
  spawnTile: TileSpawner,
  rng: SeededRng,
  minChainLength = 3,
  fallbackKind?: TileKind,
): Grid {
  const grid: Grid = Array.from({ length: GRID_SIZE }, (_, row) =>
    Array.from({ length: GRID_SIZE }, (_, col) => spawnTile(row, col)),
  );
  if (hasValidMove(grid, minChainLength)) {
    return grid;
  }
  return reshuffleGrid(grid, rng, minChainLength, fallbackKind).grid;
}

/** Evaluates whether pointer `(x, y)` inside a cell falls within the inner circular hit-radius for diagonal forgiveness. */
export function isWithinDiagonalHitRadius(
  localX: number,
  localY: number,
  cellSize: number,
  radiusRatio = 0.38,
): boolean {
  const cx = cellSize * 0.5;
  const cy = cellSize * 0.5;
  const dx = localX - cx;
  const dy = localY - cy;
  const maxR = cellSize * radiusRatio;
  return dx * dx + dy * dy <= maxR * maxR;
}
