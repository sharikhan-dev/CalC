import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  HelpCircle,
  History,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Vibrate,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ModelId, VariableName } from './core/types';
import {
  type CalculatorState,
  loadModelState,
  reduceCalculatorAction,
  saveModelState,
} from './core/stateMachine';
import { MODEL_REGISTRY, type KeySpec } from './models/registry';
import { soundEngine } from './audio/soundEngine';
import { CalculatorShell } from './simulator/CalculatorShell';
import { ModelPickerModal, ModelSelector } from './simulator/ModelSelector';
import { powerOff, powerOn } from './simulator/PowerController';
import { mapKeyboardEvent, resolvePhysicalKeyAction } from './interaction/KeyDispatcher';
import {
  loadTimingSettings,
  saveTimingSettings,
  type SimulatorTimingSettings,
} from './display/CursorManager';
import { MEMORY_VARIABLES } from './engine/memory';
import { formatExactText } from './engine/math-evaluator';
import { exprToPlainString } from './engine/expression-parser';
import { OfflineIndicator, PWAInstallButton } from './ui/PWAInstallButton';

function getInitialModelFromHash(): ModelId {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (hash === '82es' || hash === '991es' || hash === '991cw') return hash;
  return '991cw';
}

interface ViewportMetrics {
  width: number;
  height: number;
}

function readViewport(): ViewportMetrics {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  const vv = window.visualViewport;
  return {
    width: Math.round(vv ? vv.width : window.innerWidth),
    height: Math.round(vv ? vv.height : window.innerHeight),
  };
}

export default function App() {
  const [activeModel, setActiveModel] = useState<ModelId>(getInitialModelFromHash);
  const [states, setStates] = useState<Record<ModelId, CalculatorState>>(() => ({
    '82es': loadModelState('82es'),
    '991es': loadModelState('991es'),
    '991cw': loadModelState('991cw'),
  }));

  const [viewport, setViewport] = useState<ViewportMetrics>(readViewport);
  const [deskDark, setDeskDark] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [zoomBarOpen, setZoomBarOpen] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [helpMode, setHelpMode] = useState(false);
  const [hoveredKey, setHoveredKey] = useState<KeySpec | null>(null);
  const [pressedKeyId, setPressedKeyId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [timing, setTiming] = useState<SimulatorTimingSettings>(loadTimingSettings);

  const initialAudio = soundEngine.getPrefs();
  const [soundOn, setSoundOn] = useState(initialAudio.soundEnabled);
  const [volume, setVolume] = useState(initialAudio.volume);
  const [hapticsOn, setHapticsOn] = useState(initialAudio.hapticsEnabled);

  const pressTimerRef = useRef<number | null>(null);
  const currentState = states[activeModel];
  const activeBundle = MODEL_REGISTRY[activeModel];

  useEffect(() => {
    const update = () => setViewport(readViewport());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (deskDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [deskDark]);

  useEffect(() => {
    const onHashChange = () => setActiveModel(getInitialModelFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const switchModel = (id: ModelId) => {
    setActiveModel(id);
    window.history.replaceState(null, '', `#/${id}`);
  };

  useEffect(() => {
    saveModelState(states[activeModel]);
  }, [states, activeModel]);

  const updateTiming = (patch: Partial<SimulatorTimingSettings>) => {
    setTiming((prev) => {
      const next = { ...prev, ...patch };
      saveTimingSettings(next);
      return next;
    });
  };

  const dispatchAction = useCallback(
    (action: string) => {
      const apply = () => {
        setStates((prev) => {
          const st = prev[activeModel];
          if (action === 'POWER_ON') return { ...prev, [activeModel]: powerOn(st) };
          if (action === 'POWER_OFF') return { ...prev, [activeModel]: powerOff(st) };
          return { ...prev, [activeModel]: reduceCalculatorAction(st, action) };
        });
      };

      if ((action === 'EVAL' || action === 'EVAL_APPROX') && timing.calcDelayMs > 0) {
        window.setTimeout(apply, timing.calcDelayMs);
      } else {
        apply();
      }
    },
    [activeModel, timing.calcDelayMs]
  );

  const patchState = useCallback(
    (patch: Partial<CalculatorState>) => {
      setStates((prev) => ({
        ...prev,
        [activeModel]: { ...prev[activeModel], ...patch },
      }));
    },
    [activeModel]
  );

  const handleKeyPress = useCallback(
    (key: KeySpec) => {
      const st = states[activeModel];
      const action = resolvePhysicalKeyAction(key, st.shift, st.alpha);
      dispatchAction(action);
    },
    [activeModel, states, dispatchAction]
  );

  const handleNavPress = useCallback(
    (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'OK') => {
      dispatchAction(`NAV:${dir}`);
    },
    [dispatchAction]
  );

  const flashKey = useCallback(
    (keyId: string) => {
      setPressedKeyId(keyId);
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = window.setTimeout(() => setPressedKeyId(null), timing.pressStateMs);
    },
    [timing.pressStateMs]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const mapped = mapKeyboardEvent(e);
      if (!mapped) return;
      if (['/', 'Enter', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
      }
      soundEngine.play(mapped.sound);
      if (mapped.keyId) flashKey(mapped.keyId);
      dispatchAction(mapped.action);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatchAction, flashKey]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundEngine.updatePrefs({ soundEnabled: next });
    if (next) soundEngine.play('modifier');
  };

  const handleVolume = (v: number) => {
    setVolume(v);
    soundEngine.updatePrefs({ volume: v, soundEnabled: v > 0 });
    setSoundOn(v > 0);
  };

  const toggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsOn(next);
    soundEngine.updatePrefs({ hapticsEnabled: next });
  };

  // Fixed-design-size scale-to-fit engine with universal user zoom (60%–150%)
  const designW = activeBundle.hardware.designWidth;
  const designH = activeBundle.hardware.designHeight;
  const isCompactLandscape = viewport.width > viewport.height && viewport.height < 560;
  const isPhonePortrait = viewport.width <= 540 && !isCompactLandscape;
  const isMobileHeader = viewport.width < 640 && !isCompactLandscape;
  const isDesktop = viewport.width >= 1024 && !isCompactLandscape;

  const toolbarThickness = isCompactLandscape ? 54 : 44;
  const availW = isCompactLandscape ? viewport.width - toolbarThickness : viewport.width;
  const availH = isCompactLandscape ? viewport.height : viewport.height - toolbarThickness;

  const padX = isPhonePortrait || isCompactLandscape ? 16 : 24;
  const padY = isPhonePortrait || isCompactLandscape ? 12 : 20;
  const usableW = Math.max(120, availW - padX);
  const usableH = Math.max(180, availH - padY);

  let baseScale: number;
  if (isPhonePortrait || isCompactLandscape) {
    baseScale = Math.min(usableW / designW, usableH / designH);
  } else if (isDesktop) {
    const pcTargetH = Math.min(viewport.height * 0.92, 820, usableH);
    baseScale = Math.min(usableW / designW, pcTargetH / designH);
  } else {
    baseScale = Math.min(Math.min(usableW, 456) / designW, Math.min(usableH, 940) / designH);
  }

  const targetScale = baseScale * (zoom / 100);
  const scaledW = Math.floor(designW * targetScale);
  const scaledH = Math.floor(designH * targetScale);
  const needsScroll = scaledW > availW - 4 || scaledH > availH - 4;

  return (
    <div
      className={`min-h-[100dvh] w-full flex ${
        needsScroll ? '' : 'h-[100dvh] overflow-hidden'
      } ${
        isCompactLandscape ? 'flex-row' : 'flex-col'
      } bg-[#e9edf2] dark:bg-[#111317] text-slate-900 dark:text-slate-100 transition-colors duration-200`}
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      {/* EXTERNAL COMPACT TOOLBAR (Sticky 44px Top Bar or 54px Side Rail in Phone Landscape) */}
      <header
        className={`shrink-0 sticky top-0 left-0 z-30 border-slate-300/80 dark:border-white/10 bg-white/92 dark:bg-[#171a20]/95 backdrop-blur-md flex items-center justify-between ${
          isCompactLandscape
            ? 'w-[54px] h-[100dvh] flex-col py-2 px-1 border-r gap-2'
            : 'h-[44px] w-full flex-row px-2.5 sm:px-4 border-b gap-2'
        }`}
      >
        <ModelSelector
          activeModel={activeModel}
          vertical={isCompactLandscape}
          mobileDropdown={isMobileHeader}
          onSelect={switchModel}
          onOpenMobileMenu={() => setModelPickerOpen(true)}
        />

        <div
          className={`flex items-center shrink-0 ${
            isCompactLandscape ? 'flex-col gap-1' : 'flex-row gap-1 sm:gap-1.5'
          }`}
        >
          {/* Zoom Controls: inline (- 100% +) on tablet/desktop, compact toggle on mobile */}
          {!isMobileHeader && !isCompactLandscape ? (
            <div className="flex items-center gap-0.5 mr-1 pr-1.5 border-r border-slate-300 dark:border-white/10">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(60, z - 10))}
                aria-label="Zoom out"
                title="Zoom out (60–150%)"
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                aria-label={`Current zoom ${zoom}%. Tap to reset to 100%`}
                title="Reset zoom to 100%"
                className="font-mono tabular-nums text-[11px] w-10 h-7 rounded-md flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/10 cursor-pointer"
              >
                {zoom}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(150, z + 10))}
                aria-label="Zoom in"
                title="Zoom in (60–150%)"
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setZoomBarOpen((o) => !o)}
              aria-label="Toggle zoom controls"
              title="Zoom calculator (60–150%)"
              className={`h-8 rounded-md flex items-center justify-center gap-1 px-1.5 text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                zoomBarOpen || zoom !== 100
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10'
              }`}
            >
              <ZoomIn className="w-3.5 h-3.5 shrink-0" />
              {!isCompactLandscape && <span>{zoom}%</span>}
            </button>
          )}

          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'Mute key clicks' : 'Unmute key clicks'}
            title="Toggle click sound"
            className="w-8 h-8 rounded-md flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-45" />}
          </button>

          {!isCompactLandscape && (
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={soundOn ? volume : 0}
              onChange={(e) => handleVolume(parseFloat(e.target.value))}
              aria-label="Key click volume"
              title="Click volume"
              className="hidden sm:block w-14 accent-amber-500 h-1 cursor-pointer"
            />
          )}

          <button
            type="button"
            onClick={toggleHaptics}
            aria-label={hapticsOn ? 'Disable haptics' : 'Enable haptics'}
            title={hapticsOn ? 'Haptics ON' : 'Haptics OFF'}
            className={`hidden sm:flex w-8 h-8 rounded-md items-center justify-center transition-colors ${
              hapticsOn
                ? 'text-amber-500 hover:bg-slate-200/80 dark:hover:bg-white/10'
                : 'text-slate-500 opacity-50 hover:bg-slate-200/80 dark:hover:bg-white/10'
            }`}
          >
            <Vibrate className="w-4 h-4" />
          </button>

          {!isCompactLandscape && (
            <button
              type="button"
              onClick={() => setHelpMode((h) => !h)}
              aria-label="Toggle key help overlay"
              title="Key legend helper"
              className={`hidden md:flex w-8 h-8 rounded-md items-center justify-center transition-colors ${
                helpMode
                  ? 'bg-amber-500/20 text-amber-500'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setDrawerOpen((d) => !d)}
            aria-label="Open simulator history, memory, and timing settings"
            title="History, Memory & Timing Settings"
            className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${
              drawerOpen
                ? 'bg-slate-200 dark:bg-white/15 text-slate-900 dark:text-white'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10'
            }`}
          >
            <History className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDeskDark((d) => !d)}
            aria-label="Switch light or dark desk background"
            title="Switch desk theme"
            className="w-8 h-8 rounded-md flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10"
          >
            {deskDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {!isCompactLandscape && <PWAInstallButton />}
        </div>
      </header>

      {/* DEVICE STAGE — Physical Calculator sits directly on desk; full-screen scrolls naturally if zoomed/overflowing */}
      <main
        className={`flex-1 relative flex min-w-0 ${
          needsScroll ? 'p-4' : 'min-h-0 items-center justify-center overflow-hidden'
        }`}
      >
        {/* Floating Mobile Zoom Control Bar */}
        {zoomBarOpen && (isMobileHeader || isCompactLandscape) && (
          <div className="fixed top-[52px] left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white/95 dark:bg-[#191c22]/95 backdrop-blur-md px-3 py-2 shadow-xl max-w-[94vw]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(60, z - 10))}
              aria-label="Zoom out"
              className="w-7 h-7 rounded-md flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={60}
              max={150}
              step={5}
              value={zoom}
              onChange={(e) => setZoom(parseInt(e.target.value, 10))}
              aria-label="Calculator zoom level"
              className="w-28 accent-amber-500 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(150, z + 10))}
              aria-label="Zoom in"
              className="w-7 h-7 rounded-md flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              className="px-2 py-1 rounded-md text-[11px] font-mono font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 cursor-pointer"
            >
              {zoom}%
            </button>
            <button
              type="button"
              onClick={() => setZoomBarOpen(false)}
              aria-label="Close zoom controls"
              className="w-6 h-6 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div
          style={{
            width: `${scaledW}px`,
            height: `${scaledH}px`,
            position: 'relative',
            flexShrink: 0,
            margin: needsScroll ? 'auto' : undefined,
          }}
        >
          <div
            style={{
              width: `${designW}px`,
              height: `${designH}px`,
              transform: `scale(${targetScale})`,
              transformOrigin: 'top left',
            }}
          >
            <CalculatorShell
              state={currentState}
              pressedKeyId={pressedKeyId}
              helpMode={helpMode}
              cursorBlinkMs={timing.cursorBlinkMs}
              onPatchState={patchState}
              onAction={dispatchAction}
              onKeyPress={handleKeyPress}
              onNavPress={handleNavPress}
              onHoverKey={setHoveredKey}
              onBrandClick={() => {
                soundEngine.play('modifier');
                setModelPickerOpen(true);
              }}
            />
          </div>
        </div>

        {helpMode && (
          <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 rounded-lg border border-slate-300 dark:border-white/15 bg-white/95 dark:bg-[#191c22]/95 backdrop-blur px-3.5 py-2 text-xs shadow-xl max-w-[92vw]">
            {hoveredKey ? (
              <div className="flex items-center gap-3 whitespace-nowrap">
                <span className="font-semibold text-slate-900 dark:text-white">{hoveredKey.label}</span>
                {hoveredKey.shiftLabel && (
                  <span className="text-amber-500 font-mono">SHIFT: {hoveredKey.shiftLabel}</span>
                )}
                {hoveredKey.alphaLabel && (
                  <span className="text-rose-500 font-mono">ALPHA: {hoveredKey.alphaLabel}</span>
                )}
                {hoveredKey.kbdHint && (
                  <span className="text-slate-500 font-mono">Key: {hoveredKey.kbdHint}</span>
                )}
              </div>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">
                Hover any calculator key to inspect its SHIFT &amp; ALPHA functions.
              </span>
            )}
          </div>
        )}
      </main>

      {/* Slide-Over Drawer: History, Memory Registers, Audio/Haptics, & Configurable Timing Settings */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onClick={() => setDrawerOpen(false)}>
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-[310px] max-w-[88vw] h-full bg-white dark:bg-[#171a20] border-l border-slate-200 dark:border-white/10 p-4 flex flex-col gap-4 overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {activeBundle.hardware.brandName} {activeBundle.hardware.modelCode}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {currentState.mode} · {currentState.setup.angleUnit} · {currentState.setup.ioFormat}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close drawer"
                className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Audio & Haptics */}
            <div className="flex items-center justify-between gap-3 text-xs border-b border-slate-200 dark:border-white/10 pb-3">
              <label className="flex items-center gap-2 flex-1">
                <Volume2 className="w-3.5 h-3.5 text-slate-500" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={soundOn ? volume : 0}
                  onChange={(e) => handleVolume(parseFloat(e.target.value))}
                  className="flex-1 accent-amber-500"
                />
              </label>
              <button
                type="button"
                onClick={toggleHaptics}
                className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                  hapticsOn
                    ? 'border-amber-500/50 text-amber-500 bg-amber-500/10'
                    : 'border-slate-300 dark:border-white/10 text-slate-500'
                }`}
              >
                Haptics {hapticsOn ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Zoom Level */}
            <div className="border-b border-slate-200 dark:border-white/10 pb-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>Display Zoom ({zoom}%)</span>
                </span>
                {zoom !== 100 && (
                  <button
                    type="button"
                    onClick={() => setZoom(100)}
                    className="text-[11px] text-amber-500 hover:underline cursor-pointer"
                  >
                    Reset 100%
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(60, z - 10))}
                  aria-label="Zoom out"
                  className="w-7 h-7 rounded-md flex items-center justify-center border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  min={60}
                  max={150}
                  step={5}
                  value={zoom}
                  onChange={(e) => setZoom(parseInt(e.target.value, 10))}
                  aria-label="Calculator zoom slider"
                  className="flex-1 accent-amber-500 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(150, z + 10))}
                  aria-label="Zoom in"
                  className="w-7 h-7 rounded-md flex items-center justify-center border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Configurable Simulator Timing Settings */}
            <div className="border-b border-slate-200 dark:border-white/10 pb-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Simulator Timing Settings</span>
              </div>
              <label className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>Cursor blink ({timing.cursorBlinkMs} ms)</span>
                <input
                  type="range"
                  min={250}
                  max={1000}
                  step={50}
                  value={timing.cursorBlinkMs}
                  onChange={(e) => updateTiming({ cursorBlinkMs: parseInt(e.target.value, 10) })}
                  className="w-24 accent-amber-500"
                />
              </label>
              <label className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>Key press flash ({timing.pressStateMs} ms)</span>
                <input
                  type="range"
                  min={50}
                  max={250}
                  step={10}
                  value={timing.pressStateMs}
                  onChange={(e) => updateTiming({ pressStateMs: parseInt(e.target.value, 10) })}
                  className="w-24 accent-amber-500"
                />
              </label>
              <label className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>Calc delay ({timing.calcDelayMs} ms)</span>
                <input
                  type="range"
                  min={0}
                  max={300}
                  step={25}
                  value={timing.calcDelayMs}
                  onChange={(e) => updateTiming({ calcDelayMs: parseInt(e.target.value, 10) })}
                  className="w-24 accent-amber-500"
                />
              </label>
            </div>

            {/* Modes / Apps */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {activeBundle.display.engine === 'CW' ? 'Apps' : 'Modes'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    dispatchAction('MENU:CLR');
                    setDrawerOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset (CLR)
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeBundle.modes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundEngine.play('modifier');
                      dispatchAction(`MODE:${m.id}`);
                      setDrawerOpen(false);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-medium ${
                      currentState.mode === m.id
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                        : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Memory Registers */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Memory Registers</span>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  Ans = {Number(currentState.ans.numeric.toPrecision(6))}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 font-mono text-xs tabular-nums">
                {MEMORY_VARIABLES.map((v: VariableName) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      soundEngine.play('fn');
                      dispatchAction(`VAR:${v}`);
                      setDrawerOpen(false);
                    }}
                    className="flex items-center justify-between px-2 py-1.5 rounded bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                  >
                    <span className="font-bold text-rose-500">{v}</span>
                    <span className="truncate ml-1">{Number(currentState.vars[v].toPrecision(4))}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Replay History */}
            <div className="flex-1 flex flex-col min-h-0">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Replay History ({currentState.history.length})
              </span>
              {currentState.history.length === 0 ? (
                <p className="text-xs text-slate-500">No saved calculations yet.</p>
              ) : (
                <div className="space-y-1.5 overflow-y-auto">
                  {[...currentState.history].reverse().map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        soundEngine.play('dpad');
                        patchState({
                          expr: JSON.parse(JSON.stringify(entry.expression)),
                          cursor: { path: [], offset: entry.expression.length },
                          result: entry.result,
                          forceDecimal: false,
                        });
                        setDrawerOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 font-mono"
                    >
                      <div className="text-[11px] text-slate-500 truncate">
                        {exprToPlainString(entry.expression)}
                      </div>
                      <div className="text-xs font-semibold text-right tabular-nums">
                        = {formatExactText(entry.result, currentState.setup)}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      <ModelPickerModal
        open={modelPickerOpen}
        activeModel={activeModel}
        onSelect={switchModel}
        onClose={() => setModelPickerOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
}
