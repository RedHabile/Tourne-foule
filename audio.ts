type AC = typeof AudioContext;

const CHORDS: number[][] = [
  [261.63, 329.63, 392.0], // C
  [220.0, 261.63, 329.63], // Am
  [174.61, 220.0, 261.63], // F
  [196.0, 246.94, 293.66], // G
];
const MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private muted = false;
  private lastDing = 0;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private melodyIdx = 3;

  unlock() {
    if (!this.ctx) {
      try {
        const Ctor: AC | undefined = window.AudioContext || (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(this.ctx.destination);
        this.music = this.ctx.createGain();
        this.music.gain.value = 0.7;
        this.music.connect(this.master);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
    if (this.timer === null) this.startMusic();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.03);
  }

  get isMuted() {
    return this.muted;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0, dest?: AudioNode) {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(dest ?? this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  private noise(dur: number, vol: number, f0: number, f1: number) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.8;
    const t0 = ctx.currentTime;
    bp.frequency.setValueAtTime(f0, t0);
    bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  ding() {
    const now = performance.now();
    if (now - this.lastDing < 70) return;
    this.lastDing = now;
    this.tone(1480, 0.09, 'sine', 0.045, 1980);
  }
  whoosh() {
    this.noise(0.22, 0.16, 500, 2600);
  }
  thud() {
    this.tone(110, 0.12, 'sine', 0.22, 55);
  }
  combo(n: number) {
    const base = 523.25 * Math.pow(2, Math.min(n, 14) / 12);
    this.tone(base, 0.12, 'triangle', 0.07);
    this.tone(base * 1.5, 0.16, 'triangle', 0.05, undefined, 0.06);
  }
  cash() {
    this.tone(988, 0.07, 'square', 0.03);
    this.tone(1319, 0.12, 'square', 0.03, undefined, 0.07);
  }
  horn() {
    this.tone(233, 0.4, 'sawtooth', 0.045);
    this.tone(294, 0.4, 'sawtooth', 0.045);
  }
  bell() {
    this.tone(1760, 0.5, 'sine', 0.07, 1760);
    this.tone(2637, 0.35, 'sine', 0.035, undefined, 0.03);
  }
  click() {
    this.tone(700, 0.035, 'square', 0.025);
  }
  fanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.06, undefined, i * 0.1));
  }
  zap() {
    this.tone(1200, 0.08, 'sawtooth', 0.03, 300);
  }

  private startMusic() {
    if (!this.ctx) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), 120);
  }

  private schedule() {
    if (!this.ctx || !this.music) return;
    const stepDur = 0.27;
    while (this.nextTime < this.ctx.currentTime + 0.4) {
      const s = this.step;
      const chord = CHORDS[Math.floor(s / 8) % CHORDS.length];
      if (s % 8 === 0) {
        const delay = this.nextTime - this.ctx.currentTime;
        for (const f of chord) this.pad(f, 8 * stepDur, delay);
        this.tone(chord[0] / 2, 0.5, 'sine', 0.05, undefined, delay, this.music);
      }
      if (s % 8 === 4) {
        const delay = this.nextTime - this.ctx.currentTime;
        this.tone(chord[0] / 2, 0.4, 'sine', 0.035, undefined, delay, this.music);
      }
      if (Math.random() < 0.42) {
        const stepMove = Math.floor(Math.random() * 5) - 2;
        this.melodyIdx = Math.max(0, Math.min(MELODY.length - 1, this.melodyIdx + stepMove));
        const delay = this.nextTime - this.ctx.currentTime;
        this.tone(MELODY[this.melodyIdx], 0.24, 'triangle', 0.028, undefined, delay, this.music);
      }
      this.nextTime += stepDur;
      this.step++;
    }
  }

  private pad(freq: number, dur: number, delay: number) {
    if (!this.ctx || !this.music) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.02, t0 + 0.5);
    g.gain.setValueAtTime(0.02, t0 + dur - 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this.music);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }
}
