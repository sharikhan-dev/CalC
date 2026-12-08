import type { CalcMode, ModelId } from '../core/types';
import type { SoundKind } from '../audio/soundEngine';

import hw82 from './fx82es/hardware.json';
import kp82 from './fx82es/keypad.json';
import md82 from './fx82es/modes.json';
import dp82 from './fx82es/display.json';

import hw991 from './fx991es/hardware.json';
import kp991 from './fx991es/keypad.json';
import md991 from './fx991es/modes.json';
import dp991 from './fx991es/display.json';

import hwCW from './fx991cw/hardware.json';
import kpCW from './fx991cw/keypad.json';
import appsCW from './fx991cw/apps.json';
import dpCW from './fx991cw/display.json';

export interface KeySpec {
  id: string;
  label: string;
  shiftLabel?: string;
  alphaLabel?: string;
  action: string;
  shiftAction?: string;
  alphaAction?: string;
  variant: 'num' | 'op' | 'fn' | 'ctrl' | 'accent' | 'shift' | 'alpha' | 'on';
  sound: SoundKind;
  ariaLabel: string;
  kbdHint?: string;
  todoVerify?: boolean;
}

export interface HardwareSpec {
  id: 'fx82es' | 'fx991es' | 'fx991cw';
  routeSlug: ModelId;
  brandName: string;
  modelCode: string;
  subtitle: string;
  designWidth: number;
  designHeight: number;
  physicalMm: { width: number; height: number };
  functionsCount?: number;
  digitsDisplay?: string;
  hasSolar: boolean;
  dpadStyle: 'silver-replay' | 'cw-ok-ring';
  cornerRadius: string;
  themeClass: string;
  accentColor: string;
}

export interface DisplaySpec {
  engine: 'ES' | 'CW';
  style: 'dot-matrix' | 'hires';
  bezelHeightPx: number;
  resolution?: string | { width: number; height: number; gradations?: number };
  screenBg: string;
  screenInk: string;
  greyScale?: string[];
  indicators: string[];
}

export interface ModeEntry {
  id: CalcMode;
  index: number;
  label: string;
  short?: string;
  title?: string;
  icon?: string;
  todoVerify?: boolean;
}

export interface KeypadSpec {
  rowSpacingPx: number;
  topLeftKeys: KeySpec[];
  topRightKeys: KeySpec[];
  fnRows: KeySpec[][];
  numRows: KeySpec[][];
}

export interface ModelBundle {
  id: ModelId;
  hardware: HardwareSpec;
  display: DisplaySpec;
  keypad: KeypadSpec;
  modes: ModeEntry[];
  errors: Record<string, string>;
}

export const MODEL_REGISTRY: Record<ModelId, ModelBundle> = {
  '82es': {
    id: '82es',
    hardware: hw82 as HardwareSpec,
    display: dp82 as DisplaySpec,
    keypad: kp82 as KeypadSpec,
    modes: md82.modes as ModeEntry[],
    errors: md82.errors,
  },
  '991es': {
    id: '991es',
    hardware: hw991 as HardwareSpec,
    display: dp991 as DisplaySpec,
    keypad: kp991 as KeypadSpec,
    modes: md991.modes as ModeEntry[],
    errors: md991.errors,
  },
  '991cw': {
    id: '991cw',
    hardware: hwCW as HardwareSpec,
    display: dpCW as DisplaySpec,
    keypad: kpCW as KeypadSpec,
    modes: appsCW.apps as ModeEntry[],
    errors: appsCW.errors,
  },
};

export const MODEL_LIST: ModelBundle[] = [
  MODEL_REGISTRY['82es'],
  MODEL_REGISTRY['991es'],
  MODEL_REGISTRY['991cw'],
];
