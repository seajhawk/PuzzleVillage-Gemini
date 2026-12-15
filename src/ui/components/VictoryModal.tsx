import type { GameState } from '../../engine/types';

interface VictoryModalProps {
  state: GameState;
  onContinueEndless: () => void;
}

export function VictoryModal({ state, onContinueEndless }: VictoryModalProps) {
  return (
    <div className="pv-modal-backdrop">
      <div className="pv-modal" role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>🏰 Royal Castle Complete — Victory!</h2>
        </div>

        <div className="pv-modal-body" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '3.2rem', lineHeight: 1 }}>👑🏰🎉</div>
          <h3 style={{ margin: '4px 0', fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>
            Hail, Sovereign of Puzzle Village!
          </h3>
          <p style={{ margin: 0, lineHeight: 1.5 }}>
            From humble grass fields and timber cottages, you raised the Royal Castle over{' '}
            <strong>{state.farm.year} Years</strong> and <strong>{state.stats.totalTurnsPlayed} turns</strong>!
          </p>

          <div className="pv-item-card highlight" style={{ textAlign: 'left' }}>
            <div>Ruler Level: <strong>Lv {state.rulerLevel}</strong></div>
            <div>Longest Chain: <strong>×{state.stats.longestChain}</strong></div>
            <div>Trophies Unlocked: <strong>{state.unlockedTrophies.length}/18</strong></div>
            <div>Mine Expeditions Completed: <strong>{state.stats.mineExpeditionsCompleted}</strong></div>
          </div>

          <p className="pv-muted" style={{ margin: 0 }}>
            <strong>Endless Empire Mode</strong> is now unlocked—keep expanding every building, hunting all 18 Trophies,
            or experimenting with custom rules in the Balance Studio!
          </p>
        </div>

        <div className="pv-modal-footer" style={{ justifyContent: 'center' }}>
          <button type="button" className="pv-btn pv-btn-gold" onClick={onContinueEndless}>
            Continue in Endless Empire Mode
          </button>
        </div>
      </div>
    </div>
  );
}
