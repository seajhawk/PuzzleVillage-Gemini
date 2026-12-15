import { TOOL_CATALOG } from '../../engine/toolsEngine';
import type { BoardMode, GameState, ToolId } from '../../engine/types';
import { getMaxToolbeltSlots } from '../../engine/villageEngine';
import { TOOL_EMOJI } from './ResourceIcons';

interface ToolbeltProps {
  state: GameState;
  mode: BoardMode;
  armedTool: ToolId | null;
  onSelectTool: (toolId: ToolId) => void;
  onCancelArmed: () => void;
  onOpenSmithy: () => void;
}

export function Toolbelt({
  state,
  mode,
  armedTool,
  onSelectTool,
  onCancelArmed,
  onOpenSmithy,
}: ToolbeltProps) {
  const maxSlots = getMaxToolbeltSlots(state);
  const equipped = (mode === 'farm' ? state.equippedFarmTools : state.equippedMineTools).slice(0, maxSlots);

  return (
    <>
      {armedTool && (
        <div className="pv-armed-bar">
          <span>
            {TOOL_EMOJI[armedTool]} <strong>{TOOL_CATALOG[armedTool].name}</strong> armed — tap a tile on the board! (Free action)
          </span>
          <button type="button" className="pv-btn pv-btn-sm" onClick={onCancelArmed}>
            Cancel
          </button>
        </div>
      )}
      <div className="pv-toolbelt" aria-label="Toolbelt">
        {equipped.map(toolId => {
          const def = TOOL_CATALOG[toolId];
          const count = state.tools[toolId] ?? 0;
          const isArmed = armedTool === toolId;
          return (
            <button
              key={toolId}
              type="button"
              className={`pv-tool-slot${isArmed ? ' armed' : ''}`}
              disabled={count <= 0}
              onClick={() => onSelectTool(toolId)}
              title={`${def.name}: ${def.description}`}
            >
              <span style={{ fontSize: '1.15rem' }}>{TOOL_EMOJI[toolId]}</span>
              <span>{def.name}</span>
              <span style={{ fontSize: '0.72rem', opacity: 0.9 }}>×{count}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="pv-tool-slot"
          onClick={onOpenSmithy}
          title="Craft tools or customize equipped Toolbelt slots"
        >
          <span style={{ fontSize: '1.1rem' }}>⚒️</span>
          <span>Smithy</span>
          <span style={{ fontSize: '0.7rem', opacity: 0.85 }}>
            {equipped.length}/{maxSlots} slots
          </span>
        </button>
      </div>
    </>
  );
}
