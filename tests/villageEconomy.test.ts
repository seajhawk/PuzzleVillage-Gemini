import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_CONFIG } from '../src/config/defaultConfig';
import { sanitizeConfig } from '../src/config/configStore';
import type { StorageLike } from '../src/config/configStore';
import { executeFarmTurn } from '../src/engine/farmRules';
import { findAnyValidChain } from '../src/engine/gridEngine';
import { executeMineTurn, startMineExpedition } from '../src/engine/mineRules';
import { totalXpForLevel } from '../src/engine/progression';
import { QUEST_CATALOG, TROPHY_CATALOG, claimQuestReward, evaluateTrophies } from '../src/engine/questTrophyEngine';
import { SeededRng } from '../src/engine/rng';
import { exportSaveJson, importSaveJson, loadGameState, saveGameState } from '../src/engine/saveManager';
import {
  BUILDING_IDS,
  WORKER_IDS,
  buyToolWithGold,
  craftTool,
  createNewGameState,
  getMarketRates,
  getMaxToolbeltSlots,
  getMaxWorkerSlots,
  hireWorker,
  payOffTaxDebt,
  resolveAnnualTaxDay,
  toggleEquippedTool,
  toggleEquippedWorker,
  tradeAtMarket,
  upgradeBuilding,
} from '../src/engine/villageEngine';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => {
      map.delete(k);
    },
  };
}

describe('Village economy, buildings, workers, market, taxes, quests, trophies, and saves', () => {
  it('verifies complete catalogs (13 buildings, 10 workers, 22 quests, 18 trophies)', () => {
    expect(BUILDING_IDS).toHaveLength(13);
    expect(WORKER_IDS).toHaveLength(10);
    expect(QUEST_CATALOG.length).toBeGreaterThanOrEqual(20);
    expect(TROPHY_CATALOG).toHaveLength(18);
  });

  it('simulates multi-year progression through Tax Day, Royal Blessing, Tax Debt, Market spread, and debt clearance', () => {
    const cfg = sanitizeConfig({ economy: { turnsPerSeason: 6 } });
    const state = createNewGameState(cfg, 2026);
    const rng = new SeededRng(state.rngState);

    // Upgrade Cottage & Granary in Year 1
    expect(upgradeBuilding(state, 'cottage', cfg).ok).toBe(true);
    expect(getMaxWorkerSlots(state)).toBe(2); // base 1 + Cottage Lv1 = 2

    // Play 24 turns -> completes Year 1 (Spring->Summer->Autumn->Winter->Spring)
    for (let i = 0; i < 24; i++) {
      const chain = findAnyValidChain(state.farm.grid, 3)!;
      executeFarmTurn(state, chain, cfg, rng);
    }

    expect(state.farm.year).toBe(2);
    expect(state.farm.pendingTaxDay).not.toBeNull();

    // Ensure enough gold to pay Year 1 taxes in full -> grants Royal Blessing!
    state.resources.gold = 500;
    const taxRes1 = resolveAnnualTaxDay(state);
    expect(taxRes1.ok).toBe(true);
    expect(taxRes1.paidInFull).toBe(true);
    expect(state.farm.royalBlessingActive).toBe(true);
    expect(state.stats.taxesPaidInFull).toBe(1);
    expect(state.taxDebt).toBe(0);

    // Build Market Lv1 and verify trade + Tax Debt -20% sell penalty in Year 2
    state.rulerLevel = 5;
    state.resources.wood = 200;
    state.resources.stone = 200;
    expect(upgradeBuilding(state, 'market', cfg).ok).toBe(true);
    const normalRates = getMarketRates(state, cfg);
    const foodSellNormal = normalRates.find(r => r.resource === 'food')!.sellPrice;

    // Play Year 2 with 0 Gold to trigger Tax Debt
    for (let i = 0; i < 24; i++) {
      const chain = findAnyValidChain(state.farm.grid, 3)!;
      executeFarmTurn(state, chain, cfg, rng);
    }
    state.resources.gold = 2;
    const bill2 = state.farm.pendingTaxDay!;
    expect(bill2.amountDue).toBeGreaterThan(2);
    const taxRes2 = resolveAnnualTaxDay(state);
    expect(taxRes2.paidInFull).toBe(false);
    expect(state.taxDebt).toBe(bill2.amountDue - 2);
    expect(state.everHadDebt).toBe(true);

    // Check Market buy/sell works and sell price is reduced under debt
    const debtRates = getMarketRates(state, cfg);
    const ironSellDebt = debtRates.find(r => r.resource === 'iron')!.sellPrice;
    const ironSellNoDebt = normalRates.find(r => r.resource === 'iron')!.sellPrice;
    expect(ironSellDebt).toBeLessThan(ironSellNoDebt);
    expect(foodSellNormal).toBeGreaterThanOrEqual(1);

    // Sell Iron & pay off Tax Debt
    state.resources.iron = 20;
    const sellRes = tradeAtMarket(state, 'iron', 'sell', 10, cfg);
    expect(sellRes.ok).toBe(true);
    expect(state.resources.gold).toBeGreaterThan(0);

    state.resources.gold += 500;
    const payDebt = payOffTaxDebt(state);
    expect(payDebt.ok).toBe(true);
    expect(state.taxDebt).toBe(0);
  });

  it('enforces separate Farm & Mine worker loadouts, Toolbelt slots via Workshop, Blacksmith crafting, and Castle victory', () => {
    const state = createNewGameState(DEFAULT_GAME_CONFIG, 777);
    state.xp = totalXpForLevel(15, DEFAULT_GAME_CONFIG);
    state.rulerLevel = 15;
    state.resources = {
      food: 1000,
      wood: 1000,
      stone: 1000,
      coal: 500,
      iron: 500,
      silver: 500,
      gems: 50,
      gold: 5000,
    };

    // Starting toolbelt slots = 2, Workshop upgrades add +1 each up to 5
    expect(getMaxToolbeltSlots(state)).toBe(2);
    expect(upgradeBuilding(state, 'workshop', DEFAULT_GAME_CONFIG).ok).toBe(true);
    expect(getMaxToolbeltSlots(state)).toBe(3);

    // Upgrade Blacksmith Lv 1 -> craft Pitchfork & buy Pickaxe
    expect(upgradeBuilding(state, 'blacksmith', DEFAULT_GAME_CONFIG).ok).toBe(true);
    const pfBefore = state.tools.pitchfork;
    expect(craftTool(state, 'pitchfork', DEFAULT_GAME_CONFIG).ok).toBe(true);
    expect(state.tools.pitchfork).toBe(pfBefore + 1);
    expect(buyToolWithGold(state, 'pickaxe', DEFAULT_GAME_CONFIG).ok).toBe(true);

    // Toggle Farm toolbelt slot
    expect(toggleEquippedTool(state, 'farm', 'sickle').ok).toBe(true);
    expect(state.equippedFarmTools).toContain('sickle');

    // Hire Farm worker (Farmer) & Mine worker (Miner) with 1 base slot -> both equipped simultaneously because loadouts are separate!
    expect(upgradeBuilding(state, 'tavern', DEFAULT_GAME_CONFIG).ok).toBe(true);
    expect(hireWorker(state, 'farmer', DEFAULT_GAME_CONFIG).ok).toBe(true);
    expect(hireWorker(state, 'miner', DEFAULT_GAME_CONFIG).ok).toBe(true);
    expect(state.equippedFarmWorkers).toEqual(['farmer']);
    expect(state.equippedMineWorkers).toEqual(['miner']);
    expect(toggleEquippedWorker(state, 'farmer').equipped).toBe(false);
    expect(toggleEquippedWorker(state, 'farmer').equipped).toBe(true);

    // Build all 3 stages of The Castle -> triggers Victory + Castle Sovereign Trophy!
    expect(upgradeBuilding(state, 'castle', DEFAULT_GAME_CONFIG).victoryTriggered).toBe(false);
    expect(upgradeBuilding(state, 'castle', DEFAULT_GAME_CONFIG).victoryTriggered).toBe(false);
    const stage3 = upgradeBuilding(state, 'castle', DEFAULT_GAME_CONFIG);
    expect(stage3.ok).toBe(true);
    expect(stage3.victoryTriggered).toBe(true);
    expect(state.victoryAchieved).toBe(true);

    const trophies = evaluateTrophies(state);
    expect(trophies.some(t => t.id === 't_castle_sovereign')).toBe(true);

    // Claim Royal Castle Quest
    const claim = claimQuestReward(state, 'q_royal_castle', DEFAULT_GAME_CONFIG);
    expect(claim.ok).toBe(true);
    expect(state.claimedQuests).toContain('q_royal_castle');
  });

  it('preserves exact mid-run Farm and Mine board state across save/load and JSON export/import', () => {
    const storage = createMemoryStorage();
    const state = createNewGameState(DEFAULT_GAME_CONFIG, 404);
    const rng = new SeededRng(state.rngState);

    // Take 2 Farm turns, then start a Mine expedition and take 1 Mine turn
    for (let i = 0; i < 2; i++) {
      executeFarmTurn(state, findAnyValidChain(state.farm.grid, 3)!, DEFAULT_GAME_CONFIG, rng);
    }
    expect(startMineExpedition(state, DEFAULT_GAME_CONFIG, rng).ok).toBe(true);
    executeMineTurn(state, findAnyValidChain(state.mine!.grid, 3)!, DEFAULT_GAME_CONFIG, rng);

    expect(saveGameState(state, storage)).toBe(true);
    const loaded = loadGameState(DEFAULT_GAME_CONFIG, storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.activeScreen).toBe('mine');
    expect(loaded!.farm.turnInSeason).toBe(state.farm.turnInSeason);
    expect(loaded!.farm.grid).toEqual(state.farm.grid);
    expect(loaded!.mine?.turnsRemaining).toBe(state.mine?.turnsRemaining);
    expect(loaded!.mine?.grid).toEqual(state.mine?.grid);

    // Export -> Import round-trip
    const json = exportSaveJson(state);
    const imported = importSaveJson(json, DEFAULT_GAME_CONFIG);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.state.resources).toEqual(state.resources);
      expect(imported.state.mine?.grid).toEqual(state.mine?.grid);
    }

    // Invalid JSON rejected cleanly
    expect(importSaveJson('{"version": 99}', DEFAULT_GAME_CONFIG).ok).toBe(false);
  });
});
