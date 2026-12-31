// Blood and body parts. They stay for the whole match and pile up. Only for show: nothing here affects the game state.
'use strict';
const Gore = (() => {
  // Body parts as [x, y, width, height, colour]: m, d and l are the Leroy's own colours, R and P raw meat, K the eye.
  const PARTS = [
    [[-2, -2, 4, 3, 'm'], [-1, -3, 2, 1, 'l'], [1, -1, 1, 1, 'K'], [-2, 1, 3, 1, 'R']],
    [[-2, -1, 4, 2, 'm'], [-2, 1, 4, 1, 'd'], [2, -1, 1, 2, 'R'], [-3, -1, 1, 2, 'R']],
    [[-1, 0, 3, 2, 'd'], [-1, -1, 2, 1, 'm'], [-2, 0, 1, 2, 'R']],
    [[-3, 1, 3, 1, 'd'], [-1, 0, 2, 2, 'm'], [1, 0, 1, 2, 'R']],
    [[-1, 0, 2, 2, 'R'], [0, 1, 1, 1, 'P']],
    [[-2, 1, 4, 1, 'P'], [1, 0, 1, 1, 'R']],
  ];
  const RED = '#a3202a', PINK = '#d4626a', SHED = [0, 1, 1, 2, 3, 4, 4, 5];
  const cv = document.createElement('canvas'), cg = cv.getContext('2d');
  let W = 0, H = 0, round = -1, old, stain, img, px, drops = [], parts = [], x0, y0, x1, y1, version = 0;

  function set(i, v) {
    stain[i] = v;
    const x = i % W, y = (i / W) | 0, tone = (x * 7 + y * 13) % 5;
    px[i] = v ? ((old[i] ? v * 0.92 : v * 0.5) << 24 | 30 + tone * 2 << 16 | 18 + tone << 8 | 128 + tone * 9) >>> 0 : 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const clean = () => { x0 = y0 = 1e9; x1 = y1 = -1; };
  function reset(s) {
    W = cv.width = s.W; H = cv.height = s.H; round = s.round; old = s.t.slice(); stain = new Uint8Array(W * H);
    img = cg.createImageData(W, H); px = new Uint32Array(img.data.buffer); drops = []; parts = []; clean(); version++;
  }
  function mark(x, y, v) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; set(i, Math.min(255, stain[i] + v)); }
  function splat(x, y, r, wall) { // wall: soaks the back of the tunnel as well as the dirt
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const X = (x + i) | 0, Y = (y + j) | 0;
      if (i * i + j * j <= r * r * (0.35 + Math.random() * 0.65) && X >= 0 && Y >= 0 && X < W && Y < H && (wall || old[Y * W + X])) mark(X, Y, 90 + Math.random() * 90);
    }
  }
  function spray(x, y, n, speed) {
    for (let i = 0; i < n && drops.length < 500; i++) { const a = Math.random() * 6.283, v = Math.random() * speed; drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, z: 4 + Math.random() * 6, big: Math.random() < 0.3 }); }
  }
  const hired = o => ({ c: o.c, hair: 0, hat: 4, scarf: 3, shades: 1, bb: 0 }); // what a player's mercenary wears: their colour, with a helmet, bandana and sunglasses
  function event(v, c) { // c: colour of whoever it happened to
    if (!old) return;
    if (v.e === 'hurt') spray(v.x, v.y, Math.min(16, 2 + v.n / 5), 1.4);
    if (v.e === 'die') {
      spray(v.x, v.y, 90, 2.8); splat(v.x, v.y, 5, true);
      for (let i = 0; i < 6; i++) splat(v.x + (Math.random() - 0.5) * 24, v.y + (Math.random() - 0.5) * 18, 1 + (Math.random() * 3 | 0), true);
      for (const k of SHED) { const a = Math.random() * 6.283, q = 0.6 + Math.random() * 1.8; parts.push({ k, c, x: v.x, y: v.y - 1, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 1.1, a: Math.random() * 6.283, va: (Math.random() - 0.5) * 0.5, z: 5 + Math.random() * 5, f: Math.random() < 0.5 ? 1 : -1, rest: 0 }); }
      const most = document.body.classList.contains('touch') ? 180 : 320; if (parts.length > most) parts.splice(0, parts.length - most);
    }
    const r = v.e === 'boom' || v.e === 'bomb' || v.e === 'holy' ? v.r + 10 : v.e === 'nuke' ? 60 : 0; // blasts throw the leftovers about
    if (r) for (const p of parts) { const dx = p.x - v.x, dy = p.y - v.y, d = Math.sqrt(dx * dx + dy * dy); if (d < r) { const f = (1 - d / r) * 2.6; p.rest = 0; p.vx += dx / (d || 1) * f + (Math.random() - 0.5) * 0.6; p.vy += dy / (d || 1) * f - 1; p.va = (Math.random() - 0.5) * 0.6; } }
  }
  function step(s) { // once a tick
    if (s.W !== W || s.H !== H || s.round !== round) reset(s);
    const t = s.t; let changed = 0;
    for (let i = 0; i < t.length; i++) if (t[i] !== old[i]) { old[i] = t[i]; changed++; if (stain[i]) set(i, 0); }
    if (changed > t.length * 0.12) { reset(s); return; } // a different map
    const solid = (x, y) => x < 0 || y < 0 || x >= W || y >= H || t[(y | 0) * W + (x | 0)] !== 0;
    drops = drops.filter(d => {
      d.vy += s.map ? 0.03 : 0.06; d.x += d.vx; d.y += d.vy;
      if (d.x < 0 || d.y < 0 || d.x >= W || d.y >= H) return false;
      if (!solid(d.x, d.y)) { if (Math.random() < 0.02) mark(d.x, d.y, 110); return true; }
      mark(d.x, d.y, 170); if (d.big) { mark(d.x + 1, d.y, 110); mark(d.x, d.y + 1, 130); mark(d.x - 1, d.y, 90); }
      return false;
    });
    parts = parts.filter(p => {
      if (p.rest) { if (solid(p.x, p.y - 1)) return false; if (solid(p.x, p.y + 2)) return true; p.rest = 0; }
      p.vy = Math.min(4, p.vy + (s.map ? 0.035 : 0.07)); p.a += p.va;
      if (solid(p.x + p.vx, p.y)) { p.vx *= -0.4; p.va *= -0.7; mark(p.x + Math.sign(p.vx) * -1.5, p.y, 140); } else p.x += p.vx;
      if (solid(p.x, p.y + p.vy + (p.vy > 0 ? 2 : -2))) {
        if (Math.abs(p.vy) > 0.5) splat(p.x, p.y + Math.sign(p.vy) * 2.5, 1);
        if (p.vy > 0) { for (let n = 0; n < 5 && !solid(p.x, p.y + 2); n++) p.y += 0.5; p.vx *= 0.6; }
        p.vy *= -0.3; p.va *= 0.6;
        if (Math.abs(p.vy) < 0.25 && Math.abs(p.vx) < 0.2) { p.rest = 1; p.vx = p.vy = p.va = 0; p.a = Math.round(p.a / 1.5708) * 1.5708; splat(p.x, p.y + 2.5, 2); }
      } else p.y += p.vy;
      return true;
    });
    if (x1 >= 0) { cg.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1); clean(); version++; }
  }
  return { hired, event, step, PARTS, RED, PINK, canvas: cv, get drops() { return drops; }, get parts() { return parts; }, get stain() { return stain; }, get version() { return version; } };
})();
