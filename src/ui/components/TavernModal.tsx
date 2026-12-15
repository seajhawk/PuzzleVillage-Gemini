import { useState } from 'react';
import type { GameConfig, ResourceId } from '../../config/types';
import { hasResources, type BoardMode, type GameState, type WorkerId } from '../../engine/types';
import {
  WORKER_CATALOG,
  WORKER_IDS,
  getMaxWorkerSlots,
  getWorkerHireCost,
} from '../../engine/villageEngine';
import { RESOURCE_META } from './ResourceIcons';

interface TavernModalProps {
  state: GameState;
  config: GameConfig;
  initialMode?: BoardMode;
  onHire: (workerId: WorkerId) => void;
  onToggleEquip: (workerId: WorkerId) => void;
  onClose: () => void;
}

export function TavernModal({
  state,
  config,
  initialMode = 'farm',
  onHire,
  onToggleEquip,
  onClose,
}: TavernModalProps) {
  const [tab, setTab] = useState<BoardMode>(initialMode);
  const tavernLv = state.buildings.tavern;
  const maxSlots = getMaxWorkerSlots(state);
  const workers = WORKER_IDS.filter(id => WORKER_CATALOG[id].mode === tab);
  const activeList = tab === 'farm' ? state.equippedFarmWorkers : state.equippedMineWorkers;

  return (
    <div className="pv-modal-backdrop" onClick={onClose}>
      <div className="pv-modal pv-modal-wide" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>🍺 Village Tavern — Workers</h2>
          <button type="button" className="pv-btn pv-btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="pv-tabs">
          <button type="button" className={`pv-tab${tab === 'farm' ? ' active' : ''}`} onClick={() => setTab('farm')}>
            🌾 Farm Loadout ({state.equippedFarmWorkers.length}/{maxSlots})
          </button>
          <button type="button" className={`pv-tab${tab === 'mine' ? ' active' : ''}`} onClick={() => setTab('mine')}>
            ⛏️ Mine Loadout ({state.equippedMineWorkers.length}/{maxSlots})
          </button>
        </div>

        <div className="pv-modal-body">
          {tavernLv === 0 ? (
            <div className="pv-alert pv-alert-warn">
              Construct the <strong>Tavern</strong> in the Village to recruit skilled Farm & Mine Workers!
            </div>
          ) : (
            <div className="pv-muted">
              Farm and Mine loadouts each hold up to <strong>{maxSlots}</strong> active Workers (upgrade Cottages at Lv 1,
              3, 5 to expand slots).
            </div>
          )}

          <div className="pv-card-grid two-col">
            {workers.map(wid => {
              const def = WORKER_CATALOG[wid];
              const hired = state.hiredWorkers.includes(wid);
              const unlocked = tavernLv >= def.tavernLevelRequired;
              const equipped = activeList.includes(wid);
              const cost = getWorkerHireCost(wid, config);
              const canHire = !hired && unlocked && hasResources(state.resources, cost);

              return (
                <div key={wid} className={`pv-item-card${equipped ? ' highlight' : ''}${!unlocked && !hired ? ' locked' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{def.name}</strong>
                    <span className="pv-muted">{def.title}</span>
                  </div>
                  <div style={{ fontSize: '0.84rem', lineHeight: 1.35 }}>{def.description}</div>

                  {hired ? (
                    <button
                      type="button"
                      className={`pv-btn pv-btn-sm${equipped ? ' pv-btn-gold' : ''}`}
                      onClick={() => onToggleEquip(wid)}
                    >
                      {equipped ? '✓ Active in Loadout' : '+ Activate for Runs'}
                    </button>
                  ) : !unlocked ? (
                    <div className="pv-alert pv-alert-warn">Requires Tavern Lv {def.tavernLevelRequired}</div>
                  ) : (
                    <>
                      <div className="pv-cost-list">
                        {(Object.keys(cost) as ResourceId[]).map(rk => {
                          const need = cost[rk] ?? 0;
                          const have = state.resources[rk];
                          return (
                            <span key={rk} className={`pv-cost-pill${have < need ? ' short' : ''}`}>
                              {RESOURCE_META[rk].emoji} {have}/{need}
                            </span>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className="pv-btn pv-btn-sm pv-btn-primary"
                        disabled={!canHire}
                        onClick={() => onHire(wid)}
                      >
                        Hire Permanently
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="pv-modal-footer">
          <button type="button" className="pv-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
