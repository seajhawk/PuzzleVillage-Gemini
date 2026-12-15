import type { GameConfig, ResourceId } from '../../config/types';
import type { BuildingId, GameState } from '../../engine/types';
import {
  BUILDING_CATALOG,
  canUpgradeBuilding,
  getBuildingMinRulerLevel,
} from '../../engine/villageEngine';
import { RESOURCE_META } from './ResourceIcons';

interface BuildingModalProps {
  state: GameState;
  config: GameConfig;
  buildingId: BuildingId;
  onUpgrade: (buildingId: BuildingId) => void;
  onOpenSpecial?: (which: 'smithy' | 'market' | 'tavern') => void;
  onClose: () => void;
}

export function BuildingModal({
  state,
  config,
  buildingId,
  onUpgrade,
  onOpenSpecial,
  onClose,
}: BuildingModalProps) {
  const def = BUILDING_CATALOG[buildingId];
  const level = state.buildings[buildingId];
  const isMax = level >= def.maxLevel;
  const check = canUpgradeBuilding(state, buildingId, config);
  const reqLevel = getBuildingMinRulerLevel(buildingId, level);
  const nextStageName = def.stageNames?.[level];

  return (
    <div className="pv-modal-backdrop" onClick={onClose}>
      <div className="pv-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>
            {def.name} — Lv {level}/{def.maxLevel}
          </h2>
          <button type="button" className="pv-btn pv-btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="pv-modal-body">
          <p style={{ margin: 0, lineHeight: 1.45 }}>{def.description}</p>

          <div className="pv-item-card">
            <strong>Current Effect</strong>
            <div>{level === 0 ? 'Not yet built.' : def.bonusForLevel(level)}</div>
          </div>

          {!isMax ? (
            <div className="pv-item-card highlight">
              <strong>
                {level === 0 ? 'Construct' : 'Upgrade'} to Lv {level + 1}
                {nextStageName ? ` (${nextStageName})` : ''}
              </strong>
              <div>Next bonus: {def.bonusForLevel(level + 1)}</div>
              <div className="pv-muted">
                Required Ruler Level: <strong>Lv {reqLevel}</strong>{' '}
                {state.rulerLevel < reqLevel ? `(You are Lv ${state.rulerLevel})` : '✓'}
              </div>
              {check.cost && (
                <div className="pv-cost-list" style={{ marginTop: 4 }}>
                  {(Object.keys(check.cost) as ResourceId[]).map(rk => {
                    const needed = check.cost![rk] ?? 0;
                    const have = state.resources[rk];
                    return (
                      <span key={rk} className={`pv-cost-pill${have < needed ? ' short' : ''}`}>
                        {RESOURCE_META[rk].emoji} {have}/{needed} {RESOURCE_META[rk].label}
                      </span>
                    );
                  })}
                </div>
              )}
              {!check.ok && check.reason && <div className="pv-alert pv-alert-warn">{check.reason}</div>}
            </div>
          ) : (
            <div className="pv-alert pv-alert-good">Maximum level constructed!</div>
          )}

          {level >= 1 && buildingId === 'blacksmith' && onOpenSpecial && (
            <button type="button" className="pv-btn pv-btn-gold" onClick={() => onOpenSpecial('smithy')}>
              ⚒️ Open Smithy & Toolbelt
            </button>
          )}
          {level >= 1 && buildingId === 'market' && onOpenSpecial && (
            <button type="button" className="pv-btn pv-btn-gold" onClick={() => onOpenSpecial('market')}>
              ⚖️ Open Village Market
            </button>
          )}
          {level >= 1 && buildingId === 'tavern' && onOpenSpecial && (
            <button type="button" className="pv-btn pv-btn-gold" onClick={() => onOpenSpecial('tavern')}>
              🍺 Open Tavern & Workers
            </button>
          )}
        </div>

        <div className="pv-modal-footer">
          <button type="button" className="pv-btn" onClick={onClose}>
            Close
          </button>
          {!isMax && (
            <button
              type="button"
              className="pv-btn pv-btn-primary"
              disabled={!check.ok}
              onClick={() => onUpgrade(buildingId)}
            >
              {level === 0 ? 'Construct' : `Upgrade to Lv ${level + 1}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
