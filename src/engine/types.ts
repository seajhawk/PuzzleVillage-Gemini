import type { ResourceId, Season } from '../config/types';

export type BoardMode = 'farm' | 'mine';

export type ResourceBundle = Record<ResourceId, number>;
export type PartialResources = Partial<ResourceBundle>;

export type FarmResourceTileKind =
  | 'grass'
  | 'wheat'
  | 'chicken'
  | 'pig'
  | 'cow'
  | 'bush'
  | 'tree'
  | 'ancient_tree';

export type FarmHazardTileKind = 'rat' | 'wolf' | 'bandit';
export type FarmTileKind = FarmResourceTileKind | FarmHazardTileKind;

export type MineResourceTileKind =
  | 'dirt'
  | 'stone'
  | 'coal'
  | 'iron'
  | 'silver'
  | 'gold_ore'
  | 'gem'
  | 'chest';

export type MineHazardTileKind = 'boulder' | 'gas';
export type MineTileKind = MineResourceTileKind | MineHazardTileKind;

export type TileKind = FarmTileKind | MineTileKind;

export interface Tile {
  id: number;
  kind: TileKind;
  frozen?: boolean;
  hp?: number;
  maxHp?: number;
  countdown?: number;
  lockHits?: number;
  maxLockHits?: number;
}

export interface GridCoord {
  row: number;
  col: number;
}

export type Grid = Tile[][];

export type BuildingId =
  | 'cottage'
  | 'granary'
  | 'lumber_mill'
  | 'windmill'
  | 'bakery'
  | 'blacksmith'
  | 'market'
  | 'tavern'
  | 'watchtower'
  | 'chapel'
  | 'treasury'
  | 'workshop'
  | 'castle';

export type FarmWorkerId = 'farmer' | 'woodcutter' | 'shepherd' | 'hunter' | 'tax_advisor';
export type MineWorkerId = 'miner' | 'geologist' | 'demolitionist' | 'torchbearer' | 'locksmith';
export type WorkerId = FarmWorkerId | MineWorkerId;

export type FarmToolId = 'pitchfork' | 'sickle' | 'fertilizer' | 'shuffle_horn';
export type MineToolId = 'pickaxe' | 'bomb' | 'key' | 'lantern' | 'vent_fan';
export type ToolId = FarmToolId | MineToolId;

export interface TileMoveEvent {
  tileId: number;
  fromRow: number;
  toRow: number;
  col: number;
}

export interface TileSpawnEvent {
  tile: Tile;
  row: number;
  col: number;
  dropFromRow: number;
}

export interface EvolvedSpawnEvent {
  tile: Tile;
  row: number;
  col: number;
}

export interface HazardFeedbackEvent {
  kind: 'thaw' | 'damage' | 'defeat' | 'hazard_act' | 'chest_hit' | 'chest_open' | 'cave_in' | 'gas_drain' | 'hunter_shot';
  coord: GridCoord;
  tileKind?: TileKind;
  text: string;
  resources?: PartialResources;
  toolFound?: ToolId;
}

export interface TaxBill {
  year: number;
  totalBuildingLevels: number;
  grossAmount: number;
  discountPercent: number;
  amountDue: number;
}

export interface FarmRunState {
  grid: Grid;
  nextTileId: number;
  year: number;
  season: Season;
  turnInSeason: number;
  totalFarmTurns: number;
  royalBlessingActive: boolean;
  hunterTurnCounter: number;
  seasonHarvest: ResourceBundle;
  yearHarvest: ResourceBundle;
  sessionXp: number;
  pendingTaxDay: TaxBill | null;
}

export interface MineRunState {
  active: boolean;
  grid: Grid;
  nextTileId: number;
  turnsRemaining: number;
  maxTurns: number;
  turnsTaken: number;
  depth: number;
  runHarvest: ResourceBundle;
  runXp: number;
  chestsOpened: number;
  bouldersBroken: number;
  gasCleared: number;
  toolsFound: Partial<Record<ToolId, number>>;
  caveInCounter: number;
  freeBombGranted: boolean;
}

export interface LifetimeStats {
  totalTurnsPlayed: number;
  farmTurnsPlayed: number;
  mineTurnsPlayed: number;
  longestChain: number;
  chainsMade: number;
  totalHarvested: ResourceBundle;
  cowsBred: number;
  ancientTreesGrown: number;
  gemsUnearthed: number;
  chestsOpened: number;
  megaChestsOpened: number;
  ratsDefeated: number;
  wolvesDefeated: number;
  banditsDefeated: number;
  bouldersBroken: number;
  gasCleared: number;
  toolsUsed: number;
  toolsCrafted: number;
  marketTrades: number;
  mineExpeditionsCompleted: number;
  yearsSurvived: number;
  taxesPaidInFull: number;
  buildingsConstructedOrUpgraded: number;
}

export type ActiveScreen = 'title' | 'village' | 'farm' | 'mine';

export interface GameState {
  version: 1;
  seed: number;
  rngState: number;
  resources: ResourceBundle;
  xp: number;
  rulerLevel: number;
  buildings: Record<BuildingId, number>;
  hiredWorkers: WorkerId[];
  equippedFarmWorkers: WorkerId[];
  equippedMineWorkers: WorkerId[];
  tools: Record<ToolId, number>;
  equippedFarmTools: ToolId[];
  equippedMineTools: ToolId[];
  taxDebt: number;
  everHadDebt: boolean;
  victoryAchieved: boolean;
  endlessMode: boolean;
  claimedQuests: string[];
  unlockedTrophies: string[];
  stats: LifetimeStats;
  farm: FarmRunState;
  mine: MineRunState | null;
  activeScreen: ActiveScreen;
}

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  order: number;
  category: 'onboarding' | 'farm' | 'mine' | 'village' | 'endgame';
  target: number;
  getProgress: (state: GameState) => number;
  rewards: {
    gold?: number;
    xp?: number;
    resources?: PartialResources;
    tools?: Partial<Record<ToolId, number>>;
  };
}

export interface TrophyDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  check: (state: GameState) => boolean;
}

export interface NotificationToast {
  id: string;
  kind: 'trophy' | 'quest' | 'level' | 'season' | 'info' | 'warning';
  title: string;
  message: string;
}

export function createEmptyResources(): ResourceBundle {
  return {
    food: 0,
    wood: 0,
    stone: 0,
    coal: 0,
    iron: 0,
    silver: 0,
    gems: 0,
    gold: 0,
  };
}

export function addResources(target: ResourceBundle, delta: PartialResources): ResourceBundle {
  const next = { ...target };
  for (const key of Object.keys(delta) as ResourceId[]) {
    const val = delta[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      next[key] = Math.max(0, Math.round(next[key] + val));
    }
  }
  return next;
}

export function hasResources(wallet: ResourceBundle, cost: PartialResources): boolean {
  for (const key of Object.keys(cost) as ResourceId[]) {
    const needed = cost[key] ?? 0;
    if (wallet[key] < needed) return false;
  }
  return true;
}

export function subtractResources(wallet: ResourceBundle, cost: PartialResources): ResourceBundle {
  const next = { ...wallet };
  for (const key of Object.keys(cost) as ResourceId[]) {
    const needed = cost[key] ?? 0;
    next[key] = Math.max(0, next[key] - needed);
  }
  return next;
}
