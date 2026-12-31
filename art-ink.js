// Zoomer look: rough black outlines, two-tone shading and pen hatching.
// Nothing here affects the game state.
'use strict';
const InkArt = (() => {
  let spot = () => [160, 100]; // where a place on the map is in the 320x200 picture just drawn
  const VW = 320, VH = 200, INK = '#0d0a0c';
  const S = matchMedia('(hover: none) and (pointer: coarse)').matches ? 4 : 5; // drawn pixels per game pixel
  const canvas = document.getElementById('game'), g = canvas.getContext('2d');
  const mk = (w, h) => { const e = document.createElement('canvas'); e.width = w; e.height = h; return e; };
  // each colour is [base, shade, highlight]
  const SKIN = [['#86a03e', '#4a6229', '#c3d272'], ['#cc7436', '#803c24', '#efac68'], ['#4c88b4', '#2a4f70', '#95c6e2'], ['#b8629c', '#733a63', '#e5a5d0'],
    ['#b33a2e', '#6e1c1c', '#e8755a'], ['#d3a72f', '#88611a', '#f2d472'], ['#7a5aa8', '#483070', '#ad8fd6'], ['#d9d3c4', '#948c7e', '#ffffff']];
  const NAMES = ['#c3d272', '#ffb377', '#95c6e2', '#e5a5d0', '#ff9a86', '#f7e07a', '#c4a6ea', '#ffffff'];
  const METAL = ['#77797c', '#3f4247', '#b9bbb8'], WOOD = ['#7a4a2a', '#432618', '#ad7544'], RED = ['#b23327', '#671c1c', '#e26a48'], YELLOW = ['#d9a02c', '#8a5a1c', '#f3cf69'], TEAL = ['#3f8b86', '#23504f', '#86c7b5'], GREEN = ['#5f8a4a', '#3a5a33', '#93b96b'], BONE = ['#d8c9a3', '#8f7e5f', '#f4ead0'];
  const DIRT = '#a9683a', DIRT_LO = '#744429', DIRT_HI = '#d59a5c', ROCK = '#85807a', ROCK_LO = '#55514e', ROCK_HI = '#b5afa3', AIR = '#30262c', AIR_LO = '#211a20';

  // ---- repeating textures, made once when this look is first used
  const N = 512, M = N - 1;
  let grime, hatch, marks, edgeN, inkN, grimePat, hatchPat;
  let seed = 11;
  const R = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  const hash = (a, b, k) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(k, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  function noise(cells, k) { // smooth noise that wraps, 0..255
    const out = new Uint8Array(N * N), st = cells / N;
    for (let y = 0; y < N; y++) {
      const v = y * st, j = v | 0, j2 = (j + 1) % cells; let b = v - j; b = b * b * (3 - 2 * b);
      for (let x = 0; x < N; x++) {
        const u = x * st, i = u | 0, i2 = (i + 1) % cells; let a = u - i; a = a * a * (3 - 2 * a);
        out[y * N + x] = 255 * ((hash(i, j, k) * (1 - a) + hash(i2, j, k) * a) * (1 - b) + (hash(i, j2, k) * (1 - a) + hash(i2, j2, k) * a) * b);
      }
    }
    return out;
  }
  function pen(c, x0, y0, x1, y1, w) { // a stroke that swells and tapers
    const a = Math.atan2(y1 - y0, x1 - x0) + 1.571, ox = Math.cos(a) * w, oy = Math.sin(a) * w, mx = x0 + (x1 - x0) * 0.35, my = y0 + (y1 - y0) * 0.35;
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx + ox, my + oy, x1, y1); c.quadraticCurveTo(mx - ox, my - oy, x0, y0); c.fill();
  }
  function tile(draw) {
    const e = mk(N, N), c = e.getContext('2d', { willReadFrequently: true }); c.fillStyle = INK;
    draw((x0, y0, x1, y1, w) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) if (Math.max(x0, x1) + dx > -9 && Math.min(x0, x1) + dx < N + 9 && Math.max(y0, y1) + dy > -9 && Math.min(y0, y1) + dy < N + 9) pen(c, x0 + dx, y0 + dy, x1 + dx, y1 + dy, w); });
    const d = c.getImageData(0, 0, N, N).data, m = new Uint8Array(N * N);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 90 ? 1 : 0;
    return [e, m];
  }
  function textures() {
    const a = noise(9, 3), b = noise(21, 4), c = noise(45, 5);
    grime = new Uint8Array(N * N);
    const e = mk(N, N), ec = e.getContext('2d'), im = ec.createImageData(N, N);
    for (let i = 0; i < grime.length; i++) {
      const n = (a[i] * 0.55 + b[i] * 0.28 + c[i] * 0.17) / 255;
      const v = 255 - Math.max(0, n - 0.42) * 90 - (hash(i & M, i >> 9, 5) > 0.994 ? 26 : 0);
      grime[i] = v; im.data[i * 4] = v; im.data[i * 4 + 1] = v - 1; im.data[i * 4 + 2] = v - 3; im.data[i * 4 + 3] = 255;
    }
    ec.putImageData(im, 0, 0); grimePat = ec.createPattern(e, 'repeat');
    const gap = 1.6 * S, len = 7.5 * S;
    const [he, hm] = tile(st => { for (let v = 0; v < N; v += len * 0.62) for (let u = 0; u < N; u += gap) { if (R() < 0.12) continue; const x = u + R() * gap * 0.6, y = v + R() * len * 0.5, l = len * (0.6 + R() * 0.6); st(x, y, x - l * 0.62, y + l * 0.78, S * 0.5 * (0.6 + R() * 0.6)); } });
    hatch = hm; hatchPat = ec.createPattern(he, 'repeat');
    marks = tile(st => { for (let k = 0; k < 9; k++) { const x = R() * N, y = R() * N, l = (2 + R() * 3.5) * S; st(x, y, x + l, y + l * (R() * 0.5 - 0.1), 0.55 * S); if (R() < 0.5) st(x + l * 0.4, y, x + l * 0.6, y + (1.8 + R() * 1.4) * S, 0.4 * S); } })[1];
    edgeN = noise(26, 7); inkN = noise(12, 9);
  }

  // ---- terrain. The dirt grid is smoothed into curves, tile by tile, and only where it changed.
  const T = 16, TP = T * S;
  let W = 0, H = 0, tw = 0, th = 0, seen, cls, maskDirty, paintDirty, any = false;
  let land, lg;
  const tileImg = new ImageData(TP, TP), tpx = new Uint32Array(tileImg.data.buffer);
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  const C = { ink: rgb(INK), d: rgb(DIRT), dl: rgb(DIRT_LO), dh: rgb(DIRT_HI), r: rgb(ROCK), rl: rgb(ROCK_LO), rh: rgb(ROCK_HI), a: rgb(AIR), al: rgb(AIR_LO) };
  const SOLID = 1, STONE = 2, LINE = 4; // bits in cls
  function resize(w, h) {
    W = w; H = h; tw = Math.ceil(W / T); th = Math.ceil(H / T);
    land = mk(W * S, H * S); lg = land.getContext('2d');
    seen = new Uint8Array(W * H).fill(255); cls = new Uint8Array(W * S * H * S);
    maskDirty = new Uint8Array(tw * th).fill(1); paintDirty = new Uint8Array(tw * th).fill(1); any = true;
  }
  const BL = [1 / 64, 6 / 64, 15 / 64, 20 / 64, 15 / 64, 6 / 64, 1 / 64], Q = T + 2;
  const tmpA = new Float32Array(Q * (Q + 6)), tmpB = new Float32Array(Q * (Q + 6)), fs = new Float32Array(Q * Q), fr = new Float32Array(Q * Q);
  function maskTile(t, tx, ty) {
    maskDirty[ty * tw + tx] = 0;
    const x0 = tx * T - 1, y0 = ty * T - 1;
    for (let j = 0; j < Q + 6; j++) {
      const row = Math.max(0, Math.min(H - 1, y0 + j - 3)) * W;
      for (let i = 0; i < Q; i++) {
        let a = 0, b = 0;
        for (let k = 0; k < 7; k++) { const m = t[row + Math.max(0, Math.min(W - 1, x0 + i + k - 3))]; if (m) { a += BL[k]; if (m === Sim.ROCK) b += BL[k]; } }
        tmpA[j * Q + i] = a; tmpB[j * Q + i] = b;
      }
    }
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) {
      let a = 0, b = 0;
      for (let k = 0; k < 7; k++) { a += BL[k] * tmpA[(j + k) * Q + i]; b += BL[k] * tmpB[(j + k) * Q + i]; }
      fs[j * Q + i] = a; fr[j * Q + i] = b;
    }
    const LW = W * S;
    for (let y = 0; y < TP; y++) {
      const py = ty * TP + y; if (py >= H * S) break;
      const v = (y + 0.5) / S + 0.5, j = v | 0, b = v - j;
      for (let x = 0; x < TP; x++) {
        const px = tx * TP + x, u = (x + 0.5) / S + 0.5, i = u | 0, a = u - i, z = j * Q + i, n = (py & M) * N + (px & M);
        const w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
        const f = fs[z] * w00 + fs[z + 1] * w10 + fs[z + Q] * w01 + fs[z + Q + 1] * w11;
        const edge = 0.45 + (edgeN[n] - 128) * 0.0009, w = 0.07 + inkN[n] * 0.0007;
        let c = f > edge ? SOLID : 0;
        if (f > edge - w && f < edge + w) c |= LINE;
        if (c & SOLID) {
          const r = fr[z] * w00 + fr[z + 1] * w10 + fr[z + Q] * w01 + fr[z + Q + 1] * w11;
          if (r > 0.45) c |= STONE;
          if (r > 0.45 - w && r < 0.45 + w) c |= LINE;
        }
        cls[py * LW + px] = c;
      }
    }
  }
  const O = n => Math.round(n * S / 8); // offsets were chosen at 8 pixels per game pixel
  function paintTile(t, tx, ty) {
    paintDirty[ty * tw + tx] = 0;
    for (let j = Math.max(0, ty - 1); j <= Math.min(th - 1, ty + 1); j++) for (let i = Math.max(0, tx - 1); i <= Math.min(tw - 1, tx + 1); i++) if (maskDirty[j * tw + i]) maskTile(t, i, j);
    const LW = W * S, LH = H * S;
    const at = (x, y) => cls[(y < 0 ? 0 : y >= LH ? LH - 1 : y) * LW + (x < 0 ? 0 : x >= LW ? LW - 1 : x)];
    const a7 = O(7), a14 = O(14), a32 = O(32), a10 = O(10), a17 = O(17), a20 = O(20), a30 = O(30), a16 = O(16), deep = 5 * S;
    for (let y = 0; y < TP; y++) for (let x = 0; x < TP; x++) {
      const px = tx * TP + x, py = ty * TP + y;
      if (px >= LW || py >= LH) continue;
      const c = cls[py * LW + px], n = (py & M) * N + (px & M);
      let k;
      if (c & LINE) k = C.ink;
      else if (c & STONE) k = !(at(px - a10, py - a17) & STONE) ? C.rh : !(at(px + a20, py + a30) & STONE) ? (hatch[n] ? C.ink : C.rl) : C.r;
      else if (c & SOLID) {
        k = !(at(px - a7, py - a14) & SOLID) ? C.dh : !(at(px + a14, py + a32) & SOLID) ? (hatch[n] ? C.ink : C.dl) : C.d;
        if (k === C.d && marks[((py + (px >> 9) * 197) & M) * N + ((px + (py >> 9) * 311) & M)] && (at(px - deep, py) & at(px + deep, py) & at(px, py - deep) & at(px, py + deep) & 7) === SOLID) k = C.ink;
      } else k = at(px - a16, py - a32) & SOLID ? C.al : C.a;
      const q = grime[n];
      tpx[y * TP + x] = (255 << 24 | (k[2] * q >> 8) << 16 | (k[1] * q >> 8) << 8 | k[0] * q >> 8) >>> 0;
    }
    lg.putImageData(tileImg, tx * TP, ty * TP);
  }
  let turn = 0;
  function terrain(t, vx, vy, all, busy) { // busy: lots is blowing up at once, so spend less of each frame on this
    let changed = 0;
    for (let i = 0; i < t.length; i++) if (t[i] !== seen[i]) {
      seen[i] = t[i];
      if (++changed > 60000) continue; // a whole new map
      const x = i % W, y = (i / W) | 0;
      const mx = Math.min(tw - 1, (x + 4) >> 4), my = Math.min(th - 1, (y + 4) >> 4), px = Math.min(tw - 1, (x + 9) >> 4), py = Math.min(th - 1, (y + 9) >> 4);
      for (let b = Math.max(0, (y - 4) >> 4); b <= my; b++) for (let a = Math.max(0, (x - 4) >> 4); a <= mx; a++) maskDirty[b * tw + a] = 1;
      for (let b = Math.max(0, (y - 9) >> 4); b <= py; b++) for (let a = Math.max(0, (x - 9) >> 4); a <= px; a++) paintDirty[b * tw + a] = 1;
      any = true;
    }
    if (changed > 60000) { seen.set(t); maskDirty.fill(1); paintDirty.fill(1); any = all = true; }
    if (!any) return;
    // What you can see first, then the rest of the map, a few milliseconds at a time.
    const t0 = performance.now(), x0 = vx >> 4, x1 = (vx + VW) >> 4, y0 = vy >> 4, y1 = (vy + VH) >> 4;
    let left = false;
    for (const near of [true, false]) for (let n = 0; n < th; n++) for (let i = 0; i < tw; i++) {
      const j = (n + turn) % th; // carry on from the row we got to last time
      if (!paintDirty[j * tw + i]) continue;
      if (near !== (i >= x0 && i <= x1 && j >= y0 && j <= y1)) { left = true; continue; }
      if (!(all && near) && performance.now() - t0 > (busy ? (near ? 3.5 : 1.5) : near ? 7 : 4)) { any = true; turn = near ? j : 0; return; }
      paintTile(t, i, j);
    }
    any = left && paintDirty.includes(1);
  }

  // ---- pen drawing, used once per sprite
  let c = null, lx = -1; // light comes from the upper left
  let scratch, sc;
  const P = f => { const p = new Path2D(); f(p); return p; };
  const box = (x, y, w, h, r = 0.35) => P(p => p.roundRect ? p.roundRect(x, y, w, h, r) : p.rect(x, y, w, h));
  const oval = (x, y, a, b = a) => P(p => p.ellipse(x, y, a, b, 0, 0, 7));
  const poly = (...a) => P(p => { for (let i = 0; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]); p.closePath(); });
  const fill = (p, k) => { c.fillStyle = k; c.fill(p); };
  const stroke = (x0, y0, x1, y1, w) => { c.fillStyle = INK; pen(c, x0, y0, x1, y1, w / 2); };
  function cel(p, col, { s = 1, h = 0.5, o = 0.5, lines = true } = {}) {
    const m = c.getTransform(), w = c.canvas.width, hh = c.canvas.height;
    if (scratch.width < w || scratch.height < hh) { scratch.width = Math.max(w, scratch.width); scratch.height = Math.max(hh, scratch.height); }
    c.save(); c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.lineWidth = o * 2; c.stroke(p); c.lineWidth = o * 1.7; c.translate(-lx * o * 0.55, o * 0.7); c.stroke(p); c.restore();
    const zoom = Math.max(1, Math.hypot(m.a, m.b) / S / K); // keeps the pen marks in proportion on big portraits
    for (const q of [hatchPat, grimePat]) q.setTransform(new DOMMatrix([zoom, 0, 0, zoom, 0, 0]));
    c.save(); c.clip(p);
    const wipe = (paint, dx, dy) => { // paint only the part not covered by the shape shifted by dx, dy
      sc.setTransform(1, 0, 0, 1, 0, 0); sc.globalCompositeOperation = 'source-over'; sc.clearRect(0, 0, w, hh); sc.fillStyle = paint; sc.fillRect(0, 0, w, hh);
      sc.setTransform(m); sc.translate(dx, dy); sc.globalCompositeOperation = 'destination-out'; sc.fillStyle = '#000'; sc.fill(p);
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(scratch, 0, 0, w, hh, 0, 0, w, hh); c.restore();
    };
    c.fillStyle = col[0]; c.fill(p);
    if (h) wipe(col[2], -lx * h, h);
    if (s) wipe(col[1], lx * s, -s);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = grimePat; c.fillRect(0, 0, w, hh); c.restore();
    if (s && lines) wipe(hatchPat, lx * s * 1.75, -s * 1.75);
    c.restore();
  }
  // A sprite covering x0..x1, y0..y1 in game pixels around its own origin.
  function sprite(x0, y0, x1, y1, draw, k = 1) {
    const e = mk(Math.ceil((x1 - x0) * k * S), Math.ceil((y1 - y0) * k * S));
    c = e.getContext('2d'); c.scale(k * S, k * S); c.translate(-x0, -y0); draw();
    return { e, x: x0 * k, y: y0 * k, w: e.width / S, h: e.height / S };
  }
  const Z = 0.62; // worms and guns are drawn big, then shrunk to match the classic look
  function stamp(sp, x, y, rot = 0, k = 1, flip = 1) {
    g.save(); g.translate(x, y); g.scale(flip * k, k); if (rot) g.rotate(rot); g.drawImage(sp.e, sp.x, sp.y, sp.w, sp.h); g.restore();
  }
  const GUNS = [
    () => { cel(poly(-1, -1.3, 5, -1.3, 5, 1.2, 1.4, 1.2, 1, 3.4, -1, 3.4), RED, { s: 0.7, h: 0.4 }); cel(box(5, -0.7, 5, 1.3, 0.3), YELLOW, { s: 0.4, h: 0.3 }); },
    () => { cel(box(-4.5, -1.9, 13, 3.8, 0.6), TEAL, { s: 1.1, h: 0.5 }); cel(poly(8, -1.9, 10.6, -2.9, 10.6, 2.9, 8, 1.9), METAL, { s: 0.9, h: 0.4 }); },
    () => { cel(poly(-4.6, 0.2, 0.6, -1.2, 0.6, 1.2, -4, 3.2), WOOD, { s: 0.8, h: 0.4 }); cel(box(0.2, -1.5, 9.8, 2.3, 0.4), METAL, { s: 0.8, h: 0.4 }); },
    () => { cel(box(0.6, 0.6, 2, 4.4, 0.3), YELLOW, { s: 0.6, h: 0.3 }); cel(box(-2.8, -1.7, 7.4, 3, 0.5), METAL, { s: 0.9, h: 0.4 }); cel(box(4.4, -1, 3.2, 1.5, 0.3), METAL, { s: 0.5, h: 0.3 }); fill(box(-1, -2.3, 2.6, 0.9, 0.2), INK); }, // an uzi; there are always two
    () => { cel(box(3.2, -4, 2.2, 1.8, 0.3), METAL, { s: 0.5, h: 0.3 }); cel(oval(4.3, 0.2, 2.7, 2.9), GREEN, { s: 1.1, h: 0.6 }); },
  ];
  const boomShape = (k = 1) => { cel(poly(-4.4 * k, -2.6 * k, 2.8 * k, -2.6 * k, 2.8 * k, 4.4 * k, 0.8 * k, 4.4 * k, 0.4 * k, -0.4 * k, -4.4 * k, -0.7 * k), ['#c98a45', '#8a5626', '#e8b472'], { s: 0.7, h: 0.4, o: 0.5, lines: false }); fill(poly(-4.4 * k, -2.6 * k, -2.8 * k, -2.6 * k, -2.8 * k, -0.6 * k, -4.4 * k, -0.7 * k), '#c93f2c'); fill(poly(2.8 * k, 4.4 * k, 0.8 * k, 4.4 * k, 0.7 * k, 2.9 * k, 2.8 * k, 2.9 * k), '#c93f2c'); };
  const bladeShape = (from, len, y = 0) => { cel(P(p => { p.moveTo(from, y - 0.6); p.quadraticCurveTo(from + len * 0.6, y - 0.9, from + len, y - 1.9); p.quadraticCurveTo(from + len * 0.7, y + 0.7, from, y + 0.7); p.closePath(); }), ['#eef2f8', '#a3adbd', '#ffffff'], { s: 0.5, h: 0.2, o: 0.45, lines: false }); cel(box(from - 3, y - 0.6, 2.4, 1.3, 0.3), ['#3a3236', '#221c20', '#5a4f55'], { s: 0.3, h: 0, o: 0.4, lines: false }); cel(box(from - 0.7, y - 1.6, 1, 3.3, 0.3), YELLOW, { s: 0.3, h: 0.2, o: 0.4, lines: false }); };
  GUNS.push(
    () => { cel(box(-3, -2.2, 6.4, 4.6, 1.6), RED, { s: 1.2, h: 0.5 }); cel(box(3, -1.1, 6, 2.1, 0.4), METAL, { s: 0.7, h: 0.3 }); cel(poly(8.6, -1.6, 10.8, -2.1, 10.8, 2.1, 8.6, 1.6), YELLOW, { s: 0.6, h: 0.3 }); fill(oval(11.7, 0, 1, 1), '#ff8a2b'); },
    () => { c.save(); c.translate(4.6, -0.6); boomShape(); c.restore(); },
    () => { bladeShape(2, 10.4, 2.6); bladeShape(2, 10.4, -0.6); },
    () => { for (const [r, k] of [[4.4, INK], [3.8, '#2f8fff'], [2.7, '#8fe3ff'], [1.4, '#ffffff']]) fill(oval(4.6, 0, r), k); for (const [x, y] of [[-1.6, -3], [-2.6, 0.4], [-1.2, 3.2], [10.6, -2.6], [11, 2.2]]) { fill(oval(x, y, 1.1), INK); fill(oval(x, y, 0.65), '#8fe3ff'); } },
    () => { cel(box(-4, -1.3, 12, 2.6, 0.6), ['#3f6f7a', '#24434a', '#8fc0c8'], { s: 0.8, h: 0.4 }); for (const [x, q] of [[-0.4, '#5fe07a'], [3.4, '#ff5ab4']]) { fill(oval(x, 0, 1.5, 3), INK); fill(oval(x, 0, 0.9, 2.4), q); } cel(poly(7.4, -1.4, 10.4, -3, 10.4, 3, 7.4, 1.4), METAL, { s: 0.6, h: 0.3 }); },
    () => { cel(box(-4, -0.7, 12, 1.5, 0.4), ['#3f5f8a', '#263a57', '#88a8d0'], { s: 0.5, h: 0.3 }); cel(poly(7, 2, 10, 2, 8.6, 6.6), ['#e8c890', '#a88850', '#fff0c8'], { s: 0.5, h: 0.3 }); cel(box(6.8, -2.4, 3.6, 4.8, 0.4), ['#b5793a', '#74491f', '#e8b070'], { s: 0.8, h: 0.4 }); cel(box(5.8, -5, 5.6, 2.8, 0.6), ['#d99a52', '#8f5e2a', '#ffd090'], { s: 0.8, h: 0.4 }); },
    () => { for (const [x, r] of [[-3.6, 1.2], [-1, 2], [4.6, 4.3]]) for (const [z, k] of [[r + 0.6, INK], [r, '#e8482a'], [r * 0.7, '#ffb03a'], [r * 0.35, '#fff6c8']]) fill(oval(x, 0, z), k); },
() => { cel(box(-4, -1.9, 7.4, 3.9, 1), ['#6a5aa8', '#443a70', '#a99be0'], { s: 1, h: 0.5 }); cel(box(3, -1.3, 2.4, 2.6, 0.3), METAL, { s: 0.5, h: 0.3 }); cel(oval(7.6, 0, 3), ['#ffffff', '#b9c4d6', '#ffffff'], { s: 0.9, h: 0 }); for (const y of [-1.3, 0.2, 1.6]) stroke(5.5, y, 9.6, y - 0.8, 0.4); });
  const gauntletShape = (k = 1) => { const O = { s: 0.9 * k, h: 0.5 * k, o: 0.45, lines: false }, TEAL = ['#2f8f8a', '#1d5c5a', '#7fd0c8']; cel(oval(2.8 * k, 0.4 * k, 1.3 * k, 1.9 * k), TEAL, O); cel(oval(-0.3 * k, -1 * k, 3.3 * k, 3 * k), TEAL, O); cel(box(-2.6 * k, 1.8 * k, 4.8 * k, 2 * k, 0.5), WHITE, O); fill(oval(-0.4 * k, -1.2 * k, 1.5 * k), INK); fill(oval(-0.4 * k, -1.2 * k, 1.1 * k), '#ff5ab4'); }; // a mitten with one big gem
  const WHITE = ['#e4e6e2', '#a3aaab', '#ffffff'], WOOL = ['#efe8d8', '#b9ad98', '#ffffff'];
  const sheepShape = (k = 1) => { // facing right, centred
    for (const x of [-2.6, 1.6]) cel(box(x * k, 1.6 * k, 1.3 * k, 3 * k, 0.3), ['#3a3236', '#221c20', '#5a4f55'], { s: 0.3, h: 0, o: 0.4, lines: false });
    cel(P(p => { for (const [x, y, q] of [[-3, -0.4, 2.2], [-1, -2, 2.4], [1.6, -1.6, 2.3], [2, 0.6, 2], [-0.6, 1, 2.4], [-2.8, 1, 1.9]]) { p.moveTo((x + q) * k, y * k); p.arc(x * k, y * k, q * k, 0, 7); } }), WOOL, { s: 1.1 * k, h: 0.5 * k, o: 0.5, lines: false });
    cel(oval(4.4 * k, -1.8 * k, 1.7 * k, 1.9 * k), ['#3a3236', '#221c20', '#5a4f55'], { s: 0.5, h: 0.3, o: 0.45, lines: false });
    fill(oval(4.9 * k, -2.2 * k, 0.5 * k), '#fff');
  };
  // what each special looks like in the hand
  const SPECIAL_GUNS = [
    null,
    () => { cel(box(0, -1.6, 7, 4.4, 0.6), YELLOW, { s: 1, h: 0.5 }); cel(oval(3.5, -2.2, 1.5, 1.1), RED, { s: 0.4, h: 0.3, o: 0.45 }); stroke(1, 1.4, 6, 1.4, 0.7); },
    () => { cel(box(-5, -2.4, 7.4, 4.8, 1), RED, { s: 1.2, h: 0.5 }); cel(box(2.2, -1, 7, 2, 0.4), METAL, { s: 0.6, h: 0.3 }); cel(poly(9, -1.6, 11.4, -2, 11.4, 2, 9, 1.6), YELLOW, { s: 0.6, h: 0.3 }); },
    () => { c.save(); c.translate(5.4, -0.6); sheepShape(0.85); c.restore(); },
  ];
  const clodShape = (k = 1) => { cel(P(p => { for (const [x, y, q] of [[-1.6, 0.5, 1.7], [-0.3, -0.9, 1.9], [1.5, 0.2, 1.9], [0, 0.9, 1.8]]) { p.moveTo((x + q) * k, y * k); p.arc(x * k, y * k, q * k, 0, 7); } }), [DIRT, DIRT_LO, DIRT_HI], { s: 0.9 * k, h: 0.5 * k, o: 0.5 * k, lines: false }); };
  SPECIAL_GUNS.push(() => { c.save(); c.translate(4.4, 0); clodShape(1.3); c.restore(); });
  SPECIAL_GUNS.push(() => { stroke(1.2, -2, -0.6, -6.6, 0.7); cel(box(0, -2.8, 7.4, 6, 0.8), ['#7d8a4a', '#4c5630', '#aab674'], { s: 1, h: 0.5 }); fill(oval(5, 0.2, 1.5), INK); fill(oval(2.2, -0.8, 0.8), '#e04a35'); stroke(1.4, 1.6, 3, 1.6, 0.6); }); // a field radio, to call the plane
  const relicShape = (k = 1) => { const O = { s: 0.7 * k, h: 0.4 * k, o: 0.45 * k, lines: false }; cel(box(-0.6 * k, -5.6 * k, 1.2 * k, 3.6 * k, 0.2), YELLOW, O); cel(box(-1.8 * k, -4.8 * k, 3.6 * k, 1.1 * k, 0.2), YELLOW, O); cel(oval(0, 0.4 * k, 2.6 * k, 2.6 * k), YELLOW, O); fill(box(-2.5 * k, 0, 5 * k, 0.9 * k, 0), '#fff6c8'); };
  const voidShape = (k = 1) => { cel(oval(0, 0, 2.7 * k, 2.7 * k), ['#4a2a78', '#24123e', '#7b4bb8'], { s: 0.8 * k, h: 0.4 * k, o: 0.45 * k, lines: false }); fill(box(-2.6 * k, -0.5 * k, 5.2 * k, 1 * k, 0), '#b06cff'); };
  const gooShape = (k = 1) => { cel(oval(0, 0, 2.7 * k, 2.7 * k), ['#3aa7d8', '#22708f', '#9be4ff'], { s: 0.8 * k, h: 0.4 * k, o: 0.45 * k, lines: false }); fill(box(-2.6 * k, -0.5 * k, 5.2 * k, 1 * k, 0), '#c8f2ff'); };
  const chuteShape = () => { // over the head of someone whose middle is 0,0
    for (const x of [-10, -4, 4, 10]) stroke(x, -19, x * 0.15, -3, 0.5);
    cel(P(p => { p.moveTo(-12, -17); p.bezierCurveTo(-12, -30, 12, -30, 12, -17); p.quadraticCurveTo(8, -20, 4, -17); p.quadraticCurveTo(0, -20, -4, -17); p.quadraticCurveTo(-8, -20, -12, -17); p.closePath(); }), RED, { s: 2, h: 1, o: 0.7, lines: false });
    fill(P(p => { p.moveTo(-4, -17.6); p.quadraticCurveTo(-4, -25, 0, -26.4); p.quadraticCurveTo(4, -25, 4, -17.6); p.quadraticCurveTo(0, -20, -4, -17.6); p.closePath(); }), '#f4f0e6');
  };
  for (const shape of [relicShape, voidShape, null, gooShape]) SPECIAL_GUNS.push(() => { c.save(); c.translate(4.4, 0.4); if (shape) shape(1.1); else { c.translate(0, 6.6); c.scale(0.36, 0.36); chuteShape(); } c.restore(); });
  SPECIAL_GUNS.push(() => { c.save(); c.translate(4.4, 0); gauntletShape(1); c.restore(); });
  function fridgeShape(open) {
    cel(box(-5, -9, 10, 18, 1.2), WHITE, { s: 1.6, h: 0.7, o: 0.65 });
    if (open) { fill(box(-3.7, -7.6, 7.4, 15.2, 0.6), '#3b444a'); return; }
    stroke(-4.8, -3, 4.8, -3, 0.9); cel(box(2.4, -7.2, 1, 3, 0.3), METAL, { s: 0.2, h: 0, o: 0.3, lines: false }); cel(box(2.4, -1.6, 1, 5, 0.3), METAL, { s: 0.2, h: 0, o: 0.3, lines: false });
  }
  // Spine of the worm, tail to head: x, y, thickness. Feet are at 0,0.
  const POSES = [
    [[-9.6, -2.2, 0.5], [-6.6, -1.6, 1.6], [-2.4, -2.5, 2.5], [0.2, -5.6, 3.2], [0.8, -11, 3.9]],
    [[-7.6, -2.6, 0.5], [-5.4, -2.6, 1.7], [-2, -3, 2.7], [0.3, -6, 3.2], [1.1, -11.5, 3.9]],
    [[-7, 2, 0.6], [-5, -0.8, 1.8], [-1.8, -3.4, 2.8], [0.2, -7, 3.3], [0.8, -11, 3.9]],
  ];
  function body(pts, col) {
    const cat = (a, b, d, e, t) => 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t), sm = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j <= 24; j++) { const q = n => pts[Math.max(0, Math.min(4, n))]; sm.push([0, 1, 2].map(d => cat(q(i - 1)[d], q(i)[d], q(i + 1)[d], q(i + 2)[d], j / 24))); }
    const shape = P(p => sm.forEach(s => { const r = Math.max(0.4, s[2]); p.moveTo(s[0] + r, s[1]); p.arc(s[0], s[1], r, 0, 7); }));
    cel(shape, col, { s: 1.7, h: 0.8, o: 0.6 });
    c.save(); c.clip(shape);
    for (const i of [26, 42, 58]) { const a = sm[i], b = sm[i + 1], n = Math.atan2(b[1] - a[1], b[0] - a[0]) + 1.571, x = Math.cos(n) * a[2], y = Math.sin(n) * a[2]; stroke(a[0] + x * 1.05, a[1] + y * 1.05, a[0] - x * 0.1, a[1] - y * 0.1, 0.8); }
    c.restore();
    const head = pts[4];
    fill(oval(head[0] + 1.9, head[1] - 0.9, 0.72, 1.05), INK); // just a small pupil
  }

  // ---- outfits, on top of the standing worm. The order matches Kit.ITEMS.
  const BR = ['#6b4226', '#3a2213', '#a5703f'], BLK = ['#33303a', '#1b1920', '#5d5868'], PK = ['#d64f8e', '#8a2a5c', '#f79ac2'], GOLD = ['#d9a02c', '#8a5a1c', '#f3cf69'], ORG = ['#d9742b', '#8e4217', '#f7ab62'], NAVY = ['#3b4f86', '#222e55', '#7088c4'], CR = ['#e8dfca', '#a3967c', '#ffffff'], GR = ['#4c8a52', '#2a5532', '#86c088'];
  const blobs = a => P(p => { for (const [x, y, r] of a) { p.moveTo(x + r, y); p.arc(x, y, r, 0, 7); } });
  const TRIM = { s: 0.9, h: 0.5, o: 0.6 }, FLAT = { s: 0.6, h: 0.35, o: 0.5, lines: false };
  const dome = (y = -13, top = 5.4) => P(p => { p.moveTo(-3.7, y); p.bezierCurveTo(-3.7, y - top * 1.25, 5.1, y - top * 1.25, 5.1, y); p.closePath(); });
  let spin = 0; // which way the propeller points, by pose
  const propeller = (x, y) => {
    stroke(x, y + 2.6, x, y - 0.4, 1.2);
    const w = [4.6, 2.2, 3.6][spin];
    for (const d of [-1, 1]) cel(oval(x + d * w * 0.55, y, w * 0.55, 1), ['#cfe0e6', '#93aab4', '#ffffff'], FLAT);
    fill(oval(x, y, 0.7), INK);
  };
  const HAIR = [
    () => {},
    () => cel(poly(-2.9, -12.4, -5.2, -15.4, -2.9, -15.4, -3.4, -18.6, -0.6, -17, 0.4, -20.2, 1.8, -17, 4.4, -18.8, 3.9, -15.7, 5.6, -15.4, 3.6, -13.4, 0.6, -14.2), PK, TRIM),
    () => cel(blobs([[-1, -15.2, 3.8], [-3.9, -11.2, 2.3], [-4.7, -14, 2.4], [-3.3, -17, 2.5], [-0.2, -18.4, 2.6], [2.9, -17.2, 2.4], [4.2, -15.4, 1.8]]), BR, TRIM),
    () => cel(P(p => { p.moveTo(4.4, -13.6); p.bezierCurveTo(3, -17.4, -4.4, -17.4, -4.4, -11.6); p.bezierCurveTo(-4.4, -8.5, -6.4, -6.5, -6.8, -3.4); p.quadraticCurveTo(-4.4, -2.6, -2.4, -4.2); p.bezierCurveTo(-1.4, -7, -2.4, -9, -1.4, -11.8); p.quadraticCurveTo(1, -14, 4.4, -13.6); p.closePath(); }), GOLD, TRIM),
    () => cel(P(p => { p.moveTo(-3.6, -10.8); p.bezierCurveTo(-5, -16.6, -0.6, -17.4, 1.4, -17.2); p.bezierCurveTo(3, -20.4, 8, -19.6, 7.2, -16.4); p.bezierCurveTo(6.6, -14.4, 4.6, -14.2, 3.8, -13.4); p.quadraticCurveTo(0.4, -14.6, -1.6, -12.6); p.quadraticCurveTo(-2.6, -11.8, -2.8, -10.4); p.closePath(); }), BLK, TRIM),
  ];
  const HATS = [
    () => {},
    () => { cel(oval(0.7, -19.2, 1.6), CR, FLAT); cel(dome(-13.4, 5), NAVY, TRIM); cel(box(-4.3, -14.8, 10, 2.5, 1), CR, FLAT); },
    () => { cel(P(p => { p.moveTo(-2.9, -14); p.bezierCurveTo(-3, -18, -2.6, -20.6, -0.6, -19.6); p.quadraticCurveTo(0.8, -18.6, 2, -19.6); p.bezierCurveTo(4.2, -20.6, 4.4, -18, 4.3, -14); p.closePath(); }), WOOD, TRIM); fill(box(-2.8, -15.6, 7, 1.2, 0), '#2a1710'); cel(P(p => { p.moveTo(-8, -16); p.quadraticCurveTo(-3.6, -13.4, 0.7, -14.2); p.quadraticCurveTo(5, -13.4, 9.4, -16); p.quadraticCurveTo(6.6, -11.8, 0.7, -12.2); p.quadraticCurveTo(-5.2, -11.8, -8, -16); p.closePath(); }), WOOD, FLAT); },
    () => { cel(poly(-2.9, -13.6, -3.3, -22.4, 4.7, -22.4, 4.3, -13.6), BLK, TRIM); fill(poly(-2.9, -15, -3, -17, 4.4, -17, 4.3, -15), '#b23327'); cel(oval(0.7, -13.4, 6.4, 1.3), BLK, FLAT); },
    () => { cel(dome(-13.2, 5.2), YELLOW, TRIM); cel(box(-4.6, -14, 11.4, 1.7, 0.8), YELLOW, FLAT); cel(box(3.6, -17.4, 2.8, 3, 0.7), METAL, FLAT); fill(oval(6.3, -15.9, 0.9, 1.2), '#fff8cf'); },
    () => { cel(P(p => { p.moveTo(-3, -14.4); p.quadraticCurveTo(-7.4, -14.4, -7, -20); p.quadraticCurveTo(-5.4, -17.4, -2.4, -17.6); p.closePath(); }), BONE, FLAT); cel(P(p => { p.moveTo(4.2, -14.4); p.quadraticCurveTo(8.8, -14.4, 8.4, -20); p.quadraticCurveTo(6.8, -17.4, 3.8, -17.6); p.closePath(); }), BONE, FLAT); cel(dome(-13.2, 5), METAL, TRIM); cel(box(-4.2, -14.4, 9.8, 1.8, 0.5), GOLD, FLAT); },
    () => { cel(box(-9, -14.6, 6.4, 1.5, 0.7), RED, FLAT); cel(dome(-13, 4.8), RED, TRIM); fill(oval(0.7, -17.9, 0.7, 0.4), '#e26a48'); },
    () => { propeller(0.7, -19.4); cel(dome(-13.2, 4.8), RED, TRIM); fill(oval(0.7, -17.8, 0.9, 0.5), '#e26a48'); },
  ];
  const wrap = col => cel(P(p => { p.moveTo(-3.4, -8.4); p.quadraticCurveTo(0.4, -6.6, 4.4, -8.8); p.quadraticCurveTo(5.2, -7.6, 4.2, -6.2); p.quadraticCurveTo(0.4, -4, -3.4, -5.8); p.quadraticCurveTo(-4.4, -7, -3.4, -8.4); p.closePath(); }), col, FLAT);
  const tail = () => P(p => { p.moveTo(-2.4, -7.6); p.quadraticCurveTo(-6, -8.8, -9.6, -7.2); p.lineTo(-10.2, -4.4); p.quadraticCurveTo(-6.4, -5.6, -2.6, -4.8); p.closePath(); });
  const SCARVES = [
    () => {},
    () => { cel(tail(), RED, FLAT); wrap(RED); },
    () => { cel(tail(), GR, FLAT); c.save(); c.clip(tail()); for (const x of [-9.4, -6.4, -3.6]) fill(box(x, -10, 1.4, 8, 0), '#f3e6c4'); c.restore(); wrap(GR); for (const x of [-2, 0.8, 3.2]) fill(poly(x - 0.6, -7.2, x + 0.6, -7.3, x + 0.6, -5, x - 0.6, -4.9), '#f3e6c4'); },
    () => { cel(poly(-3, -7.9, 4.8, -8.4, 2.6, -2.6), RED, TRIM); for (const [x, y] of [[0, -6.4], [2.6, -6.6], [2, -4.4]]) fill(oval(x, y, 0.45), '#fff'); cel(poly(-3, -7.8, -6, -9, -5.6, -6.2), RED, FLAT); },
    () => cel(blobs([[-3.2, -7.4, 1.7], [-1.2, -6.2, 1.8], [1.2, -6, 1.8], [3.4, -7, 1.7], [-4.4, -5.4, 1.6], [-5.2, -3.2, 1.5]]), PK, FLAT),
  ];
  const arm = k => { c.strokeStyle = k; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-2.8, -12.6); c.lineTo(1.8, -12.2); c.stroke(); };
  const SHADES = [
    () => {},
    () => { arm(INK); cel(box(3.7, -13.3, 1.8, 2.5, 0.6), BLK, FLAT); cel(box(0.7, -13.4, 3.4, 2.9, 0.8), BLK, FLAT); fill(poly(1.4, -12.9, 2.2, -12.9, 1.5, -11.2), '#8d88a0'); },
    () => { arm('#c9921f'); for (const [x, r] of [[4.7, 1.2], [2.2, 1.7]]) { cel(oval(x, -12, r, 1.7), ['#7d3f9c', '#4d2266', '#c08be0'], FLAT); c.strokeStyle = '#e3b23c'; c.lineWidth = 0.45; c.stroke(oval(x, -12, r, 1.7)); } },
    () => { arm('#7d1f33'); const heart = (x, k) => P(p => { p.moveTo(x, -10); p.bezierCurveTo(x - 3 * k, -12.2, x - 1.7 * k, -14.6, x, -13); p.bezierCurveTo(x + 1.7 * k, -14.6, x + 3 * k, -12.2, x, -10); }); cel(heart(4.8, 0.7), RED, FLAT); cel(heart(2, 1), RED, FLAT); },
    () => { arm('#f2efe6'); cel(box(3.6, -13.4, 2, 2.9, 0.2), CR, FLAT); cel(box(0.4, -13.6, 3.7, 3.2, 0.2), CR, FLAT); fill(box(1, -13, 2.5, 2, 0), '#d63a30'); fill(box(4.1, -12.9, 1.1, 1.9, 0), '#3aa6d6'); },
  ];
  // the secret one
  function secret(pose, skin) {
    const LIPS = ['#ee8a22', '#b85a12', '#ffb95c'], limb = (...a) => { for (const [w, k] of [[2.5, INK], [1.4, skin[0]]]) { c.strokeStyle = k; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(a[2], a[3], a[4], a[5]); c.lineTo(a[6], a[7]); c.stroke(); } };
    const leg = [[-2.6, 3, 0], [-0.8, 1.4, 0], [-4, 4.4, 1]][pose];
    limb(-1.8, -4.6, leg[0] - 1.4, -2.6, leg[0], -0.6 + leg[2], leg[0] + 1.6, -0.6 + leg[2]);
    limb(2.6, -4.6, leg[1] + 1.6, -2.6, leg[1], -0.6 + leg[2], leg[1] + 1.6, -0.6 + leg[2]);
    limb(-5, -9.4, -9.6, -11, -8.4, -14.6, -6.8, -15);
    limb(6, -7, 9.2, -6.4, 8.6, -3.6, 7.8, -2.8);
    c.save(); c.translate(0.4, -8.8); c.rotate(0.14);
    propeller(1, -8.2);
    cel(oval(0, 0, 6.5, 5.4), skin, { s: 1.7, h: 0.9, o: 0.6, lines: false });
    cel(P(p => { p.moveTo(-1.5, -4.6); p.bezierCurveTo(-1.4, -8, 3.4, -8, 3.5, -4.6); p.quadraticCurveTo(1, -3.8, -1.5, -4.6); p.closePath(); }), RED, FLAT);
    cel(oval(-4.5, -0.8, 2.1, 2.6), WHITE, FLAT); cel(oval(4.7, -1.4, 2.2, 2.6), WHITE, FLAT);
    fill(oval(-4.7, -0.9, 0.85, 1.15), INK); fill(oval(5, -1.5, 0.85, 1.15), INK);
    cel(P(p => { p.moveTo(-1.8, 0.8); p.bezierCurveTo(-1.6, -0.6, 0, -0.4, 0.3, 0.3); p.bezierCurveTo(1, -0.6, 2.6, -0.2, 2.2, 1); p.bezierCurveTo(1.8, 2.2, 0.4, 1.8, 0, 2.9); p.bezierCurveTo(-1.2, 3, -2, 2, -1.8, 0.8); p.closePath(); }), LIPS, FLAT);
    stroke(2.6, 4.4, 5, 2.6, 0.5); for (const [x, y] of [[3.2, 3.9], [4.2, 3.2]]) stroke(x - 0.6, y - 0.8, x + 0.5, y + 0.7, 0.45);
    c.restore();
  }
  function leroy(o, pose) {
    spin = pose;
    if (o.bb) { secret(pose, o.c ? SKIN[o.c] : ['#c3d42c', '#8a9a1c', '#e8f06a']); return; }
    body(POSES[pose], SKIN[o.c]);
    c.save(); c.translate(POSES[pose][4][0] - 0.8, POSES[pose][4][1] + 11);
    SCARVES[o.scarf](); SHADES[o.shades]();
    if (o.hat) { c.save(); c.clip(box(-12, -12.9, 24, 20, 0)); HAIR[o.hair](); c.restore(); c.translate(-0.3, -1.3); c.rotate(-0.05); HATS[o.hat](); } else HAIR[o.hair]();
    c.restore();
  }
  const burst = (r, k, n, j) => P(p => { for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, d = r * (i & 1 ? k : 1 + (R() - 0.5) * j); p.lineTo(Math.cos(a) * d, Math.sin(a) * d); } p.closePath(); });
  let clod, pack, jetFlames, wing;
  let boxes, sheep, fridges, shelter, planes, bomb, door, flames, canister, specials, cloud, relic, hollow, boomer, blade;
  let worms, hired, chute, goo, guns, rocket, grenade, puff, booms, spark, crate, hook, glows;
  const K = 1.12;
  const faces = f => [1, -1].map(face => { lx = -face; const s = f(face); lx = -1; return s; });
  const made = new Map();
  let who = [0, 1, 2, 3].map(c => ({ c, hair: 0, hat: 0, scarf: 0, shades: 0, bb: 0 }));
  function dress(looks) { // what each player is wearing
    who = looks;
    if (!ready) return;
    if (made.size > 40) made.clear();
    [worms, hired] = [looks, looks.map(Gore.hired)].map(set => set.map(o => {
      const key = JSON.stringify(o);
      if (!made.has(key)) made.set(key, POSES.map((_, p) => faces(() => sprite(-14, -26, 14, 5, () => leroy(o, p), K))));
      return made.get(key);
    }));
  }
  const tall = i => { const o = who[i]; return o.bb ? 5 : o.hat ? (o.hat === 3 ? 7 : 5) : [0, 4, 4, 1, 4][o.hair]; }; // lifts the name above the hat
  // ---- air raid
  function planeShape(turn) { // flying right; turn: where the propeller is
    const OLIVE = ['#7d8a4a', '#4c5630', '#aab674'];
    cel(poly(-21, -3, -27, -12, -21, -12, -14, -4), OLIVE, { s: 1, h: 0.6, o: 0.7 });
    cel(P(p => { p.moveTo(-24, -2); p.quadraticCurveTo(-10, -8, 8, -7.4); p.bezierCurveTo(18, -7.4, 21, -3, 21, 0); p.bezierCurveTo(21, 5, 14, 7.4, 4, 7.2); p.quadraticCurveTo(-10, 6.6, -24, 0.6); p.closePath(); }), OLIVE, { s: 2.4, h: 1, o: 0.8 });
    cel(P(p => { p.moveTo(1, -6.6); p.bezierCurveTo(2, -13, 11, -13, 13, -5.8); p.closePath(); }), ['#a9d3e2', '#6b9fb5', '#e3f5fb'], { s: 1, h: 0.6, o: 0.6, lines: false });
    cel(oval(6.4, -7.6, 2.3, 2.6), SKIN[0], { s: 0.7, h: 0.4, o: 0.4, lines: false }); fill(box(6.2, -9, 2.6, 1.5, 0.5), INK); // the pilot
    fill(P(p => { p.moveTo(9.4, 2.6); p.quadraticCurveTo(15, 4.6, 20, 1.4); p.quadraticCurveTo(16, 7.6, 9.4, 2.6); p.closePath(); }), INK); // a toothy grin
    for (let i = 0; i < 4; i++) fill(poly(11 + i * 2, 3.1 + (i < 2 ? 0.3 : -0.1 - i * 0.2), 12.8 + i * 2, 3.2 - (i > 1 ? i * 0.3 : 0), 12 + i * 2, 4.7 - (i > 2 ? 0.8 : 0)), '#fff');
    fill(oval(16, -1.6, 1.5, 1.7), '#fff'); fill(oval(16.5, -1.5, 0.7, 0.9), INK);
    cel(P(p => { p.moveTo(6, 1); p.lineTo(-7, 9); p.lineTo(-13, 9); p.lineTo(-7, 0.4); p.closePath(); }), OLIVE, { s: 1.4, h: 0.8, o: 0.7 });
    fill(oval(-13.6, -0.6, 2.4), '#f2efe6'); fill(oval(-13.6, -0.6, 1.3), '#c93f2c');
    cel(oval(22, -0.4, 1.7, 2), RED, { s: 0.5, h: 0.3, o: 0.5, lines: false });
    const h = [10, 4.5, 7.5][turn]; cel(oval(23.4, -0.4, 1, h), METAL, { s: 0.4, h: 0.3, o: 0.45, lines: false });
  }
  function bombShape() { // nose down
    cel(poly(-2.4, -5.6, 2.4, -5.6, 1, -2.2, -1, -2.2), RED, { s: 0.6, h: 0.3, o: 0.45, lines: false });
    cel(P(p => { p.moveTo(-1.2, -3); p.bezierCurveTo(-3.4, 0, -2.6, 3.6, 0, 5); p.bezierCurveTo(2.6, 3.6, 3.4, 0, 1.2, -3); p.closePath(); }), ['#4e4a58', '#2b2833', '#85808f'], { s: 1, h: 0.6, o: 0.5, lines: false });
  }
  function shelterShape() { // tin arch with sandbags; the ground is y 0
    const TIN = ['#93a08f', '#5d6a5c', '#c4cfbf'], BAG = ['#c9ab74', '#8b6f42', '#e8d19c'];
    const arch = P(p => { p.moveTo(-12, 0); p.lineTo(-12, -8); p.bezierCurveTo(-12, -20, 12, -20, 12, -8); p.lineTo(12, 0); p.closePath(); });
    cel(arch, TIN, { s: 2.6, h: 1.2, o: 0.8, lines: false });
    c.save(); c.clip(arch); for (let x = -9.6; x < 12; x += 3.2) stroke(x, 0, x * 0.94, -18, 0.55); c.restore();
    fill(P(p => { p.moveTo(-5.4, 0); p.lineTo(-5.4, -6.6); p.bezierCurveTo(-5.4, -12.4, 5.4, -12.4, 5.4, -6.6); p.lineTo(5.4, 0); p.closePath(); }), '#1d161b');
    for (const [x, y] of [[-12, -1.8], [-7.6, -1.8], [12, -1.8], [7.6, -1.8], [-10, -4.8], [10, -4.8]]) cel(oval(x, y, 2.9, 1.8), BAG, { s: 0.7, h: 0.4, o: 0.5, lines: false });
  }
  function sprites() {
    scratch = mk(8, 8); sc = scratch.getContext('2d');
    guns = GUNS.map(d => faces(() => sprite(-7, -6, 13, 6, d, K)));
    specials = SPECIAL_GUNS.map(d => d && faces(() => sprite(-8, -7, 13, 7, d, K)));
    boxes = [null, () => { fill(oval(0, 0, 0.8), INK); for (let i = 0; i < 3; i++) { const a = i * 2.094 - 1.571; fill(P(p => { p.moveTo(Math.cos(a - 0.5) * 1.2, Math.sin(a - 0.5) * 1.2); p.arc(0, 0, 3.4, a - 0.5, a + 0.5); p.arc(0, 0, 1.2, a + 0.5, a - 0.5, true); }), INK); } },
      () => { fill(P(p => { p.moveTo(0, -3.6); p.quadraticCurveTo(3.6, 0, 2.2, 2.4); p.quadraticCurveTo(0, 4, -2.2, 2.4); p.quadraticCurveTo(-3.2, 0.4, -1.2, -0.8); p.closePath(); }), '#c9341f'); fill(oval(0.1, 1.7, 1.1, 1.3), '#ffd45c'); },
      () => { c.save(); c.translate(-0.4, 0.2); sheepShape(0.55); c.restore(); },
      () => clodShape(1.05), () => { c.save(); c.scale(0.72, 0.72); bombShape(); c.restore(); }, () => { c.save(); c.translate(0, 1.2); relicShape(1.05); c.restore(); }, () => voidShape(1.3), () => { c.save(); c.translate(0, 4.8); c.scale(0.3, 0.3); chuteShape(); c.restore(); }, () => gooShape(1.3), () => gauntletShape(0.9)].map(icon => icon && sprite(-8, -8, 8, 8, () => { cel(box(-6, -5.4, 12, 11, 0.8), YELLOW, { s: 1.3, h: 0.6, o: 0.6 }); icon(); }));
    sheep = faces(() => sprite(-8, -7, 9, 7, () => sheepShape()));
    shelter = sprite(-17, -20, 17, 3, () => shelterShape());
    planes = [0, 1, 2].map(t => faces(() => sprite(-30, -14, 27, 12, () => planeShape(t))));
    bomb = sprite(-4, -7, 4, 6, () => bombShape());
    fridges = [false, true].map(o => sprite(-8, -12, 8, 12, () => fridgeShape(o)));
    door = sprite(-2, -12, 6, 12, () => { cel(box(-1, -9, 4, 18, 0.8), WHITE, { s: 0.9, h: 0.4, o: 0.6 }); });
    boomer = sprite(-6, -5, 5, 6, () => boomShape()); blade = sprite(-2, -4, 22, 3, () => bladeShape(4, 17));
    chute = sprite(-14, -30, 14, 0, () => chuteShape()); goo = sprite(-5, -5, 5, 5, () => gooShape());
    relic = sprite(-5, -7, 5, 5, () => relicShape()); hollow = sprite(-5, -5, 5, 5, () => voidShape());
    clod = sprite(-5, -5, 5, 5, () => clodShape());
    pack = faces(() => sprite(-5, -6, 5, 6, () => { for (const x of [-1.6, 1.2]) { cel(box(x - 1.3, -3.6, 2.7, 6.6, 1.2), METAL, { s: 0.7, h: 0.4, o: 0.5, lines: false }); fill(poly(x - 0.8, 3, x + 1, 3, x + 1.5, 4.6, x - 1.3, 4.6), INK); } fill(box(-2.8, -1.4, 5.4, 1.3, 0), '#c93f2c'); }));
    wing = [1, -1].map(up => sprite(-8, -7, 3, 7, () => { c.save(); c.scale(1, up); cel(P(p => { p.moveTo(1, 1); p.quadraticCurveTo(-0.5, -5, -7, -5.4); p.quadraticCurveTo(-5.4, -3.8, -6, -2.8); p.quadraticCurveTo(-4, -2, -4.4, -0.8); p.quadraticCurveTo(-2, 0.4, 1, 1); p.closePath(); }), ['#ffffff', '#c3cdd6', '#ffffff'], { s: 0.7, h: 0, o: 0.5, lines: false }); c.restore(); }));
    canister = sprite(-4, -3, 4, 3, () => { cel(box(-2.6, -1.5, 5.2, 3, 0.8), RED, { s: 0.7, h: 0.4, o: 0.45, lines: false }); fill(box(-0.6, -1.5, 1.2, 3, 0), '#f3cf69'); });
    const tongue = (w, h, sway) => P(p => { p.moveTo(-w, 3.6); p.quadraticCurveTo(-w * 1.2, -h * 0.2, sway, -h); p.quadraticCurveTo(w * 0.5, -h * 0.4, w, 3.6); p.quadraticCurveTo(0, 5, -w, 3.6); });
    flames = [-1.6, 0.4, 1.8].map(sway => sprite(-8, -12, 8, 7, () => { cel(tongue(4.8, 9, sway), ['#e8661f', '#b23c1c', '#ff9b3a'], { s: 0.9, h: 0.5, o: 0.45, lines: false }); fill(tongue(3, 5.4, sway * 0.6), '#ffc23c'); fill(tongue(1.5, 2.4, sway * 0.3), '#fff4c4'); }));
    cloud = sprite(-34, -44, 34, 12, () => {
      cel(P(p => { p.moveTo(-7, 10); p.quadraticCurveTo(-3, -6, -6, -18); p.lineTo(6, -18); p.quadraticCurveTo(3, -6, 7, 10); p.closePath(); }), ['#e8661f', '#b23c1c', '#ff9b3a'], { s: 2, h: 1, o: 0.8 });
      cel(P(p => { for (const [x, y, q] of [[-17, -22, 9], [-8, -30, 11], [6, -31, 11], [17, -23, 9], [0, -21, 11]]) { p.moveTo(x + q, y); p.arc(x, y, q, 0, 7); } }), ['#ef7a2a', '#a8371b', '#ffc05a'], { s: 3.4, h: 1.6, o: 0.8 });
    });
    rocket = sprite(-3, -3, 9, 3, () => { cel(poly(0, -2.4, 1.6, -1.2, 1.6, 1.2, 0, 2.4), RED, { s: 0.5, h: 0.3, o: 0.4, lines: false }); cel(poly(1.4, -1.4, 5, -1.4, 7.6, 0, 5, 1.4, 1.4, 1.4), METAL, { s: 0.7, h: 0.3, o: 0.45, lines: false }); });
    grenade = sprite(-4, -4, 4, 4, () => { cel(box(-0.9, -2.9, 1.8, 1.4, 0.2), METAL, { s: 0.4, h: 0.2, o: 0.4, lines: false }); cel(oval(0, 0.2, 1.9, 2.1), GREEN, { s: 0.8, h: 0.4, o: 0.45, lines: false }); });
    puff = sprite(-5, -5, 5, 5, () => cel(P(p => { for (let i = 0; i < 5; i++) { const a = i * 1.257, u = Math.cos(a) * 1.9, v = Math.sin(a) * 1.7; p.moveTo(u + 1.4, v); p.arc(u, v, 1.4, 0, 7); } p.moveTo(2, 0); p.arc(0, 0, 2, 0, 7); }), ['#c9bfae', '#8c8378', '#efe7d6'], { s: 1, h: 0.4, o: 0.42, lines: false }));
    booms = [0, 1, 2].map(() => sprite(-20, -20, 20, 20, () => { cel(burst(15, 0.66, 10, 0.3), ['#e8661f', '#b23c1c', '#ff9b3a'], { s: 1.8, h: 0.8, o: 0.6, lines: false }); fill(burst(9.6, 0.64, 9, 0.3), '#ffc23c'); fill(burst(5, 0.62, 8, 0.3), '#fff4c4'); }));
    spark = sprite(-7, -7, 7, 7, () => { cel(burst(5, 0.45, 8, 0.4), RED, { s: 0, h: 0, o: 0.45 }); fill(burst(3.2, 0.45, 8, 0.3), '#fff'); });
    crate = sprite(-6, -6, 6, 6, () => { cel(box(-4.5, -4, 9, 8, 0.6), BONE, { s: 1.2, h: 0.5 }); fill(box(-1, -2.8, 2, 5.6, 0.2), '#b23327'); fill(box(-2.8, -1, 5.6, 2, 0.2), '#b23327'); });
    hook = sprite(-3, -3, 3, 3, () => cel(oval(0, 0, 1.3), METAL, { s: 0.4, h: 0.3, o: 0.45, lines: false }));
    glows = ['255,122,40', '255,58,36'].map(k => sprite(-16, -16, 16, 16, () => { const q = c.createRadialGradient(0, 0, 0, 0, 0, 16); q.addColorStop(0, `rgba(${k},.55)`); q.addColorStop(1, `rgba(${k},0)`); c.fillStyle = q; c.fillRect(-16, -16, 32, 32); }));
  }

  // ---- body parts, made the first time each is needed
  const limbs = new Map(), MEAT = ['#b8242a', '#7a141c', '#e0474a'], thin = { s: 0.6, h: 0.3, o: 0.4, lines: false };
  function limb(k, col) {
    const key = k * 10 + col; let q = limbs.get(key); if (q) return q;
    const skin = SKIN[col];
    q = sprite(-5, -5, 5, 5, [
      () => { cel(oval(-0.4, 1.4, 2, 1.1), MEAT, thin); cel(oval(0, -0.6, 2.5, 2.3), skin, { s: 0.8, h: 0.5, o: 0.45, lines: false }); fill(oval(1.2, -0.9, 0.45, 0.65), INK); },
      () => { cel(oval(0, 0.3, 3.2, 1.3), MEAT, thin); cel(box(-2, -1.3, 4, 3, 1), skin, thin); },
      () => { cel(oval(-1.2, 0.6, 1.3, 1.2), MEAT, thin); cel(oval(0.6, 0.4, 1.9, 1.5), skin, thin); },
      () => { cel(oval(1.4, 0.8, 1, 1.2), MEAT, thin); cel(poly(-3.4, 1.9, -0.8, -0.5, 1.3, -0.4, 1.3, 2), skin, thin); },
      () => cel(oval(0, 0.7, 1.4, 1.2), MEAT, thin),
      () => cel(box(-2.4, 0.7, 4.8, 1.3, 0.6), ['#d4626a', '#a03a44', '#f0949a'], thin),
    ][k]);
    limbs.set(key, q); return q;
  }

  // ---- effects
  let bits = [], puffs = [], blasts = [], mushrooms = [], flash = 0, shake = 0;
  function scatter(x, y, n, speed, colors, life, size) {
    for (let i = 0; i < n && bits.length < 350; i++) { const a = Math.random() * 6.283, v = Math.random() * speed; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, n: life * (0.5 + Math.random() * 0.5), z: size * (0.6 + Math.random() * 0.8), c: colors[(Math.random() * colors.length) | 0] }); }
  }
  const DUST = [DIRT, DIRT_LO, DIRT_HI];
  function effect(v, fresh) {
    if (v.e === 'chip') scatter(v.x, v.y, 2, 0.8, DUST, 18, 0.9);
    if (!fresh) return;
    if (v.e === 'holy') { flash = 0.7; shake = 11; scatter(v.x, v.y, 40, 4, ['#fff6c8', '#ffd23f'], 70, 1.7); }
    if (v.e === 'slow') { scatter(v.x, v.y, 70, 3.4, ['#8fe3ff', '#3aa7d8', '#ffffff'], 50, 1.9); shake = Math.min(5, shake + 2); }
    if (v.e === 'bye') for (let i = 0; i < 4; i++) puffs.push({ x: v.x + i * 3 - 5, y: v.y - i % 2 * 4, n: 0, z: 1 });
    if (v.e === 'hole') scatter(v.x, v.y, 18, 2, ['#a45cff', '#e0c4ff'], 30, 1.1);
    if (v.e === 'boom' || v.e === 'holy') { blasts.push({ x: v.x, y: v.y, r: v.r, n: 0, i: (Math.random() * 3) | 0, a: Math.random() * 6 }); scatter(v.x, v.y, 16, 2.4, DUST, 55, 1.7); for (let i = 0; i < 5; i++) puffs.push({ x: v.x + (Math.random() - 0.5) * 16, y: v.y + (Math.random() - 0.5) * 12, n: -10 - i * 2, z: 1.5 }); shake = Math.min(6, shake + 4); }
    if (v.e === 'bomb') { blasts.push({ x: v.x, y: v.y, r: v.r, n: 0, i: v.c % 3, a: v.d }); scatter(v.x, v.y, 7, 2.2, DUST, 45, 1.7); if (v.c % 2) puffs.push({ x: v.x, y: v.y, n: -10, z: 1.5 }); shake = Math.min(5, shake + 1.2); }
    if (v.e === 'raid') scatter(v.x, v.y, 16, 1.6, ['#c9ab74', '#93a08f', ...DUST], 40, 1.4);
    if (v.e === 'nuke') { mushrooms.push({ x: v.x, y: v.y, n: 0 }); flash = 1; shake = 14; }
    if (v.e === 'pile') scatter(v.x, v.y, 26, 2, DUST, 45, 1.8);
    if (v.e === 'flame') shake = Math.min(6, shake + 2);
    if (v.e === 'pick') scatter(v.x, v.y, 10, 1.2, ['#ffd23f', '#fff'], 30, 1);
    const fx = View.sparks(v); if (fx) scatter(v.x, v.y, ...fx, 28, 1.3); if (v.e === 'slam' || v.e === 'snap') shake = Math.min(7, shake + 4);
    if (v.e === 'scorch') { scatter(v.x, v.y, 2 + (v.r >> 2), 2, ['#8fe3ff', '#ffffff', ...DUST], 26, 1.4); shake = Math.min(3, shake + v.r * 0.05); }
    if (v.e === 'laser' && Math.random() < 0.3) scatter(v.x, v.y, 1, 0.9, DUST, 26, 1.2);
    if (v.e === 'heal') scatter(v.x, v.y, 10, 1, ['#fff', '#8fd18a'], 30, 1);
  }
  function particles(s) {
    const t = s.t, w = s.W;
    for (const p of s.p) if (p.k === 1 && s.tick % 4 === 0 && p.n > 3) puffs.push({ x: p.x - p.vx * 1.5, y: p.y - p.vy * 1.5, n: 0, z: 0.7 });
    bits = bits.filter(b => {
      b.vy += s.map ? 0.025 : 0.05; b.n--;
      const nx = b.x + b.vx, ny = b.y + b.vy;
      if (t[(ny | 0) * w + (nx | 0)]) { b.vx *= 0.3; b.vy = 0; } else { b.x = nx; b.y = ny; }
      return b.n > 0;
    });
    puffs = puffs.filter(p => { p.y -= 0.08; return ++p.n < 26; }).slice(-60);
    if (s.fire.length && s.tick % 5 === 0) { const f = s.fire[(Math.random() * s.fire.length) | 0]; puffs.push({ x: (f.at % (w / Sim.CELL)) * Sim.CELL + 4, y: Math.floor(f.at / (w / Sim.CELL)) * Sim.CELL - 4, n: 0, z: 0.8 }); }
    if (s.nukes.length) shake = Math.max(shake, 5);
    flash *= 0.93; mushrooms = mushrooms.filter(m => ++m.n < 150);
    blasts = blasts.filter(b => ++b.n < 20);
    shake *= 0.85;
  }

  // ---- drawing
  function text(str, x, y, size, color, align = 'left') { Hud.smooth(g)(str, x, y, size, color, align); }
  function rect(x, y, w, h, r, k) { g.fillStyle = k; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); }
  function bar(x, y, w, h, f, k, b = 0.9) { rect(x - b, y - b, w + 2 * b, h + 2 * b, b * 1.5, INK); rect(x, y, w, h, b * 0.6, '#4a4046'); rect(x, y, w * Math.max(0, Math.min(1, f)), h, b * 0.6, k); }
  function line(k, w, x0, y0, x1, y1) { g.strokeStyle = k; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }

  const HUD = 58; // extra scroll below the map so the HUD never hides a worm
  let cx = 0, cy = 0;
  function draw(s, me, names, note, snap, touch, big) {
    if (s.W !== W || s.H !== H) resize(s.W, s.H);
    const w = s.w[me], maxX = W - VW, maxY = H - VH + (touch ? 0 : HUD), clamp = (v, m, e = 0) => Math.max(-e, Math.min(m + e, v)), e = View.edge; // e: phones may look past the map's sides, so nobody hides under the buttons
    const tx = clamp(w.x - VW / 2, maxX, e), ty = clamp(w.y - VH / 2, maxY);
    if (snap) { cx = tx; cy = ty; bits = []; puffs = []; blasts = []; mushrooms = []; flash = 0; }
    cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18;
    const near = v => Math.round(v * S) / S;
    const ox = near(clamp(cx + (Math.random() - 0.5) * shake, maxX, e)), oy = near(clamp(cy + (Math.random() - 0.5) * shake, maxY));
    spot = (x, y) => [x - ox, y - oy];
    terrain(s.t, ox, oy, snap, s.bombs.length > 0 || s.nukes.length > 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (oy + VH > H || ox < 0 || ox > maxX) { g.fillStyle = '#1a1418'; g.fillRect(0, 0, canvas.width, canvas.height); }
    g.drawImage(land, -ox * S, -oy * S);
    g.setTransform(S, 0, 0, S, -ox * S, -oy * S);
    if (Gore.canvas.width === W) g.drawImage(Gore.canvas, ox, oy, VW, Math.min(VH, H - oy), ox, oy, VW, Math.min(VH, H - oy));
    for (const p of Gore.parts) if (p.x > ox - 6 && p.x < ox + VW + 6 && p.y > oy - 6 && p.y < oy + VH + 6) stamp(limb(p.k, p.c), p.x, p.y, p.a, 0.9);
    for (const d of Gore.drops) { const z = d.big ? 1.7 : 1.1; g.fillStyle = INK; g.fillRect(d.x - z / 2 - 0.4, d.y - z / 2 - 0.4, z + 0.8, z + 0.8); g.fillStyle = '#c9242c'; g.fillRect(d.x - z / 2, d.y - z / 2, z, z); }

    for (const m of mushrooms) { g.globalAlpha = Math.min(1, (150 - m.n) / 50); stamp(cloud, m.x, m.y - m.n * 0.12, 0, Math.min(1.7, 0.3 + m.n / 26)); g.globalAlpha = 1; }
    if (s.crate) stamp(crate, s.cx, s.cy);
    for (const b of s.boxes) stamp(boxes[b.k], b.x, b.y - 0.6 + Math.sin(s.tick * 0.08) * 0.5, 0, 0.9);
    for (const q of s.w) if (!q.dead && q.rope && !View.slinger(q)) { line(INK, 1.5, q.x, q.y - 2, q.rx, q.ry); line('#c2ab7c', 0.7, q.x, q.y - 2, q.rx, q.ry); stamp(hook, q.rx, q.ry); }
    for (const p of puffs) if (p.n >= 0) stamp(puff, p.x, p.y, 0, p.z * (p.n < 4 ? 0.5 + p.n / 8 : 1 - (p.n - 4) / 24));
    if (s.fire.length) { // one body of fire: outline, orange, yellow, then tongues along the top edge
      const cw = s.W / Sim.CELL, lit = new Set(), cells = [];
      for (const f of s.fire) {
        const x = (f.at % cw) * Sim.CELL + 4, y = Math.floor(f.at / cw) * Sim.CELL + 4;
        if (lit.has(f.at) || x < ox - 12 || x > ox + VW + 12 || y < oy - 12 || y > oy + VH + 14) continue;
        lit.add(f.at);
        cells.push([x + Math.sin(f.at * 2.4 + s.tick * 0.07) * 1.2, y + Math.cos(f.at * 1.7 + s.tick * 0.09) * 1.2, Math.min(1, (Sim.BURN - f.n) / 10, f.n / 30), f.at]);
      }
      const layer = (r, dy, c) => { g.fillStyle = c; g.beginPath(); for (const [x, y, k] of cells) { g.moveTo(x + r * k, y + dy); g.arc(x, y + dy, r * k, 0, 7); } g.fill(); };
      layer(7.4, 0, INK);
      for (const [x, y, k, at] of cells) if (!lit.has(at - cw)) stamp(flames[((s.tick >> 3) + at * 7) % 3], x, y - 2, 0, k * (0.75 + (at * 13 % 5) * 0.09), at & 1 ? 1 : -1);
      layer(6.6, 0, '#e8661f');
      g.fillStyle = '#ffc23c'; g.beginPath();
      for (const [x, y, k, at] of cells) { const r = (3.2 + Math.sin(at * 5.1 + s.tick * 0.13) * 1.8) * k; if (r > 0) { g.moveTo(x + r, y + 1); g.ellipse(x, y + 1, r, r * 1.35, 0, 0, 7); } }
      g.fill();
    }
    for (const h of s.holes) {
      const r = View.holeSize(h), disc = (q, k) => { g.fillStyle = k; g.beginPath(); g.arc(h.x, h.y, q, 0, 7); g.fill(); };
      for (const [x, y, k] of View.swirl(h)) { const z = 0.8 + k * 1.3; g.fillStyle = INK; g.fillRect(x - z / 2 - 0.4, y - z / 2 - 0.4, z + 0.8, z + 0.8); g.fillStyle = k > 0.6 ? '#e0c4ff' : '#a45cff'; g.fillRect(x - z / 2, y - z / 2, z, z); }
      disc(r * 1.8, INK); disc(r * 1.7, '#4a1f86'); disc(r * 1.4, '#a45cff');
      g.strokeStyle = '#e0c4ff'; g.lineWidth = 0.9; for (let i = 0; i < 3; i++) { const a = i * 2.094 + h.n * 0.09; g.beginPath(); g.arc(h.x, h.y, r * 1.5, a, a + 1.1); g.stroke(); }
      disc(r, '#08040c');
    }
    s.w.forEach((q, i) => {
      if (q.dead || (q.safe && s.tick % 8 >= 5)) return;
      if (q.fr) { // the nuke fridge: climb in, door shuts, bang, tumble, climb out
        const age = Sim.FRIDGE - q.fr, open = age < 26 || q.fr < 14, spin = q.fr < Sim.BLAST_AT ? (Math.round(q.x / 14) & 1) * 1.5708 : age > 34 ? Math.sin(s.tick) * 0.05 : 0;
        stamp(fridges[open ? 1 : 0], q.x, q.y - 2.4, open ? 0 : spin, 0.8);
        if (open) { stamp(worms[i][0][q.face > 0 ? 0 : 1], q.x + (age < 26 ? (1 - age / 26) * -7 * q.face : 0), q.y + 4.4, 0, Z, q.face); stamp(door, q.x + 4.8, q.y - 2.4, 0, 0.8); }
        return;
      }
      if (q.sh) { // the shelter goes up from the ground, then only the eyes show
        const up = Math.min(1, q.sh / Sim.BUILD), y = q.y + 5;
        if (up < 1) stamp(worms[i][(s.tick >> 2) & 1][q.face > 0 ? 0 : 1], q.x, y, 0, Z, q.face);
        g.save(); g.beginPath(); g.rect(q.x - 20, y - 21 * up, 40, 21 * up + 4); g.clip(); stamp(shelter, q.x, y); g.restore();
        if (up === 1 && s.tick % 150 > 8) for (const d of [-1.9, 1.9]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(q.x + d, y - 6.4, 1.45, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(q.x + d + Math.sin(s.tick * 0.05) * 0.6, y - 6.7, 0.7, 0, 7); g.fill(); }
        return;
      }
      const f = q.face > 0 ? 0 : 1, air = !q.ground, pose = air ? 2 : q.walk && (s.tick >> 3) & 1 ? 1 : 0;
      const shine = View.glow(q, s.tick);
      if (shine) for (const [k, c] of [[1, 'rgba(255,170,40,.32)'], [0.76, 'rgba(255,201,61,.5)'], [0.5, 'rgba(255,240,168,.8)']]) { g.fillStyle = c; g.beginPath(); g.arc(q.x, q.y - 1, (9 + 8 * shine.f) * k, 0, 7); g.fill(); }
      const bx = q.x - q.face * 3.9, by = q.y + (air ? -0.6 : 0.4);
      stamp(pack[f], bx, by, 0, 0.68, q.face);
      stamp(worms[i][pose][f], q.x, q.y + (air ? 4.4 : 5), 0, Z, q.face);
      if (shine) { g.globalAlpha = shine.f; stamp({ ...worms[i][pose][f], e: View.gold(worms[i][pose][f].e) }, q.x, q.y + (air ? 4.4 : 5), 0, Z, q.face); g.globalAlpha = 1; }
      if (q.jet) { const h = 6 + (s.tick * 7 % 5) * 0.7; for (const [w, len, k] of [[2.7, h + 1.4, INK], [1.9, h, '#ff9b3a'], [1, h * 0.6, '#fff4c4']]) { g.fillStyle = k; g.beginPath(); g.moveTo(bx - w, by + 2); g.quadraticCurveTo(bx - w * 0.6, by + 2 + len * 0.6, bx, by + 2 + len); g.quadraticCurveTo(bx + w * 0.6, by + 2 + len * 0.6, bx + w, by + 2); g.fill(); } }
      if (q.spin) for (const u of [0, 3.1416]) {
        const t = s.tick * 0.55 + u; g.lineCap = 'round';
        for (const [w, k] of [[4.6, INK], [3.2, '#9fd4ff'], [1.4, '#ffffff']]) { g.strokeStyle = k; g.lineWidth = w; g.beginPath(); g.arc(q.x, q.y, 18, t - 1.1, t - 0.1); g.stroke(); }
        stamp(blade, q.x, q.y, t, 1);
      }
      for (const [k, u, v] of View.held(q)) stamp((k >= Sim.SLOT ? specials[q.sp || 1] : guns[k])[f], q.x + q.face * (0.9 + u), q.y + 0.6 + v, q.aim / 512 * 6.283185, Z, q.face);
      if (shine) for (const [u, v, z] of shine.sparks) { g.fillStyle = INK; g.fillRect(u - z / 2 - 0.4, v - z / 2 - 0.4, z + 0.8, z + 0.8); g.fillStyle = '#ffe58a'; g.fillRect(u - z / 2, v - z / 2, z, z); }
    });
    for (const q of s.mercs) {
      const air = !q.n, x = q.x + (air ? Math.sin(s.tick * 0.05) * 3 : 0), f = q.face > 0 ? 0 : 1;
      if (air) stamp(chute, x, q.y);
      stamp(hired[q.o][!q.ground ? 2 : Math.abs(q.vx) > 0.2 && (s.tick >> 3) & 1 ? 1 : 0][f], x, q.y + 5, 0, Z, q.face);
      stamp(guns[3][f], x + q.face * 0.9, q.y + 0.6, Math.atan2(q.ay, Math.abs(q.ax)), Z, q.face);
    }
    for (const q of s.w) if (q.slow && !q.dead) for (const [x, y] of View.drips(q, s.tick)) { g.fillStyle = INK; g.fillRect(x - 1.1, y - 1.4, 2.2, 2.8); g.fillStyle = '#8fe3ff'; g.fillRect(x - 0.7, y - 1, 1.4, 2); }
    const flapping = q => q.ground ? 1 : (s.tick >> 2) & 1 ? 0 : 1; // folded down on the ground, beating in the air
    for (const q of s.sheep) stamp(sheep[q.face > 0 ? 0 : 1], q.x, q.y + (q.ground ? 0 : -0.6), q.ground ? 0 : Math.max(-0.4, Math.min(0.4, q.vy * 0.15)), 0.85, q.face);
    for (const q of s.sheep) stamp(wing[flapping(q)], q.x - q.face * 0.4, q.y - (q.ground ? 1.4 : 2.2), 0, 0.85, q.face);
    for (const q of s.w) if (q.beam) {
      const rays = View.rays(q, 8), { x1, y1 } = rays[rays.length - 1];
      g.globalCompositeOperation = 'lighter'; for (const r of rays) { line('rgba(255,42,28,.14)', 9, r.x0, r.y0, r.x1, r.y1); line('rgba(255,42,28,.24)', 5.5, r.x0, r.y0, r.x1, r.y1); } stamp(glows[1], x1, y1); g.globalCompositeOperation = 'source-over';
      for (const [k, w] of [[INK, 2.7], ['#ee2f22', 1.8], ['#fff', 0.65]]) for (const r of rays) line(k, w, r.x0, r.y0, r.x1, r.y1);
      stamp(spark, x1, y1, s.tick * 0.7, 0.85 + (s.tick & 1) * 0.25);
    }
    for (const q of s.w) for (let m = q.dead || q.fr || q.sh ? null : View.kame(q, s.tick); m; m = m.next) {
      const x1 = m.x + m.c * m.len, y1 = m.y + m.n * m.len, disc = (x, y, r, k) => { g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      for (const [x, y] of m.sparks) { disc(x, y, 1.2, INK); disc(x, y, 0.75, '#8fe3ff'); }
      g.globalCompositeOperation = 'lighter'; disc(m.x, m.y, m.r * 2.2, 'rgba(47,143,255,.22)'); if (m.len) line('rgba(47,143,255,.2)', m.r * 3.2, m.x, m.y, x1, y1); g.globalCompositeOperation = 'source-over';
      for (const [k, grow, c] of [[1, 0.8, INK], [1, 0, '#2f8fff'], [0.7, 0, '#8fe3ff'], [0.36, 0, '#ffffff']]) { if (m.len) { line(c, 2 * (m.r * k + grow), m.x, m.y, x1, y1); if (!m.next) disc(x1, y1, m.r * 1.25 * k + grow, c); } disc(m.x, m.y, m.r * (m.len ? 1.25 : 1) * k + grow, c); }
    }
    { const lit = s.p.filter(p => p.k === Sim.FLAME); // flames share one outline
      for (const [grow, size, k] of [[0.8, 1, INK], [0, 1, '#e8661f'], [0, 0.62, '#ffc23c'], [0, 0.3, '#fff4c4']]) { g.fillStyle = k; g.beginPath(); for (const p of lit) { const r = (1.2 + p.n * 0.16) * size + grow; g.moveTo(p.x + r, p.y); g.arc(p.x, p.y, r, 0, 7); } g.fill(); } }
    { const list = View.extras(s); for (const pass of [0, 1]) for (const e of list) { const w = pass ? e.w : e.w + (e.w < 0.8 ? 0.6 : 1.5), k = pass ? e.c : INK; if (e.x0 === e.x1 && e.y0 === e.y1) { g.fillStyle = k; g.beginPath(); g.arc(e.x0, e.y0, w / 2, 0, 7); g.fill(); } else line(k, w, e.x0, e.y0, e.x1, e.y1); } }
    for (const p of s.p) {
      if (View.ours(p)) continue;
      const a = Math.atan2(p.vy, p.vx);
      if (p.k === 1) { stamp(spark, p.x - Math.cos(a) * 2, p.y - Math.sin(a) * 2, s.tick, 0.36 + (s.tick & 1) * 0.1); stamp(rocket, p.x - Math.cos(a) * 3, p.y - Math.sin(a) * 3, a, 0.75); }
      else if (p.k === Sim.FLAME) {}
      else if (p.k === Sim.BOOMERANG) stamp(boomer, p.x, p.y, p.n * 0.5, 1.1);
      else if (p.k === Sim.CANISTER) stamp(canister, p.x, p.y, p.n * 0.2, 0.9);
      else if (p.k === Sim.CLOD) stamp(clod, p.x, p.y, p.n * 0.15, 0.9);
      else if (p.k === Sim.RELIC) { stamp(relic, p.x, p.y, 0, 0.9); if (p.n > 100 && p.n % 10 < 5) stamp(spark, p.x, p.y - 5, 0, 0.4); }
      else if (p.k === Sim.TAR) stamp(goo, p.x, p.y, p.n * 0.12, 0.9);
      else if (p.k === Sim.VOID) stamp(hollow, p.x, p.y, p.n * 0.12, 0.9);
      else if (p.k === 4) { stamp(grenade, p.x, p.y, p.n * 0.12 * Math.sign(p.vx || 1), 0.8); if (p.n > 70 && p.n % 10 < 5) stamp(spark, p.x, p.y - 2, 0, 0.35); }
      else { const x = p.x - p.vx * 0.7, y = p.y - p.vy * 0.7; line(INK, 1.5, p.x, p.y, x, y); line('#ffd978', 0.7, p.x, p.y, x, y); }
    }
    for (const b of s.bombs) stamp(bomb, b.x, b.y - 3, 0, 0.8);
    for (const k of s.nukes) { // the wave front
      const ring = (r, w, c) => { if (r <= 0) return; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(k.x, k.y, r, 0, 7); g.stroke(); };
      ring(k.r - 14, 30, 'rgba(255,155,58,.35)'); ring(k.r - 3, 12, INK); ring(k.r - 3, 9.5, '#e8661f'); ring(k.r - 4, 6, '#ffc23c'); ring(k.r - 5, 2.6, '#fff4c4');
    }
    for (const b of blasts) {
      const f = b.n / 20, k = b.r / 15 * (b.n < 5 ? 0.45 + b.n * 0.13 : 1.1 * (1 - ((b.n - 5) / 15) ** 2));
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - f; stamp(glows[0], b.x, b.y, 0, b.r / 6.5); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (k > 0.05) stamp(booms[b.i], b.x, b.y, b.a, k);
    }
    for (const pass of [0, 1]) for (const b of bits) { const z = b.z + (pass ? 0 : 0.8); g.fillStyle = pass ? b.c : INK; g.fillRect(b.x - z / 2, b.y - z / 2, z, z); }
    s.w.forEach((q, i) => {
      if (q.dead) return;
      if (i !== me) { const up = tall(i); text(names[i].toUpperCase(), q.x, q.y - 14.5 - up, 5, View.tag(s, i), 'center'); bar(q.x - 8, q.y - 10 - up, 16, 1.6, q.hp / Sim.MAXHP, s.teams ? View.tag(s, i) : SKIN[who[i].c][0], 0.6); return; }
      const a = Sim.angle(q), x = q.x + Sim.cos(a) * 24, y = q.y + Sim.sin(a) * 24;
      for (const [k, z] of [[INK, 1.5], ['#fff', 0.7]]) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(k, z, x + u * 1.3, y + v * 1.3, x + u * 2.8, y + v * 2.8);
    });

    for (const q of s.mercs) { const up = q.n ? 0 : 15; text('MERC', q.x, q.y - 20 - up, 5, View.tag(s, q.o), 'center'); bar(q.x - 8, q.y - 15.5 - up, 16, 1.6, 1 - q.n / Sim.HIRED, '#fff', 0.6); }
    for (const r of s.raids) stamp(planes[(s.tick >> 1) % 3][r.dir > 0 ? 0 : 1], r.x, oy + 19 + Math.sin(s.tick * 0.09) * 1.5, 0, 1, r.dir); // always along the top of the picture, so everyone sees it

    // HUD
    g.setTransform(S, 0, 0, S, 0, 0);
    if (flash > 0.02) { g.fillStyle = `rgba(255,246,214,${flash * 0.85})`; g.fillRect(0, 0, VW, VH); }
    Hud.draw(g, { s, me, names, note, touch, big, text, map: (x, y, a, b) => View.minimap(g, s, x, y, a, b) });
  }
  let ready = false;
  function start() {
    canvas.width = VW * S; canvas.height = VH * S; canvas.style.imageRendering = 'auto'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    prepare();
  }
  function prepare() { if (!ready) { textures(); sprites(); ready = true; dress(who); } }
  // For the customise screen: the player, large, holding their first weapon. foot is how far down the ground is.
  function portrait(o, gun) {
    prepare();
    return { e: sprite(-14, -26, 14, 5, () => { leroy(o, 0); c.save(); c.translate(1.4, o.bb ? -4 : -5.8); GUNS[gun](); if (gun === Sim.UZIS) { c.translate(-1.6, 3.4); GUNS[gun](); } c.restore(); }, 3.2).e, foot: 0.85 };
  }
  let pair = null;
  function gunIcon(k) {
    prepare(); const one = guns[k][0].e; if (k !== Sim.UZIS) return one;
    if (!pair) { pair = document.createElement('canvas'); pair.width = one.width; pair.height = one.height; const p = pair.getContext('2d'), z = 0.8; for (const [x, y] of [[0.2, -0.02], [0, 0.2]]) p.drawImage(one, one.width * x, one.height * y, one.width * z, one.height * z); }
    return pair;
  }
  const gunSprite = w => w.sel >= Sim.SLOT ? specials[w.sp || 1][0] : { e: gunIcon(w.sel) };
  return { spot: (x, y) => spot(x, y), dress, portrait, gunIcon, start, draw, effect, particles, gunSprite, colors: SKIN.map(k => k[0]), names: NAMES, dirt: DIRT, rock: ROCK, air: '#3d3138' };
})();
