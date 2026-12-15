import type { GameConfig } from '../config/types';
import type { StorageLike } from '../config/configStore';
import { GRID_SIZE } from './gridEngine';
import { computeRulerLevelFromXp } from './progression';
import { createEmptyResources, type BuildingId, type GameState, type Grid, type ToolId } from './types';
import { BUILDING_IDS, createNewGameState } from './villageEngine';

export const SAVE_STORAGE_KEY = 'puzzlevillage_save_v1';
export const SAVE_VERSION = 1;

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidGrid(grid: unknown): grid is Grid {
  if (!Array.isArray(grid) || grid.length !== GRID_SIZE) return false;
  for (const row of grid) {
    if (!Array.isArray(row) || row.length !== GRID_SIZE) return false;
    for (const tile of row) {
      if (!isObject(tile) || typeof tile.id !== 'number' || typeof tile.kind !== 'string') {
        return false;
      }
    }
  }
  return true;
}

/**
 * Validates and normalizes a deserialized Save JSON object into a safe GameState,
 * preserving exact mid-run Farm and Mine board states.
 */
export function hydrateSaveObject(
  parsed: unknown,
  config: GameConfig,
): { ok: true; state: GameState } | { ok: false; error: string } {
  if (!isObject(parsed)) {
    return { ok: false, error: 'Save file must be a JSON object.' };
  }
  if (parsed.version !== SAVE_VERSION) {
    return { ok: false, error: `Unsupported save version: ${String(parsed.version)}` };
  }
  if (!isObject(parsed.farm) || !isValidGrid(parsed.farm.grid)) {
    return { ok: false, error: 'Save file is missing a valid 6×6 Farm board.' };
  }
  if (parsed.mine !== null && parsed.mine !== undefined) {
    if (!isObject(parsed.mine) || !isValidGrid(parsed.mine.grid)) {
      return { ok: false, error: 'Save file contains an invalid Mine board.' };
    }
  }

  const fresh = createNewGameState(config, typeof parsed.seed === 'number' ? parsed.seed : Date.now() >>> 0);
  const resIn = isObject(parsed.resources) ? parsed.resources : {};
  const resources = createEmptyResources();
  for (const k of Object.keys(resources) as (keyof typeof resources)[]) {
    const val = resIn[k];
    resources[k] = typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.round(val)) : fresh.resources[k];
  }

  const buildings = { ...fresh.buildings };
  if (isObject(parsed.buildings)) {
    for (const b of BUILDING_IDS) {
      const val = parsed.buildings[b];
      if (typeof val === 'number' && Number.isFinite(val)) {
        buildings[b as BuildingId] = Math.max(0, Math.floor(val));
      }
    }
  }

  const tools = { ...fresh.tools };
  if (isObject(parsed.tools)) {
    for (const t of Object.keys(tools) as ToolId[]) {
      const val = parsed.tools[t];
      if (typeof val === 'number' && Number.isFinite(val)) {
        tools[t] = Math.max(0, Math.floor(val));
      }
    }
  }

  const xp = typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, Math.floor(parsed.xp)) : 0;
  const levelInfo = computeRulerLevelFromXp(xp, config);

  const statsIn = isObject(parsed.stats) ? parsed.stats : {};
  const totalHarvested = createEmptyResources();
  if (isObject(statsIn.totalHarvested)) {
    for (const k of Object.keys(totalHarvested) as (keyof typeof totalHarvested)[]) {
      const v = statsIn.totalHarvested[k];
      if (typeof v === 'number' && Number.isFinite(v)) totalHarvested[k] = Math.max(0, Math.round(v));
    }
  }

  const stats = {
    ...fresh.stats,
    ...(statsIn as Partial<GameState['stats']>),
    totalHarvested,
  };

  const merged: GameState = {
    version: 1,
    seed: typeof parsed.seed === 'number' ? parsed.seed : fresh.seed,
    rngState: typeof parsed.rngState === 'number' ? parsed.rngState : fresh.rngState,
    resources,
    xp,
    rulerLevel: levelInfo.level,
    buildings,
    hiredWorkers: Array.isArray(parsed.hiredWorkers) ? (parsed.hiredWorkers as GameState['hiredWorkers']) : [],
    equippedFarmWorkers: Array.isArray(parsed.equippedFarmWorkers)
      ? (parsed.equippedFarmWorkers as GameState['equippedFarmWorkers'])
      : [],
    equippedMineWorkers: Array.isArray(parsed.equippedMineWorkers)
      ? (parsed.equippedMineWorkers as GameState['equippedMineWorkers'])
      : [],
    tools,
    equippedFarmTools: Array.isArray(parsed.equippedFarmTools)
      ? (parsed.equippedFarmTools as GameState['equippedFarmTools'])
      : fresh.equippedFarmTools,
    equippedMineTools: Array.isArray(parsed.equippedMineTools)
      ? (parsed.equippedMineTools as GameState['equippedMineTools'])
      : fresh.equippedMineTools,
    taxDebt: typeof parsed.taxDebt === 'number' && Number.isFinite(parsed.taxDebt) ? Math.max(0, Math.round(parsed.taxDebt)) : 0,
    everHadDebt: Boolean(parsed.everHadDebt),
    victoryAchieved: Boolean(parsed.victoryAchieved),
    endlessMode: Boolean(parsed.endlessMode),
    claimedQuests: Array.isArray(parsed.claimedQuests) ? (parsed.claimedQuests as string[]) : [],
    unlockedTrophies: Array.isArray(parsed.unlockedTrophies) ? (parsed.unlockedTrophies as string[]) : [],
    stats,
    farm: {
      ...fresh.farm,
      ...(parsed.farm as unknown as GameState['farm']),
    },
    mine: parsed.mine ? (parsed.mine as unknown as GameState['mine']) : null,
    activeScreen:
      parsed.activeScreen === 'village' || parsed.activeScreen === 'farm' || parsed.activeScreen === 'mine'
        ? parsed.activeScreen
        : 'village',
  };

  // If saved screen was mine without an active mine run, fall back to village
  if (merged.activeScreen === 'mine' && (!merged.mine || !merged.mine.active)) {
    merged.activeScreen = 'village';
  }

  return { ok: true, state: merged };
}

export function saveGameState(state: GameState, storage?: StorageLike): boolean {
  const s = getStorage(storage);
  if (!s) return false;
  try {
    s.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadGameState(config: GameConfig, storage?: StorageLike): GameState | null {
  const s = getStorage(storage);
  if (!s) return null;
  try {
    const raw = s.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const hydrated = hydrateSaveObject(parsed, config);
    return hydrated.ok ? hydrated.state : null;
  } catch {
    return null;
  }
}

export function clearSavedGame(storage?: StorageLike): void {
  const s = getStorage(storage);
  if (!s) return;
  try {
    s.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function exportSaveJson(state: GameState): string {
  return JSON.stringify(state, null, 2);
}

export function importSaveJson(
  rawJson: string,
  config: GameConfig,
): { ok: true; state: GameState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson);
    return hydrateSaveObject(parsed, config);
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
}
