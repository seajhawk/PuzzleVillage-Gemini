import type { GameConfig } from '../config/types';
import { applyXpGain, getTotalBuildingLevels } from './progression';
import {
  addResources,
  type GameState,
  type QuestDefinition,
  type ToolId,
  type TrophyDefinition,
} from './types';
import { BUILDING_IDS } from './villageEngine';

export const QUEST_CATALOG: readonly QuestDefinition[] = [
  {
    id: 'q_harvest_food_25',
    title: 'First Harvest',
    description: 'Harvest 25 total Food on the Farm.',
    order: 1,
    category: 'onboarding',
    target: 25,
    getProgress: s => s.stats.totalHarvested.food,
    rewards: { gold: 25, xp: 30 },
  },
  {
    id: 'q_harvest_wood_15',
    title: 'Timber Gatherer',
    description: 'Harvest 15 total Wood from Bushes and Trees.',
    order: 2,
    category: 'onboarding',
    target: 15,
    getProgress: s => s.stats.totalHarvested.wood,
    rewards: { gold: 25, xp: 30 },
  },
  {
    id: 'q_build_cottage',
    title: 'Raise a Cottage',
    description: 'Construct a Cottage in the Village to expand Worker slots.',
    order: 3,
    category: 'onboarding',
    target: 1,
    getProgress: s => s.buildings.cottage,
    rewards: { gold: 35, xp: 40, tools: { pitchfork: 1 } },
  },
  {
    id: 'q_build_granary',
    title: 'Store the Grain',
    description: 'Construct the Granary to boost Farm Food yields.',
    order: 4,
    category: 'onboarding',
    target: 1,
    getProgress: s => s.buildings.granary,
    rewards: { gold: 35, xp: 40 },
  },
  {
    id: 'q_build_blacksmith',
    title: 'Light the Forge',
    description: 'Build the Blacksmith to craft Farm & Mine tools.',
    order: 5,
    category: 'onboarding',
    target: 1,
    getProgress: s => s.buildings.blacksmith,
    rewards: { gold: 45, xp: 50, tools: { pickaxe: 1 } },
  },
  {
    id: 'q_first_mine',
    title: 'Into the Depths',
    description: 'Complete your first Mine expedition.',
    order: 6,
    category: 'onboarding',
    target: 1,
    getProgress: s => s.stats.mineExpeditionsCompleted,
    rewards: { gold: 60, xp: 60, tools: { bomb: 1 } },
  },
  {
    id: 'q_build_tavern',
    title: 'Open the Tavern',
    description: 'Build the Tavern so Workers can visit your village.',
    order: 7,
    category: 'village',
    target: 1,
    getProgress: s => s.buildings.tavern,
    rewards: { gold: 50, xp: 50 },
  },
  {
    id: 'q_hire_worker',
    title: 'Helping Hands',
    description: 'Hire your first Worker at the Tavern.',
    order: 8,
    category: 'village',
    target: 1,
    getProgress: s => s.hiredWorkers.length,
    rewards: { gold: 55, xp: 55 },
  },
  {
    id: 'q_chain_6',
    title: 'Clever Linker',
    description: 'Connect a chain of 6 or more matching tiles.',
    order: 9,
    category: 'farm',
    target: 6,
    getProgress: s => s.stats.longestChain,
    rewards: { gold: 45, xp: 45 },
  },
  {
    id: 'q_build_market',
    title: 'Market Day',
    description: 'Construct the Market to trade resources for Gold.',
    order: 10,
    category: 'village',
    target: 1,
    getProgress: s => s.buildings.market,
    rewards: { gold: 50, xp: 55 },
  },
  {
    id: 'q_first_trade',
    title: 'Shrewd Merchant',
    description: 'Complete 3 trades at the Village Market.',
    order: 11,
    category: 'village',
    target: 3,
    getProgress: s => s.stats.marketTrades,
    rewards: { gold: 60, xp: 50 },
  },
  {
    id: 'q_year_one',
    title: 'First Winter Survived',
    description: 'Complete Year 1 on the Farm and face Annual Tax Day.',
    order: 12,
    category: 'farm',
    target: 1,
    getProgress: s => s.stats.yearsSurvived,
    rewards: { gold: 80, xp: 80, tools: { sickle: 1 } },
  },
  {
    id: 'q_build_bakery',
    title: 'Fresh Loaves',
    description: 'Build the Bakery to extend Mine expedition turns.',
    order: 13,
    category: 'mine',
    target: 1,
    getProgress: s => s.buildings.bakery,
    rewards: { gold: 55, xp: 55, tools: { lantern: 1 } },
  },
  {
    id: 'q_breed_cow',
    title: 'Prize Herd',
    description: 'Evolve Pigs into a Cow on the Farm.',
    order: 14,
    category: 'farm',
    target: 1,
    getProgress: s => s.stats.cowsBred,
    rewards: { gold: 90, xp: 90 },
  },
  {
    id: 'q_open_chests_3',
    title: 'Lockpicker',
    description: 'Open 3 Treasure Chests in the Mine.',
    order: 15,
    category: 'mine',
    target: 3,
    getProgress: s => s.stats.chestsOpened,
    rewards: { gold: 85, xp: 80, tools: { key: 1 } },
  },
  {
    id: 'q_build_watchtower',
    title: 'Watchful Eyes',
    description: 'Upgrade Watchtower to Lv 2 to keep Bandits away.',
    order: 16,
    category: 'village',
    target: 2,
    getProgress: s => s.buildings.watchtower,
    rewards: { gold: 100, xp: 95 },
  },
  {
    id: 'q_unearth_gem',
    title: 'Sparkle in the Stone',
    description: 'Unearth your first Gem in the Mine.',
    order: 17,
    category: 'mine',
    target: 1,
    getProgress: s => s.stats.gemsUnearthed,
    rewards: { gold: 120, xp: 110 },
  },
  {
    id: 'q_build_workshop',
    title: 'Master Tinkerer',
    description: 'Construct the Workshop to add a Toolbelt slot and boost long chains.',
    order: 18,
    category: 'village',
    target: 1,
    getProgress: s => s.buildings.workshop,
    rewards: { gold: 110, xp: 100, tools: { vent_fan: 1 } },
  },
  {
    id: 'q_build_treasury',
    title: 'Royal Vault',
    description: 'Construct the Treasury to lower taxes and boost Gold gains.',
    order: 19,
    category: 'village',
    target: 1,
    getProgress: s => s.buildings.treasury,
    rewards: { gold: 130, xp: 110 },
  },
  {
    id: 'q_hire_4_workers',
    title: 'Bustling Guild',
    description: 'Hire 4 Workers at the Tavern.',
    order: 20,
    category: 'village',
    target: 4,
    getProgress: s => s.hiredWorkers.length,
    rewards: { gold: 160, xp: 130 },
  },
  {
    id: 'q_castle_keep',
    title: 'Lay the Foundation',
    description: 'Build Stage 1 of The Castle (Castle Keep).',
    order: 21,
    category: 'endgame',
    target: 1,
    getProgress: s => s.buildings.castle,
    rewards: { gold: 250, xp: 200, resources: { gems: 1 } },
  },
  {
    id: 'q_royal_castle',
    title: 'Construct the Royal Castle',
    description: 'Complete Stage 3 of The Castle to become Sovereign of Puzzle Village!',
    order: 22,
    category: 'endgame',
    target: 3,
    getProgress: s => s.buildings.castle,
    rewards: { gold: 500, xp: 500, resources: { gems: 3 } },
  },
];

export const TROPHY_CATALOG: readonly TrophyDefinition[] = [
  {
    id: 't_first_steps',
    title: 'Village Pioneer',
    description: 'Play 10 turns across the Farm or Mine.',
    icon: '🌾',
    check: s => s.stats.totalTurnsPlayed >= 10,
  },
  {
    id: 't_chain_10',
    title: 'Chain Virtuoso',
    description: 'Link a chain of 10 or more matching tiles.',
    icon: '✨',
    check: s => s.stats.longestChain >= 10,
  },
  {
    id: 't_breed_cow',
    title: 'Dairy Baron',
    description: 'Breed a Cow on the Farm.',
    icon: '🐄',
    check: s => s.stats.cowsBred >= 1,
  },
  {
    id: 't_ancient_tree',
    title: 'Grove Guardian',
    description: 'Grow an Ancient Tree on the Farm.',
    icon: '🌳',
    check: s => s.stats.ancientTreesGrown >= 1,
  },
  {
    id: 't_unearth_gem',
    title: 'Jeweler of the Deep',
    description: 'Unearth a Gem in the Mine.',
    icon: '💎',
    check: s => s.stats.gemsUnearthed >= 1,
  },
  {
    id: 't_crack_10_chests',
    title: 'Master Locksmith',
    description: 'Crack open 10 Treasure Chests.',
    icon: '🧰',
    check: s => s.stats.chestsOpened >= 10,
  },
  {
    id: 't_mega_chest',
    title: 'Triple Jackpot',
    description: 'Link 3 or more Treasure Chests into a Mega Chest.',
    icon: '👑',
    check: s => s.stats.megaChestsOpened >= 1,
  },
  {
    id: 't_slay_rats',
    title: 'Pied Piper',
    description: 'Defeat 10 Farm Rats.',
    icon: '🪤',
    check: s => s.stats.ratsDefeated >= 10,
  },
  {
    id: 't_slay_wolves',
    title: 'Wolfbane',
    description: 'Defeat 10 Winter Wolves.',
    icon: '🐺',
    check: s => s.stats.wolvesDefeated >= 10,
  },
  {
    id: 't_stonebreaker',
    title: 'Stonebreaker',
    description: 'Destroy 15 Boulders in the Mine.',
    icon: '⛏️',
    check: s => s.stats.bouldersBroken >= 15,
  },
  {
    id: 't_clean_air',
    title: 'Breath of Fresh Air',
    description: 'Clear 10 Poison Gas clouds.',
    icon: '💨',
    check: s => s.stats.gasCleared >= 10,
  },
  {
    id: 't_deep_delver',
    title: 'Veteran Delver',
    description: 'Complete 5 Mine expeditions.',
    icon: '🏮',
    check: s => s.stats.mineExpeditionsCompleted >= 5,
  },
  {
    id: 't_architect',
    title: 'Rising Settlement',
    description: 'Reach 15 total building levels across the Village.',
    icon: '🏘️',
    check: s => getTotalBuildingLevels(s.buildings) >= 15,
  },
  {
    id: 't_master_builder',
    title: 'Master Builder',
    description: 'Construct at least Level 1 of all 13 Village buildings.',
    icon: '🏛️',
    check: s => BUILDING_IDS.every(id => s.buildings[id] >= 1),
  },
  {
    id: 't_full_roster',
    title: 'Guild Patron',
    description: 'Hire 5 Workers from the Tavern.',
    icon: '🍺',
    check: s => s.hiredWorkers.length >= 5,
  },
  {
    id: 't_survive_5_years',
    title: 'Five Harvests',
    description: 'Survive 5 full Years in Puzzle Village.',
    icon: '⏳',
    check: s => s.stats.yearsSurvived >= 5,
  },
  {
    id: 't_zero_debt',
    title: 'Zero Debt',
    description: 'Pay Annual Taxes in full 3 times without ever incurring Tax Debt.',
    icon: '⚖️',
    check: s => s.stats.taxesPaidInFull >= 3 && !s.everHadDebt,
  },
  {
    id: 't_castle_sovereign',
    title: 'Castle Sovereign',
    description: 'Complete Stage 3 of The Royal Castle.',
    icon: '🏰',
    check: s => s.buildings.castle >= 3,
  },
];

export interface QuestView {
  quest: QuestDefinition;
  progress: number;
  completed: boolean;
  claimed: boolean;
}

export function getQuestViews(state: GameState): QuestView[] {
  return QUEST_CATALOG.map(quest => {
    const progress = Math.min(quest.target, quest.getProgress(state));
    const claimed = state.claimedQuests.includes(quest.id);
    const completed = progress >= quest.target;
    return { quest, progress, completed, claimed };
  });
}

export function getClaimableQuestCount(state: GameState): number {
  let count = 0;
  for (const q of QUEST_CATALOG) {
    if (!state.claimedQuests.includes(q.id) && q.getProgress(state) >= q.target) {
      count++;
    }
  }
  return count;
}

export function claimQuestReward(
  state: GameState,
  questId: string,
  config: GameConfig,
): { ok: boolean; reason?: string; xpAdded?: number } {
  const quest = QUEST_CATALOG.find(q => q.id === questId);
  if (!quest) return { ok: false, reason: 'Quest not found.' };
  if (state.claimedQuests.includes(questId)) return { ok: false, reason: 'Already claimed.' };
  if (quest.getProgress(state) < quest.target) return { ok: false, reason: 'Quest not yet complete.' };

  state.claimedQuests.push(questId);
  if (quest.rewards.gold) {
    state.resources.gold += quest.rewards.gold;
  }
  if (quest.rewards.resources) {
    state.resources = addResources(state.resources, quest.rewards.resources);
  }
  if (quest.rewards.tools) {
    for (const tk of Object.keys(quest.rewards.tools) as ToolId[]) {
      const qty = quest.rewards.tools[tk] ?? 0;
      if (qty > 0) state.tools[tk] = (state.tools[tk] ?? 0) + qty;
    }
  }
  let xpAdded = 0;
  if (quest.rewards.xp) {
    xpAdded = applyXpGain(state, quest.rewards.xp, config).xpAdded;
  }
  return { ok: true, xpAdded };
}

/** Evaluates all 18 local Trophies and records any newly unlocked ones. */
export function evaluateTrophies(state: GameState): TrophyDefinition[] {
  const newlyUnlocked: TrophyDefinition[] = [];
  for (const trophy of TROPHY_CATALOG) {
    if (state.unlockedTrophies.includes(trophy.id)) continue;
    if (trophy.check(state)) {
      state.unlockedTrophies.push(trophy.id);
      newlyUnlocked.push(trophy);
    }
  }
  return newlyUnlocked;
}
