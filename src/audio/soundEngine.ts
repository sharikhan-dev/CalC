/**
 * Web Audio API Tactile Click Synthesizer & Haptic Engine (Section 2.5)
 * Zero external MP3 dependencies, pre-generated AudioBuffers for < 10ms latency,
 * pitch variation (±3%), distinct mechanical profiles per key group, and haptics.
 */

export type SoundKind = 'num' | 'op' | 'fn' | 'accent' | 'modifier' | 'dpad' | 'error' | 'power_on' | 'power_off';

const STORAGE_KEY = 'scicalc_audio_prefs_v1';

export interface AudioPrefs {
  soundEnabled: boolean;
  volume: number; // 0 to 1
  hapticsEnabled: boolean;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SoundKind, AudioBuffer>();
  private prefs: AudioPrefs = {
    soundEnabled: true,
    volume: 0.7,
    hapticsEnabled: true,
  };

  constructor() {
    this.loadPrefs();
  }

  private loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.prefs = {
          soundEnabled: parsed.soundEnabled ?? true,
          volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.7,
          hapticsEnabled: parsed.hapticsEnabled ?? true,
        };
      }
    } catch {
      // ignore storage errors
    }
  }

  public getPrefs(): AudioPrefs {
    return { ...this.prefs };
  }

  public updatePrefs(partial: Partial<AudioPrefs>) {
    this.prefs = { ...this.prefs, ...partial };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {
      // ignore
    }
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.precomputeBuffers();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private precomputeBuffers() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;

    const makeClickBuffer = (
      durationSec: number,
      resonanceHz: number,
      thumpHz: number,
      clickSharpness: number,
      gainScale: number
    ) => {
      const len = Math.floor(sr * durationSec);
      const buf = this.ctx!.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        // Plastic dome snap: fast initial transient + damped body resonance + subtle mechanical noise
        const envFast = Math.exp(-t * clickSharpness);
        const envBody = Math.exp(-t * (clickSharpness * 0.42));
        const noise = (Math.random() * 2 - 1) * envFast * 0.48;
        const snap = Math.sin(2 * Math.PI * resonanceHz * t) * envFast * 0.42;
        const thump = Math.sin(2 * Math.PI * thumpHz * t) * envBody * 0.35;
        data[i] = Math.max(-1, Math.min(1, (noise + snap + thump) * gainScale));
      }
      return buf;
    };

    // Distinct tactile plastic click profiles (S-01, S-04)
    this.buffers.set('num', makeClickBuffer(0.026, 2350, 520, 260, 0.85));
    this.buffers.set('op', makeClickBuffer(0.028, 2050, 440, 235, 0.88));
    this.buffers.set('fn', makeClickBuffer(0.022, 2750, 620, 310, 0.76));
    this.buffers.set('accent', makeClickBuffer(0.032, 1820, 380, 200, 0.96));
    this.buffers.set('modifier', makeClickBuffer(0.020, 3100, 740, 340, 0.60));
    this.buffers.set('dpad', makeClickBuffer(0.024, 2500, 580, 290, 0.72));

    // Error double-beep (short piezo chirp)
    const errLen = Math.floor(sr * 0.16);
    const errBuf = this.ctx.createBuffer(1, errLen, sr);
    const errData = errBuf.getChannelData(0);
    for (let i = 0; i < errLen; i++) {
      const t = i / sr;
      const pulse = t < 0.06 || (t > 0.085 && t < 0.145) ? 1 : 0;
      const env = pulse * Math.exp(-((t % 0.085) * 18));
      errData[i] = Math.sin(2 * Math.PI * 880 * t) * env * 0.25;
    }
    this.buffers.set('error', errBuf);

    // Power ON ascending soft chime
    const onLen = Math.floor(sr * 0.12);
    const onBuf = this.ctx.createBuffer(1, onLen, sr);
    const onData = onBuf.getChannelData(0);
    for (let i = 0; i < onLen; i++) {
      const t = i / sr;
      const freq = t < 0.06 ? 1200 : 1680;
      const env = Math.exp(-t * 24);
      onData[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.18;
    }
    this.buffers.set('power_on', onBuf);

    // Power OFF descending soft tone
    const offLen = Math.floor(sr * 0.14);
    const offBuf = this.ctx.createBuffer(1, offLen, sr);
    const offData = offBuf.getChannelData(0);
    for (let i = 0; i < offLen; i++) {
      const t = i / sr;
      const freq = 1400 - t * 4200;
      const env = Math.exp(-t * 22);
      offData[i] = Math.sin(2 * Math.PI * Math.max(200, freq) * t) * env * 0.18;
    }
    this.buffers.set('power_off', offBuf);
  }

  public play(kind: SoundKind) {
    // Trigger haptics on press-down (S-07)
    if (this.prefs.hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        if (kind === 'error') navigator.vibrate([18, 25, 18]);
        else if (kind === 'accent') navigator.vibrate(14);
        else navigator.vibrate(10);
      } catch {
        // ignore unsupported vibrate errors
      }
    }

    if (!this.prefs.soundEnabled || this.prefs.volume <= 0) return;
    this.unlock();
    if (!this.ctx) return;
    const buf = this.buffers.get(kind);
    if (!buf) return;

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      // Add ±3% organic pitch variation so repeated clicks feel mechanical, not robotic (S-03)
      if (kind !== 'error' && kind !== 'power_on' && kind !== 'power_off') {
        src.playbackRate.value = 0.97 + Math.random() * 0.06;
      }
      const gain = this.ctx.createGain();
      gain.gain.value = this.prefs.volume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore playback race conditions
    }
  }
}

export const soundEngine = new SoundEngine();
