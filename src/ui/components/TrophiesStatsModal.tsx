import { useState } from 'react';
import { RESOURCE_IDS } from '../../config/defaultConfig';
import { getTotalBuildingLevels } from '../../engine/progression';
import { TROPHY_CATALOG } from '../../engine/questTrophyEngine';
import type { GameState } from '../../engine/types';
import { RESOURCE_META } from './ResourceIcons';

interface TrophiesStatsModalProps {
  state: GameState;
  onClose: () => void;
}

export function TrophiesStatsModal({ state, onClose }: TrophiesStatsModalProps) {
  const [tab, setTab] = useState<'trophies' | 'stats'>('trophies');
  const s = state.stats;

  return (
    <div className="pv-modal-backdrop" onClick={onClose}>
      <div className="pv-modal pv-modal-wide" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>🏆 Trophies & Chronicle</h2>
          <button type="button" className="pv-btn pv-btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="pv-tabs">
          <button
            type="button"
            className={`pv-tab${tab === 'trophies' ? ' active' : ''}`}
            onClick={() => setTab('trophies')}
          >
            🏆 Trophies ({state.unlockedTrophies.length}/{TROPHY_CATALOG.length})
          </button>
          <button
            type="button"
            className={`pv-tab${tab === 'stats' ? ' active' : ''}`}
            onClick={() => setTab('stats')}
          >
            📊 Lifetime Statistics
          </button>
        </div>

        <div className="pv-modal-body">
          {tab === 'trophies' ? (
            <div className="pv-card-grid two-col">
              {TROPHY_CATALOG.map(t => {
                const unlocked = state.unlockedTrophies.includes(t.id);
                return (
                  <div key={t.id} className={`pv-item-card${unlocked ? ' highlight' : ' locked'}`}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: '1.35rem' }}>{unlocked ? t.icon : '🔒'}</span>
                      <div>
                        <strong>{t.title}</strong>
                        <div className="pv-muted">{t.description}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              <div className="pv-card-grid two-col">
                <div className="pv-item-card">
                  <strong>General</strong>
                  <div>Total Turns Played: <strong>{s.totalTurnsPlayed}</strong></div>
                  <div>Farm / Mine Turns: <strong>{s.farmTurnsPlayed} / {s.mineTurnsPlayed}</strong></div>
                  <div>Longest Chain: <strong>×{s.longestChain}</strong></div>
                  <div>Total Chains Linked: <strong>{s.chainsMade}</strong></div>
                  <div>Years Survived: <strong>{s.yearsSurvived}</strong></div>
                  <div>Mine Expeditions: <strong>{s.mineExpeditionsCompleted}</strong></div>
                </div>
                <div className="pv-item-card">
                  <strong>Feats & Village</strong>
                  <div>Building Levels: <strong>{getTotalBuildingLevels(state.buildings)}</strong></div>
                  <div>Cows Bred / Ancient Trees: <strong>{s.cowsBred} / {s.ancientTreesGrown}</strong></div>
                  <div>Gems Unearthed: <strong>{s.gemsUnearthed}</strong></div>
                  <div>Chests Opened (Mega): <strong>{s.chestsOpened} ({s.megaChestsOpened})</strong></div>
                  <div>Hazards Cleared (R/W/B): <strong>{s.ratsDefeated}/{s.wolvesDefeated}/{s.banditsDefeated}</strong></div>
                  <div>Boulders / Gas Cleared: <strong>{s.bouldersBroken} / {s.gasCleared}</strong></div>
                  <div>Tools Used / Market Trades: <strong>{s.toolsUsed} / {s.marketTrades}</strong></div>
                </div>
              </div>

              <div className="pv-item-card">
                <strong>Lifetime Resources Harvested</strong>
                <div className="pv-cost-list">
                  {RESOURCE_IDS.map(rk => (
                    <span key={rk} className="pv-cost-pill">
                      {RESOURCE_META[rk].emoji} {s.totalHarvested[rk]} {RESOURCE_META[rk].label}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}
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
