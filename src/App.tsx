import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { CountdownOverlay } from './components/screens/CountdownOverlay';
import { LoadingScreen } from './components/screens/LoadingScreen';
import { MainMenu } from './components/screens/MainMenu';
import { PauseModal } from './components/screens/PauseModal';
import { ResultsScreen } from './components/screens/ResultsScreen';
import { AchievementToast } from './components/ui';
import type { AchievementDefinition } from './game/achievements';
import { warmupGameAssets } from './game/assets';

const AchievementsScreen = lazy(() =>
  import('./components/screens/AchievementsScreen').then((m) => ({
    default: m.AchievementsScreen,
  }))
);
const CollectionScreen = lazy(() =>
  import('./components/screens/CollectionScreen').then((m) => ({
    default: m.CollectionScreen,
  }))
);
const HowToPlayScreen = lazy(() =>
  import('./components/screens/HowToPlayScreen').then((m) => ({
    default: m.HowToPlayScreen,
  }))
);
const MissionsScreen = lazy(() =>
  import('./components/screens/MissionsScreen').then((m) => ({
    default: m.MissionsScreen,
  }))
);
const ModeSelectionScreen = lazy(() =>
  import('./components/screens/ModeSelectionScreen').then((m) => ({
    default: m.ModeSelectionScreen,
  }))
);
const SettingsScreen = lazy(() =>
  import('./components/screens/SettingsScreen').then((m) => ({
    default: m.SettingsScreen,
  }))
);
const ShopScreen = lazy(() =>
  import('./components/screens/ShopScreen').then((m) => ({
    default: m.ShopScreen,
  }))
);
const StatisticsScreen = lazy(() =>
  import('./components/screens/StatisticsScreen').then((m) => ({
    default: m.StatisticsScreen,
  }))
);
import type { CosmeticCategory, CosmeticItem } from './game/cosmeticCatalog';
import { canClaimDailyReward } from './game/dailyRewards';
import { FruitSliceEngine, type DevFixtureKind } from './game/engine';
import {
  attachNativeLifecycle,
  configureNativeChrome,
  exitNativeApp,
  hideNativeSplash,
  resolveNativeBackAction,
} from './game/nativePlatform';
import {
  canLaunchMode,
  closeSettings,
  completeTutorial,
  createInitialNavigationState,
  openSettings,
  openTutorial,
  resolveBackAction,
  type AppScreen,
  type GameModeId,
  type NavigationState,
} from './game/navigation';
import type { SettledRunResult } from './game/rewardCalculator';
import {
  claimDailyRewardAndSave,
  claimMissionAndSave,
  equipCosmeticAndSave,
  extractInventory,
  importSaveBundle,
  loadProgression,
  purchaseCosmeticAndSave,
  resetAllProgressionAndStats,
  resetStatisticsOnly,
  saveProgression,
  serializeSaveBundle,
  settleRunAndSave,
  type PlayerProgression,
} from './game/saveManager';
import {
  getModeBestScore,
  loadSettings,
  loadStats,
  loadTutorialCompleted,
  saveSettings,
  saveTutorialCompleted,
  type CompletedRunSummary,
  type GameSettings,
  type PersistentStats,
} from './game/storage';
import { MAX_LIVES, type GameOverReason, type HudSnapshot } from './game/types';

declare global {
  interface Window {
    __FSR_DEBUG__?: {
      fixture: (kind: DevFixtureKind) => void;
      screen: (name: AppScreen) => void;
      startMode: (modeId: GameModeId, skipCountdown?: boolean) => void;
      startCountdown: (modeId?: GameModeId) => void;
      setDevCoins?: (amount: number) => void;
      setDevShopTab?: (tab: CosmeticCategory) => void;
      setDevResultsSettlement?: (settlement: SettledRunResult | null) => void;
      diagnostics?: () => ReturnType<FruitSliceEngine['getDiagnostics']>;
    };
  }
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  modeId: 'classic',
  score: 0,
  bestScore: 0,
  lives: MAX_LIVES,
  maxLives: MAX_LIVES,
  unlimitedLives: false,
  timeRemainingSec: null,
  maxDurationSec: null,
  slicedCount: 0,
  bestCombo: 0,
  criticalSlices: 0,
  rottenHits: 0,
  bombPenalties: 0,
  powerUpsCollected: 0,
  fruitsSpawned: 0,
  fruitsMissed: 0,
  accuracyPercent: 0,
  scoreMultiplier: 1,
  shieldActive: false,
  activePowerUps: [],
  difficultyTier: 'easy',
  gameOverReason: null,
  muted: false,
  elapsedSeconds: 0,
  isNewBest: false,
  sessionId: 0,
  countdownLabel: null,
  countdownStepIndex: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FruitSliceEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [stats, setStats] = useState<PersistentStats>(() => loadStats());
  const [progression, setProgression] = useState<PlayerProgression>(() => loadProgression());
  const [tutorialDone, setTutorialDone] = useState<boolean>(() => loadTutorialCompleted());
  const [nav, setNav] = useState<NavigationState>(() => createInitialNavigationState('loading'));
  const [shopInitialTab, setShopInitialTab] = useState<CosmeticCategory>('blade');
  const [lastSettlement, setLastSettlement] = useState<SettledRunResult | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastQueue, setToastQueue] = useState<AchievementDefinition[]>([]);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    bestScore: getModeBestScore(loadStats(), 'classic'),
    muted: !loadSettings().soundEnabled,
  }));
  const [loadProgress, setLoadProgress] = useState({
    completed: 0,
    total: 16,
    label: 'Preparing assets',
  });

  const navRef = useRef(nav);
  const settingsRef = useRef(settings);
  const tutorialDoneRef = useRef(tutorialDone);
  const progressionRef = useRef(progression);
  const fallbackEpochRef = useRef(`${Date.now().toString(36)}-fb`);

  useEffect(() => {
    navRef.current = nav;
  }, [nav]);

  useEffect(() => {
    progressionRef.current = progression;
    engineRef.current?.applyCosmetics(
      progression.equippedBladeId,
      progression.equippedBackgroundId
    );
  }, [progression]);

  useEffect(() => {
    settingsRef.current = settings;
    document.documentElement.dataset.reducedMotion = settings.reducedMotion ? 'true' : 'false';
    engineRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    tutorialDoneRef.current = tutorialDone;
  }, [tutorialDone]);

  useEffect(() => {
    document.body.dataset.state = nav.screen;
    const isOpaqueOverlay =
      nav.screen === 'modes' ||
      nav.screen === 'settings' ||
      nav.screen === 'statistics' ||
      nav.screen === 'tutorial' ||
      nav.screen === 'shop' ||
      nav.screen === 'collection' ||
      nav.screen === 'missions' ||
      nav.screen === 'achievements';
    engineRef.current?.setOccluded(isOpaqueOverlay);
  }, [nav.screen]);

  const enqueueAchievements = useCallback((unlocked: AchievementDefinition[]) => {
    if (unlocked.length === 0) return;
    setToastQueue((prev) => {
      const existingIds = new Set(prev.map((a) => a.id));
      const additions = unlocked.filter((a) => !existingIds.has(a.id));
      return additions.length > 0 ? [...prev, ...additions] : prev;
    });
  }, []);

  const handleRunComplete = useCallback(
    (
      summary: CompletedRunSummary,
      _reason: GameOverReason,
      meta?: { sessionKey: string; previousBestScore: number }
    ) => {
      const sessionKey = meta?.sessionKey ?? `${fallbackEpochRef.current}:${summary.sessionId}`;
      const res = settleRunAndSave({
        summary,
        sessionKey,
        isCompletedRun: true,
        previousBestScore: meta?.previousBestScore,
      });
      if (res.ok && res.data && res.data.settled) {
        setSaveError(null);
        setStats(res.data.stats);
        setProgression(res.data.progression);
        setLastSettlement(res.data);
        if (res.data.levelUpdate.levelsGained > 0) {
          engineRef.current?.playLevelUpSound();
        } else if (res.data.totalCoinsGranted > 0) {
          engineRef.current?.playCoinSound();
        }
        enqueueAchievements(res.data.newlyUnlockedAchievements);
      } else if (res.ok && res.data) {
        setSaveError(null);
        setStats(res.data.stats);
        setProgression(res.data.progression);
      } else if (!res.ok) {
        setSaveError(res.error ?? 'Could not save run results on this browser.');
      }
    },
    [enqueueAchievements]
  );

  const handleEngineHud = useCallback((snapshot: HudSnapshot) => {
    setHud(snapshot);

    const current = navRef.current;
    if (snapshot.phase === 'countdown' && current.screen !== 'countdown') {
      setNav((prev) => ({ ...prev, screen: 'countdown', selectedMode: snapshot.modeId }));
    } else if (
      snapshot.phase === 'playing' &&
      (current.screen === 'countdown' || current.screen === 'paused')
    ) {
      setNav((prev) => ({ ...prev, screen: 'playing', selectedMode: snapshot.modeId }));
    } else if (
      snapshot.phase === 'paused' &&
      (current.screen === 'playing' || current.screen === 'countdown')
    ) {
      setNav((prev) => ({ ...prev, screen: 'paused', selectedMode: snapshot.modeId }));
    } else if (snapshot.phase === 'gameover' && current.screen !== 'results') {
      setNav((prev) => ({ ...prev, screen: 'results', selectedMode: snapshot.modeId }));
    }
  }, []);

  const startModeRun = useCallback((modeId: GameModeId, skipCountdown = false) => {
    const engine = engineRef.current;
    if (!engine) return;
    setLastSettlement(null);
    if (skipCountdown) {
      setNav((prev) => ({ ...prev, screen: 'playing', selectedMode: modeId }));
      engine.startGame(modeId);
    } else {
      setNav((prev) => ({ ...prev, screen: 'countdown', selectedMode: modeId }));
      engine.startWithCountdown(modeId);
    }
  }, []);

  const handleSelectMode = useCallback(
    (modeId: GameModeId) => {
      if (!canLaunchMode(modeId)) return;
      if (!tutorialDoneRef.current) {
        setNav((prev) => openTutorial(prev, modeId));
      } else {
        startModeRun(modeId, false);
      }
    },
    [startModeRun]
  );

  const handleFinishTutorial = useCallback(() => {
    saveTutorialCompleted(true);
    setTutorialDone(true);
    const { next, startMode } = completeTutorial(navRef.current);
    setNav(next);
    if (startMode) {
      engineRef.current?.startWithCountdown(startMode);
    }
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    saveSettings(next);
    setSettings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    const current = settingsRef.current;
    handleUpdateSettings({
      ...current,
      soundEnabled: !current.soundEnabled,
    });
  }, [handleUpdateSettings]);

  const handleBuyCosmetic = useCallback(
    (item: CosmeticItem) => {
      const res = purchaseCosmeticAndSave(item.id);
      setProgression(res.progression);
      if (res.ok) {
        engineRef.current?.playCoinSound();
        enqueueAchievements(res.newlyUnlockedAchievements);
      }
      return { ok: res.ok, error: res.error };
    },
    [enqueueAchievements]
  );

  const handleEquipCosmetic = useCallback((item: CosmeticItem) => {
    const res = equipCosmeticAndSave(item.id);
    setProgression(res.progression);
    return { ok: res.ok, error: res.error };
  }, []);

  const handleClaimMission = useCallback((missionId: Parameters<typeof claimMissionAndSave>[0]) => {
    const res = claimMissionAndSave(missionId);
    setProgression(res.progression);
    if (res.ok) {
      engineRef.current?.playCoinSound();
    }
    return { ok: res.ok, error: res.error };
  }, []);

  const handleClaimDailyReward = useCallback(() => {
    const res = claimDailyRewardAndSave();
    setProgression(res.progression);
    if (res.ok) {
      engineRef.current?.playCoinSound();
    }
    return {
      ok: res.ok,
      dayNumber: res.dayNumber,
      rewardCoins: res.rewardCoins,
      error: res.error,
    };
  }, []);

  const handleResetStats = useCallback(() => {
    const fresh = resetStatisticsOnly();
    setStats(fresh);
    engineRef.current?.refreshBestScore();
  }, []);

  const handleResetProgression = useCallback(() => {
    const res = resetAllProgressionAndStats();
    if (res.ok && res.data) {
      setStats(res.data.stats);
      setProgression(res.data.progression);
      setLastSettlement(null);
      setToastQueue([]);
      engineRef.current?.refreshBestScore();
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, []);

  const handleImportSave = useCallback((jsonText: string) => {
    const res = importSaveBundle(jsonText);
    if (res.ok && res.data) {
      setSettings(res.data.settings);
      setStats(res.data.stats);
      setTutorialDone(res.data.tutorialCompleted);
      setProgression(res.data.progression);
      setLastSettlement(null);
      engineRef.current?.refreshBestScore();
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, []);

  const openChangeMode = useCallback(() => {
    engineRef.current?.returnToTitle();
    setStats(loadStats());
    setProgression(loadProgression());
    setLastSettlement(null);
    setNav((prev) => ({
      ...prev,
      screen: 'modes',
      settingsReturnTo: 'menu',
      tutorialReturnTo: 'menu',
    }));
  }, []);

  const returnHome = useCallback(() => {
    engineRef.current?.returnToTitle();
    setStats(loadStats());
    setProgression(loadProgression());
    setLastSettlement(null);
    setNav((prev) => ({
      ...prev,
      screen: 'menu',
      settingsReturnTo: 'menu',
      tutorialReturnTo: 'menu',
    }));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new FruitSliceEngine(canvas, {
      onHudChange: handleEngineHud,
      onRunComplete: handleRunComplete,
    });
    engineRef.current = engine;
    engine.applySettings(settingsRef.current);
    engine.applyCosmetics(
      progressionRef.current.equippedBladeId,
      progressionRef.current.equippedBackgroundId
    );
    engine.start();

    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    void configureNativeChrome();

    warmupGameAssets((progress) => {
      if (!cancelled) {
        setLoadProgress(progress);
      }
    }).then(() => {
      if (cancelled) return;
      if (autostart) {
        setNav((prev) => ({ ...prev, screen: 'playing', selectedMode: 'classic' }));
        engine.startGame('classic');
      } else {
        setNav((prev) => ({ ...prev, screen: 'menu' }));
      }
      void hideNativeSplash();
    });

    // Strictly development-only helper (completely stripped from production builds).
    if (import.meta.env.DEV) {
      window.__FSR_DEBUG__ = {
        fixture: (kind) => {
          const isResults =
            kind === 'new-best' ||
            kind === 'results-classic' ||
            kind === 'results-arcade' ||
            kind === 'results-time-attack';
          setNav((prev) => ({ ...prev, screen: isResults ? 'results' : 'playing' }));
          engine.applyDevFixture(kind);
        },
        screen: (name) => {
          if (name === 'paused') {
            engine.startGame(navRef.current.selectedMode);
            engine.pauseGame();
            setNav((prev) => ({ ...prev, screen: 'paused' }));
          } else if (name === 'menu') {
            engine.returnToTitle();
            setNav((prev) => ({ ...prev, screen: 'menu' }));
          } else if (name === 'countdown') {
            engine.startWithCountdown(navRef.current.selectedMode);
            setNav((prev) => ({ ...prev, screen: 'countdown' }));
          } else {
            setNav((prev) => ({ ...prev, screen: name }));
          }
        },
        startMode: (modeId, skipCountdown = true) => {
          startModeRun(modeId, skipCountdown);
        },
        startCountdown: (modeId) => {
          startModeRun(modeId ?? navRef.current.selectedMode, false);
        },
        setDevCoins: (amount) => {
          const current = loadProgression();
          const saved = saveProgression({ ...current, coins: Math.max(0, Math.floor(amount)) });
          if (saved.ok && saved.data) setProgression(saved.data);
        },
        setDevShopTab: (tab) => {
          setShopInitialTab(tab);
        },
        setDevResultsSettlement: (settlement) => {
          setLastSettlement(settlement);
        },
        diagnostics: () => engine.getDiagnostics(),
      };
    }

    return () => {
      cancelled = true;
      if (import.meta.env.DEV) {
        delete window.__FSR_DEBUG__;
      }
      engine.destroy();
      engineRef.current = null;
    };
  }, [handleEngineHud, handleRunComplete, startModeRun]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key;
      const currentNav = navRef.current;

      if (key === 'm' || key === 'M') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (key === 'p' || key === 'P') {
        if (currentNav.screen === 'playing' || currentNav.screen === 'countdown') {
          e.preventDefault();
          engineRef.current?.pauseGame();
        } else if (currentNav.screen === 'paused') {
          e.preventDefault();
          engineRef.current?.resumeGame();
        }
        return;
      }

      if (key === 'Escape') {
        const resolution = resolveBackAction(currentNav);
        if (resolution.type === 'none') return;
        e.preventDefault();

        switch (resolution.type) {
          case 'navigate':
            setNav((prev) => ({ ...prev, screen: resolution.screen }));
            if (resolution.screen === 'menu') {
              engineRef.current?.returnToTitle();
            }
            break;
          case 'pause':
            engineRef.current?.pauseGame();
            break;
          case 'resume':
            engineRef.current?.resumeGame();
            break;
          case 'cancel-countdown-to-menu':
            engineRef.current?.cancelCountdown();
            setNav((prev) => ({ ...prev, screen: 'menu' }));
            break;
          case 'complete-tutorial':
            handleFinishTutorial();
            break;
          default:
            break;
        }
        return;
      }

      const hasConfirmDialog = Boolean(
        document.querySelector('[aria-labelledby="confirm-dialog-title"]')
      );
      if (hasConfirmDialog) return;

      if ((key === 'Enter' || key === ' ') && currentNav.screen === 'menu') {
        e.preventDefault();
        setNav((prev) => ({ ...prev, screen: 'modes' }));
      } else if ((key === 'Enter' || key === ' ') && currentNav.screen === 'results') {
        e.preventDefault();
        startModeRun(currentNav.selectedMode, false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFinishTutorial, handleToggleMute, startModeRun]);

  useEffect(() => {
    const handlePopState = () => {
      const resolution = resolveBackAction(navRef.current);
      if (resolution.type === 'pause') {
        window.history.pushState({ fsr: 'playing' }, '');
        engineRef.current?.pauseGame();
      } else if (resolution.type === 'navigate') {
        if (resolution.screen === 'menu') {
          engineRef.current?.returnToTitle();
          setStats(loadStats());
          setProgression(loadProgression());
        }
        setNav((prev) => ({ ...prev, screen: resolution.screen }));
      } else if (resolution.type === 'cancel-countdown-to-menu') {
        engineRef.current?.cancelCountdown();
        setNav((prev) => ({ ...prev, screen: 'menu' }));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const detach = attachNativeLifecycle({
      onBackground: () => {
        engineRef.current?.handleAppBackground();
      },
      onForeground: () => {
        engineRef.current?.handleAppForeground();
      },
      onBackButton: () => {
        const dialog = document.querySelector('[aria-labelledby="confirm-dialog-title"]');
        const action = resolveNativeBackAction(navRef.current, {
          hasConfirmDialog: Boolean(dialog),
        });

        switch (action.type) {
          case 'dismiss-confirm': {
            const cancelBtn = dialog?.querySelector(
              '[data-dialog-cancel="true"]'
            ) as HTMLButtonElement | null;
            cancelBtn?.click();
            break;
          }
          case 'navigate':
            setNav((prev) => ({ ...prev, screen: action.screen }));
            if (action.screen === 'menu') {
              engineRef.current?.returnToTitle();
              setStats(loadStats());
              setProgression(loadProgression());
            }
            break;
          case 'pause':
            engineRef.current?.pauseGame();
            break;
          case 'resume':
            engineRef.current?.resumeGame();
            break;
          case 'cancel-countdown-to-menu':
            engineRef.current?.cancelCountdown();
            setNav((prev) => ({ ...prev, screen: 'menu' }));
            break;
          case 'complete-tutorial':
            handleFinishTutorial();
            break;
          case 'exit-app':
            void exitNativeApp();
            break;
          case 'none':
          default:
            break;
        }
      },
    });
    return detach;
  }, [handleFinishTutorial]);

  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (!e.key || !e.key.startsWith('fruit-slice-rush:')) return;
      const nextSettings = loadSettings();
      setSettings(nextSettings);
      setStats(loadStats());
      setProgression(loadProgression());
      setTutorialDone(loadTutorialCompleted());
      engineRef.current?.refreshBestScore();
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  const showGameHud =
    nav.screen === 'countdown' ||
    nav.screen === 'playing' ||
    nav.screen === 'paused' ||
    nav.screen === 'results' ||
    (nav.screen === 'settings' && nav.settingsReturnTo === 'paused');

  const activeModeId = hud.modeId;
  const classicBest = getModeBestScore(stats, 'classic');
  const activeModeBest = Math.max(getModeBestScore(stats, activeModeId), hud.bestScore);
  const modeBestScores: Record<GameModeId, number> = {
    classic: stats.modes.classic.bestScore,
    arcade: stats.modes.arcade.bestScore,
    'time-attack': stats.modes['time-attack'].bestScore,
  };

  const dailyRewardReady = canClaimDailyReward(progression.dailyRewards);
  const claimableMissionCount = progression.dailyMissions.missions.filter(
    (m) => m.completed && !m.claimed
  ).length;
  const woodState = engineRef.current?.getWoodImageState() ?? { image: null, loaded: false };

  const lazyFallback = (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-[#20140e]"
      role="status"
      aria-live="polite"
    >
      <div className="w-7 h-7 rounded-full border-2 border-[#ffbd42]/30 border-t-[#ffbd42] animate-spin" />
    </div>
  );

  return (
    <main className="ambient-wood-bg fsr-safe-insets w-full h-[100dvh] flex items-center justify-center overflow-hidden">
      <div className="relative w-full h-full max-w-[520px] board-frame overflow-hidden bg-[#241710]">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          aria-label="Fruit Slice Rush game board"
          className="w-full h-full block cursor-crosshair"
        />

        {saveError && (
          <div
            role="alert"
            className="absolute top-3 left-3 right-3 z-50 flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#3b1514]/95 border border-[#e84d45]/50 text-xs font-bold text-[#ffd2cf] shadow-lg"
          >
            <span className="min-w-0 truncate">{saveError}</span>
            <button
              type="button"
              onClick={() => setSaveError(null)}
              className="px-2 py-0.5 rounded bg-[#e84d45]/30 text-[#fff6f2] hover:bg-[#e84d45]/50 cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <AchievementToast
          achievement={toastQueue[0] ?? null}
          onDone={() => setToastQueue((prev) => prev.slice(1))}
        />

        {nav.screen === 'loading' && (
          <LoadingScreen
            completed={loadProgress.completed}
            total={loadProgress.total}
            label={loadProgress.label}
          />
        )}

        {nav.screen === 'menu' && (
          <MainMenu
            bestScore={classicBest}
            coins={progression.coins}
            level={progression.level}
            xp={progression.xp}
            muted={!settings.soundEnabled}
            dailyRewardReady={dailyRewardReady}
            claimableMissionCount={claimableMissionCount}
            onPlay={() => setNav((prev) => ({ ...prev, screen: 'modes' }))}
            onOpenShop={() => {
              setProgression(loadProgression());
              setShopInitialTab('blade');
              setNav((prev) => ({ ...prev, screen: 'shop' }));
            }}
            onOpenCollection={() => {
              setProgression(loadProgression());
              setNav((prev) => ({ ...prev, screen: 'collection' }));
            }}
            onOpenMissions={() => {
              setProgression(loadProgression());
              setNav((prev) => ({ ...prev, screen: 'missions' }));
            }}
            onOpenAchievements={() => {
              setStats(loadStats());
              setProgression(loadProgression());
              setNav((prev) => ({ ...prev, screen: 'achievements' }));
            }}
            onOpenTutorial={() => setNav((prev) => openTutorial(prev, 'menu'))}
            onOpenStats={() => {
              setStats(loadStats());
              setNav((prev) => ({ ...prev, screen: 'statistics' }));
            }}
            onOpenSettings={() => setNav((prev) => openSettings(prev))}
            onToggleMute={handleToggleMute}
          />
        )}

        <Suspense fallback={lazyFallback}>
          {nav.screen === 'modes' && (
            <ModeSelectionScreen
              bestScores={modeBestScores}
              onSelectMode={handleSelectMode}
              onBack={() => setNav((prev) => ({ ...prev, screen: 'menu' }))}
            />
          )}

          {nav.screen === 'shop' && (
            <ShopScreen
              coins={progression.coins}
              ownedItemIds={progression.ownedItemIds}
              equippedBladeId={progression.equippedBladeId}
              equippedBackgroundId={progression.equippedBackgroundId}
              reducedMotion={settings.reducedMotion}
              woodImage={woodState.image}
              woodLoaded={woodState.loaded}
              initialTab={shopInitialTab}
              onBuy={handleBuyCosmetic}
              onEquip={handleEquipCosmetic}
              onBack={() => setNav((prev) => ({ ...prev, screen: 'menu' }))}
            />
          )}

          {nav.screen === 'collection' && (
            <CollectionScreen
              inventory={extractInventory(progression)}
              woodImage={woodState.image}
              woodLoaded={woodState.loaded}
              onEquip={handleEquipCosmetic}
              onOpenShop={() => {
                setShopInitialTab('blade');
                setNav((prev) => ({ ...prev, screen: 'shop' }));
              }}
              onBack={() => setNav((prev) => ({ ...prev, screen: 'menu' }))}
            />
          )}

          {nav.screen === 'missions' && (
            <MissionsScreen
              coins={progression.coins}
              dailyMissions={progression.dailyMissions}
              dailyRewards={progression.dailyRewards}
              onClaimMission={handleClaimMission}
              onClaimDailyReward={handleClaimDailyReward}
              onBack={() => setNav((prev) => ({ ...prev, screen: 'menu' }))}
            />
          )}

          {nav.screen === 'achievements' && (
            <AchievementsScreen
              coins={progression.coins}
              achievementState={progression.achievements}
              stats={stats}
              ownedItemCount={progression.ownedItemIds.length}
              playerLevel={progression.level}
              onBack={() => setNav((prev) => ({ ...prev, screen: 'menu' }))}
            />
          )}

          {nav.screen === 'tutorial' && (
            <HowToPlayScreen
              isFirstTime={nav.tutorialReturnTo !== 'menu'}
              targetMode={nav.tutorialReturnTo === 'menu' ? nav.selectedMode : nav.tutorialReturnTo}
              onStartPlaying={() => {
                saveTutorialCompleted(true);
                setTutorialDone(true);
                if (nav.tutorialReturnTo !== 'menu') {
                  startModeRun(nav.tutorialReturnTo, false);
                } else {
                  setNav((prev) => ({ ...prev, screen: 'modes' }));
                }
              }}
              onSkipOrBack={handleFinishTutorial}
            />
          )}

          {nav.screen === 'settings' && (
            <SettingsScreen
              settings={settings}
              openedFromPause={nav.settingsReturnTo === 'paused'}
              onChange={handleUpdateSettings}
              onExportSave={() => serializeSaveBundle()}
              onImportSave={handleImportSave}
              onResetStats={handleResetStats}
              onResetProgression={handleResetProgression}
              onBack={() => setNav((prev) => closeSettings(prev))}
            />
          )}

          {nav.screen === 'statistics' && (
            <StatisticsScreen
              stats={stats}
              initialMode={nav.selectedMode}
              onBack={() => setNav((prev) => ({ ...prev, screen: 'menu' }))}
            />
          )}
        </Suspense>

        {showGameHud && (
          <GameHud
            modeId={activeModeId}
            score={hud.score}
            bestScore={activeModeBest}
            lives={hud.lives}
            maxLives={hud.maxLives}
            unlimitedLives={hud.unlimitedLives}
            timeRemainingSec={hud.timeRemainingSec}
            scoreMultiplier={hud.scoreMultiplier}
            activePowerUps={hud.activePowerUps}
            muted={!settings.soundEnabled}
            onTogglePause={() => engineRef.current?.togglePause()}
            onToggleMute={handleToggleMute}
          />
        )}

        {nav.screen === 'countdown' && (
          <CountdownOverlay
            label={hud.countdownLabel}
            stepIndex={hud.countdownStepIndex}
          />
        )}

        {nav.screen === 'paused' && (
          <PauseModal
            modeId={activeModeId}
            score={hud.score}
            bestScore={activeModeBest}
            slicedCount={hud.slicedCount}
            timeRemainingSec={hud.timeRemainingSec}
            onResume={() => engineRef.current?.resumeGame()}
            onRestart={() => startModeRun(activeModeId, false)}
            onOpenSettings={() => setNav((prev) => openSettings(prev))}
            onHome={returnHome}
          />
        )}

        {nav.screen === 'results' && (
          <ResultsScreen
            modeId={activeModeId}
            score={hud.score}
            bestScore={activeModeBest}
            slicedCount={hud.slicedCount}
            bestCombo={hud.bestCombo}
            criticalSlices={hud.criticalSlices}
            powerUpsCollected={hud.powerUpsCollected}
            bombPenalties={hud.bombPenalties}
            fruitsMissed={hud.fruitsMissed}
            accuracyPercent={hud.accuracyPercent}
            elapsedSeconds={hud.elapsedSeconds}
            gameOverReason={hud.gameOverReason}
            isNewBest={hud.isNewBest}
            reducedMotion={settings.reducedMotion}
            settlement={lastSettlement}
            onPlayAgain={() => startModeRun(activeModeId, false)}
            onChangeMode={openChangeMode}
            onHome={returnHome}
          />
        )}
      </div>
    </main>
  );
}
