import { Haptics, ImpactStyle } from '@capacitor/haptics';

class SoundAndHapticsEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  private lastGrindTime = 0;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public async pulse(style: 'light' | 'medium' | 'heavy' = 'light') {
    try {
      const map = {
        light: ImpactStyle.Light,
        medium: ImpactStyle.Medium,
        heavy: ImpactStyle.Heavy
      };
      await Haptics.impact({ style: map[style] });
    } catch {
      if (navigator.vibrate) {
        navigator.vibrate(style === 'heavy' ? 45 : style === 'medium' ? 20 : 8);
      }
    }
  }

  public playSpray() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dur = 0.22;
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.08));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3400;
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.value = 0.28;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    this.pulse('light');
  }

  public playGrindTick(intensity = 1) {
    const now = performance.now();
    if (now - this.lastGrindTime < 45) return;
    this.lastGrindTime = now;

    const ctx = this.ensureCtx();
    if (!ctx) return;

    const dur = 0.055;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * 0.65;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 + Math.random() * 900 * intensity;
    filter.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + dur);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    this.pulse('light');
  }

  public playSawSlice() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;

    // High-RPM diamond blade whine + rock split crack
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.linearRampToValueAtTime(780, t + 0.45);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.68);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.02, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);

    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.74);

    setTimeout(() => this.pulse('heavy'), 420);
  }

  public playPolishTick() {
    const now = performance.now();
    if (now - this.lastGrindTime < 65) return;
    this.lastGrindTime = now;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520 + Math.random() * 240, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playSparkleChime(tier: 'low' | 'high' | 'jackpot') {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const notes =
      tier === 'jackpot'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : tier === 'high'
        ? [523.25, 659.25, 783.99, 1046.5]
        : [392.0, 349.23];

    notes.forEach((freq, idx) => {
      const t = ctx.currentTime + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = tier === 'low' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
    this.pulse(tier === 'jackpot' ? 'heavy' : 'medium');
  }

  public playGavel() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
    this.pulse('medium');
  }
}

export const sfx = new SoundAndHapticsEngine();
