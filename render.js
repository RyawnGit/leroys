// Pixel graphics and synthesised sound. Nothing here affects the game state.
'use strict';
const View = (() => {
  const VW = 320, VH = 200, { W, H } = Sim;
  const canvas = document.getElementById('game'), g = canvas.getContext('2d');
  canvas.width = VW; canvas.height = VH;
  const TEAM = [{ m: '#8fd14f', d: '#4f8a2c', l: '#c9f28a' }, { m: '#f2a35e', d: '#b0602c', l: '#ffd3a0' }];

  // ---- terrain: repaint only pixels that changed, so rewinds just work
  const land = document.createElement('canvas'); land.width = W; land.height = H;
  const lg = land.getContext('2d'), img = lg.createImageData(W, H), px = new Uint32Array(img.data.buffer);
  const seen = new Uint8Array(W * H).fill(255);
  const noise = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) % 100; };
    noise[y * W + x] = h(x, y) < 22 ? 0 : h(x >> 2, y >> 1) < 35 ? 1 : h(x >> 4, y >> 3) < 40 ? 2 : 3;
  }
  const rgb = (r, gr, b) => (255 << 24 | b << 16 | gr << 8 | r) >>> 0;
  const DIRT = [rgb(104, 66, 40), rgb(122, 78, 46), rgb(136, 90, 54), rgb(129, 84, 50)], TOP = rgb(178, 126, 78), LOW = rgb(82, 50, 32);
  const ROCK = [rgb(92, 98, 112), rgb(106, 112, 126), rgb(118, 124, 138), rgb(112, 118, 132)], RTOP = rgb(160, 168, 184), RLOW = rgb(66, 70, 84);
  const AIR = [rgb(30, 24, 34), rgb(34, 27, 37), rgb(38, 30, 40), rgb(36, 28, 38)];
  function paint(t, x, y) {
    if (y < 0 || y >= H) return;
    const i = y * W + x, m = t[i], n = noise[i];
    if (!m) { px[i] = AIR[n]; return; }
    const up = y > 0 && !t[i - W], down = y < H - 1 && !t[i + W], rock = m === Sim.ROCK;
    px[i] = up ? (rock ? RTOP : TOP) : down ? (rock ? RLOW : LOW) : (rock ? ROCK : DIRT)[n];
  }
  function terrain(t) {
    let dirty = false;
    for (let i = 0; i < t.length; i++) if (t[i] !== seen[i]) {
      seen[i] = t[i]; dirty = true;
      const x = i % W, y = (i / W) | 0;
      paint(t, x, y); paint(t, x, y - 1); paint(t, x, y + 1);
    }
    if (dirty) lg.putImageData(img, 0, 0);
  }

  // ---- worm sprites, facing right
  const BODY = ['...mmm...', '..mlmmm..', '..mmmWK..', '..mmmWK..', '..mmmmm..', '...mmm...', '..mmmd...', '.mmmmd...'];
  const TAIL = [['mmmmdd...', 'dddd.....'], ['.mmmmd...', '..mmdd...']];
  const sprites = TEAM.map(c => TAIL.map(tail => [1, -1].map(face => {
    const s = document.createElement('canvas'); s.width = 9; s.height = 10;
    const q = s.getContext('2d');
    [...BODY, ...tail].forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      q.fillStyle = ch === 'W' ? '#fff' : ch === 'K' ? '#111' : c[ch];
      q.fillRect(face > 0 ? x : 8 - x, y, 1, 1);
    }));
    return s;
  })));

  // ---- 3x5 pixel font, five rows of three bits per glyph
  const FONT = {};
  ('A25755 B65656 C34443 D65556 E74647 F74644 G34553 H55755 I72227 J11152 K55655 L44447 M57755 N65555 O25552 P65644 Q25563 R65655 S34216 T72222 U55557 V55522 W55775 X55255 Y55222 Z71247 ' +
   '025552 126227 261247 361216 455711 574616 634652 771222 825252 925316 :02020 .00002 -00700 !22202 /11244 ?61202 \'22000 ,00024 +02720').split(' ').forEach(e => { FONT[e[0]] = [...e.slice(1)].map(Number); });
  function text(str, x, y, color, size = 1, align = 0) {
    str = String(str).toUpperCase();
    x = Math.round(x - align * (str.length * 4 - 1) * size); y = Math.round(y);
    for (const [c, ox, oy] of [['#0c0a10', size, size], [color, 0, 0]]) {
      g.fillStyle = c;
      for (let i = 0; i < str.length; i++) (FONT[str[i]] || []).forEach((bits, r) => {
        for (let b = 0; b < 3; b++) if (bits & (4 >> b)) g.fillRect(x + (i * 4 + b) * size + ox, y + r * size + oy, size, size);
      });
    }
  }

  // ---- particles
  let bits = [], shake = 0;
  const heard = new Map();
  function burst(x, y, n, speed, colors, life) {
    for (let i = 0; i < n && bits.length < 700; i++) {
      const a = Math.random() * 6.283, v = Math.random() * speed;
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25, n: life * (0.5 + Math.random() * 0.5), c: colors[(Math.random() * colors.length) | 0] });
    }
  }
  const FIRE = ['#fff3b0', '#ffc94a', '#ff8a2b', '#d9462b', '#5a4a4a'], BLOOD = ['#d8303a', '#a31f2c', '#ef5a5a'], DUST = ['#7a4e2e', '#b27e4e', '#523220'];
  function events(list, tick, me) {
    for (const v of list) {
      const key = v.e + v.o, last = heard.get(key);
      const gap = v.e === 'laser' ? 1 : v.e === 'shot' ? 4 : v.e === 'hurt' || v.e === 'chip' ? 3 : 8;
      // After a rewind the same event can come round again a few ticks off.
      const fresh = last === undefined || Math.abs(tick - last) >= gap;
      if (v.e === 'chip') burst(v.x, v.y, 3, 0.8, DUST, 18);
      if (!fresh) continue;
      heard.set(key, tick);
      if (v.e === 'boom') { burst(v.x, v.y, 40, 2.4, FIRE, 32); burst(v.x, v.y, 20, 2, DUST, 50); shake = Math.min(6, shake + 4); }
      if (v.e === 'hurt') burst(v.x, v.y, Math.min(14, 3 + v.n / 4), 1.3, BLOOD, 45);
      if (v.e === 'die') burst(v.x, v.y, 70, 2.6, BLOOD, 80);
      if (v.e === 'dig') burst(v.x, v.y, 6, 0.9, DUST, 25);
      if (v.e === 'laser') burst(v.x, v.y, 2, 1.1, ['#ff5a6a', '#ffd0d4', '#fff'], 12);
      if (v.e === 'heal') burst(v.x, v.y, 16, 1, ['#fff', '#7fe3a0'], 30);
      Sound.play(v, v.o === me);
    }
  }
  function particles(t) {
    bits = bits.filter(b => {
      b.vy += 0.05; b.n--;
      const nx = b.x + b.vx, ny = b.y + b.vy, i = (ny | 0) * W + (nx | 0);
      if (t[i]) { b.vx *= 0.3; b.vy = 0; } else { b.x = nx; b.y = ny; }
      return b.n > 0;
    });
    shake *= 0.85;
  }

  // ---- drawing
  const HUD = 58; // extra scroll below the map so the HUD never hides a worm
  let cx = 0, cy = 0;
  function line(x0, y0, x1, y1, color, size = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), o = size >> 1;
    g.fillStyle = color;
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / n) - o, Math.round(y0 + (y1 - y0) * i / n) - o, size, size);
  }
  function bar(x, y, w, f, color) {
    g.fillStyle = '#0c0a10'; g.fillRect(x - 1, y - 1, w + 2, 5);
    g.fillStyle = '#3a3340'; g.fillRect(x, y, w, 3);
    g.fillStyle = color; g.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, f))), 3);
  }
  function draw(s, me, names, note, snap) {
    terrain(s.t);
    const w = s.w[me];
    const tx = Math.max(0, Math.min(W - VW, w.x - VW / 2)), ty = Math.max(0, Math.min(H - VH + HUD, w.y - VH / 2));
    if (snap) { cx = tx; cy = ty; bits = []; heard.clear(); }
    cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18;
    const ox = Math.max(0, Math.min(W - VW, Math.round(cx + (Math.random() - 0.5) * shake))), oy = Math.max(0, Math.min(H - VH + HUD, Math.round(cy + (Math.random() - 0.5) * shake)));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#141017'; g.fillRect(0, 0, VW, VH);
    g.drawImage(land, -ox, -oy);
    g.translate(-ox, -oy);

    if (s.crate) {
      const x = Math.round(s.cx), y = Math.round(s.cy);
      g.fillStyle = '#e9e4da'; g.fillRect(x - 4, y - 4, 9, 8); g.fillStyle = '#d8303a'; g.fillRect(x - 1, y - 3, 3, 6); g.fillRect(x - 3, y - 1, 7, 2);
    }
    s.w.forEach((q, i) => {
      if (q.dead) return;
      const x = Math.round(q.x), y = Math.round(q.y), a = Sim.angle(q), c = Sim.cos(a), n = Sim.sin(a);
      if (q.rope) { line(x, y, q.rx, q.ry, '#c8b68a'); g.fillStyle = '#fff'; g.fillRect(Math.round(q.rx) - 1, Math.round(q.ry) - 1, 3, 3); }
      if (!q.safe || s.tick % 8 < 5) g.drawImage(sprites[i][q.walk ? (s.tick >> 3) & 1 : 0][q.face > 0 ? 0 : 1], x - 4, y - 5);
      line(x + c * 2, y + n * 2, x + c * 7, y + n * 7, '#d5d9e2', q.sel === 1 || q.sel === 4 ? 2 : 1);
      if (q.beam) {
        line(x + c * 7, y + n * 7, q.x + c * q.beam, q.y + n * q.beam, '#ff3048', 3);
        line(x + c * 7, y + n * 7, q.x + c * q.beam, q.y + n * q.beam, '#ffe3e6');
      }
      if (i === me) { const hx = Math.round(x + c * 24), hy = Math.round(y + n * 24); g.fillStyle = '#fff'; g.fillRect(hx - 2, hy, 2, 1); g.fillRect(hx + 1, hy, 2, 1); g.fillRect(hx, hy - 2, 1, 2); g.fillRect(hx, hy + 1, 1, 2); }
      else { text(names[i], x, y - 17, TEAM[i].l, 1, 0.5); bar(x - 8, y - 10, 16, q.hp / Sim.MAXHP, TEAM[i].m); }
    });
    for (const p of s.p) {
      const x = Math.round(p.x), y = Math.round(p.y);
      if (p.k === 1) { line(x, y, x - p.vx * 1.5, y - p.vy * 1.5, '#dfe3ea', 2); g.fillStyle = s.tick & 1 ? '#ffc94a' : '#ff8a2b'; g.fillRect(Math.round(x - p.vx * 2.4), Math.round(y - p.vy * 2.4), 2, 2); }
      else if (p.k === 4) { g.fillStyle = p.n > 70 && p.n % 10 < 5 ? '#ff5a4a' : '#5f8f4a'; g.fillRect(x - 1, y - 1, 3, 3); }
      else line(x, y, x - p.vx * 0.6, y - p.vy * 0.6, '#ffe9a0');
    }
    for (const b of bits) { g.fillStyle = b.c; g.fillRect(b.x | 0, b.y | 0, 1, 1); }
    g.setTransform(1, 0, 0, 1, 0, 0);

    // HUD
    text(names[0], 6, 5, TEAM[0].l); text(s.w[0].kills, 6, 12, '#fff', 2);
    text(names[1], VW - 6, 5, TEAM[1].l, 1, 1); text(s.w[1].kills, VW - 6, 12, '#fff', 2, 1);
    text('FIRST TO ' + Sim.WIN, VW / 2, 5, '#a89fb0', 1, 0.5);
    text('HEALTH', 6, VH - 29, '#cfc7d6'); bar(34, VH - 28, 60, w.hp / Sim.MAXHP, w.hp > 30 ? '#7fd06a' : '#e0483e');
    const q = Sim.WEAPONS[w.sel], re = w.re[w.sel];
    text(q.name, 6, VH - 20, '#fff'); 
    bar(6, VH - 12, 88, re ? 1 - re / q.reload : w.ammo[w.sel] / q.ammo, re ? '#8a8296' : '#f2c14e');
    if (re) text('RELOADING', 98, VH - 13, '#a89fb0');
    const mw = 72, mh = 48, mx = VW - mw - 5, my = VH - mh - 5;
    g.fillStyle = '#0c0a10'; g.fillRect(mx - 1, my - 1, mw + 2, mh + 2);
    g.globalAlpha = 0.75; g.drawImage(land, mx, my, mw, mh); g.globalAlpha = 1;
    s.w.forEach((v, i) => { if (!v.dead) { g.fillStyle = TEAM[i].l; g.fillRect(mx + Math.round(v.x / W * mw) - 1, my + Math.round(v.y / H * mh) - 1, 2, 2); } });
    if (s.crate) { g.fillStyle = '#fff'; g.fillRect(mx + Math.round(s.cx / W * mw), my + Math.round(s.cy / H * mh), 1, 1); }

    if (s.over) {
      text(names[s.winner] + ' WINS!', VW / 2, 70, TEAM[s.winner].l, 3, 0.5);
      if (s.over > 120) text('PRESS FIRE FOR A NEW MAP', VW / 2, 94, '#fff', 1, 0.5);
    } else if (w.dead) text('BACK IN ' + Math.ceil(w.dead / 60), VW / 2, 80, '#fff', 2, 0.5);
    if (note) text(note, VW / 2, 40, '#ffd76a', 1, 0.5);
  }
  function fit() {
    const k = Math.min(innerWidth / VW, innerHeight / VH), n = k >= 2 ? Math.floor(k) : k;
    canvas.style.width = VW * n + 'px'; canvas.style.height = VH * n + 'px';
  }
  addEventListener('resize', fit); fit();
  return { draw, events, particles };
})();

const Sound = (() => {
  let ac, out, noiseBuf, muted = false;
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
  function play(v, mine) {
    if (!ac || muted) return;
    const k = mine ? 1 : 0.6;
    if (v.e === 'laser') tone('sawtooth', 0.16 * k, 0.05, 1150, 800);
    if (v.e === 'shot') { if (v.k === 1) hiss(0.6 * k, 0.4, 2500, 300); else if (v.k === 2) hiss(1.1 * k, 0.25, 5000, 400); else if (v.k === 3) hiss(0.5 * k, 0.08, 6000, 900); else tone('square', 0.2 * k, 0.12, 260, 140); }
    if (v.e === 'boom') { hiss(1.6, 0.7, 1400, 60); tone('sine', 0.9, 0.4, 130, 35); }
    if (v.e === 'hurt') tone('square', 0.16, 0.09, 420, 190);
    if (v.e === 'die') { tone('sawtooth', 0.4, 0.5, 500, 60); hiss(0.7, 0.3, 1800, 200); }
    if (v.e === 'jump') tone('square', 0.08 * k, 0.09, 180, 320);
    if (v.e === 'rope') tone('triangle', 0.2 * k, 0.1, 500, 900);
    if (v.e === 'hook') tone('square', 0.12 * k, 0.04, 900, 500);
    if (v.e === 'dig') hiss(0.3 * k, 0.09, 900, 300);
    if (v.e === 'heal') tone('triangle', 0.35, 0.3, 520, 1040);
  }
  return { unlock, play, toggle() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.35; return muted; } };
})();
