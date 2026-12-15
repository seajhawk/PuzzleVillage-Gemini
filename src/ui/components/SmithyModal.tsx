import { useState } from 'react';
import type { GameConfig, ResourceId } from '../../config/types';
import { FARM_TOOL_IDS, MINE_TOOL_IDS, TOOL_CATALOG } from '../../engine/toolsEngine';
import { hasResources, type BoardMode, type GameState, type ToolId } from '../../engine/types';
import {
  getMaxToolbeltSlots,
  getToolBuyGoldPrice,
  getToolCraftCost,
} from '../../engine/villageEngine';
import { RESOURCE_META, TOOL_EMOJI } from './ResourceIcons';

interface SmithyModalProps {
  state: GameState;
  config: GameConfig;
  initialMode?: BoardMode;
  onCraft: (toolId: ToolId) => void;
  onBuy: (toolId: ToolId) => void;
  onToggleEquip: (mode: BoardMode, toolId: ToolId) => void;
  onClose: () => void;
}

export function SmithyModal({
  state,
  config,
  initialMode = 'farm',
  onCraft,
  onBuy,
  onToggleEquip,
  onClose,
}: SmithyModalProps) {
  const [tab, setTab] = useState<BoardMode>(initialMode);
  const smithLv = state.buildings.blacksmith;
  const maxSlots = getMaxToolbeltSlots(state);
  const toolIds = tab === 'farm' ? FARM_TOOL_IDS : MINE_TOOL_IDS;
  const equipped = tab === 'farm' ? state.equippedFarmTools : state.equippedMineTools;

  return (
    <div className="pv-modal-backdrop" onClick={onClose}>
      <div className="pv-modal pv-modal-wide" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>⚒️ Blacksmith & Toolbelt</h2>
          <button type="button" className="pv-btn pv-btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="pv-tabs">
          <button type="button" className={`pv-tab${tab === 'farm' ? ' active' : ''}`} onClick={() => setTab('farm')}>
            🌾 Farm Tools ({state.equippedFarmTools.length}/{maxSlots})
          </button>
          <button type="button" className={`pv-tab${tab === 'mine' ? ' active' : ''}`} onClick={() => setTab('mine')}>
            ⛏️ Mine Tools ({state.equippedMineTools.length}/{maxSlots})
          </button>
        </div>

        <div className="pv-modal-body">
          {smithLv === 0 ? (
            <div className="pv-alert pv-alert-warn">
              Construct the <strong>Blacksmith</strong> in the Village to unlock tool crafting and purchases. You can
              still customize your Toolbelt below!
            </div>
          ) : (
            <div className="pv-muted">
              Blacksmith Lv {smithLv}: crafting discount <strong>-{Math.min(50, smithLv * 10)}%</strong>. Toolbelt
              capacity: <strong>{equipped.length}/{maxSlots}</strong> slots (upgrade Workshop for more slots).
            </div>
          )}

          <div className="pv-card-grid two-col">
            {toolIds.map(toolId => {
              const def = TOOL_CATALOG[toolId];
              const unlocked = smithLv >= def.smithLevelRequired;
              const craftCost = getToolCraftCost(toolId, state, config);
              const buyPrice = getToolBuyGoldPrice(toolId, state, config);
              const canCraft = unlocked && hasResources(state.resources, craftCost);
              const canBuy = unlocked && state.resources.gold >= buyPrice;
              const owned = state.tools[toolId] ?? 0;
              const isEquipped = equipped.includes(toolId);

              return (
                <div key={toolId} className={`pv-item-card${isEquipped ? ' highlight' : ''}${!unlocked ? ' locked' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>
                      {TOOL_EMOJI[toolId]} {def.name}
                    </strong>
                    <span className="pv-cost-pill">Owned: ×{owned}</span>
                  </div>
                  <div className="pv-muted">{def.description}</div>

                  {!unlocked ? (
                    <div className="pv-alert pv-alert-warn">Requires Blacksmith Lv {def.smithLevelRequired}</div>
                  ) : (
                    <>
                      <div className="pv-cost-list">
                        {(Object.keys(craftCost) as ResourceId[]).map(rk => {
                          const need = craftCost[rk] ?? 0;
                          const have = state.resources[rk];
                          return (
                            <span key={rk} className={`pv-cost-pill${have < need ? ' short' : ''}`}>
                              {RESOURCE_META[rk].emoji} {need}
                            </span>
                          );
                        })}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                        <button
                          type="button"
                          className="pv-btn pv-btn-sm pv-btn-primary"
                          disabled={!canCraft}
                          onClick={() => onCraft(toolId)}
                        >
                          Craft
                        </button>
                        <button
                          type="button"
                          className="pv-btn pv-btn-sm pv-btn-gold"
                          disabled={!canBuy}
                          onClick={() => onBuy(toolId)}
                        >
                          Buy ({buyPrice}g)
                        </button>
                      </div>
                    </>
                  )}

                  <div style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      className={`pv-btn pv-btn-sm${isEquipped ? ' pv-btn-gold' : ''}`}
                      onClick={() => onToggleEquip(tab, toolId)}
                    >
                      {isEquipped ? '✓ Equipped in Belt' : '+ Equip to Belt'}
                    </button>
                  </div>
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
