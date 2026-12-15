import type { GameState } from '../../engine/types';

interface TaxDayModalProps {
  state: GameState;
  onResolve: () => void;
}

export function TaxDayModal({ state, onResolve }: TaxDayModalProps) {
  const bill = state.farm.pendingTaxDay;
  if (!bill) return null;

  const canPayFull = state.resources.gold >= bill.amountDue;
  const shortfall = Math.max(0, bill.amountDue - state.resources.gold);

  return (
    <div className="pv-modal-backdrop">
      <div className="pv-modal" role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>⚖️ Year {bill.year} — Annual Tax Day</h2>
        </div>

        <div className="pv-modal-body">
          <p style={{ margin: 0, lineHeight: 1.45 }}>
            Winter has ended and the Royal Tax Collector arrives at Puzzle Village to assess your growing settlement.
          </p>

          <div className="pv-item-card">
            <div>Total Building Levels: <strong>{bill.totalBuildingLevels}</strong></div>
            <div>Gross Assessment: <strong>🪙 {bill.grossAmount} Gold</strong></div>
            {bill.discountPercent > 0 && (
              <div>Treasury & Tax Advisor Relief: <strong>-{bill.discountPercent}%</strong></div>
            )}
            <div style={{ fontSize: '1.08rem', marginTop: 4 }}>
              Amount Due: <strong>🪙 {bill.amountDue} Gold</strong>
            </div>
            <div className="pv-muted">Your Treasury: 🪙 {state.resources.gold} Gold</div>
          </div>

          {canPayFull ? (
            <div className="pv-alert pv-alert-good">
              Paying in full grants <strong>Royal Blessing</strong> (+15% to all Farm yields throughout Spring!).
            </div>
          ) : (
            <div className="pv-alert pv-alert-warn">
              You are short by <strong>{shortfall} Gold</strong>. All available Gold will be paid and{' '}
              <strong>{shortfall} Gold</strong> recorded as <strong>Tax Debt</strong> (Market sell prices -20% until
              cleared from the Village HUD).
            </div>
          )}
        </div>

        <div className="pv-modal-footer">
          <button
            type="button"
            className={`pv-btn ${canPayFull ? 'pv-btn-primary' : 'pv-btn-gold'}`}
            onClick={onResolve}
          >
            {canPayFull ? `Pay ${bill.amountDue} Gold (+Royal Blessing)` : `Pay ${state.resources.gold}g & Record Debt`}
          </button>
        </div>
      </div>
    </div>
  );
}
