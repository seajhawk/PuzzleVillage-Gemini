import { useState } from 'react';
import type { GameConfig, ResourceId } from '../../config/types';
import type { GameState } from '../../engine/types';
import { getMarketRates } from '../../engine/villageEngine';
import { RESOURCE_META } from './ResourceIcons';

interface MarketModalProps {
  state: GameState;
  config: GameConfig;
  onTrade: (resource: Exclude<ResourceId, 'gold'>, action: 'buy' | 'sell', qty: number) => void;
  onPayDebt: () => void;
  onClose: () => void;
}

export function MarketModal({ state, config, onTrade, onPayDebt, onClose }: MarketModalProps) {
  const [qty, setQty] = useState<number>(1);
  const marketLv = state.buildings.market;
  const rates = getMarketRates(state, config);

  return (
    <div className="pv-modal-backdrop" onClick={onClose}>
      <div className="pv-modal pv-modal-wide" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>⚖️ Village Market (Lv {marketLv})</h2>
          <button type="button" className="pv-btn pv-btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="pv-modal-body">
          {marketLv === 0 ? (
            <div className="pv-alert pv-alert-warn">
              Construct the <strong>Market</strong> in the Village to buy and sell resources for Gold.
            </div>
          ) : (
            <>
              {state.taxDebt > 0 && (
                <div className="pv-alert pv-alert-warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span>Tax Debt ({state.taxDebt}g) reduces Market sell prices by 20%!</span>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm pv-btn-gold"
                    disabled={state.resources.gold <= 0}
                    onClick={onPayDebt}
                  >
                    Pay Debt
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <strong>Your Gold: 🪙 {state.resources.gold}</strong>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span className="pv-muted">Batch:</span>
                  {[1, 5, 10].map(n => (
                    <button
                      key={n}
                      type="button"
                      className={`pv-btn pv-btn-sm${qty === n ? ' pv-btn-gold' : ''}`}
                      onClick={() => setQty(n)}
                    >
                      ×{n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pv-card-grid">
                {rates.map(r => {
                  const meta = RESOURCE_META[r.resource];
                  const owned = state.resources[r.resource];
                  const totalBuy = r.buyPrice * qty;
                  const totalSell = r.sellPrice * qty;
                  return (
                    <div key={r.resource} className="pv-item-card" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                      <div>
                        <strong>
                          {meta.emoji} {meta.label}
                        </strong>
                        <div className="pv-muted">Owned: {owned}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <button
                          type="button"
                          className="pv-btn pv-btn-sm pv-btn-primary"
                          disabled={state.resources.gold < totalBuy}
                          onClick={() => onTrade(r.resource, 'buy', qty)}
                        >
                          Buy ×{qty} ({totalBuy}g)
                        </button>
                        <button
                          type="button"
                          className="pv-btn pv-btn-sm pv-btn-gold"
                          disabled={owned < qty}
                          onClick={() => onTrade(r.resource, 'sell', qty)}
                        >
                          Sell ×{qty} (+{totalSell}g)
                        </button>
                      </div>
                    </div>
                  );
                })}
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
