import type { GameConfig, ResourceId } from '../../config/types';
import { RESOURCE_IDS } from '../../config/defaultConfig';
import { getMineEntryFoodCost } from '../../engine/mineRules';
import { TOOL_CATALOG } from '../../engine/toolsEngine';
import type { GameState, ToolId } from '../../engine/types';
import { RESOURCE_META, TOOL_EMOJI } from './ResourceIcons';

interface RunSummaryModalProps {
  state: GameState;
  config: GameConfig;
  onStartAnotherMine: () => void;
  onReturnVillage: () => void;
}

export function RunSummaryModal({
  state,
  config,
  onStartAnotherMine,
  onReturnVillage,
}: RunSummaryModalProps) {
  const mine = state.mine;
  if (!mine || mine.active) return null;

  const entryCost = getMineEntryFoodCost(config);
  const canReenter = state.resources.food >= entryCost;
  const harvestedKeys = RESOURCE_IDS.filter(k => mine.runHarvest[k] > 0);
  const foundTools = (Object.keys(mine.toolsFound) as ToolId[]).filter(k => (mine.toolsFound[k] ?? 0) > 0);

  return (
    <div className="pv-modal-backdrop">
      <div className="pv-modal" role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>⛏️ Mine Expedition Complete!</h2>
        </div>

        <div className="pv-modal-body">
          <div className="pv-item-card highlight">
            <div>Turns Explored: <strong>{mine.turnsTaken}</strong> · Depth Reached: <strong>Layer {mine.depth}</strong></div>
            <div>XP Earned: <strong>+{mine.runXp} XP</strong></div>
            <div>
              Chests Opened: <strong>{mine.chestsOpened}</strong> · Boulders Smashed: <strong>{mine.bouldersBroken}</strong> · Gas Cleared: <strong>{mine.gasCleared}</strong>
            </div>
          </div>

          <div className="pv-item-card">
            <strong>Expedition Haul</strong>
            {harvestedKeys.length === 0 ? (
              <div className="pv-muted">No minerals collected this trip.</div>
            ) : (
              <div className="pv-cost-list">
                {harvestedKeys.map((rk: ResourceId) => (
                  <span key={rk} className="pv-cost-pill">
                    {RESOURCE_META[rk].emoji} +{mine.runHarvest[rk]} {RESOURCE_META[rk].label}
                  </span>
                ))}
              </div>
            )}
          </div>

          {foundTools.length > 0 && (
            <div className="pv-item-card">
              <strong>Bonus Tools Discovered</strong>
              <div className="pv-cost-list">
                {foundTools.map(tk => (
                  <span key={tk} className="pv-cost-pill">
                    {TOOL_EMOJI[tk]} +{mine.toolsFound[tk]} {TOOL_CATALOG[tk].name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="pv-modal-footer">
          <button type="button" className="pv-btn pv-btn-gold" onClick={onReturnVillage}>
            Return to Village
          </button>
          <button
            type="button"
            className="pv-btn pv-btn-mine"
            disabled={!canReenter}
            onClick={onStartAnotherMine}
          >
            Delve Again ({entryCost} Food)
          </button>
        </div>
      </div>
    </div>
  );
}
