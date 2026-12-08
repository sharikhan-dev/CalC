import React, { useState } from 'react';
import type { KeySpec, ModelBundle } from '../models/registry';
import { soundEngine } from '../audio/soundEngine';

interface KeypadProps {
  bundle: ModelBundle;
  shiftActive: boolean;
  alphaActive: boolean;
  pressedKeyId: string | null;
  helpMode: boolean;
  onKeyPress: (key: KeySpec) => void;
  onNavPress: (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'OK') => void;
  onHoverKey?: (key: KeySpec | null) => void;
}

export const Keypad: React.FC<KeypadProps> = ({
  bundle,
  shiftActive,
  alphaActive,
  pressedKeyId,
  helpMode,
  onKeyPress,
  onNavPress,
  onHoverKey,
}) => {
  const isCW = bundle.hardware.dpadStyle === 'cw-ok-ring';
  const rowGap = `${bundle.keypad.rowSpacingPx}px`;

  return (
    <div
      className="flex flex-col flex-1 select-none"
      style={{ gap: '10px' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Control Cluster: Left 2x2 + Center Metallic REPLAY/OK D-Pad + Right 2x2 */}
      <div
        className="grid items-center shrink-0"
        style={{
          height: '100px',
          gridTemplateColumns: '1fr 104px 1fr',
          gap: '8px',
        }}
      >
        <div className="grid grid-cols-2" style={{ columnGap: '6px', rowGap }}>
          {bundle.keypad.topLeftKeys.map((k) => (
            <KeyCap
              key={k.id}
              def={k}
              tier="ctrl"
              pillShape={
                k.variant === 'shift' ||
                k.variant === 'alpha' ||
                k.variant === 'ctrl' ||
                k.variant === 'on'
              }
              active={
                (k.id === 'K_SHIFT' && shiftActive) ||
                (k.id === 'K_ALPHA' && alphaActive)
              }
              externalPressed={pressedKeyId === k.id}
              helpMode={helpMode}
              onPress={onKeyPress}
              onHover={onHoverKey}
            />
          ))}
        </div>

        <DPad isCW={isCW} onNav={onNavPress} />

        <div className="grid grid-cols-2" style={{ columnGap: '6px', rowGap }}>
          {bundle.keypad.topRightKeys.map((k) => (
            <KeyCap
              key={k.id}
              def={k}
              tier="ctrl"
              pillShape={k.variant === 'ctrl' || k.variant === 'on'}
              externalPressed={pressedKeyId === k.id}
              helpMode={helpMode}
              onPress={onKeyPress}
              onHover={onHoverKey}
            />
          ))}
        </div>
      </div>

      {/* Scientific Function Deck (3 rows x 6 cols — consistent rowSpacingPx token) */}
      <div className="flex flex-col shrink-0" style={{ gap: rowGap }}>
        {bundle.keypad.fnRows.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-6" style={{ gap: '6px' }}>
            {row.map((k) => (
              <KeyCap
                key={k.id}
                def={k}
                tier="fn"
                externalPressed={pressedKeyId === k.id}
                helpMode={helpMode}
                onPress={onKeyPress}
                onHover={onHoverKey}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Main Number & Operator Deck (4 rows x 5 cols — consistent rowSpacingPx token) */}
      <div className="flex flex-col shrink-0 mt-[2px]" style={{ gap: rowGap }}>
        {bundle.keypad.numRows.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-5" style={{ gap: '8px' }}>
            {row.map((k) => (
              <KeyCap
                key={k.id}
                def={k}
                tier="num"
                externalPressed={pressedKeyId === k.id}
                helpMode={helpMode}
                onPress={onKeyPress}
                onHover={onHoverKey}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

interface KeyCapProps {
  def: KeySpec;
  tier: 'ctrl' | 'fn' | 'num';
  pillShape?: boolean;
  active?: boolean;
  externalPressed?: boolean;
  helpMode?: boolean;
  onPress: (key: KeySpec) => void;
  onHover?: (key: KeySpec | null) => void;
}

const KeyCap: React.FC<KeyCapProps> = ({
  def,
  tier,
  pillShape = false,
  active = false,
  externalPressed = false,
  helpMode = false,
  onPress,
  onHover,
}) => {
  const [localPressed, setLocalPressed] = useState(false);
  const isPressed = localPressed || externalPressed;

  const getLabelFontSize = (): string => {
    const len = def.label.length;
    if (tier === 'num') {
      if (len >= 4) return '3.15cqw';
      if (len === 3) return '3.55cqw';
      if (len === 2) return '3.9cqw';
      return '4.85cqw';
    }
    if (tier === 'ctrl') {
      if (len >= 8) return '2.15cqw';
      if (len >= 7) return '2.25cqw';
      if (len >= 5) return '2.45cqw';
      return '2.75cqw';
    }
    if (len >= 8) return '2.05cqw';
    if (len >= 5) return '2.45cqw';
    if (len >= 4) return '2.75cqw';
    return '3.05cqw';
  };

  const getKeyStyle = (): React.CSSProperties => {
    const edgeDepth = isPressed ? '1px' : tier === 'num' ? '4px' : '3px';
    const dropBlur = isPressed ? '1px 2px rgba(0,0,0,0.45)' : '0 4px 6px rgba(0,0,0,0.48)';

    switch (def.variant) {
      case 'num':
        return {
          background: 'linear-gradient(180deg, var(--calc-key-num-top) 0%, var(--calc-key-num-bot) 100%)',
          color: 'var(--calc-key-num-text)',
          boxShadow: `0 ${edgeDepth} 0 var(--calc-key-num-edge), 0 ${dropBlur}, inset 0 1px 0 rgba(255,255,255,0.9)`,
        };
      case 'op':
        return {
          background: 'linear-gradient(180deg, var(--calc-key-op-top) 0%, var(--calc-key-op-bot) 100%)',
          color: 'var(--calc-key-op-text)',
          boxShadow: `0 ${edgeDepth} 0 var(--calc-key-op-edge), 0 ${dropBlur}, inset 0 1px 0 rgba(255,255,255,0.2)`,
        };
      case 'accent':
        return {
          background: 'linear-gradient(180deg, var(--calc-key-accent-top) 0%, var(--calc-key-accent-bot) 100%)',
          color: 'var(--calc-key-accent-text)',
          boxShadow: `0 ${edgeDepth} 0 var(--calc-key-accent-edge), 0 ${dropBlur}, inset 0 1px 0 rgba(255,255,255,0.38)`,
        };
      case 'shift':
        return {
          background: active
            ? 'linear-gradient(180deg, #fae06b 0%, #e5b31e 100%)'
            : 'linear-gradient(180deg, var(--calc-key-ctrl-top) 0%, var(--calc-key-ctrl-bot) 100%)',
          color: active ? '#151515' : 'var(--calc-shift)',
          boxShadow: `0 ${edgeDepth} 0 var(--calc-key-ctrl-edge), 0 ${dropBlur}, inset 0 1px 0 rgba(255,255,255,0.22)`,
        };
      case 'alpha':
        return {
          background: active
            ? 'linear-gradient(180deg, #f25f57 0%, #c9322a 100%)'
            : 'linear-gradient(180deg, var(--calc-key-ctrl-top) 0%, var(--calc-key-ctrl-bot) 100%)',
          color: active ? '#ffffff' : 'var(--calc-alpha)',
          boxShadow: `0 ${edgeDepth} 0 var(--calc-key-ctrl-edge), 0 ${dropBlur}, inset 0 1px 0 rgba(255,255,255,0.22)`,
        };
      case 'ctrl':
      case 'on':
        return {
          background: 'linear-gradient(180deg, var(--calc-key-ctrl-top) 0%, var(--calc-key-ctrl-bot) 100%)',
          color: 'var(--calc-key-ctrl-text)',
          boxShadow: `0 ${edgeDepth} 0 var(--calc-key-ctrl-edge), 0 ${dropBlur}, inset 0 1px 0 rgba(255,255,255,0.2)`,
        };
      default:
        return {
          background: 'linear-gradient(180deg, var(--calc-key-fn-top) 0%, var(--calc-key-fn-bot) 100%)',
          color: 'var(--calc-key-fn-text)',
          boxShadow: `0 ${edgeDepth} 0 var(--calc-key-fn-edge), 0 ${dropBlur}, inset 0 1px 0 rgba(255,255,255,0.16)`,
        };
    }
  };

  const keyHeight = tier === 'num' ? '45px' : tier === 'fn' ? '32px' : '28px';
  const keyRadius = pillShape ? '999px' : tier === 'num' ? '7px' : '5px';

  return (
    <div
      className="flex flex-col items-stretch min-w-0"
      onMouseEnter={() => onHover?.(def)}
      onMouseLeave={() => onHover?.(null)}
    >
      <div
        className="flex items-end justify-between px-[1px] mb-[2px] leading-none font-bold tracking-tight whitespace-nowrap overflow-hidden"
        style={{ height: '13px', fontSize: '2.2cqw' }}
      >
        <span style={{ color: 'var(--calc-shift)' }} className="truncate">
          {def.shiftLabel ?? ''}
        </span>
        <span style={{ color: 'var(--calc-alpha)' }} className="truncate ml-0.5">
          {def.alphaLabel ?? ''}
        </span>
      </div>

      <button
        type="button"
        data-calc-key={def.id}
        aria-label={def.ariaLabel}
        data-pressed={isPressed ? 'true' : 'false'}
        style={{
          ...getKeyStyle(),
          height: keyHeight,
          borderRadius: keyRadius,
          fontSize: getLabelFontSize(),
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          setLocalPressed(true);
          soundEngine.play(def.sound);
          onPress(def);
        }}
        onPointerUp={() => setLocalPressed(false)}
        onPointerLeave={() => setLocalPressed(false)}
        onPointerCancel={() => setLocalPressed(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            soundEngine.play(def.sound);
            onPress(def);
          }
        }}
        className={`calc-key w-full flex items-center justify-center px-[3px] font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-amber-400 focus-visible:outline-offset-1 ${
          helpMode && (def.shiftLabel || def.alphaLabel) ? 'ring-1 ring-amber-400/50' : ''
        }`}
      >
        <span className="leading-none whitespace-nowrap overflow-hidden text-ellipsis max-w-full">
          {def.label}
        </span>
      </button>
    </div>
  );
};

const DPad: React.FC<{ isCW: boolean; onNav: (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'OK') => void }> = ({
  isCW,
  onNav,
}) => {
  const [pressedDir, setPressedDir] = useState<string | null>(null);

  const trigger = (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'OK') => (e: React.PointerEvent) => {
    e.preventDefault();
    setPressedDir(dir);
    soundEngine.play('dpad');
    onNav(dir);
  };
  const release = () => setPressedDir(null);

  return (
    <div className="flex items-center justify-center">
      <div
        className="relative flex items-center justify-center rounded-[50%]"
        style={{
          width: '96px',
          height: '86px',
          background: 'var(--calc-dpad-ring)',
          boxShadow:
            '0 5px 10px rgba(0,0,0,0.6), 0 2px 0 rgba(0,0,0,0.5), inset 0 1.5px 1px rgba(255,255,255,0.55), inset 0 -2px 5px rgba(0,0,0,0.35)',
        }}
      >
        {/* Inner engraved bezel ring */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-[50%]"
          style={{
            inset: '4px',
            border: '1px solid rgba(255,255,255,0.22)',
          }}
        />

        {/* Center REPLAY / OK disc — dead center */}
        <button
          type="button"
          data-calc-key="DPAD_OK"
          aria-label={isCW ? 'OK confirm' : 'Replay center'}
          onPointerDown={trigger('OK')}
          onPointerUp={release}
          onPointerLeave={release}
          onPointerCancel={release}
          className="relative z-10 rounded-full flex items-center justify-center font-bold tracking-[0.06em] cursor-pointer transition-transform duration-75"
          style={{
            width: isCW ? '34px' : '42px',
            height: isCW ? '30px' : '26px',
            fontSize: isCW ? '2.4cqw' : '1.75cqw',
            background: 'var(--calc-dpad-center)',
            color: 'var(--calc-dpad-ink)',
            border: '1px solid rgba(0,0,0,0.18)',
            boxShadow:
              pressedDir === 'OK'
                ? 'inset 0 2px 4px rgba(0,0,0,0.45)'
                : 'inset 0 1px 2px rgba(0,0,0,0.28), 0 1px 0 rgba(255,255,255,0.4)',
            transform: pressedDir === 'OK' ? 'translateY(1px) scale(0.96)' : undefined,
          }}
        >
          {isCW ? 'OK' : 'REPLAY'}
        </button>

        {/* UP arrow (North) */}
        <button
          type="button"
          data-calc-key="DPAD_UP"
          aria-label="Replay Up"
          onPointerDown={trigger('UP')}
          onPointerUp={release}
          onPointerLeave={release}
          onPointerCancel={release}
          style={{
            top: '0px',
            left: '50%',
            transform: pressedDir === 'UP' ? 'translateX(-50%) scale(0.88)' : 'translateX(-50%)',
            width: '44px',
            height: '28px',
            color: 'var(--calc-dpad-ink)',
            fontSize: '2.3cqw',
            opacity: pressedDir === 'UP' ? 0.65 : 0.9,
          }}
          className="dpad-btn flex items-start justify-center pt-[6px] leading-none"
        >
          ▲
        </button>

        {/* DOWN arrow (South) */}
        <button
          type="button"
          data-calc-key="DPAD_DOWN"
          aria-label="Replay Down"
          onPointerDown={trigger('DOWN')}
          onPointerUp={release}
          onPointerLeave={release}
          onPointerCancel={release}
          style={{
            bottom: '0px',
            left: '50%',
            transform: pressedDir === 'DOWN' ? 'translateX(-50%) scale(0.88)' : 'translateX(-50%)',
            width: '44px',
            height: '28px',
            color: 'var(--calc-dpad-ink)',
            fontSize: '2.3cqw',
            opacity: pressedDir === 'DOWN' ? 0.65 : 0.9,
          }}
          className="dpad-btn flex items-end justify-center pb-[6px] leading-none"
        >
          ▼
        </button>

        {/* LEFT arrow (West) */}
        <button
          type="button"
          data-calc-key="DPAD_LEFT"
          aria-label="Cursor Left"
          onPointerDown={trigger('LEFT')}
          onPointerUp={release}
          onPointerLeave={release}
          onPointerCancel={release}
          style={{
            left: '0px',
            top: '50%',
            transform: pressedDir === 'LEFT' ? 'translateY(-50%) scale(0.88)' : 'translateY(-50%)',
            width: '28px',
            height: '44px',
            color: 'var(--calc-dpad-ink)',
            fontSize: '2.3cqw',
            opacity: pressedDir === 'LEFT' ? 0.65 : 0.9,
          }}
          className="dpad-btn flex items-center justify-start pl-[7px] leading-none"
        >
          ◀
        </button>

        {/* RIGHT arrow (East) */}
        <button
          type="button"
          data-calc-key="DPAD_RIGHT"
          aria-label="Cursor Right"
          onPointerDown={trigger('RIGHT')}
          onPointerUp={release}
          onPointerLeave={release}
          onPointerCancel={release}
          style={{
            right: '0px',
            top: '50%',
            transform: pressedDir === 'RIGHT' ? 'translateY(-50%) scale(0.88)' : 'translateY(-50%)',
            width: '28px',
            height: '44px',
            color: 'var(--calc-dpad-ink)',
            fontSize: '2.3cqw',
            opacity: pressedDir === 'RIGHT' ? 0.65 : 0.9,
          }}
          className="dpad-btn flex items-center justify-end pr-[7px] leading-none"
        >
          ▶
        </button>
      </div>
    </div>
  );
};
