import { useState, type ChangeEvent } from 'react';
import {
  CONFIG_RANGES,
  DEFAULT_GAME_CONFIG,
  RESOURCE_IDS,
  SEASONS,
  cloneConfig,
} from '../../config/defaultConfig';
import {
  computeNormalizedPercentages,
  exportConfigJson,
  resetConfigSection,
  sanitizeConfig,
  validateConfigJson,
} from '../../config/configStore';
import { CONFIG_PRESETS } from '../../config/presets';
import type {
  AnimationSpeed,
  FarmSeasonWeights,
  GameConfig,
  MineBaseWeights,
  ResourceId,
  Season,
} from '../../config/types';
import { exportSaveJson, importSaveJson } from '../../engine/saveManager';
import type { GameState } from '../../engine/types';
import type { PwaSnapshot } from '../../pwa/registerSW';
import { RESOURCE_META, SEASON_META } from '../components/ResourceIcons';

type SettingsTab = 'general' | 'spawns' | 'economy' | 'progression' | 'presets';

interface SettingsStudioProps {
  config: GameConfig;
  state: GameState;
  pwa: PwaSnapshot;
  onChangeConfig: (next: GameConfig) => void;
  onImportSave: (nextState: GameState) => void;
  onResetVillage: () => void;
  onTestSound: () => void;
  onPwaInstall: () => void;
  onPwaUpdate: () => void;
  onClose: () => void;
}

const FARM_TILE_LABELS: Record<keyof FarmSeasonWeights, string> = {
  grass: 'Grass',
  wheat: 'Wheat',
  chicken: 'Chicken',
  pig: 'Pig',
  cow: 'Cow',
  bush: 'Bush',
  tree: 'Tree',
  ancient_tree: 'Ancient Tree',
};

const MINE_TILE_LABELS: Record<keyof MineBaseWeights, string> = {
  dirt: 'Dirt',
  stone: 'Stone',
  coal: 'Coal',
  iron: 'Iron',
  silver: 'Silver',
  gold_ore: 'Gold Ore',
  gem: 'Gem',
  chest: 'Treasure Chest',
};

function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SettingsStudio({
  config,
  state,
  pwa,
  onChangeConfig,
  onImportSave,
  onResetVillage,
  onTestSound,
  onPwaInstall,
  onPwaUpdate,
  onClose,
}: SettingsStudioProps) {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [spawnSeason, setSpawnSeason] = useState<Season>('spring');

  // Save import/reset UI state
  const [saveJsonText, setSaveJsonText] = useState('');
  const [saveNotice, setSaveNotice] = useState<{ kind: 'good' | 'warn'; text: string } | null>(null);
  const [confirmResetStep, setConfirmResetStep] = useState<0 | 1>(0);

  // Config JSON import/export UI state
  const [configJsonText, setConfigJsonText] = useState(() => exportConfigJson(config));
  const [configNotice, setConfigNotice] = useState<{ kind: 'good' | 'warn'; text: string } | null>(null);

  const patch = (mutator: (draft: GameConfig) => void) => {
    const next = cloneConfig(config);
    mutator(next);
    const clean = sanitizeConfig(next, DEFAULT_GAME_CONFIG);
    onChangeConfig(clean);
    setConfigJsonText(exportConfigJson(clean));
  };

  const farmSeasonWeights = config.farmSpawns.seasons[spawnSeason];
  const farmPct = computeNormalizedPercentages(farmSeasonWeights as unknown as Record<string, number>);
  const minePct = computeNormalizedPercentages(config.mineSpawns.weights as unknown as Record<string, number>);

  const handleCopySave = async () => {
    const json = exportSaveJson(state);
    try {
      await navigator.clipboard.writeText(json);
      setSaveNotice({ kind: 'good', text: 'Save JSON copied to clipboard!' });
    } catch {
      setSaveJsonText(json);
      setSaveNotice({ kind: 'good', text: 'Save JSON placed in box below — copy it manually.' });
    }
  };

  const handleImportSaveText = (raw: string) => {
    const res = importSaveJson(raw, config);
    if (!res.ok) {
      setSaveNotice({ kind: 'warn', text: res.error });
      return;
    }
    onImportSave(res.state);
    setSaveNotice({ kind: 'good', text: 'Village save imported successfully!' });
  };

  const handleSaveFile = async (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setSaveJsonText(text);
    handleImportSaveText(text);
  };

  const handleApplyConfigJson = (raw: string) => {
    const res = validateConfigJson(raw);
    if (!res.valid) {
      setConfigNotice({ kind: 'warn', text: res.errors.join(' ') });
      return;
    }
    onChangeConfig(res.config);
    setConfigJsonText(exportConfigJson(res.config));
    setConfigNotice({
      kind: 'good',
      text: res.errors.length > 0 ? `Imported with notes: ${res.errors.join(' ')}` : 'Configuration imported & applied live!',
    });
  };

  const handleConfigFile = async (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setConfigJsonText(text);
    handleApplyConfigJson(text);
  };

  const updateButtonLabel =
    pwa.updateState === 'ready'
      ? 'Update App ●'
      : pwa.updateState === 'checking'
        ? 'Checking…'
        : pwa.updateState === 'downloading'
          ? 'Downloading…'
          : pwa.updateState === 'applying'
            ? 'Updating…'
            : 'Check for Updates';

  return (
    <div className="pv-modal-backdrop" onClick={onClose}>
      <div className="pv-modal pv-modal-wide" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pv-modal-header">
          <h2>⚙️ Settings & Balance Studio</h2>
          <button type="button" className="pv-btn pv-btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="pv-tabs" role="tablist">
          <button type="button" className={`pv-tab${tab === 'general' ? ' active' : ''}`} onClick={() => setTab('general')}>
            General & Audio
          </button>
          <button type="button" className={`pv-tab${tab === 'spawns' ? ' active' : ''}`} onClick={() => setTab('spawns')}>
            Spawn Weights
          </button>
          <button type="button" className={`pv-tab${tab === 'economy' ? ' active' : ''}`} onClick={() => setTab('economy')}>
            Economy & Costs
          </button>
          <button
            type="button"
            className={`pv-tab${tab === 'progression' ? ' active' : ''}`}
            onClick={() => setTab('progression')}
          >
            Progression & XP
          </button>
          <button type="button" className={`pv-tab${tab === 'presets' ? ' active' : ''}`} onClick={() => setTab('presets')}>
            Presets & JSON
          </button>
        </div>

        <div className="pv-modal-body">
          {/* TAB 1: GENERAL, AUDIO, PWA, SAVE */}
          {tab === 'general' && (
            <>
              <div className="pv-setting-group">
                <h3>Audio & Feel</h3>
                <label className="pv-toggle-row">
                  <span>Master Mute</span>
                  <input
                    type="checkbox"
                    checked={config.audio.masterMute}
                    onChange={e => patch(d => { d.audio.masterMute = e.target.checked; })}
                  />
                </label>

                <div className="pv-slider-row">
                  <span>SFX Volume</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.audio.sfxVolume}
                    onChange={e => patch(d => { d.audio.sfxVolume = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{Math.round(config.audio.sfxVolume * 100)}%</span>
                </div>

                <div className="pv-slider-row">
                  <span>Ambient Lute Music</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.audio.musicVolume}
                    onChange={e => patch(d => { d.audio.musicVolume = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{Math.round(config.audio.musicVolume * 100)}%</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span>Animation Speed</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {([1, 1.5, 2] as AnimationSpeed[]).map(sp => (
                      <button
                        key={sp}
                        type="button"
                        className={`pv-btn pv-btn-sm${config.display.animationSpeed === sp ? ' pv-btn-gold' : ''}`}
                        onClick={() => patch(d => { d.display.animationSpeed = sp; })}
                      >
                        {sp === 1 ? '1× Classic' : sp === 1.5 ? '1.5× Snappy' : '2× Fast'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="pv-toggle-row">
                  <span>Reduced Motion (disables bounce, shake & weather)</span>
                  <input
                    type="checkbox"
                    checked={config.display.reducedMotion}
                    onChange={e => patch(d => { d.display.reducedMotion = e.target.checked; })}
                  />
                </label>

                <label className="pv-toggle-row">
                  <span>Haptic Feedback (vibration tick on mobile)</span>
                  <input
                    type="checkbox"
                    checked={config.display.hapticsEnabled}
                    onChange={e => patch(d => { d.display.hapticsEnabled = e.target.checked; })}
                  />
                </label>

                <div>
                  <button type="button" className="pv-btn pv-btn-sm" onClick={onTestSound}>
                    🔔 Test Sound Chime
                  </button>
                </div>
              </div>

              <div className="pv-setting-group">
                <h3>Offline App (PWA)</h3>
                <div className="pv-muted">
                  Build v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'} ·{' '}
                  <strong>{pwa.offlineReady ? 'Offline Ready ✓' : pwa.production ? 'Caching…' : 'Dev Server'}</strong>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm pv-btn-primary"
                    disabled={pwa.installed}
                    onClick={onPwaInstall}
                  >
                    {pwa.installed ? 'App Installed ✓' : 'Install App'}
                  </button>
                  <button
                    type="button"
                    className={`pv-btn pv-btn-sm${pwa.updateState === 'ready' ? ' pv-btn-gold' : ''}`}
                    disabled={
                      !pwa.production ||
                      pwa.updateState === 'checking' ||
                      pwa.updateState === 'downloading' ||
                      pwa.updateState === 'applying'
                    }
                    onClick={onPwaUpdate}
                  >
                    {updateButtonLabel}
                  </button>
                </div>
                {pwa.message && <div className="pv-muted">{pwa.message}</div>}
              </div>

              <div className="pv-setting-group">
                <h3>Save Management</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm"
                    onClick={() => downloadTextFile('puzzlevillage-save.json', exportSaveJson(state))}
                  >
                    ⬇️ Download Save (.json)
                  </button>
                  <button type="button" className="pv-btn pv-btn-sm" onClick={() => void handleCopySave()}>
                    📋 Copy Save JSON
                  </button>
                  <label className="pv-btn pv-btn-sm" style={{ cursor: 'pointer' }}>
                    ⬆️ Upload Save
                    <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleSaveFile} />
                  </label>
                </div>

                <textarea
                  className="pv-json-area"
                  style={{ minHeight: 74 }}
                  placeholder="Paste exported Save JSON here to restore a village..."
                  value={saveJsonText}
                  onChange={e => setSaveJsonText(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm pv-btn-gold"
                    disabled={!saveJsonText.trim()}
                    onClick={() => handleImportSaveText(saveJsonText)}
                  >
                    Import Pasted Save
                  </button>

                  {confirmResetStep === 0 ? (
                    <button
                      type="button"
                      className="pv-btn pv-btn-sm pv-btn-danger"
                      onClick={() => setConfirmResetStep(1)}
                    >
                      Reset Village Progress…
                    </button>
                  ) : (
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--red-dark)' }}>Really erase save?</span>
                      <button
                        type="button"
                        className="pv-btn pv-btn-sm pv-btn-danger"
                        onClick={() => {
                          setConfirmResetStep(0);
                          onResetVillage();
                        }}
                      >
                        Yes, Start Fresh
                      </button>
                      <button type="button" className="pv-btn pv-btn-sm" onClick={() => setConfirmResetStep(0)}>
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
                {saveNotice && (
                  <div className={`pv-alert ${saveNotice.kind === 'good' ? 'pv-alert-good' : 'pv-alert-warn'}`}>
                    {saveNotice.text}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2: SPAWN WEIGHTS WITH LIVE NORMALIZED % */}
          {tab === 'spawns' && (
            <>
              <div className="pv-setting-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h3>Farm Spawn Weights (Live %)</h3>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {SEASONS.map(s => (
                      <button
                        key={s}
                        type="button"
                        className={`pv-btn pv-btn-sm${spawnSeason === s ? ' pv-btn-gold' : ''}`}
                        onClick={() => setSpawnSeason(s)}
                      >
                        {SEASON_META[s].emoji} {SEASON_META[s].label}
                      </button>
                    ))}
                  </div>
                </div>

                {(Object.keys(FARM_TILE_LABELS) as (keyof FarmSeasonWeights)[]).map(key => (
                  <div key={key} className="pv-slider-row">
                    <span>{FARM_TILE_LABELS[key]}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={farmSeasonWeights[key]}
                      onChange={e => {
                        const val = Number(e.target.value);
                        patch(d => {
                          d.farmSpawns.seasons[spawnSeason][key] = val;
                        });
                      }}
                    />
                    <span className="pv-val-badge">
                      {farmSeasonWeights[key]}
                      <span className="pv-pct-pill">{farmPct[key].toFixed(1)}%</span>
                    </span>
                  </div>
                ))}

                <div className="pv-slider-row">
                  <span>Rat Chance ({SEASON_META[spawnSeason].label})</span>
                  <input
                    type="range"
                    min={0}
                    max={0.25}
                    step={0.005}
                    value={config.farmSpawns.ratChance[spawnSeason]}
                    onChange={e => patch(d => { d.farmSpawns.ratChance[spawnSeason] = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{(config.farmSpawns.ratChance[spawnSeason] * 100).toFixed(1)}%</span>
                </div>

                <div className="pv-slider-row">
                  <span>Wolf Chance ({SEASON_META[spawnSeason].label})</span>
                  <input
                    type="range"
                    min={0}
                    max={0.25}
                    step={0.005}
                    value={config.farmSpawns.wolfChance[spawnSeason]}
                    onChange={e => patch(d => { d.farmSpawns.wolfChance[spawnSeason] = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{(config.farmSpawns.wolfChance[spawnSeason] * 100).toFixed(1)}%</span>
                </div>

                <div className="pv-slider-row">
                  <span>Bandit Chance ({SEASON_META[spawnSeason].label})</span>
                  <input
                    type="range"
                    min={0}
                    max={0.15}
                    step={0.005}
                    value={config.farmSpawns.banditChance[spawnSeason]}
                    onChange={e => patch(d => { d.farmSpawns.banditChance[spawnSeason] = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{(config.farmSpawns.banditChance[spawnSeason] * 100).toFixed(1)}%</span>
                </div>

                <div className="pv-slider-row">
                  <span>Winter Frozen Tile %</span>
                  <input
                    type="range"
                    min={0}
                    max={0.6}
                    step={0.01}
                    value={config.farmSpawns.winterFreezeChance}
                    onChange={e => patch(d => { d.farmSpawns.winterFreezeChance = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{Math.round(config.farmSpawns.winterFreezeChance * 100)}%</span>
                </div>
              </div>

              <div className="pv-setting-group">
                <h3>Mine Spawn Weights (Live %)</h3>
                {(Object.keys(MINE_TILE_LABELS) as (keyof MineBaseWeights)[]).map(key => (
                  <div key={key} className="pv-slider-row">
                    <span>{MINE_TILE_LABELS[key]}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={0.5}
                      value={config.mineSpawns.weights[key]}
                      onChange={e => patch(d => { d.mineSpawns.weights[key] = Number(e.target.value); })}
                    />
                    <span className="pv-val-badge">
                      {config.mineSpawns.weights[key]}
                      <span className="pv-pct-pill">{minePct[key].toFixed(1)}%</span>
                    </span>
                  </div>
                ))}

                <div className="pv-slider-row">
                  <span>Boulder Hazard %</span>
                  <input
                    type="range"
                    min={0}
                    max={0.3}
                    step={0.005}
                    value={config.mineSpawns.boulderChance}
                    onChange={e => patch(d => { d.mineSpawns.boulderChance = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{(config.mineSpawns.boulderChance * 100).toFixed(1)}%</span>
                </div>

                <div className="pv-slider-row">
                  <span>Poison Gas Hazard %</span>
                  <input
                    type="range"
                    min={0}
                    max={0.25}
                    step={0.005}
                    value={config.mineSpawns.gasChance}
                    onChange={e => patch(d => { d.mineSpawns.gasChance = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{(config.mineSpawns.gasChance * 100).toFixed(1)}%</span>
                </div>

                <div className="pv-slider-row">
                  <span>Cave-In Interval (turns)</span>
                  <input
                    type="range"
                    min={CONFIG_RANGES.mine.caveInInterval.min}
                    max={CONFIG_RANGES.mine.caveInInterval.max}
                    step={1}
                    value={config.mineSpawns.caveInInterval}
                    onChange={e => patch(d => { d.mineSpawns.caveInInterval = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.mineSpawns.caveInInterval} turns</span>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  className="pv-btn pv-btn-sm"
                  onClick={() => {
                    let next = resetConfigSection(config, 'farmSpawns');
                    next = resetConfigSection(next, 'mineSpawns');
                    onChangeConfig(next);
                  }}
                >
                  ↺ Reset Spawn Weights Tab
                </button>
              </div>
            </>
          )}

          {/* TAB 3: ECONOMY & COSTS */}
          {tab === 'economy' && (
            <>
              <div className="pv-setting-group">
                <h3>Pacing, Costs & Taxes</h3>
                <div className="pv-slider-row">
                  <span>Turns per Season</span>
                  <input
                    type="range"
                    min={CONFIG_RANGES.economy.turnsPerSeason.min}
                    max={CONFIG_RANGES.economy.turnsPerSeason.max}
                    step={1}
                    value={config.economy.turnsPerSeason}
                    onChange={e => patch(d => { d.economy.turnsPerSeason = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.economy.turnsPerSeason} turns</span>
                </div>

                <div className="pv-slider-row">
                  <span>Mine Entry Food Cost</span>
                  <input
                    type="range"
                    min={CONFIG_RANGES.economy.mineEntryFoodCost.min}
                    max={CONFIG_RANGES.economy.mineEntryFoodCost.max}
                    step={1}
                    value={config.economy.mineEntryFoodCost}
                    onChange={e => patch(d => { d.economy.mineEntryFoodCost = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.economy.mineEntryFoodCost} Food</span>
                </div>

                <div className="pv-slider-row">
                  <span>Base Mine Turns</span>
                  <input
                    type="range"
                    min={CONFIG_RANGES.economy.mineBaseTurns.min}
                    max={CONFIG_RANGES.economy.mineBaseTurns.max}
                    step={1}
                    value={config.economy.mineBaseTurns}
                    onChange={e => patch(d => { d.economy.mineBaseTurns = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.economy.mineBaseTurns} turns</span>
                </div>

                <div className="pv-slider-row">
                  <span>Building Cost Mult</span>
                  <input
                    type="range"
                    min={0.25}
                    max={3.0}
                    step={0.05}
                    value={config.economy.buildingCostMultiplier}
                    onChange={e => patch(d => { d.economy.buildingCostMultiplier = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.economy.buildingCostMultiplier.toFixed(2)}×</span>
                </div>

                <div className="pv-slider-row">
                  <span>Tool Cost Mult</span>
                  <input
                    type="range"
                    min={0.25}
                    max={3.0}
                    step={0.05}
                    value={config.economy.toolCostMultiplier}
                    onChange={e => patch(d => { d.economy.toolCostMultiplier = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.economy.toolCostMultiplier.toFixed(2)}×</span>
                </div>

                <div className="pv-slider-row">
                  <span>Worker Hire Cost Mult</span>
                  <input
                    type="range"
                    min={0.25}
                    max={3.0}
                    step={0.05}
                    value={config.economy.workerCostMultiplier}
                    onChange={e => patch(d => { d.economy.workerCostMultiplier = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.economy.workerCostMultiplier.toFixed(2)}×</span>
                </div>

                <div className="pv-slider-row">
                  <span>Market Spread Mult</span>
                  <input
                    type="range"
                    min={0.25}
                    max={2.5}
                    step={0.05}
                    value={config.economy.marketSpreadMultiplier}
                    onChange={e => patch(d => { d.economy.marketSpreadMultiplier = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.economy.marketSpreadMultiplier.toFixed(2)}×</span>
                </div>

                <div className="pv-slider-row">
                  <span>Annual Tax Base / Bldg Lv</span>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={1}
                    value={config.economy.baseTaxPerLevel}
                    onChange={e => patch(d => { d.economy.baseTaxPerLevel = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.economy.baseTaxPerLevel}g</span>
                </div>

                <div className="pv-slider-row">
                  <span>Annual Tax Growth / Year</span>
                  <input
                    type="range"
                    min={0}
                    max={1.0}
                    step={0.05}
                    value={config.economy.annualTaxGrowth}
                    onChange={e => patch(d => { d.economy.annualTaxGrowth = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">+{Math.round(config.economy.annualTaxGrowth * 100)}%</span>
                </div>
              </div>

              <div className="pv-setting-group">
                <h3>Chain Multipliers & Resource Yields</h3>
                <div className="pv-slider-row">
                  <span>Medium Chain (6–8) Mult</span>
                  <input
                    type="range"
                    min={1.0}
                    max={3.0}
                    step={0.1}
                    value={config.grid.chainMediumMultiplier}
                    onChange={e => patch(d => { d.grid.chainMediumMultiplier = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.grid.chainMediumMultiplier.toFixed(1)}×</span>
                </div>

                <div className="pv-slider-row">
                  <span>Long Chain (9+) Mult</span>
                  <input
                    type="range"
                    min={1.2}
                    max={4.0}
                    step={0.1}
                    value={config.grid.chainLongMultiplier}
                    onChange={e => patch(d => { d.grid.chainLongMultiplier = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.grid.chainLongMultiplier.toFixed(1)}×</span>
                </div>

                <label className="pv-toggle-row">
                  <span>Long Chains (9+) Skip +1 Evolution Tier</span>
                  <input
                    type="checkbox"
                    checked={config.grid.chainLongSkipTier}
                    onChange={e => patch(d => { d.grid.chainLongSkipTier = e.target.checked; })}
                  />
                </label>

                {RESOURCE_IDS.map((rk: ResourceId) => (
                  <div key={rk} className="pv-slider-row">
                    <span>
                      {RESOURCE_META[rk].emoji} {RESOURCE_META[rk].label} Yield
                    </span>
                    <input
                      type="range"
                      min={0.25}
                      max={4.0}
                      step={0.05}
                      value={config.economy.yieldMultipliers[rk]}
                      onChange={e => patch(d => { d.economy.yieldMultipliers[rk] = Number(e.target.value); })}
                    />
                    <span className="pv-val-badge">{config.economy.yieldMultipliers[rk].toFixed(2)}×</span>
                  </div>
                ))}
              </div>

              <div>
                <button
                  type="button"
                  className="pv-btn pv-btn-sm"
                  onClick={() => {
                    let next = resetConfigSection(config, 'economy');
                    next = resetConfigSection(next, 'grid');
                    onChangeConfig(next);
                  }}
                >
                  ↺ Reset Economy Tab
                </button>
              </div>
            </>
          )}

          {/* TAB 4: PROGRESSION & HAZARDS */}
          {tab === 'progression' && (
            <>
              <div className="pv-setting-group">
                <h3>Ruler XP Curve</h3>
                <div className="pv-slider-row">
                  <span>Global XP Multiplier</span>
                  <input
                    type="range"
                    min={0.25}
                    max={4.0}
                    step={0.05}
                    value={config.progression.xpMultiplier}
                    onChange={e => patch(d => { d.progression.xpMultiplier = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.progression.xpMultiplier.toFixed(2)}×</span>
                </div>
                <div className="pv-slider-row">
                  <span>Level Base XP</span>
                  <input
                    type="range"
                    min={30}
                    max={250}
                    step={5}
                    value={config.progression.levelXpBase}
                    onChange={e => patch(d => { d.progression.levelXpBase = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.progression.levelXpBase} XP</span>
                </div>
                <div className="pv-slider-row">
                  <span>Level Curve Exponent</span>
                  <input
                    type="range"
                    min={1.05}
                    max={2.0}
                    step={0.02}
                    value={config.progression.levelXpExponent}
                    onChange={e => patch(d => { d.progression.levelXpExponent = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.progression.levelXpExponent.toFixed(2)}</span>
                </div>
              </div>

              <div className="pv-setting-group">
                <h3>Hazard HP, Intervals & Chests</h3>
                <div className="pv-slider-row">
                  <span>Rat HP / Action Turns</span>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    step={1}
                    value={config.progression.ratActionInterval}
                    onChange={e => patch(d => { d.progression.ratActionInterval = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">
                    {config.progression.ratHp} HP / {config.progression.ratActionInterval}t
                  </span>
                </div>
                <div className="pv-slider-row">
                  <span>Wolf HP</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={config.progression.wolfHp}
                    onChange={e => patch(d => { d.progression.wolfHp = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.progression.wolfHp} HP</span>
                </div>
                <div className="pv-slider-row">
                  <span>Wolf Action Interval</span>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    step={1}
                    value={config.progression.wolfActionInterval}
                    onChange={e => patch(d => { d.progression.wolfActionInterval = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">Every {config.progression.wolfActionInterval}t</span>
                </div>
                <div className="pv-slider-row">
                  <span>Bandit Action Interval</span>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    step={1}
                    value={config.progression.banditActionInterval}
                    onChange={e => patch(d => { d.progression.banditActionInterval = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">Every {config.progression.banditActionInterval}t</span>
                </div>
                <div className="pv-slider-row">
                  <span>Boulder HP</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={config.progression.boulderHp}
                    onChange={e => patch(d => { d.progression.boulderHp = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.progression.boulderHp} HP</span>
                </div>
                <div className="pv-slider-row">
                  <span>Poison Gas Spread</span>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    step={1}
                    value={config.progression.gasSpreadInterval}
                    onChange={e => patch(d => { d.progression.gasSpreadInterval = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">Every {config.progression.gasSpreadInterval}t</span>
                </div>
                <div className="pv-slider-row">
                  <span>Gas Drain Threshold</span>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={1}
                    value={config.progression.gasDrainThreshold}
                    onChange={e => patch(d => { d.progression.gasDrainThreshold = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.progression.gasDrainThreshold}+ tiles</span>
                </div>
                <div className="pv-slider-row">
                  <span>Chest Unlock Hits</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={config.progression.chestUnlockHits}
                    onChange={e => patch(d => { d.progression.chestUnlockHits = Number(e.target.value); })}
                  />
                  <span className="pv-val-badge">{config.progression.chestUnlockHits} hits</span>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  className="pv-btn pv-btn-sm"
                  onClick={() => onChangeConfig(resetConfigSection(config, 'progression'))}
                >
                  ↺ Reset Progression Tab
                </button>
              </div>
            </>
          )}

          {/* TAB 5: PRESETS & RAW JSON */}
          {tab === 'presets' && (
            <>
              <div className="pv-setting-group">
                <h3>One-Click Balance Presets</h3>
                <div className="pv-card-grid">
                  {CONFIG_PRESETS.map(p => (
                    <div key={p.id} className="pv-item-card" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div>
                        <strong>{p.name}</strong>
                        <div className="pv-muted">{p.description}</div>
                      </div>
                      <button
                        type="button"
                        className="pv-btn pv-btn-sm pv-btn-gold"
                        onClick={() => {
                          const applied = sanitizeConfig(p.overrides, DEFAULT_GAME_CONFIG);
                          // Preserve user's audio & display preferences when switching balance presets
                          applied.audio = { ...config.audio };
                          applied.display = { ...config.display };
                          onChangeConfig(applied);
                          setConfigJsonText(exportConfigJson(applied));
                          setConfigNotice({ kind: 'good', text: `Applied "${p.name}" preset live!` });
                        }}
                      >
                        Apply
                      </button>
                    </div>
                  ))}
                </div>
                <div>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm"
                    onClick={() => {
                      const base = cloneConfig(DEFAULT_GAME_CONFIG);
                      onChangeConfig(base);
                      setConfigJsonText(exportConfigJson(base));
                      setConfigNotice({ kind: 'good', text: 'Reset all parameters to Classic Baseline defaults.' });
                    }}
                  >
                    ↺ Reset All to Baseline
                  </button>
                </div>
              </div>

              <div className="pv-setting-group">
                <h3>Export / Import Config JSON</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm"
                    onClick={() => downloadTextFile('puzzlevillage-config.json', exportConfigJson(config))}
                  >
                    ⬇️ Download JSON
                  </button>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm"
                    onClick={async () => {
                      const json = exportConfigJson(config);
                      setConfigJsonText(json);
                      try {
                        await navigator.clipboard.writeText(json);
                        setConfigNotice({ kind: 'good', text: 'Config JSON copied to clipboard!' });
                      } catch {
                        setConfigNotice({ kind: 'good', text: 'Config JSON refreshed below.' });
                      }
                    }}
                  >
                    📋 Copy JSON
                  </button>
                  <label className="pv-btn pv-btn-sm" style={{ cursor: 'pointer' }}>
                    ⬆️ Upload JSON
                    <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleConfigFile} />
                  </label>
                </div>

                <textarea
                  className="pv-json-area"
                  value={configJsonText}
                  onChange={e => setConfigJsonText(e.target.value)}
                />
                <div>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm pv-btn-primary"
                    onClick={() => handleApplyConfigJson(configJsonText)}
                  >
                    Validate & Apply JSON Live
                  </button>
                </div>
                {configNotice && (
                  <div className={`pv-alert ${configNotice.kind === 'good' ? 'pv-alert-good' : 'pv-alert-warn'}`}>
                    {configNotice.text}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="pv-modal-footer">
          <span className="pv-muted" style={{ marginRight: 'auto' }}>
            All changes apply immediately without losing progress.
          </span>
          <button type="button" className="pv-btn pv-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
