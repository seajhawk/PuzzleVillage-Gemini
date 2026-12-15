import type { GameConfig, ResourceId } from '../../config/types';
import { RESOURCE_IDS } from '../../config/defaultConfig';
import { computeRulerLevelFromXp } from '../../engine/progression';
import { getClaimableQuestCount } from '../../engine/questTrophyEngine';
import type { GameState } from '../../engine/types';
import { RESOURCE_META } from './ResourceIcons';

interface TopHudProps {
  state: GameState;
  config: GameConfig;
  onOpenQuests: () => void;
  onOpenTrophies: () => void;
  onOpenSettings: () => void;
  onPayDebt: () => void;
  onGoVillage?: () => void;
}

export function TopHud({
  state,
  config,
  onOpenQuests,
  onOpenTrophies,
  onOpenSettings,
  onPayDebt,
  onGoVillage,
}: TopHudProps) {
  const lvl = computeRulerLevelFromXp(state.xp, config);
  const pct = Math.min(100, Math.round((lvl.xpIntoLevel / Math.max(1, lvl.xpNeededForNext)) * 100));
  const claimable = getClaimableQuestCount(state);

  return (
    <header className="pv-hud">
      <div className="pv-hud-top">
        <div className="pv-hud-brand">
          {onGoVillage && (
            <button type="button" className="pv-hud-chip" onClick={onGoVillage}>
              ← Village
            </button>
          )}
          <div className="pv-ruler-pill" title={`Ruler Level ${lvl.level} (${lvl.xpIntoLevel}/${lvl.xpNeededForNext} XP)`}>
            <span>👑 Lv {lvl.level}</span>
            <div className="pv-xp-track">
              <div className="pv-xp-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
          {state.endlessMode && (
            <span className="pv-ruler-pill" title="Endless Empire Mode">
              🏰 Sovereign
            </span>
          )}
        </div>

        <div className="pv-hud-actions">
          {state.taxDebt > 0 && (
            <button
              type="button"
              className="pv-hud-chip debt"
              onClick={onPayDebt}
              title="Tap to pay off Tax Debt with Gold (Market sell prices -20% while in debt)"
            >
              ⚖️ Debt: {state.taxDebt}g
            </button>
          )}
          <button type="button" className="pv-hud-chip" onClick={onOpenQuests}>
            📜 Quests
            {claimable > 0 && <span className="pv-badge-dot">{claimable}</span>}
          </button>
          <button type="button" className="pv-hud-chip" onClick={onOpenTrophies}>
            🏆 {state.unlockedTrophies.length}/18
          </button>
          <button type="button" className="pv-hud-chip" onClick={onOpenSettings} aria-label="Settings and Balance Studio">
            ⚙️ Settings
          </button>
        </div>
      </div>

      <div className="pv-resource-bar" aria-label="Village resources">
        {RESOURCE_IDS.map((rid: ResourceId) => {
          const meta = RESOURCE_META[rid];
          return (
            <div key={rid} className="pv-res-pill" title={meta.label}>
              <span>{meta.emoji}</span>
              <span>{state.resources[rid]}</span>
              <span className="lbl">{meta.label}</span>
            </div>
          );
        })}
      </div>
    </header>
  );
}
