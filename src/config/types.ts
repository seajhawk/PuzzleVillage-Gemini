export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type AnimationSpeed = 1 | 1.5 | 2;

export type ResourceId =
  | 'food'
  | 'wood'
  | 'stone'
  | 'coal'
  | 'iron'
  | 'silver'
  | 'gems'
  | 'gold';

export interface FarmSeasonWeights {
  grass: number;
  wheat: number;
  chicken: number;
  pig: number;
  cow: number;
  bush: number;
  tree: number;
  ancient_tree: number;
}

export interface MineBaseWeights {
  dirt: number;
  stone: number;
  coal: number;
  iron: number;
  silver: number;
  gold_ore: number;
  gem: number;
  chest: number;
}

export interface AudioConfig {
  masterMute: boolean;
  sfxVolume: number;
  musicVolume: number;
}

export interface DisplayConfig {
  animationSpeed: AnimationSpeed;
  reducedMotion: boolean;
  hapticsEnabled: boolean;
}

export interface GridConfig {
  minChainLength: number;
  diagonalHitRadius: number;
  chainMediumThreshold: number;
  chainLongThreshold: number;
  chainMediumMultiplier: number;
  chainLongMultiplier: number;
  chainLongSkipTier: boolean;
}

export interface FarmSpawnsConfig {
  seasons: Record<Season, FarmSeasonWeights>;
  ratChance: Record<Season, number>;
  wolfChance: Record<Season, number>;
  banditChance: Record<Season, number>;
  winterFreezeChance: number;
}

export interface MineSpawnsConfig {
  weights: MineBaseWeights;
  boulderChance: number;
  gasChance: number;
  caveInInterval: number;
  caveInMinBoulders: number;
  caveInMaxBoulders: number;
}

export interface EconomyConfig {
  turnsPerSeason: number;
  mineEntryFoodCost: number;
  mineBaseTurns: number;
  buildingCostMultiplier: number;
  toolCostMultiplier: number;
  workerCostMultiplier: number;
  marketSpreadMultiplier: number;
  baseTaxPerLevel: number;
  annualTaxGrowth: number;
  yieldMultipliers: Record<ResourceId, number>;
}

export interface ProgressionConfig {
  xpMultiplier: number;
  levelXpBase: number;
  levelXpExponent: number;
  ratHp: number;
  ratActionInterval: number;
  wolfHp: number;
  wolfActionInterval: number;
  banditHp: number;
  banditActionInterval: number;
  boulderHp: number;
  gasSpreadInterval: number;
  gasDrainThreshold: number;
  chestUnlockHits: number;
}

export interface GameConfig {
  audio: AudioConfig;
  display: DisplayConfig;
  grid: GridConfig;
  farmSpawns: FarmSpawnsConfig;
  mineSpawns: MineSpawnsConfig;
  economy: EconomyConfig;
  progression: ProgressionConfig;
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};

export interface NumericRange {
  min: number;
  max: number;
  step?: number;
  integer?: boolean;
}

export interface ConfigPreset {
  id: 'classic' | 'cozy' | 'hardcore';
  name: string;
  description: string;
  overrides: DeepPartial<GameConfig>;
}

export interface ConfigValidationResult {
  valid: boolean;
  errors: string[];
  config: GameConfig;
}
