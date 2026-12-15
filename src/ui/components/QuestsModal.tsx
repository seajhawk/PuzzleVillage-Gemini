import { getQuestViews } from '../../engine/questTrophyEngine';
import { TOOL_CATALOG } from '../../engine/toolsEngine';
import type { GameState, ToolId } from '../../engine/types';
import { RESOURCE_META, TOOL_EMOJI } from './ResourceIcons';
import type { ResourceId } from '../../config/types';

interface QuestsModalProps {
  state: GameState;
  onClaim: (questId: string) => void;
  onClose: () => void;
}

export function QuestsModal({ state, onClaim, onClose }: QuestsModalProps) {
  const views = getQuestViews(state);
  const sorted = [...views].sort((a, b) => {
    const scoreA = a.completed && !a.claimed ? 0 : !a.claimed ? 1 : 2;
    const scoreB = b.completed && !b.claimed ? 0 : !b.claimed ? 1 : 2;
    if (scoreA !== scoreB) return scoreA - scoreB;
    return a.quest.order - b.quest.order;
  });

  const claimedCount = views.filter(v => v.claimed).length;

  return (
    <div className="pv-modal-backdrop" onClick={onClose}>
      <div className="pv-modal pv-modal-wide" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>
            📜 Royal Quests ({claimedCount}/{views.length})
          </h2>
          <button type="button" className="pv-btn pv-btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="pv-modal-body">
          <div className="pv-card-grid">
            {sorted.map(({ quest, progress, completed, claimed }) => {
              const pct = Math.min(100, Math.round((progress / Math.max(1, quest.target)) * 100));
              const rewardBits: string[] = [];
              if (quest.rewards.gold) rewardBits.push(`🪙 +${quest.rewards.gold} Gold`);
              if (quest.rewards.xp) rewardBits.push(`⭐ +${quest.rewards.xp} XP`);
              if (quest.rewards.resources) {
                for (const rk of Object.keys(quest.rewards.resources) as ResourceId[]) {
                  const v = quest.rewards.resources[rk];
                  if (v) rewardBits.push(`${RESOURCE_META[rk].emoji} +${v} ${RESOURCE_META[rk].label}`);
                }
              }
              if (quest.rewards.tools) {
                for (const tk of Object.keys(quest.rewards.tools) as ToolId[]) {
                  const v = quest.rewards.tools[tk];
                  if (v) rewardBits.push(`${TOOL_EMOJI[tk]} +${v} ${TOOL_CATALOG[tk].name}`);
                }
              }

              return (
                <div
                  key={quest.id}
                  className={`pv-item-card${completed && !claimed ? ' highlight' : ''}${claimed ? ' locked' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{quest.title}</strong>
                    <span className="pv-muted">
                      {claimed ? '✓ Claimed' : `${progress} / ${quest.target}`}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.84rem' }}>{quest.description}</div>
                  <div className="pv-progress">
                    <div className="pv-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="pv-muted">Reward: {rewardBits.join(' · ')}</span>
                    {completed && !claimed && (
                      <button
                        type="button"
                        className="pv-btn pv-btn-sm pv-btn-gold"
                        onClick={() => onClaim(quest.id)}
                      >
                        Claim Reward
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pv-modal-footer">
          <button type="button" className="pv-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
