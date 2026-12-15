import type { ResourceId, Season } from '../../config/types';
import type { ToolId } from '../../engine/types';

export const RESOURCE_META: Record<ResourceId, { label: string; emoji: string; color: string }> = {
  food: { label: 'Food', emoji: '🌾', color: '#e6b830' },
  wood: { label: 'Wood', emoji: '🪵', color: '#9c6633' },
  stone: { label: 'Stone', emoji: '🪨', color: '#8f98a3' },
  coal: { label: 'Coal', emoji: '⚫', color: '#4c515c' },
  iron: { label: 'Iron', emoji: '⛓️', color: '#8da7bf' },
  silver: { label: 'Silver', emoji: '🥈', color: '#d5e4f5' },
  gems: { label: 'Gems', emoji: '💎', color: '#39e3b5' },
  gold: { label: 'Gold', emoji: '🪙', color: '#ffd54a' },
};

export const TOOL_EMOJI: Record<ToolId, string> = {
  pitchfork: '🔱',
  sickle: '🌙',
  fertilizer: '🌱',
  shuffle_horn: '📯',
  pickaxe: '⛏️',
  bomb: '💣',
  key: '🗝️',
  lantern: '🏮',
  vent_fan: '🌀',
};

export const SEASON_META: Record<Season, { label: string; emoji: string; bonus: string }> = {
  spring: { label: 'Spring', emoji: '🌸', bonus: 'Balanced growth' },
  summer: { label: 'Summer', emoji: '☀️', bonus: '+15% Food yield, lush crops' },
  autumn: { label: 'Autumn', emoji: '🍂', bonus: '+25% Wood yield, more animals' },
  winter: { label: 'Winter', emoji: '❄️', bonus: 'Frozen tiles & Wolves; Taxes follow!' },
};

export function formatResourceDelta(delta: Partial<Record<ResourceId, number>>): string {
  const parts: string[] = [];
  for (const key of Object.keys(delta) as ResourceId[]) {
    const val = delta[key];
    if (val && val > 0) {
      parts.push(`${RESOURCE_META[key].emoji} +${val} ${RESOURCE_META[key].label}`);
    }
  }
  return parts.join('  ');
}
