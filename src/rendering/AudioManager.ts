/**
 * Motor de audio procedural multicapa con compresor maestro, buffers de ruido
 * reutilizables, distorsión controlada y variación de tono para combates intensos.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private distortCurve: Float32Array<ArrayBuffer> | null = null;
  private bus: GainNode | null = null;
  private samples = new Map<string, AudioBuffer | null>();
  private muted = false;
  private voiceEnabled = true;
  private lastVoiceTime = 0;
  private speakingPriority = 0;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  /** Elige la voz en español más natural instalada en el equipo */
  private bestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
    const score = (v: SpeechSynthesisVoice) => {
      const lang = v.lang.toLowerCase().replace('_', '-');
      let n = 0;
      if (/natural|neural|online|premium|enhanced|mejorada/i.test(v.name)) n += 100;
      if (/google/i.test(v.name)) n += 50;
      if (/es-(cl|mx|us|419|ar|co)/.test(lang)) n += 20;
      if (/jorge|alvaro|álvaro|tomas|tomás|diego|carlos|lorenzo/i.test(v.name)) n += 10;
      return n;
    };
    return voices.filter((v) => v.lang.toLowerCase().startsWith('es')).sort((a, b) => score(b) - score(a))[0];
  }

  /** priority 1-5: una frase más importante interrumpe a la anterior */
  public speakShort(text: string, priority = 3): void {
    if (this.muted || !this.voiceEnabled || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking && priority <= this.speakingPriority) return;
      if (priority < 4 && performance.now() - this.lastVoiceTime < 1800) return;
      this.lastVoiceTime = performance.now();
      this.speakingPriority = priority;
      synth.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      const voice = this.bestVoice(synth.getVoices());
      if (voice) utt.voice = voice;
      utt.lang = voice?.lang ?? 'es-MX';
      utt.pitch = priority >= 5 ? 1.12 : priority >= 4 ? 1.05 : 0.98;
      utt.rate = priority >= 5 ? 1.16 : 1.08;
      utt.volume = 1;
      synth.speak(utt);
    } catch {
      // Silenciar errores si el navegador restringe SpeechSynthesis
    }
  }

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Bus de entrada con reverberación de arena (cola generada, sin archivos)
      this.bus = this.ctx.createGain();
      this.bus.connect(this.compressor);
      const irLen = Math.floor(this.ctx.sampleRate * 1.6);
      const ir = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
      }
      const reverb = this.ctx.createConvolver();
      reverb.buffer = ir;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.22;
      this.bus.connect(reverb);
      reverb.connect(wet);
      wet.connect(this.compressor);

      // Buffer de ruido blanco reutilizable (2s)
      const len = Math.floor(this.ctx.sampleRate * 2);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Curva de saturación suave para impactos/explosiones
      const samples = 256;
      const curveBuf = new ArrayBuffer(samples * 4);
      const curve = new Float32Array(curveBuf);
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = ((3 + 18) * x * 20 * (Math.PI / 180)) / (Math.PI + 18 * Math.abs(x));
      }
      this.distortCurve = curve;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return { ctx: this.ctx, out: this.bus ?? this.ctx.destination };
  }

  private jitter(base: number, pct = 0.1): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  private playFilteredNoise(
    delay: number,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q = 1.0,
    distort = false
  ): void {
    const setup = this.ensureContext();
    if (!setup || !this.noiseBuffer) return;
    const { ctx, out } = setup;
    const t0 = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const offset = Math.random() * Math.max(0.1, 1.8 - duration);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(30, freqStart), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.015, duration * 0.18));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    if (distort && this.distortCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.distortCurve;
      filter.connect(shaper);
      shaper.connect(gain);
    } else {
      filter.connect(gain);
    }
    gain.connect(out);
    src.start(t0, offset, duration + 0.04);
    src.stop(t0 + duration + 0.05);
  }

  private playSweepOsc(
    delay: number,
    duration: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    volume: number,
    filterFreq = 0,
    distort = false
  ): void {
    const setup = this.ensureContext();
    if (!setup) return;
    const { ctx, out } = setup;
    const t0 = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.012, duration * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    let lastNode: AudioNode = osc;
    if (filterFreq > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterFreq, t0);
      lastNode.connect(f);
      lastNode = f;
    }
    if (distort && this.distortCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.distortCurve;
      lastNode.connect(shaper);
      lastNode = shaper;
    }
    lastNode.connect(gain);
    gain.connect(out);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  /**
   * Si existe public/sounds/<nombre>.mp3 se usa en lugar del sonido sintetizado.
   * Devuelve true si lo reprodujo.
   */
  private sample(name: string, volume = 0.9): boolean {
    const setup = this.ensureContext();
    if (!setup) return true;
    const { ctx, out } = setup;
    const buf = this.samples.get(name);
    if (buf === undefined) {
      this.samples.set(name, null);
      if (typeof fetch === 'function') {
        fetch(`/sounds/${name}.mp3`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
          .then((data) => ctx.decodeAudioData(data))
          .then((decoded) => this.samples.set(name, decoded))
          .catch(() => {});
      }
      return false;
    }
    if (!buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = this.jitter(1, 0.05);
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(out);
    src.start();
    return true;
  }

  /** Bombo de impacto: caída rápida de tono, el "puñetazo" en el pecho */
  private thump(delay: number, from: number, to: number, duration: number, volume: number): void {
    this.playSweepOsc(delay, duration * 0.35, 'sine', from, to * 1.6, volume, 0, true);
    this.playSweepOsc(delay, duration, 'sine', to * 1.8, to * 0.6, volume * 0.85);
  }

  /** Metal: parciales inarmónicos con caída larga */
  private ring(delay: number, base: number, duration: number, volume: number): void {
    [1, 2.32, 3.87, 5.43, 7.19].forEach((ratio, i) => {
      this.playSweepOsc(delay, duration / (1 + i * 0.35), 'sine', base * ratio, base * ratio * 0.985, volume / (1 + i * 0.7));
    });
  }

  public playHit(heavy = false, crit = false): void {
    if (this.sample(crit ? 'critico' : heavy ? 'golpe_fuerte' : 'golpe')) return;
    // Chasquido, cuerpo y peso
    this.playFilteredNoise(0, 0.018, heavy ? 0.5 : 0.36, 'highpass', this.jitter(3200), 2400, 0.7);
    this.playFilteredNoise(0.004, heavy ? 0.16 : 0.09, heavy ? 0.5 : 0.32, 'bandpass', this.jitter(heavy ? 620 : 950), 170, 0.9, true);
    this.thump(0, this.jitter(heavy ? 190 : 230), heavy ? 42 : 68, heavy ? 0.3 : 0.14, heavy ? 0.55 : 0.34);
    if (crit) {
      this.ring(0.012, this.jitter(470, 0.05), 0.55, 0.11);
      this.thump(0.075, 120, 30, 0.45, 0.5);
    }
  }

  public playSlash(element = 'physical'): void {
    if (this.sample('corte')) return;
    // Silbido que sube y corta en seco
    this.playFilteredNoise(0, 0.11, 0.22, 'bandpass', this.jitter(900), 5200, 3.2);
    this.playFilteredNoise(0.085, 0.16, 0.26, 'bandpass', this.jitter(5400), 900, 2.4);
    this.ring(0.09, this.jitter(1500, 0.08), 0.22, 0.035);
    if (element === 'lightning') {
      for (let i = 0; i < 4; i++) this.playFilteredNoise(0.08 + i * 0.035, 0.025, 0.24, 'highpass', this.jitter(3800, 0.3), 2000, 1, true);
    } else if (element === 'fire') {
      this.playFilteredNoise(0.06, 0.42, 0.24, 'lowpass', 1900, 240, 0.8, true);
    } else if (element === 'ice') {
      [2100, 2790, 3520].forEach((f, i) => this.playSweepOsc(0.09 + i * 0.03, 0.3, 'sine', this.jitter(f, 0.03), f * 0.96, 0.05));
    } else if (element === 'dark' || element === 'arcane' || element === 'true') {
      this.playSweepOsc(0.05, 0.34, 'sawtooth', this.jitter(240), 55, 0.12, 700, true);
    } else if (element === 'holy') {
      [880, 1318.5].forEach((f) => this.playSweepOsc(0.08, 0.4, 'triangle', f, f, 0.05));
    }
  }

  public playBlock(): void {
    if (this.sample('bloqueo')) return;
    this.playFilteredNoise(0, 0.025, 0.42, 'highpass', 2600, 2000, 0.8);
    this.ring(0, this.jitter(610, 0.08), 0.42, 0.13);
    this.thump(0, 180, 70, 0.12, 0.24);
  }

  public playTeleport(): void {
    if (this.sample('teletransporte')) return;
    this.playFilteredNoise(0, 0.12, 0.24, 'bandpass', 300, 6500, 4);
    this.playSweepOsc(0, 0.11, 'sine', 140, 1900, 0.12);
    this.playSweepOsc(0.11, 0.13, 'sine', 1900, 420, 0.07);
    this.thump(0.11, 150, 60, 0.12, 0.2);
  }

  public playBeam(): void {
    if (this.sample('rayo')) return;
    // Carga, disparo y rugido sostenido
    this.playSweepOsc(0, 0.3, 'sine', 180, 1400, 0.1);
    this.thump(0.28, 210, 40, 0.4, 0.5);
    [70, 70.8, 141].forEach((f) => this.playSweepOsc(0.28, 1.5, 'sawtooth', f, f * 1.12, 0.1, 1100, true));
    this.playFilteredNoise(0.28, 1.45, 0.34, 'bandpass', 420, 2300, 0.9, true);
  }

  public playBeamClash(): void {
    if (this.sample('choque_rayos')) return;
    this.thump(0, 220, 34, 0.7, 0.6);
    [82, 87, 123].forEach((f) => this.playSweepOsc(0, 1.3, 'sawtooth', f, f * 2, 0.09, 1600, true));
    this.playFilteredNoise(0, 1.25, 0.3, 'bandpass', 700, 4200, 1.4, true);
    for (let i = 0; i < 9; i++) this.playFilteredNoise(0.1 + i * 0.12, 0.03, 0.26, 'highpass', this.jitter(3500, 0.4), 1800, 1, true);
  }

  public playTransform(stage = 1): void {
    if (this.sample('transformacion', 1)) return;
    const root = stage >= 2 ? 55 : 65.41;
    // Carga creciente con latidos, estallido y coro de poder
    [1, 1.007, 1.498, 2].forEach((r) => this.playSweepOsc(0, 1.1, 'sawtooth', root * r, root * r * 3, 0.07, 1500));
    this.playFilteredNoise(0, 1.05, 0.26, 'bandpass', 180, 4800, 1.3);
    [0, 0.34, 0.6, 0.8, 0.95].forEach((t) => this.thump(t, 110, 45, 0.16, 0.34));
    this.playExplosion(1.08, stage >= 2 ? 1.2 : 1);
    [4, 5.04, 5.99, 8].forEach((r) => this.playSweepOsc(1.1, 1.4, 'triangle', root * r, root * r * 1.004, 0.06));
  }

  public playExplosion(delay = 0, scale = 1): void {
    if (delay === 0 && this.sample('explosion', Math.min(1, scale))) return;
    const vol = Math.min(1.2, scale);
    this.playFilteredNoise(delay, 0.05, 0.5 * vol, 'highpass', 1500, 900, 0.6, true);
    this.thump(delay, 160, 26, 0.95, 0.55 * vol);
    this.playFilteredNoise(delay, 1.1, 0.46 * vol, 'lowpass', 2600, 70, 0.6, true);
    for (let i = 0; i < 6; i++) {
      this.playFilteredNoise(delay + 0.18 + i * 0.09 + Math.random() * 0.04, 0.09, (0.17 - i * 0.022) * vol, 'bandpass', this.jitter(1400, 0.5), 300, 2);
    }
  }

  public playPillarShatter(): void {
    if (this.sample('derrumbe')) return;
    this.playExplosion(0, 0.75);
    for (let i = 0; i < 8; i++) {
      this.playFilteredNoise(0.06 + i * 0.065, 0.12, 0.24 - i * 0.024, 'bandpass', this.jitter(900, 0.4), 240, 2.4, true);
      if (i % 2 === 0) this.thump(0.1 + i * 0.075, 130, 50, 0.12, 0.2);
    }
  }

  public playDeathBlow(): void {
    if (this.sample('ko', 1)) return;
    this.playFilteredNoise(0, 0.03, 0.55, 'highpass', 2600, 1800, 0.7);
    this.thump(0, 240, 24, 1.3, 0.65);
    this.ring(0.02, 196, 1.6, 0.11);
    this.playFilteredNoise(0.02, 0.9, 0.34, 'lowpass', 1700, 80, 0.8, true);
  }

  public playDismember(): void {
    if (this.sample('desgarro')) return;
    this.playFilteredNoise(0, 0.14, 0.34, 'bandpass', 3200, 500, 1.8, true);
    this.playFilteredNoise(0.03, 0.24, 0.3, 'lowpass', this.jitter(900), 140, 3, true);
    this.thump(0.02, 150, 48, 0.22, 0.34);
  }

  public playHeal(): void {
    if (this.sample('curacion')) return;
    [523.25, 659.25, 783.99, 987.77, 1318.5].forEach((f, i) => {
      this.playSweepOsc(i * 0.07, 0.6, 'sine', f, f, 0.085);
      this.playSweepOsc(i * 0.07, 0.35, 'sine', f * 2.01, f * 2.01, 0.025);
    });
    this.playFilteredNoise(0, 0.6, 0.05, 'highpass', 3500, 7000, 0.7);
  }

  public playCountdown(final = false): void {
    if (this.sample(final ? 'inicio' : 'cuenta')) return;
    this.thump(0, final ? 200 : 150, final ? 38 : 55, final ? 0.6 : 0.28, final ? 0.55 : 0.38);
    this.playFilteredNoise(0, 0.06, 0.2, 'bandpass', 500, 250, 1.2);
    if (final) {
      this.ring(0.02, 146.8, 2.1, 0.14);
      this.playFilteredNoise(0, 0.7, 0.16, 'highpass', 5000, 2500, 0.6);
    }
  }

  public playMeleeClash(): void {
    if (this.sample('choque')) return;
    this.playFilteredNoise(0, 0.03, 0.55, 'highpass', 3000, 2200, 0.7, true);
    this.ring(0, this.jitter(780, 0.08), 0.65, 0.17);
    this.thump(0, 210, 34, 0.45, 0.55);
    this.playFilteredNoise(0.02, 0.3, 0.2, 'bandpass', 6000, 1800, 1.6);
  }

  public playDomainOpen(): void {
    if (this.sample('dominio', 1)) return;
    this.playSweepOsc(0, 0.5, 'sine', 900, 40, 0.16);
    this.thump(0.45, 180, 24, 1.5, 0.6);
    [55, 55.6, 82.4, 116.5].forEach((f) => this.playSweepOsc(0.45, 2.2, 'sawtooth', f, f * 0.94, 0.08, 620));
    this.ring(0.5, 293.66, 2.2, 0.07);
    this.playFilteredNoise(0.45, 1.8, 0.18, 'bandpass', 200, 2400, 2);
  }

  public playFinisher(): void {
    if (this.sample('remate', 1)) return;
    this.playSweepOsc(0, 0.28, 'sine', 200, 1600, 0.1);
    this.playDeathBlow();
    this.playExplosion(0.2, 1.2);
    [110, 164.8, 220].forEach((f) => this.playSweepOsc(0.2, 1.2, 'sawtooth', f, f * 0.5, 0.08, 1600, true));
  }

  public playVictory(): void {
    if (this.sample('victoria', 1)) return;
    // Fanfarria: tres notas cortas y acorde final
    const brass = (t: number, f: number, d: number) => {
      this.playSweepOsc(t, d, 'sawtooth', f, f * 1.003, 0.07, 2400);
      this.playSweepOsc(t, d, 'sawtooth', f * 1.006, f, 0.06, 2000);
      this.playSweepOsc(t, d, 'triangle', f / 2, f / 2, 0.08);
    };
    [0, 0.16, 0.32].forEach((t) => brass(t, 392, 0.15));
    [523.25, 659.25, 783.99].forEach((f) => brass(0.5, f, 1.5));
    this.thump(0.5, 160, 48, 0.6, 0.4);
    this.playFilteredNoise(0.5, 1.3, 0.14, 'highpass', 6000, 3000, 0.6);
  }

  public playThunder(): void {
    if (this.sample('trueno')) return;
    this.playFilteredNoise(0, 0.1, 0.42, 'highpass', 2200, 700, 0.8, true);
    this.playFilteredNoise(0.06, 1.8, 0.36, 'lowpass', 500, 50, 0.7, true);
    this.thump(0.05, 90, 24, 1.2, 0.34);
  }

  public playRingOut(): void {
    if (this.sample('ring_out')) return;
    this.playSweepOsc(0, 0.6, 'sawtooth', 900, 90, 0.14, 1800, true);
    this.playFilteredNoise(0, 0.55, 0.24, 'bandpass', 2400, 260, 2);
    this.playExplosion(0.5, 1);
  }

  public dispose(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.noiseBuffer = null;
      this.bus = null;
      this.samples.clear();
    }
  }
}
