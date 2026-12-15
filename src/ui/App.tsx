import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SoundEngine } from '../audio/soundEngine';
import { GridCanvasController, type GridFeedbackPayload } from '../canvas/gridCanvas';
import { VillageCanvasController } from '../canvas/villageCanvas';
import { loadConfig, saveConfig } from '../config/configStore';
import type { GameConfig, ResourceId } from '../config/types';
import { executeFarmTurn, previewFarmChain } from '../engine/farmRules';
import { executeMineTurn, getMineEntryFoodCost, getMineStartingTurns, previewMineChain, startMineExpedition } from '../engine/mineRules';
import { claimQuestReward, evaluateTrophies, getClaimableQuestCount } from '../engine/questTrophyEngine';
import { SeededRng } from '../engine/rng';
import { clearSavedGame, loadGameState, saveGameState } from '../engine/saveManager';
import { TOOL_CATALOG, useToolOnBoard } from '../engine/toolsEngine';
import type {
  ActiveScreen,
  BoardMode,
  BuildingId,
  GameState,
  GridCoord,
  NotificationToast,
  ToolId,
  WorkerId,
} from '../engine/types';
import {
  BUILDING_CATALOG,
  BUILDING_IDS,
  WORKER_CATALOG,
  buyToolWithGold,
  canUpgradeBuilding,
  craftTool,
  createNewGameState,
  getMaxWorkerSlots,
  hireWorker,
  payOffTaxDebt,
  resolveAnnualTaxDay,
  toggleEquippedTool,
  toggleEquippedWorker,
  tradeAtMarket,
  upgradeBuilding,
} from '../engine/villageEngine';
import { createBrowserPwa, type PwaSnapshot } from '../pwa/registerSW';
import { BuildingModal } from './components/BuildingModal';
import { MarketModal } from './components/MarketModal';
import { QuestsModal } from './components/QuestsModal';
import { SEASON_META } from './components/ResourceIcons';
import { RunSummaryModal } from './components/RunSummaryModal';
import { SmithyModal } from './components/SmithyModal';
import { TavernModal } from './components/TavernModal';
import { TaxDayModal } from './components/TaxDayModal';
import { ToastStack } from './components/ToastStack';
import { Toolbelt } from './components/Toolbelt';
import { TopHud } from './components/TopHud';
import { TrophiesStatsModal } from './components/TrophiesStatsModal';
import { VictoryModal } from './components/VictoryModal';
import { SettingsStudio } from './settings/SettingsStudio';

type OpenModal =
  | { kind: 'building'; buildingId: BuildingId }
  | { kind: 'smithy'; mode: BoardMode }
  | { kind: 'market' }
  | { kind: 'tavern'; mode: BoardMode }
  | { kind: 'quests' }
  | { kind: 'trophies' }
  | { kind: 'settings' }
  | null;

function cloneState(s: GameState): GameState {
  return JSON.parse(JSON.stringify(s)) as GameState;
}

export function App() {
  const [config, setConfig] = useState<GameConfig>(() => loadConfig());
  const [hasExistingSave, setHasExistingSave] = useState<boolean>(() => loadGameState(loadConfig()) !== null);
  const [gameState, setGameState] = useState<GameState>(() => {
    const loaded = loadGameState(loadConfig());
    if (loaded) {
      return loaded;
    }
    return createNewGameState(loadConfig());
  });
  const [modal, setModal] = useState<OpenModal>(null);
  const [armedTool, setArmedTool] = useState<ToolId | null>(null);
  const [showVictory, setShowVictory] = useState(false);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);

  // Sound & PWA singletons
  const soundRef = useRef<SoundEngine | null>(null);
  if (!soundRef.current) {
    soundRef.current = new SoundEngine(config.audio);
  }
  const pwaRef = useRef<ReturnType<typeof createBrowserPwa> | null>(null);
  if (!pwaRef.current) {
    pwaRef.current = createBrowserPwa();
  }
  const [pwaSnap, setPwaSnap] = useState<PwaSnapshot>(() => pwaRef.current!.snapshot());

  // Canvas refs
  const gridCanvasElRef = useRef<HTMLCanvasElement | null>(null);
  const gridCtrlRef = useRef<GridCanvasController | null>(null);
  const villageCanvasElRef = useRef<HTMLCanvasElement | null>(null);
  const villageCtrlRef = useRef<VillageCanvasController | null>(null);

  // Latest state/config refs for Canvas callbacks without tearing down RAF loops
  const stateRef = useRef(gameState);
  stateRef.current = gameState;
  const configRef = useRef(config);
  configRef.current = config;

  const pushToast = useCallback((kind: NotificationToast['kind'], title: string, message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts(prev => [...prev.slice(-3), { id, kind, title, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3800);
  }, []);

  useEffect(() => {
    const pwa = pwaRef.current!;
    const unsub = pwa.subscribe(() => setPwaSnap(pwa.snapshot()));
    void pwa.start();
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    soundRef.current?.updateConfig(config.audio);
    saveConfig(config);
  }, [config]);

  useEffect(() => {
    return () => {
      soundRef.current?.destroy();
    };
  }, []);

  const commitState = useCallback(
    (mutator: (draft: GameState) => void, options?: { skipSave?: boolean }) => {
      const next = cloneState(stateRef.current);
      const prevClaimable = getClaimableQuestCount(next);
      mutator(next);

      const newTrophies = evaluateTrophies(next);
      if (newTrophies.length > 0) {
        soundRef.current?.playFanfare();
        for (const t of newTrophies) {
          pushToast('trophy', `🏆 Trophy Unlocked: ${t.title}`, t.description);
        }
      }

      const nextClaimable = getClaimableQuestCount(next);
      if (nextClaimable > prevClaimable) {
        pushToast('quest', '📜 Quest Complete!', 'Open Quests in the top bar to claim your reward.');
      }

      stateRef.current = next;
      setGameState(next);
      if (!options?.skipSave && next.activeScreen !== 'title') {
        saveGameState(next);
        setHasExistingSave(true);
      }
    },
    [pushToast],
  );

  const navigateScreen = useCallback(
    (screen: ActiveScreen) => {
      soundRef.current?.unlock();
      soundRef.current?.playUiClick();
      setArmedTool(null);
      commitState(d => {
        d.activeScreen = screen;
      });
    },
    [commitState],
  );

  const handleEnterMine = useCallback(() => {
    soundRef.current?.unlock();
    const cur = stateRef.current;
    if (cur.mine && cur.mine.active) {
      navigateScreen('mine');
      return;
    }
    let failedMsg: string | null = null;
    commitState(d => {
      const rng = new SeededRng(d.rngState);
      const res = startMineExpedition(d, configRef.current, rng);
      if (!res.ok) {
        failedMsg = res.reason;
      }
    });
    if (failedMsg) {
      soundRef.current?.playError();
      pushToast('warning', 'Cannot Enter Mine', failedMsg);
    } else {
      soundRef.current?.playPickaxe();
      if (stateRef.current.mine?.freeBombGranted) {
        pushToast('info', '💣 Demolitionist Ready', '+1 free Bomb packed for this expedition!');
      }
    }
  }, [commitState, navigateScreen, pushToast]);

  const handleCommitChain = useCallback(
    (chain: GridCoord[]) => {
      const mode: BoardMode = stateRef.current.activeScreen === 'mine' ? 'mine' : 'farm';
      let feedback: GridFeedbackPayload | null = null;
      let soundFn: (() => void) | null = null;

      commitState(d => {
        const rng = new SeededRng(d.rngState);
        if (mode === 'farm') {
          const res = executeFarmTurn(d, chain, configRef.current, rng);
          feedback = {
            clearedCoords: res.clearedCoords,
            clearedKind: res.clearedKind,
            movedTiles: res.movedTiles,
            spawnedTiles: res.spawnedTiles,
            gainedResources: res.gainedResources,
            hazardEvents: res.hazardEvents,
            shake: chain.length >= 8,
            reshuffled: res.reshuffled,
          };
          soundFn = () => {
            soundRef.current?.playChainPop(chain.length, res.evolvedSpawns.length > 0, false);
            if (res.reshuffled) soundRef.current?.playSwoosh();
            if (res.leveledUp) {
              soundRef.current?.playFanfare();
              pushToast('level', `👑 Ruler Level ${res.newLevel}!`, 'New village upgrades may now be available.');
            }
            if (res.seasonChanged) {
              const sm = SEASON_META[res.newSeason];
              pushToast('season', `${sm.emoji} ${sm.label} Arrives (Year ${d.farm.year})`, sm.bonus);
            }
          };
        } else if (d.mine && d.mine.active) {
          const res = executeMineTurn(d, chain, configRef.current, rng);
          feedback = {
            clearedCoords: res.clearedCoords,
            clearedKind: res.clearedKind,
            movedTiles: res.movedTiles,
            spawnedTiles: res.spawnedTiles,
            gainedResources: res.gainedResources,
            hazardEvents: res.hazardEvents,
            shake: res.caveInTriggered || chain.length >= 8,
            reshuffled: res.reshuffled,
          };
          soundFn = () => {
            if (res.megaChestTriggered) {
              soundRef.current?.playChestOpen(true);
            } else {
              soundRef.current?.playChainPop(chain.length, res.evolvedSpawns.length > 0, true);
            }
            if (res.caveInTriggered) soundRef.current?.playBomb();
            if (res.reshuffled) soundRef.current?.playSwoosh();
            if (res.leveledUp) {
              soundRef.current?.playFanfare();
              pushToast('level', `👑 Ruler Level ${res.newLevel}!`, 'Your realm grows stronger.');
            }
          };
        }
      });

      if (feedback) {
        gridCtrlRef.current?.triggerFeedback(feedback);
      }
      if (soundFn) (soundFn as () => void)();
    },
    [commitState, pushToast],
  );

  const executeTool = useCallback(
    (toolId: ToolId, target: GridCoord | null) => {
      const mode: BoardMode = stateRef.current.activeScreen === 'mine' ? 'mine' : 'farm';
      let feedback: GridFeedbackPayload | null = null;
      let errMsg: string | null = null;
      let ok = false;

      commitState(d => {
        const rng = new SeededRng(d.rngState);
        const res = useToolOnBoard(d, mode, toolId, target, configRef.current, rng);
        ok = res.ok;
        if (!res.ok) {
          errMsg = res.error ?? 'Could not use tool.';
          return;
        }
        feedback = {
          clearedCoords: res.affectedCoords,
          movedTiles: res.movedTiles,
          spawnedTiles: res.spawnedTiles,
          gainedResources: res.gainedResources,
          hazardEvents: res.feedbackEvents,
          shake: res.shake,
          reshuffled: res.reshuffled,
        };
      });

      if (!ok) {
        soundRef.current?.playError();
        if (errMsg) pushToast('warning', 'Tool', errMsg);
        return;
      }

      setArmedTool(null);
      if (feedback) gridCtrlRef.current?.triggerFeedback(feedback);

      if (toolId === 'bomb') soundRef.current?.playBomb();
      else if (toolId === 'pickaxe') soundRef.current?.playPickaxe();
      else if (toolId === 'key') soundRef.current?.playChestOpen(false);
      else if (toolId === 'shuffle_horn' || toolId === 'vent_fan') soundRef.current?.playSwoosh();
      else soundRef.current?.playHazardHit(true);
    },
    [commitState, pushToast],
  );

  const handleSelectTool = useCallback(
    (toolId: ToolId) => {
      soundRef.current?.unlock();
      const def = TOOL_CATALOG[toolId];
      if (!def.needsTarget) {
        executeTool(toolId, null);
        return;
      }
      if (armedTool === toolId) {
        setArmedTool(null);
        soundRef.current?.playUiClick();
      } else {
        setArmedTool(toolId);
        soundRef.current?.playUiClick();
      }
    },
    [armedTool, executeTool],
  );

  const handleToolTarget = useCallback(
    (coord: GridCoord) => {
      if (!armedTool) return;
      executeTool(armedTool, coord);
    },
    [armedTool, executeTool],
  );

  // Mount / sync GridCanvasController when on Farm or Mine screen
  const isBoardScreen = gameState.activeScreen === 'farm' || gameState.activeScreen === 'mine';
  const activeBoardMode: BoardMode = gameState.activeScreen === 'mine' ? 'mine' : 'farm';
  const activeGrid = activeBoardMode === 'mine' ? (gameState.mine?.grid ?? gameState.farm.grid) : gameState.farm.grid;

  useEffect(() => {
    if (!isBoardScreen || !gridCanvasElRef.current) {
      gridCtrlRef.current?.destroy();
      gridCtrlRef.current = null;
      return;
    }

    if (!gridCtrlRef.current) {
      gridCtrlRef.current = new GridCanvasController(
        gridCanvasElRef.current,
        {
          grid: activeGrid,
          mode: activeBoardMode,
          season: stateRef.current.farm.season,
          config: configRef.current,
        },
        soundRef.current!,
        {
          getPreview: chain =>
            stateRef.current.activeScreen === 'mine'
              ? previewMineChain(stateRef.current, chain, configRef.current)
              : previewFarmChain(stateRef.current, chain, configRef.current),
          onCommitChain: handleCommitChain,
          onToolTarget: handleToolTarget,
        },
      );
    }

    gridCtrlRef.current.updateProps({
      grid: activeGrid,
      mode: activeBoardMode,
      season: gameState.farm.season,
      config,
      armedTool,
    });
  }, [isBoardScreen, activeGrid, activeBoardMode, gameState.farm.season, config, armedTool, handleCommitChain, handleToolTarget]);

  // Ensure GridCanvas cleans up on unmount
  useEffect(() => {
    return () => {
      gridCtrlRef.current?.destroy();
      gridCtrlRef.current = null;
    };
  }, []);

  // Mount / sync VillageCanvasController when on Village screen
  const isVillageScreen = gameState.activeScreen === 'village';
  useEffect(() => {
    if (!isVillageScreen || !villageCanvasElRef.current) {
      villageCtrlRef.current?.destroy();
      villageCtrlRef.current = null;
      return;
    }

    if (!villageCtrlRef.current) {
      villageCtrlRef.current = new VillageCanvasController(
        villageCanvasElRef.current,
        stateRef.current,
        configRef.current,
        {
          onSelectBuilding: buildingId => {
            soundRef.current?.unlock();
            soundRef.current?.playUiClick();
            setModal({ kind: 'building', buildingId });
          },
          onEnterFarm: () => navigateScreen('farm'),
          onEnterMine: () => handleEnterMine(),
        },
      );
    }
    villageCtrlRef.current.updateProps(gameState, config);
  }, [isVillageScreen, gameState, config, navigateScreen, handleEnterMine]);

  useEffect(() => {
    return () => {
      villageCtrlRef.current?.destroy();
      villageCtrlRef.current = null;
    };
  }, []);

  // Village action handlers
  const handleUpgradeBuilding = (buildingId: BuildingId) => {
    soundRef.current?.unlock();
    let victory = false;
    let err: string | null = null;
    let newLv = 0;

    commitState(d => {
      const res = upgradeBuilding(d, buildingId, configRef.current);
      if (!res.ok) {
        err = res.reason ?? 'Cannot upgrade.';
        return;
      }
      newLv = res.newLevel ?? 0;
      victory = Boolean(res.victoryTriggered);
    });

    if (err) {
      soundRef.current?.playError();
      pushToast('warning', 'Construction', err);
      return;
    }

    soundRef.current?.playBuild();
    pushToast('info', `${BUILDING_CATALOG[buildingId].name} Lv ${newLv}!`, BUILDING_CATALOG[buildingId].bonusForLevel(newLv));
    if (victory) {
      soundRef.current?.playFanfare();
      setModal(null);
      setShowVictory(true);
    }
  };

  const handleHireWorker = (workerId: WorkerId) => {
    soundRef.current?.unlock();
    let err: string | null = null;
    commitState(d => {
      const res = hireWorker(d, workerId, configRef.current);
      if (!res.ok) err = res.reason ?? 'Cannot hire.';
    });
    if (err) {
      soundRef.current?.playError();
      pushToast('warning', 'Tavern', err);
    } else {
      soundRef.current?.playCoin();
      pushToast('info', `${WORKER_CATALOG[workerId].name} Hired!`, WORKER_CATALOG[workerId].description);
    }
  };

  const handleToggleWorker = (workerId: WorkerId) => {
    soundRef.current?.unlock();
    let err: string | null = null;
    commitState(d => {
      const res = toggleEquippedWorker(d, workerId);
      if (!res.ok) err = res.reason ?? 'Cannot toggle worker.';
    });
    if (err) {
      soundRef.current?.playError();
      pushToast('warning', 'Worker Slots', err);
    } else {
      soundRef.current?.playUiClick();
    }
  };

  const handleCraftTool = (toolId: ToolId) => {
    soundRef.current?.unlock();
    let err: string | null = null;
    commitState(d => {
      const res = craftTool(d, toolId, configRef.current);
      if (!res.ok) err = res.reason ?? 'Cannot craft tool.';
    });
    if (err) {
      soundRef.current?.playError();
      pushToast('warning', 'Smithy', err);
    } else {
      soundRef.current?.playBuild();
      pushToast('info', `Crafted ${TOOL_CATALOG[toolId].name}!`, 'Ready in your Toolbelt.');
    }
  };

  const handleBuyTool = (toolId: ToolId) => {
    soundRef.current?.unlock();
    let err: string | null = null;
    commitState(d => {
      const res = buyToolWithGold(d, toolId, configRef.current);
      if (!res.ok) err = res.reason ?? 'Cannot buy tool.';
    });
    if (err) {
      soundRef.current?.playError();
      pushToast('warning', 'Smithy', err);
    } else {
      soundRef.current?.playCoin();
      pushToast('info', `Bought ${TOOL_CATALOG[toolId].name}!`, 'Added to inventory.');
    }
  };

  const handleToggleTool = (mode: BoardMode, toolId: ToolId) => {
    soundRef.current?.unlock();
    let err: string | null = null;
    commitState(d => {
      const res = toggleEquippedTool(d, mode, toolId);
      if (!res.ok) err = res.reason ?? 'Cannot equip tool.';
    });
    if (err) {
      soundRef.current?.playError();
      pushToast('warning', 'Toolbelt', err);
    } else {
      soundRef.current?.playUiClick();
    }
  };

  const handleTrade = (resource: Exclude<ResourceId, 'gold'>, action: 'buy' | 'sell', qty: number) => {
    soundRef.current?.unlock();
    let err: string | null = null;
    commitState(d => {
      const res = tradeAtMarket(d, resource, action, qty, configRef.current);
      if (!res.ok) err = res.reason ?? 'Trade failed.';
    });
    if (err) {
      soundRef.current?.playError();
      pushToast('warning', 'Market', err);
    } else {
      soundRef.current?.playCoin();
    }
  };

  const handleClaimQuest = (questId: string) => {
    soundRef.current?.unlock();
    commitState(d => {
      claimQuestReward(d, questId, configRef.current);
    });
    soundRef.current?.playFanfare();
  };

  const handleResolveTaxDay = () => {
    soundRef.current?.unlock();
    let paidFull = false;
    let debtAdded = 0;
    commitState(d => {
      const res = resolveAnnualTaxDay(d);
      paidFull = res.paidInFull;
      debtAdded = res.debtAdded;
    });
    if (paidFull) {
      soundRef.current?.playFanfare();
      pushToast('info', '✨ Royal Blessing!', '+15% Farm yields throughout Spring!');
    } else {
      soundRef.current?.playError();
      pushToast('warning', 'Tax Debt Recorded', `Owed: ${debtAdded} Gold. Clear it from the HUD to lift Market penalties.`);
    }
  };

  const handlePayDebt = () => {
    soundRef.current?.unlock();
    let paid = 0;
    let left = 0;
    commitState(d => {
      const res = payOffTaxDebt(d);
      paid = res.paid;
      left = res.remainingDebt;
    });
    if (paid > 0) {
      soundRef.current?.playCoin();
      pushToast(
        'info',
        left === 0 ? '⚖️ Tax Debt Cleared!' : `Paid ${paid}g toward Debt`,
        left === 0 ? 'Market sell prices restored to full value!' : `${left}g remaining.`,
      );
    } else {
      soundRef.current?.playError();
      pushToast('warning', 'Need Gold', 'Earn Gold on the Farm, Mine, or Market to pay off Tax Debt.');
    }
  };

  const handleResetVillage = () => {
    clearSavedGame();
    const fresh = createNewGameState(config);
    fresh.activeScreen = 'village';
    stateRef.current = fresh;
    setGameState(fresh);
    saveGameState(fresh);
    setArmedTool(null);
    setModal(null);
    pushToast('info', 'New Village Founded', 'A fresh realm awaits in Spring, Year 1!');
  };

  const mineEntryCost = getMineEntryFoodCost(config);
  const mineTurnsPreview = getMineStartingTurns(gameState, config);
  const seasonInfo = SEASON_META[gameState.farm.season];
  const farmTurnsLeft = Math.max(0, config.economy.turnsPerSeason - gameState.farm.turnInSeason);

  const upgradeableCount = useMemo(
    () => BUILDING_IDS.filter(id => canUpgradeBuilding(gameState, id, config).ok).length,
    [gameState, config],
  );

  // TITLE SCREEN
  if (gameState.activeScreen === 'title') {
    return (
      <div className="pv-shell">
        <div className="pv-title-screen">
          <div className="pv-title-card">
            <div className="pv-title-crest">🏰</div>
            <h1 className="pv-title-h1">Puzzle Village</h1>
            <p className="pv-title-sub">
              Link crops, timber, and precious ores on a 6×6 grid across four seasons to build your medieval realm from
              a humble meadow into a Royal Castle.
            </p>

            <div className="pv-title-features">
              <div className="pv-title-feat">🌾 <strong>4-Season Farm</strong><br />Link Grass→Cows & battle Winter Wolves</div>
              <div className="pv-title-feat">⛏️ <strong>Deep Mine Runs</strong><br />Unearth Gems, Chests & dodge Cave-Ins</div>
              <div className="pv-title-feat">🏘️ <strong>13 Buildings & 10 Workers</strong><br />Smithy, Market, Tavern & Royal Castle</div>
              <div className="pv-title-feat">⚙️ <strong>100% Offline & Tunable</strong><br />Live Balance Studio, zero ads or IAP</div>
            </div>

            <div className="pv-title-actions">
              <button
                type="button"
                className="pv-btn pv-btn-primary"
                onClick={() => navigateScreen('village')}
              >
                {hasExistingSave ? '▶ Continue Village' : '▶ Found Your Village'}
              </button>
              <button
                type="button"
                className="pv-btn pv-btn-gold"
                onClick={() => {
                  soundRef.current?.unlock();
                  setModal({ kind: 'settings' });
                }}
              >
                ⚙️ Settings & Balance Studio
              </button>
            </div>
          </div>
        </div>

        {modal?.kind === 'settings' && (
          <SettingsStudio
            config={config}
            state={gameState}
            pwa={pwaSnap}
            onChangeConfig={setConfig}
            onImportSave={next => {
              stateRef.current = next;
              setGameState(next);
              saveGameState(next);
              setHasExistingSave(true);
            }}
            onResetVillage={handleResetVillage}
            onTestSound={() => {
              soundRef.current?.unlock();
              soundRef.current?.playFanfare();
            }}
            onPwaInstall={() => void pwaRef.current?.install()}
            onPwaUpdate={() => void pwaRef.current?.update()}
            onClose={() => setModal(null)}
          />
        )}
        <ToastStack toasts={toasts} />
      </div>
    );
  }

  return (
    <div className="pv-shell">
      <TopHud
        state={gameState}
        config={config}
        onOpenQuests={() => {
          soundRef.current?.playUiClick();
          setModal({ kind: 'quests' });
        }}
        onOpenTrophies={() => {
          soundRef.current?.playUiClick();
          setModal({ kind: 'trophies' });
        }}
        onOpenSettings={() => {
          soundRef.current?.playUiClick();
          setModal({ kind: 'settings' });
        }}
        onPayDebt={handlePayDebt}
        onGoVillage={isBoardScreen ? () => navigateScreen('village') : undefined}
      />

      {/* VILLAGE HUB SCREEN */}
      {isVillageScreen && (
        <main className="pv-main">
          <section className="pv-stage-col">
            <div className="pv-village-map-wrap">
              <canvas
                ref={villageCanvasElRef}
                className="pv-village-canvas"
                aria-label="Interactive Puzzle Village map — tap any building plot to build or upgrade"
              />
            </div>

            {/* Mobile primary embark & quick-open controls */}
            <div className="pv-village-cta-row pv-mobile-only">
              <button type="button" className="pv-btn pv-btn-primary" onClick={() => navigateScreen('farm')}>
                {seasonInfo.emoji} Farm ({seasonInfo.label} {farmTurnsLeft}t)
              </button>
              <button type="button" className="pv-btn pv-btn-mine" onClick={handleEnterMine}>
                ⛏️ {gameState.mine?.active ? `Resume Mine (${gameState.mine.turnsRemaining}t)` : `Mine (${mineEntryCost} Food)`}
              </button>
            </div>
            <div className="pv-village-quick-nav pv-mobile-only">
              <button type="button" className="pv-btn pv-btn-sm" onClick={() => setModal({ kind: 'smithy', mode: 'farm' })}>
                ⚒️ Smithy
              </button>
              <button type="button" className="pv-btn pv-btn-sm" onClick={() => setModal({ kind: 'market' })}>
                ⚖️ Market
              </button>
              <button type="button" className="pv-btn pv-btn-sm" onClick={() => setModal({ kind: 'tavern', mode: 'farm' })}>
                🍺 Tavern
              </button>
              <button
                type="button"
                className="pv-btn pv-btn-sm pv-btn-gold"
                onClick={() => setModal({ kind: 'building', buildingId: 'castle' })}
              >
                🏰 Castle
              </button>
            </div>
          </section>

          {/* Widescreen Desktop Royal Ledger Sidebar */}
          <aside className="pv-side-col pv-desktop-only">
            <div className="pv-panel">
              <h2 className="pv-panel-title">
                <span>Embark</span>
                <span className={`pv-season-badge pv-season-${gameState.farm.season}`}>
                  {seasonInfo.emoji} Y{gameState.farm.year} {seasonInfo.label}
                </span>
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button type="button" className="pv-btn pv-btn-primary" onClick={() => navigateScreen('farm')}>
                  🌾 Go to Farm — {farmTurnsLeft} turns left in {seasonInfo.label}
                </button>
                <button type="button" className="pv-btn pv-btn-mine" onClick={handleEnterMine}>
                  ⛏️{' '}
                  {gameState.mine?.active
                    ? `Resume Mine (${gameState.mine.turnsRemaining} turns left)`
                    : `Enter Mine (${mineEntryCost} Food → ${mineTurnsPreview} turns)`}
                </button>
              </div>
              {gameState.farm.royalBlessingActive && gameState.farm.season === 'spring' && (
                <div className="pv-alert pv-alert-good" style={{ marginTop: 8 }}>
                  ✨ Royal Blessing active (+15% Spring Farm yields!)
                </div>
              )}
            </div>

            <div className="pv-panel">
              <h2 className="pv-panel-title">
                <span>Village Halls</span>
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <button type="button" className="pv-btn pv-btn-sm" onClick={() => setModal({ kind: 'smithy', mode: 'farm' })}>
                  ⚒️ Smithy
                </button>
                <button type="button" className="pv-btn pv-btn-sm" onClick={() => setModal({ kind: 'market' })}>
                  ⚖️ Market
                </button>
                <button type="button" className="pv-btn pv-btn-sm" onClick={() => setModal({ kind: 'tavern', mode: 'farm' })}>
                  🍺 Tavern
                </button>
              </div>
              <div className="pv-muted" style={{ marginTop: 8 }}>
                Active Farm Workers: {gameState.equippedFarmWorkers.length}/{getMaxWorkerSlots(gameState)} · Mine Workers:{' '}
                {gameState.equippedMineWorkers.length}/{getMaxWorkerSlots(gameState)}
              </div>
            </div>

            <div className="pv-panel" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <h2 className="pv-panel-title">
                <span>Buildings (13)</span>
                {upgradeableCount > 0 && <span className="pv-badge-dot">{upgradeableCount}</span>}
              </h2>
              <div className="pv-building-quick-list">
                {BUILDING_IDS.map(id => {
                  const def = BUILDING_CATALOG[id];
                  const lv = gameState.buildings[id];
                  const ready = canUpgradeBuilding(gameState, id, config).ok;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`pv-building-row${ready ? ' ready' : ''}`}
                      onClick={() => {
                        soundRef.current?.playUiClick();
                        setModal({ kind: 'building', buildingId: id });
                      }}
                    >
                      <span>
                        <strong>{def.name}</strong>
                      </span>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                        Lv {lv}/{def.maxLevel} {ready ? '⬆️' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* FARM OR MINE 6×6 PUZZLE SCREEN */}
      {isBoardScreen && (
        <main className="pv-main">
          <section className="pv-stage-col">
            <div className="pv-run-banner">
              {activeBoardMode === 'farm' ? (
                <>
                  <span className={`pv-season-badge pv-season-${gameState.farm.season}`}>
                    {seasonInfo.emoji} Year {gameState.farm.year} · {seasonInfo.label}
                  </span>
                  <strong style={{ fontSize: '0.88rem' }}>
                    Turn {gameState.farm.turnInSeason + 1}/{config.economy.turnsPerSeason}
                  </strong>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm"
                    onClick={() => setModal({ kind: 'tavern', mode: 'farm' })}
                  >
                    👥 {gameState.equippedFarmWorkers.length}/{getMaxWorkerSlots(gameState)}
                  </button>
                </>
              ) : (
                <>
                  <span className="pv-season-badge pv-season-mine">
                    ⛏️ Mine · Layer {gameState.mine?.depth ?? 1}
                  </span>
                  <strong style={{ fontSize: '0.92rem', color: (gameState.mine?.turnsRemaining ?? 0) <= 5 ? 'var(--red)' : 'inherit' }}>
                    ⏳ {gameState.mine?.turnsRemaining ?? 0}/{gameState.mine?.maxTurns ?? 30} Turns
                  </strong>
                  <button
                    type="button"
                    className="pv-btn pv-btn-sm"
                    onClick={() => setModal({ kind: 'tavern', mode: 'mine' })}
                  >
                    👥 {gameState.equippedMineWorkers.length}/{getMaxWorkerSlots(gameState)}
                  </button>
                </>
              )}
            </div>

            <div className="pv-grid-container">
              <canvas
                ref={gridCanvasElRef}
                className="pv-grid-canvas"
                tabIndex={0}
                aria-label={`${activeBoardMode === 'farm' ? 'Farm' : 'Mine'} 6 by 6 puzzle grid. Drag across 3 or more matching tiles in 8 directions.`}
              />
            </div>

            <Toolbelt
              state={gameState}
              mode={activeBoardMode}
              armedTool={armedTool}
              onSelectTool={handleSelectTool}
              onCancelArmed={() => setArmedTool(null)}
              onOpenSmithy={() => setModal({ kind: 'smithy', mode: activeBoardMode })}
            />
          </section>

          {/* Desktop Sidebar during Farm / Mine */}
          <aside className="pv-side-col pv-desktop-only">
            <div className="pv-panel">
              <h2 className="pv-panel-title">
                <span>{activeBoardMode === 'farm' ? `${seasonInfo.emoji} ${seasonInfo.label} Almanac` : '⛏️ Expedition Status'}</span>
              </h2>
              {activeBoardMode === 'farm' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.85rem' }}>
                  <div>{seasonInfo.bonus}</div>
                  <div className="pv-muted">
                    Seasons advance every {config.economy.turnsPerSeason} turns. Annual Tax Day triggers after Winter.
                  </div>
                  {gameState.farm.royalBlessingActive && gameState.farm.season === 'spring' && (
                    <div className="pv-alert pv-alert-good">✨ Royal Blessing: +15% Farm yields!</div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.85rem' }}>
                  <div>Chests Opened: <strong>{gameState.mine?.chestsOpened ?? 0}</strong></div>
                  <div>Boulders Broken: <strong>{gameState.mine?.bouldersBroken ?? 0}</strong></div>
                  <div>Gas Dispersed: <strong>{gameState.mine?.gasCleared ?? 0}</strong></div>
                  <div className="pv-muted">
                    Adjacent matches disperse Poison Gas and pry Chests open (3 hits). Link 3+ Chests for a Mega Chest!
                  </div>
                </div>
              )}
            </div>

            <div className="pv-panel">
              <h2 className="pv-panel-title">
                <span>Active Workers</span>
                <button
                  type="button"
                  className="pv-btn pv-btn-sm"
                  onClick={() => setModal({ kind: 'tavern', mode: activeBoardMode })}
                >
                  Change
                </button>
              </h2>
              {(activeBoardMode === 'farm' ? gameState.equippedFarmWorkers : gameState.equippedMineWorkers).length === 0 ? (
                <div className="pv-muted">No workers equipped yet. Build the Tavern to hire helpers!</div>
              ) : (
                <div className="pv-worker-chips">
                  {(activeBoardMode === 'farm' ? gameState.equippedFarmWorkers : gameState.equippedMineWorkers).map(wid => (
                    <span key={wid} className="pv-worker-chip" title={WORKER_CATALOG[wid].description}>
                      {WORKER_CATALOG[wid].name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="pv-panel">
              <h2 className="pv-panel-title">
                <span>Evolution Chains</span>
              </h2>
              {activeBoardMode === 'farm' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem' }}>
                  <div>🌾 <strong>Food:</strong> Grass → Wheat → Chicken → Pig → Cow</div>
                  <div>🌲 <strong>Wood:</strong> Bush → Tree → Ancient Tree</div>
                  <div className="pv-muted">
                    Link 3+ tiles in 8 directions. Chains of 6+ spawn 2 evolved tiles (1.5× yield); 9+ spawn 3 (2× yield)!
                    Adjacent matches thaw ice & hit Rats/Wolves/Bandits.
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem' }}>
                  <div>💎 <strong>Ore:</strong> Dirt → Stone → Coal → Iron → Silver → Gold → Gem</div>
                  <div>🧰 <strong>Chests:</strong> Open with Key, 3 adjacent hits, or link 3+ Chests!</div>
                  <div className="pv-muted">
                    Keep Poison Gas below {config.progression.gasDrainThreshold} tiles or toxic fumes drain extra turns.
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="pv-btn pv-btn-gold" style={{ flex: 1 }} onClick={() => navigateScreen('village')}>
                ← Return to Village
              </button>
            </div>
          </aside>
        </main>
      )}

      {/* MODALS */}
      {modal?.kind === 'building' && (
        <BuildingModal
          state={gameState}
          config={config}
          buildingId={modal.buildingId}
          onUpgrade={handleUpgradeBuilding}
          onOpenSpecial={which => {
            if (which === 'smithy') setModal({ kind: 'smithy', mode: 'farm' });
            if (which === 'market') setModal({ kind: 'market' });
            if (which === 'tavern') setModal({ kind: 'tavern', mode: 'farm' });
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.kind === 'smithy' && (
        <SmithyModal
          state={gameState}
          config={config}
          initialMode={modal.mode}
          onCraft={handleCraftTool}
          onBuy={handleBuyTool}
          onToggleEquip={handleToggleTool}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.kind === 'market' && (
        <MarketModal
          state={gameState}
          config={config}
          onTrade={handleTrade}
          onPayDebt={handlePayDebt}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.kind === 'tavern' && (
        <TavernModal
          state={gameState}
          config={config}
          initialMode={modal.mode}
          onHire={handleHireWorker}
          onToggleEquip={handleToggleWorker}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.kind === 'quests' && (
        <QuestsModal state={gameState} onClaim={handleClaimQuest} onClose={() => setModal(null)} />
      )}

      {modal?.kind === 'trophies' && <TrophiesStatsModal state={gameState} onClose={() => setModal(null)} />}

      {modal?.kind === 'settings' && (
        <SettingsStudio
          config={config}
          state={gameState}
          pwa={pwaSnap}
          onChangeConfig={setConfig}
          onImportSave={next => {
            stateRef.current = next;
            setGameState(next);
            saveGameState(next);
            setHasExistingSave(true);
            setModal(null);
          }}
          onResetVillage={handleResetVillage}
          onTestSound={() => {
            soundRef.current?.unlock();
            soundRef.current?.playFanfare();
          }}
          onPwaInstall={() => void pwaRef.current?.install()}
          onPwaUpdate={() => void pwaRef.current?.update()}
          onClose={() => setModal(null)}
        />
      )}

      {/* AUTOMATIC SYSTEM MODALS */}
      {gameState.farm.pendingTaxDay && <TaxDayModal state={gameState} onResolve={handleResolveTaxDay} />}

      {gameState.activeScreen === 'mine' && gameState.mine && !gameState.mine.active && (
        <RunSummaryModal
          state={gameState}
          config={config}
          onStartAnotherMine={handleEnterMine}
          onReturnVillage={() => {
            commitState(d => {
              d.mine = null;
              d.activeScreen = 'village';
            });
          }}
        />
      )}

      {showVictory && (
        <VictoryModal
          state={gameState}
          onContinueEndless={() => {
            commitState(d => {
              d.endlessMode = true;
            });
            setShowVictory(false);
          }}
        />
      )}

      <ToastStack toasts={toasts} />
    </div>
  );
}
