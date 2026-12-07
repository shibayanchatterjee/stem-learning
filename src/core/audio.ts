// All sound is synthesized with Web Audio (no audio files needed), and the
// narrator voice uses the browser's built-in speech synthesis so that
// pre-readers can play without reading.

export type Sfx =
  | 'pop'
  | 'ding'
  | 'oops'
  | 'whoosh'
  | 'splash'
  | 'sparkle'
  | 'click'
  | 'step'
  | 'win'
  | 'build'
  | 'pour'
  | 'grow'
  | 'bump'
  | 'launch';

const SETTINGS_KEY = 'wonder-island-sound';

interface SoundSettings {
  sfx: boolean;
  music: boolean;
  voice: boolean;
}

function loadSettings(): SoundSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { sfx: true, music: true, voice: true, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { sfx: true, music: true, voice: true };
}

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class SoundSystem {
  settings = loadSettings();
  private ctx?: AudioContext;
  private master?: GainNode;
  private sfxBus?: GainNode;
  private musicBus?: GainNode;
  private musicTimer?: number;
  private nextBeat = 0;
  private beat = 0;
  private voice?: SpeechSynthesisVoice;

  /** Must be called from a user gesture (browser autoplay rules). */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.32;
      this.musicBus.connect(this.master);
    }
    void this.ctx.resume();
    this.pickVoice();
    if (this.settings.music) this.startMusic();
  }

  save(): void {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
  }

  toggle(kind: keyof SoundSettings): boolean {
    this.settings[kind] = !this.settings[kind];
    this.save();
    if (kind === 'music') this.settings.music ? this.startMusic() : this.stopMusic();
    if (kind === 'voice' && !this.settings.voice) window.speechSynthesis?.cancel();
    return this.settings[kind];
  }

  // ---------- low level synthesis ----------

  private tone(
    freq: number,
    dur: number,
    opts: { type?: OscillatorType; vol?: number; when?: number; slide?: number; bus?: GainNode; attack?: number } = {},
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + (opts.when ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slide) osc.frequency.exponentialRampToValueAtTime(opts.slide, t0 + dur);
    const vol = opts.vol ?? 0.2;
    const attack = opts.attack ?? 0.01;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(opts.bus ?? this.sfxBus!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, opts: { vol?: number; when?: number; freq?: number; q?: number; sweepTo?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + (opts.when ?? 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opts.freq ?? 1200, t0);
    if (opts.sweepTo) filter.frequency.exponentialRampToValueAtTime(opts.sweepTo, t0 + dur);
    filter.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    const vol = opts.vol ?? 0.2;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.sfxBus!);
    src.start(t0);
  }

  play(name: Sfx): void {
    if (!this.ctx || !this.settings.sfx) return;
    switch (name) {
      case 'pop':
        this.tone(500, 0.12, { type: 'sine', vol: 0.25, slide: 900 });
        break;
      case 'click':
        this.tone(900, 0.06, { type: 'triangle', vol: 0.15 });
        break;
      case 'step':
        this.tone(320, 0.09, { type: 'triangle', vol: 0.12, slide: 420 });
        break;
      case 'ding':
        [72, 76, 79].forEach((n, i) => this.tone(NOTE(n), 0.5, { type: 'sine', vol: 0.18, when: i * 0.08 }));
        [84].forEach((n) => this.tone(NOTE(n), 0.7, { type: 'triangle', vol: 0.08, when: 0.24 }));
        break;
      case 'oops':
        this.tone(330, 0.18, { type: 'triangle', vol: 0.16, slide: 260 });
        this.tone(262, 0.28, { type: 'triangle', vol: 0.16, when: 0.16, slide: 200 });
        break;
      case 'bump':
        this.tone(140, 0.2, { type: 'square', vol: 0.08, slide: 70 });
        this.noise(0.12, { vol: 0.15, freq: 300 });
        break;
      case 'whoosh':
        this.noise(0.45, { vol: 0.18, freq: 400, sweepTo: 2400, q: 0.8 });
        break;
      case 'splash':
        this.noise(0.6, { vol: 0.3, freq: 1600, sweepTo: 300, q: 0.6 });
        this.tone(600, 0.15, { type: 'sine', vol: 0.12, slide: 1400, when: 0.05 });
        break;
      case 'pour':
        this.noise(0.9, { vol: 0.12, freq: 900, sweepTo: 1600, q: 2 });
        break;
      case 'sparkle':
        [84, 88, 91, 96].forEach((n, i) => this.tone(NOTE(n), 0.35, { type: 'sine', vol: 0.09, when: i * 0.05 }));
        break;
      case 'build':
        this.tone(220, 0.08, { type: 'square', vol: 0.06 });
        this.tone(330, 0.1, { type: 'square', vol: 0.06, when: 0.07 });
        this.noise(0.08, { vol: 0.1, freq: 2000, when: 0.02 });
        break;
      case 'grow':
        this.tone(NOTE(60), 0.6, { type: 'sine', vol: 0.15, slide: NOTE(84) });
        break;
      case 'launch':
        this.noise(2.2, { vol: 0.35, freq: 200, sweepTo: 1200, q: 0.5 });
        this.tone(80, 2, { type: 'sawtooth', vol: 0.05, slide: 300 });
        break;
      case 'win':
        [60, 64, 67, 72, 67, 72, 76, 79].forEach((n, i) =>
          this.tone(NOTE(n), 0.35, { type: i % 2 ? 'triangle' : 'sine', vol: 0.15, when: i * 0.11 }),
        );
        this.tone(NOTE(84), 1.2, { type: 'sine', vol: 0.12, when: 0.9 });
        break;
    }
  }

  // ---------- background music: gentle procedural music box ----------

  private startMusic(): void {
    if (!this.ctx || this.musicTimer !== undefined) return;
    this.nextBeat = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 120);
  }

  private stopMusic(): void {
    if (this.musicTimer !== undefined) clearInterval(this.musicTimer);
    this.musicTimer = undefined;
  }

  private scheduleMusic(): void {
    const ctx = this.ctx!;
    const eighth = 60 / 92 / 2;
    // I - vi - IV - V in C major, pentatonic-friendly melody tones
    const chords = [
      [60, 64, 67, 72, 76],
      [57, 60, 64, 69, 72],
      [53, 57, 60, 65, 69],
      [55, 59, 62, 67, 71],
    ];
    while (this.nextBeat < ctx.currentTime + 0.4) {
      const when = this.nextBeat - ctx.currentTime;
      const bar = Math.floor(this.beat / 8) % 4;
      const step = this.beat % 8;
      const chord = chords[bar];
      if (step === 0) this.tone(NOTE(chord[0] - 12), eighth * 7, { type: 'sine', vol: 0.12, when, bus: this.musicBus, attack: 0.05 });
      if (step === 4) this.tone(NOTE(chord[2] - 12), eighth * 3, { type: 'sine', vol: 0.07, when, bus: this.musicBus, attack: 0.05 });
      const pattern = [1, 0, 1, 1, 0, 1, 0, 1];
      if (pattern[step] && Math.random() < 0.85) {
        const n = chord[1 + Math.floor(Math.random() * 4)] + 12;
        this.tone(NOTE(n), eighth * 2.5, { type: 'triangle', vol: 0.05, when, bus: this.musicBus });
        this.tone(NOTE(n + 12), eighth * 1.5, { type: 'sine', vol: 0.015, when, bus: this.musicBus });
      }
      this.nextBeat += eighth;
      this.beat++;
    }
  }

  // ---------- narration ----------

  private pickVoice(): void {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const choose = () => {
      const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
      const preferred = [
        'Microsoft Ana', 'Microsoft Aria', 'Google US English', 'Samantha', 'Microsoft Jenny',
        'Karen', 'Microsoft Zira', 'Google UK English Female',
      ];
      for (const name of preferred) {
        const v = voices.find((voice) => voice.name.includes(name));
        if (v) return (this.voice = v);
      }
      this.voice = voices[0];
    };
    choose();
    synth.onvoiceschanged = choose;
  }

  /** Speaks text; resolves when finished (or after a reading-time estimate). */
  speak(text: string): Promise<void> {
    const clean = text.replace(/\p{Extended_Pictographic}|️/gu, '').replace(/\s+/g, ' ').trim();
    const estimate = 900 + clean.length * 62;
    const synth = window.speechSynthesis;
    if (!this.settings.voice || !synth || !clean) {
      return new Promise((r) => setTimeout(r, Math.min(estimate, 2600)));
    }
    synth.cancel();
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve();
      };
      const u = new SpeechSynthesisUtterance(clean);
      if (this.voice) u.voice = this.voice;
      u.rate = 0.92;
      u.pitch = 1.2;
      u.onend = finish;
      u.onerror = finish;
      const timer = setTimeout(finish, estimate * 1.8 + 1500);
      synth.speak(u);
    });
  }

  stopSpeaking(): void {
    window.speechSynthesis?.cancel();
  }
}

export const sound = new SoundSystem();
