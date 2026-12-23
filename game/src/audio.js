// Harbor Drift GP — all sound is synthesised with WebAudio: a two-stroke
// engine note that tracks revs, tyre squeal while drifting, item chimes,
// countdown beeps and a little harbour-foghorn finish. No audio files.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    // Engine: sawtooth + sub sine through a lowpass, pitch follows speed.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = ctx.createOscillator();
    this.engineSub.type = 'sine';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900; filter.Q.value = 2;
    this.engineFilter = filter;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); this.engineSub.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineSub.start();

    // Skid: looped filtered noise, gain follows drift.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 1400; band.Q.value = 1.4;
    this.skidGain = ctx.createGain(); this.skidGain.gain.value = 0;
    noise.connect(band); band.connect(this.skidGain); this.skidGain.connect(this.master);
    noise.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  // Called every frame with the player's state.
  update(speedFrac, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const revs = 55 + Math.abs(speedFrac) * 165 + (drifting ? 18 : 0);
    this.engineOsc.frequency.setTargetAtTime(revs, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(revs / 2, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + Math.abs(speedFrac) * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 + Math.abs(speedFrac) * 0.05 : 0, t, 0.09);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, t, 0.06);
  }

  blip(freq, dur = 0.12, type = 'square', vol = 0.12, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  pickup() { this.blip(880, 0.09, 'square', 0.1); setTimeout(() => this.blip(1320, 0.12, 'square', 0.1), 70); }
  boost(tier = 0) { this.blip(320 + tier * 140, 0.32, 'sawtooth', 0.13, 900 + tier * 320); }
  tierUp(tier) { this.blip(660 + tier * 330, 0.1, 'triangle', 0.14); }
  shield() { this.blip(520, 0.25, 'sine', 0.14, 780); }
  shieldBlock() { this.blip(1040, 0.18, 'triangle', 0.16, 620); }
  spin() { this.blip(700, 0.4, 'square', 0.11, 160); }
  shell() { this.blip(1200, 0.2, 'sawtooth', 0.07, 500); }
  star() { [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => this.blip(f, 0.14, 'triangle', 0.12), i * 80)); }
  count(final) { this.blip(final ? 1046 : 523, final ? 0.45 : 0.16, 'square', 0.15); }
  lap() { this.blip(784, 0.12, 'triangle', 0.13); setTimeout(() => this.blip(1046, 0.16, 'triangle', 0.13), 110); }
  finish() {
    // Two foghorn blasts, then a rising arpeggio.
    this.blip(98, 0.7, 'sawtooth', 0.16); this.blip(147, 0.7, 'sawtooth', 0.1);
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.blip(f, 0.28, 'triangle', 0.14), 500 + i * 160));
  }
}
