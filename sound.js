// Synthesised sound effects.
'use strict';
const Sound = (() => {
  let ac, out, noiseBuf, muted = /[?&]mute\b/.test(location.search); // tests open the page with ?mute
  function unlock() {
    if (ac) { ac.resume(); return; }
    ac = new AudioContext(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.35; out.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function env(node, vol, len) {
    const v = ac.createGain(), t = ac.currentTime;
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.001, t + len);
    node.connect(v); v.connect(out); node.start(t); node.stop(t + len);
  }
  function hiss(vol, len, from, to) {
    const n = ac.createBufferSource(), f = ac.createBiquadFilter(), t = ac.currentTime;
    n.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    const v = ac.createGain(); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.001, t + len);
    n.connect(f); f.connect(v); v.connect(out); n.start(t, Math.random() * 0.3); n.stop(t + len);
  }
  function tone(type, vol, len, from, to) {
    const o = ac.createOscillator(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); env(o, vol, len);
  }
  function baa() {
    const o = ac.createOscillator(), wob = ac.createOscillator(), depth = ac.createGain(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(330, t); o.frequency.linearRampToValueAtTime(260, t + 0.6);
    wob.frequency.value = 17; depth.gain.value = 28; wob.connect(depth); depth.connect(o.frequency);
    f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 1.2;
    v.gain.setValueAtTime(0.001, t); v.gain.linearRampToValueAtTime(0.45, t + 0.06); v.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    o.connect(f); f.connect(v); v.connect(out); for (const n of [o, wob]) { n.start(t); n.stop(t + 0.7); }
  }
  let lastBomb = 0;
  function play(v, mine) {
    if (!ac || muted) return;
    const k = mine ? 1 : 0.6;
    if (v.e === 'laser') tone('sawtooth', 0.16 * k, 0.05, 1150, 800);
    if (v.e === 'shot') { if (v.k === 1) hiss(0.6 * k, 0.4, 2500, 300); else if (v.k === 2) hiss(1.1 * k, 0.25, 5000, 400); else if (v.k === 3) hiss(0.5 * k, 0.08, 6000, 900); else if (v.k >= 6) hiss(0.5 * k, 0.3, 1200, 300); else tone('square', 0.2 * k, 0.12, 260, 140); }
    if (v.e === 'boom') { hiss(1.6, 0.7, 1400, 60); tone('sine', 0.9, 0.4, 130, 35); }
    if (v.e === 'hurt') tone('square', 0.16, 0.09, 420, 190);
    if (v.e === 'die') { tone('sawtooth', 0.4, 0.5, 500, 60); hiss(0.7, 0.3, 1800, 200); }
    if (v.e === 'jump') tone('square', 0.08 * k, 0.09, 180, 320);
    if (v.e === 'rope') tone('triangle', 0.2 * k, 0.1, 500, 900);
    if (v.e === 'hook') tone('square', 0.12 * k, 0.04, 900, 500);
    if (v.e === 'dig') hiss(0.3 * k, 0.09, 900, 300);
    if (v.e === 'pick') { tone('square', 0.14, 0.09, 440, 660); setTimeout(() => tone('square', 0.14, 0.14, 660, 990), 80); }
    if (v.e === 'baa') baa();
    if (v.e === 'beep') tone('square', 0.13, 0.12, 520, 520);
    if (v.e === 'go') tone('square', 0.16, 0.4, 1040, 1040);
    if (v.e === 'jet') hiss(0.13, 0.16, 1500, 700);
    if (v.e === 'pile') { hiss(0.9, 0.5, 700, 90); tone('sine', 0.5, 0.25, 110, 45); }
    if (v.e === 'hop') tone('triangle', 0.1, 0.08, 150, 240);
    if (v.e === 'flame') { hiss(1.2, 1.6, 900, 200); tone('sine', 0.4, 0.5, 90, 40); }
    if (v.e === 'siren') for (let i = 0; i < 3; i++) setTimeout(() => tone('sawtooth', 0.2, 0.3, 420, 820), i * 320);
    if (v.e === 'raid') { // the wail goes up and down; hammering while the shelter goes up
      const o = ac.createOscillator(), t = ac.currentTime; o.type = 'sawtooth'; o.frequency.setValueAtTime(260, t);
      for (let i = 0; i < 3; i++) { o.frequency.linearRampToValueAtTime(620, t + i * 0.9 + 0.5); o.frequency.linearRampToValueAtTime(300, t + i * 0.9 + 0.9); }
      env(o, 0.22, 2.7); for (let i = 0; i < 4; i++) setTimeout(() => tone('square', 0.12, 0.05, 900, 500), i * 150);
    }
    if (v.e === 'plane') { tone('sawtooth', 0.35, 2.6, 150, 85); tone('square', 0.14, 2.6, 76, 44); }
    if (v.e === 'bomb' && ac.currentTime - lastBomb > 0.08) { lastBomb = ac.currentTime; hiss(0.9, 0.45, 1300, 70); tone('sine', 0.5, 0.25, 120, 38); } // many at once: play a few
    if (v.e === 'nuke') { hiss(2.6, 3.2, 1200, 40); tone('sine', 1.4, 2.2, 90, 22); }
    if (v.e === 'heal') tone('triangle', 0.35, 0.3, 520, 1040);
  }
  return { unlock, play, get muted() { return muted; }, toggle() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.35; return muted; } };
})();
