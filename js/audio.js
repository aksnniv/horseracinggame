'use strict';
// Tiny WebAudio synth: every sound is generated, no files needed.
const Sfx = (() => {
  let ac = null, master = null, crowdGain = null, crowdSrc = null;
  let muted = localStorage.getItem('pixelDerby_muted') === '1';

  function ensure() {
    if (ac) return ac;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
    } catch (e) { ac = null; }
    return ac;
  }
  function noiseBuffer(sec = 1) {
    const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function tone(freq, dur, type = 'square', vol = 0.15, slide = 0) {
    if (!ensure()) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.2, freq = 800, q = 1, type = 'bandpass') {
    if (!ensure()) return;
    const t = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = noiseBuffer(dur + 0.05);
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  return {
    resume() { ensure(); if (ac && ac.state === 'suspended') ac.resume(); },
    toggleMute() {
      muted = !muted; localStorage.setItem('pixelDerby_muted', muted ? '1' : '0');
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted: () => muted,
    hoof() { noise(0.05, 0.12, 180, 2, 'lowpass'); },
    perfect() { tone(880, 0.08, 'square', 0.06); tone(1320, 0.1, 'square', 0.04); },
    good() { tone(660, 0.07, 'square', 0.05); },
    miss() { tone(140, 0.12, 'sawtooth', 0.07, -60); },
    whip() { noise(0.06, 0.25, 3000, 4, 'highpass'); },
    bell() { for (let i = 0; i < 3; i++) setTimeout(() => tone(1200, 0.25, 'triangle', 0.12), i * 120); },
    thud() { tone(90, 0.2, 'sine', 0.25, -40); noise(0.15, 0.2, 300, 1, 'lowpass'); },
    jump() { tone(300, 0.15, 'triangle', 0.08, 300); },
    blip() { tone(520 + Math.random() * 120, 0.03, 'square', 0.025); },
    tick() { tone(1760, 0.035, 'square', 0.05); },
    click() { tone(700, 0.04, 'square', 0.04); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'square', 0.07), i * 140)); },
    sad() { [392, 370, 349, 330].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.08), i * 220)); },
    crowd(level) {
      if (!ensure()) return;
      if (!crowdSrc) {
        crowdSrc = ac.createBufferSource(); crowdSrc.buffer = noiseBuffer(2); crowdSrc.loop = true;
        const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
        crowdGain = ac.createGain(); crowdGain.gain.value = 0;
        crowdSrc.connect(f); f.connect(crowdGain); crowdGain.connect(master); crowdSrc.start();
      }
      crowdGain.gain.setTargetAtTime(level * 0.12, ac.currentTime, 0.3);
    },
  };
})();
