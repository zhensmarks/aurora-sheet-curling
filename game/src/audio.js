// Synthesized WebAudio: stone rumble, collision clack, sweeping brush,
// throw whoosh, score chime, and layered ambience — night wind, a crowd
// murmur that swells with the stands, and a slow aurora pad chord under
// everything. No audio files. Everything starts on the first user
// interaction, per browser policy. M mutes; + / - set the volume.

class CurlingAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleGain = null;
    this.brushGain = null;
    this.windGain = null;
    this.crowdGain = null;
    this.volume = 0.9;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(ctx.destination);

    // Shared looping noise buffer for rumble / brush / wind.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28; // soften toward brown noise
      data[i] = last * 1.6;
    }
    this.noiseBuffer = buffer;

    this.rumbleGain = this.loopNoise(110, 'lowpass', 0);   // stone on ice
    this.brushGain = this.loopNoise(2600, 'bandpass', 0);  // broom scrub
    this.windGain = this.loopNoise(420, 'bandpass', 0.012); // night air
    this.startWindLfo();
    // Crowd murmur: band-passed noise with a slow swell, level driven by
    // game.crowd each frame so takeouts audibly lift the stands.
    this.crowdGain = this.loopNoise(900, 'bandpass', 0.006);
    this.startAuroraPad();
  }

  loopNoise(frequency, type, initialGain) {
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    if (type === 'bandpass') filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = initialGain;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    return gain;
  }

  startWindLfo() {
    const ctx = this.ctx;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const depth = ctx.createGain();
    depth.gain.value = 0.008;
    lfo.connect(depth).connect(this.windGain.gain);
    lfo.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx && this.master) {
      this.master.gain.linearRampToValueAtTime(
        muted ? 0 : this.volume, this.ctx.currentTime + 0.08);
    }
  }

  // Volume steps for the + / - keys; returns the new level 0..1.
  adjustVolume(delta) {
    this.volume = Math.max(0, Math.min(1, this.volume + delta));
    if (this.ctx && this.master && !this.muted) {
      this.master.gain.linearRampToValueAtTime(
        this.volume, this.ctx.currentTime + 0.08);
    }
    return this.volume;
  }

  // Aurora pad: two detuned slow chords (A major add9) breathing under
  // the ambience at very low gain — thematic, never over gameplay cues.
  startAuroraPad() {
    const ctx = this.ctx;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.016;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    padGain.connect(filter).connect(this.master);
    for (const freq of [110, 164.81, 220, 246.94, 329.63]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 7;
      const voice = ctx.createGain();
      voice.gain.value = 0.2;
      osc.connect(voice).connect(padGain);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const depth = ctx.createGain();
    depth.gain.value = 0.007;
    lfo.connect(depth).connect(padGain.gain);
    lfo.start();
  }

  // Crowd level 0..1 from the game state, smoothed so it swells.
  setCrowd(level) {
    if (!this.ctx || !this.crowdGain) return;
    const target = 0.006 + Math.min(1, Math.max(0, level)) * 0.05;
    this.crowdGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
  }

  // Continuous levels, called each frame from the game loop.
  setRumble(speed) {
    if (!this.ctx) return;
    const level = Math.min(0.16, speed * 0.02);
    this.rumbleGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.09);
  }

  setBrush(active, scrubRate = 1) {
    if (!this.ctx) return;
    const level = active ? 0.05 * scrubRate : 0;
    this.brushGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  burst({ duration, frequency, type = 'bandpass', gain = 0.2, q = 1 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.playbackRate.value = 0.8 + Math.random() * 0.5;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter).connect(env).connect(this.master);
    source.start();
    source.stop(ctx.currentTime + duration + 0.05);
  }

  tone({ frequency, duration, gain = 0.12, delay = 0, type = 'sine' }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const env = ctx.createGain();
    const start = ctx.currentTime + delay;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(env).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  clack(strength) {
    const level = Math.min(1, strength / 4);
    this.burst({ duration: 0.09, frequency: 2400, gain: 0.28 * level, q: 2.5 });
    this.tone({ frequency: 1180 + Math.random() * 300, duration: 0.14, gain: 0.10 * level });
    this.tone({ frequency: 210, duration: 0.1, gain: 0.12 * level, type: 'triangle' });
  }

  whoosh() {
    this.burst({ duration: 0.45, frequency: 700, gain: 0.10, q: 0.6 });
  }

  chime(points) {
    const notes = [659.25, 783.99, 987.77, 1318.5];
    const count = Math.max(2, Math.min(4, points + 1));
    for (let i = 0; i < count; i++) {
      this.tone({ frequency: notes[i], duration: 0.7, gain: 0.11, delay: i * 0.13 });
    }
  }

  lowThud() {
    this.tone({ frequency: 130, duration: 0.3, gain: 0.14, type: 'triangle' });
    this.burst({ duration: 0.18, frequency: 300, type: 'lowpass', gain: 0.1 });
  }
}

export const audio = new CurlingAudio();
