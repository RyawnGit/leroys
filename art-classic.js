// Classic look: the original pixel graphics. Nothing here affects the game state.
'use strict';
const ClassicArt = (() => {
  let spot = () => [160, 100]; // where a place on the map is in the 320x200 picture just drawn
  const VW = 320, VH = 200;
  let W = 0, H = 0;
  const canvas = document.getElementById('game'), g = canvas.getContext('2d');
  const TEAM = [{ m: '#8fd14f', d: '#4f8a2c', l: '#c9f28a' }, { m: '#f2a35e', d: '#b0602c', l: '#ffd3a0' }, { m: '#6db4f2', d: '#2f6cb0', l: '#b9e0ff' }, { m: '#e07fd0', d: '#96408c', l: '#ffc4f3' },
    { m: '#e8584a', d: '#982a26', l: '#ff9a8a' }, { m: '#f0cd48', d: '#a67c1c', l: '#fff0a0' }, { m: '#a07ae0', d: '#5c3c9c', l: '#d0b4ff' }, { m: '#e8e2d4', d: '#9a9284', l: '#ffffff' }];

  // ---- terrain: repaint only pixels that changed, so rewinds just work
  const land = document.createElement('canvas'), lg = land.getContext('2d');
  let img, px, seen, noise;
  function resize(w, h) {
    W = land.width = w; H = land.height = h;
    img = lg.createImageData(W, H); px = new Uint32Array(img.data.buffer);
    seen = new Uint8Array(W * H).fill(255); noise = new Uint8Array(W * H);
    const hash = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) % 100; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      noise[y * W + x] = hash(x, y) < 22 ? 0 : hash(x >> 2, y >> 1) < 35 ? 1 : hash(x >> 4, y >> 3) < 40 ? 2 : 3;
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
  // Outfits as [x, y, width, height, colour] on the worm's own 9x10 grid. The order matches Kit.ITEMS.
  const HAIR = [
    [],
    [[1, -1, 6, 1, '#d64f8e'], [2, -2, 1, 1, '#d64f8e'], [4, -3, 1, 2, '#f79ac2'], [6, -2, 1, 1, '#d64f8e']],
    [[1, -2, 5, 2, '#6b4226'], [0, -1, 2, 4, '#6b4226'], [2, -3, 3, 1, '#8a5a36'], [5, -1, 2, 1, '#6b4226']],
    [[2, -1, 4, 1, '#e0b040'], [1, 0, 2, 2, '#e0b040'], [0, 2, 2, 5, '#d9a02c']],
    [[2, -1, 4, 1, '#33303a'], [1, 0, 2, 2, '#33303a'], [4, -2, 4, 1, '#5d5868'], [6, -1, 2, 1, '#33303a']],
  ];
  const HATS = [
    [],
    [[3, -3, 3, 1, '#fff'], [2, -2, 5, 1, '#3b4f86'], [2, -1, 5, 1, '#3b4f86'], [1, 0, 7, 1, '#e8dfca']],
    [[3, -3, 1, 1, '#8a5a36'], [5, -3, 1, 1, '#8a5a36'], [3, -2, 3, 1, '#7a4a2a'], [3, -1, 3, 1, '#2a1710'], [0, 0, 9, 1, '#7a4a2a']],
    [[2, -5, 5, 4, '#33303a'], [2, -2, 5, 1, '#d9462b'], [1, -1, 7, 1, '#33303a']],
    [[3, -2, 3, 1, '#f3cf69'], [2, -1, 5, 1, '#d9a02c'], [1, 0, 7, 1, '#d9a02c'], [6, -1, 2, 1, '#fff']],
    [[1, -3, 1, 2, '#f4ead0'], [7, -3, 1, 2, '#f4ead0'], [3, -2, 3, 1, '#b9bbb8'], [2, -1, 5, 1, '#8b93a3'], [2, 0, 5, 1, '#d9a02c']],
    [[3, -1, 3, 1, '#e26a48'], [2, 0, 5, 1, '#c93f2c'], [-1, 0, 3, 1, '#8e2a1e']],
    [[2, -4, 5, 1, '#cfe0e6'], [4, -3, 1, 1, '#93aab4'], [3, -2, 3, 1, '#e26a48'], [2, -1, 5, 1, '#c93f2c'], [2, 0, 5, 1, '#a93020']],
  ];
  const SCARVES = [
    [],
    [[2, 5, 5, 1, '#d9462b'], [0, 5, 2, 1, '#d9462b'], [-1, 6, 2, 1, '#a93020']],
    [[2, 5, 1, 1, '#4c8a52'], [3, 5, 1, 1, '#fff'], [4, 5, 1, 1, '#4c8a52'], [5, 5, 1, 1, '#fff'], [6, 5, 1, 1, '#4c8a52'], [0, 5, 2, 1, '#fff'], [-1, 6, 2, 1, '#4c8a52']],
    [[2, 5, 5, 1, '#d9462b'], [3, 6, 3, 1, '#d9462b'], [4, 7, 1, 1, '#d9462b']],
    [[2, 5, 5, 1, '#f79ac2'], [1, 6, 2, 2, '#d64f8e'], [4, 6, 2, 1, '#d64f8e']],
  ];
  const SHADES = [
    [],
    [[3, 2, 4, 2, '#111'], [2, 2, 1, 1, '#111'], [4, 2, 1, 1, '#8d88a0']],
    [[4, 2, 1, 2, '#7d3f9c'], [6, 2, 1, 2, '#7d3f9c'], [2, 2, 2, 1, '#e3b23c'], [5, 2, 1, 1, '#e3b23c']],
    [[4, 2, 3, 1, '#f0506a'], [5, 3, 1, 1, '#f0506a'], [2, 2, 2, 1, '#7d1f33']],
    [[3, 2, 2, 2, '#e0483e'], [5, 2, 2, 2, '#3aa6d6'], [2, 2, 1, 1, '#fff']],
  ];
  const SECRET = ['....www....', '.....R.....', '....RRR....', '...mmmmm...', '.WWmmmmmWW.', '.WKmmmmmKW.', '.WWmooomWW.', '..mmoommm..', 'mm.ddddd.mm'];
  const LEGS = [['m..m...m..m', '...m...m...', '...mm..mm..'], ['m...m.m...m', '....m.m....', '....mm.mm..']];
  const OX = 3, OY = 7; // room round the worm for hats and scarves
  const FIXED = { W: '#ffffff', K: '#111111', w: '#cfe0e6', R: '#c93f2c', o: '#ee8a22' };
  const full = k => k.length === 4 ? '#' + [...k.slice(1)].map(v => v + v).join('') : k;
  function shape(o, pose) { // a player as [x, y, width, height, colour, part], in drawing order. Blocks uses it too.
    const out = [];
    (o.bb ? [...SECRET, ...LEGS[pose]] : [...BODY, ...TAIL[pose]]).forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') out.push([o.bb ? x - 1 : x, o.bb ? y - 2 : y, 1, 1, ch, 'body']); }));
    if (o.bb) return out;
    for (const [part, list] of [['scarf', SCARVES[o.scarf]], ['shades', SHADES[o.shades]], ['hair', HAIR[o.hair].filter(a => !o.hat || a[1] > 0)], ['hat', HATS[o.hat]]]) for (const a of list) out.push([...a.slice(0, 4), full(a[4]), part]);
    return out;
  }
  function sprite(o, pose, face) {
    const s = document.createElement('canvas'); s.width = 15; s.height = 17;
    const q = s.getContext('2d'), c = o.bb && !o.c ? { m: '#cfe02c', d: '#93a51c' } : TEAM[o.c];
    const put = (x, y, w, h, k) => { q.fillStyle = k; q.fillRect(OX + (face > 0 ? x : 9 - x - w), OY + y, w, h); };
    for (const [x, y, w, h, k, part] of shape(o, pose)) put(x, y, w, h, part === 'body' ? FIXED[k] || c[k] : k);
    return s;
  }
  let who, sprites;
  let hired = [];
  function dress(looks) { who = looks; hired = looks.map(o => [0, 1].map(pose => [1, -1].map(face => sprite(Gore.hired(o), pose, face)))); sprites = looks.map(o => [0, 1].map(pose => [1, -1].map(face => sprite(o, pose, face)))); }
  dress([0, 1, 2, 3].map(c => ({ c, hair: 0, hat: 0, scarf: 0, shades: 0, bb: 0 })));
  const team = i => TEAM[who[i].c];
  const tall = i => { const o = who[i]; return o.bb ? 3 : o.hat ? (o.hat === 3 || o.hat === 7 ? 5 : 3) : o.hair ? 3 : 0; }; // lifts the name above the hat
  function portrait(o) {
    const e = sprite(o, 0, 1), q = e.getContext('2d');
    q.fillStyle = '#d5d9e2'; q.fillRect(OX + 6, OY + 5, 5, 1); q.fillRect(OX + 6, OY + 6, 1, 1);
    return { e, foot: 1 };
  }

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
  function burst(x, y, n, speed, colors, life) {
    for (let i = 0; i < n && bits.length < 700; i++) {
      const a = Math.random() * 6.283, v = Math.random() * speed;
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25, n: life * (0.5 + Math.random() * 0.5), c: colors[(Math.random() * colors.length) | 0] });
    }
  }
  const FIRE = ['#fff3b0', '#ffc94a', '#ff8a2b', '#d9462b', '#5a4a4a'], DUST = ['#7a4e2e', '#b27e4e', '#523220'];
  function effect(v, fresh) {
    if (v.e === 'chip') burst(v.x, v.y, 3, 0.8, DUST, 18);
    if (!fresh) return;
    if (v.e === 'holy') { burst(v.x, v.y, 160, 4.6, ['#fff6c8', '#ffd23f', ...FIRE], 55); shake = 11; }
    if (v.e === 'slow') { burst(v.x, v.y, 110, 3.4, ['#8fe3ff', '#3aa7d8', '#ffffff'], 45); shake = Math.min(5, shake + 2); }
    if (v.e === 'bye') burst(v.x, v.y, 24, 1.2, ['#fff', '#cfc7c4'], 30);
    if (v.e === 'hole') burst(v.x, v.y, 24, 2, ['#a45cff', '#e0c4ff'], 30);
    if (v.e === 'boom') { burst(v.x, v.y, 40, 2.4, FIRE, 32); burst(v.x, v.y, 20, 2, DUST, 50); shake = Math.min(6, shake + 4); }
    if (v.e === 'bomb') { burst(v.x, v.y, 16, 2.3, FIRE, 28); burst(v.x, v.y, 6, 2, DUST, 40); shake = Math.min(5, shake + 1.2); }
    if (v.e === 'raid') burst(v.x, v.y, 20, 1.6, ['#c9ab74', '#93a08f', '#7a4e2e'], 35);
    if (v.e === 'nuke') { burst(v.x, v.y, 120, 5, FIRE, 90); shake = 12; }
    if (v.e === 'pick') burst(v.x, v.y, 14, 1.2, ['#ffd23f', '#fff'], 30);
    if (v.e === 'pile') burst(v.x, v.y, 40, 2.2, ['#7a4e2e', '#b27e4e', '#523220'], 40);
    const fx = View.sparks(v); if (fx) burst(v.x, v.y, ...fx, 28); if (v.e === 'slam' || v.e === 'snap') shake = Math.min(7, shake + 4);
    if (v.e === 'scorch') { burst(v.x, v.y, 3 + (v.r >> 1), 2, ['#8fe3ff', '#ffffff', ...DUST], 26); shake = Math.min(3, shake + v.r * 0.05); }
    if (v.e === 'laser') { burst(v.x, v.y, 2, 1.1, ['#ff5a6a', '#ffd0d4', '#fff'], 12); if (Math.random() < 0.3) burst(v.x, v.y, 1, 0.9, DUST, 25); }
    if (v.e === 'heal') burst(v.x, v.y, 16, 1, ['#fff', '#7fe3a0'], 30);
  }
  function particles(s) {
    const t = s.t;
    bits = bits.filter(b => {
      b.vy += s.map ? 0.025 : 0.05; b.n--;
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
  function draw(s, me, names, note, snap, touch, big) {
    if (s.W !== W || s.H !== H) resize(s.W, s.H);
    terrain(s.t);
    const w = s.w[me], under = touch ? 0 : HUD, e = Math.round(View.edge); // phones show the HUD at the sides, and may look past the map there so nobody hides under the buttons
    const tx = Math.max(-e, Math.min(W - VW + e, w.x - VW / 2)), ty = Math.max(0, Math.min(H - VH + under, w.y - VH / 2));
    if (snap) { cx = tx; cy = ty; bits = []; }
    cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18;
    const ox = Math.max(-e, Math.min(W - VW + e, Math.round(cx + (Math.random() - 0.5) * shake))), oy = Math.max(0, Math.min(H - VH + under, Math.round(cy + (Math.random() - 0.5) * shake)));
    spot = (x, y) => [x - ox, y - oy];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#141017'; g.fillRect(0, 0, VW, VH);
    g.drawImage(land, -ox, -oy); g.drawImage(Gore.canvas, -ox, -oy);
    g.translate(-ox, -oy);

    if (s.crate) {
      const x = Math.round(s.cx), y = Math.round(s.cy);
      g.fillStyle = '#e9e4da'; g.fillRect(x - 4, y - 4, 9, 8); g.fillStyle = '#d8303a'; g.fillRect(x - 1, y - 3, 3, 6); g.fillRect(x - 3, y - 1, 7, 2);
    }
    const px = (x, y, w, h, k) => { g.fillStyle = k; g.fillRect(Math.round(x), Math.round(y), w, h); };
    for (const p of Gore.parts) { // body parts, in quarter turns so the pixels stay square
      const c = TEAM[p.c], q = Math.round(p.a / 1.5708) & 3, X = Math.round(p.x), Y = Math.round(p.y);
      for (const [x, y, w, h, k] of Gore.PARTS[p.k]) { const u = p.f > 0 ? x : -x - w, [a, b, m, n] = q === 0 ? [u, y, w, h] : q === 1 ? [-y - h, u, h, w] : q === 2 ? [-u - w, -y - h, w, h] : [y, -u - w, h, w]; px(X + a, Y + b, m, n, k === 'R' ? Gore.RED : k === 'P' ? Gore.PINK : k === 'K' ? '#111' : c[k]); }
    }
    for (const d of Gore.drops) px(d.x, d.y, d.big ? 2 : 1, 1, '#d8303a');
    for (const b of s.boxes) {
      px(b.x - 5, b.y - 5, 11, 10, '#6b4a12'); px(b.x - 4, b.y - 4, 9, 8, '#e0a92e');
      if (b.k === 1) { px(b.x - 1, b.y - 3, 3, 2, '#15101a'); px(b.x - 3, b.y + 1, 2, 2, '#15101a'); px(b.x + 2, b.y + 1, 2, 2, '#15101a'); px(b.x, b.y, 1, 1, '#15101a'); }
      else if (b.k === 2) { px(b.x, b.y - 3, 1, 2, '#d9462b'); px(b.x - 1, b.y - 1, 3, 4, '#d9462b'); px(b.x, b.y + 1, 1, 2, '#ffe07a'); }
      else if (b.k === 5) { px(b.x - 1, b.y - 3, 3, 1, '#d9462b'); px(b.x, b.y - 2, 1, 1, '#15101a'); px(b.x - 1, b.y - 1, 3, 3, '#15101a'); px(b.x, b.y + 2, 1, 1, '#15101a'); }
      else if (b.k === 4) { px(b.x - 2, b.y - 2, 5, 5, '#5a3820'); px(b.x - 3, b.y - 1, 7, 3, '#5a3820'); px(b.x - 1, b.y - 2, 2, 2, '#9a6a40'); }
      else if (b.k === 6) { px(b.x - 2, b.y - 1, 5, 4, '#fff6c8'); px(b.x, b.y - 4, 1, 3, '#d9462b'); px(b.x - 1, b.y - 3, 3, 1, '#d9462b'); }
      else if (b.k === 8) { px(b.x - 3, b.y - 3, 7, 2, '#d9462b'); px(b.x - 2, b.y - 4, 5, 1, '#d9462b'); px(b.x - 3, b.y - 1, 1, 2, '#15101a'); px(b.x + 3, b.y - 1, 1, 2, '#15101a'); px(b.x - 1, b.y + 1, 3, 3, '#4c5630'); }
      else if (b.k === 9) { px(b.x - 3, b.y - 3, 6, 6, '#3aa7d8'); px(b.x - 1, b.y - 1, 2, 2, '#fff'); }
      else if (b.k === 10) { px(b.x - 3, b.y - 3, 6, 5, '#2f8f8a'); px(b.x + 3, b.y - 1, 1, 3, '#2f8f8a'); px(b.x - 2, b.y + 2, 5, 2, '#f4f0e6'); px(b.x - 1, b.y - 2, 2, 2, '#ff5ab4'); }
      else if (b.k === 7) { px(b.x - 3, b.y - 3, 6, 6, '#7b35d6'); px(b.x - 2, b.y - 2, 4, 4, '#15101a'); }
      else { px(b.x - 3, b.y - 2, 5, 3, '#fff'); px(b.x + 2, b.y - 2, 2, 2, '#222'); px(b.x - 2, b.y + 1, 1, 2, '#222'); px(b.x + 1, b.y + 1, 1, 2, '#222'); }
    }
    for (const h of s.holes) {
      const r = View.holeSize(h);
      for (const [q, k] of [[r * 1.7, '#4a1f86'], [r * 1.4, '#a45cff'], [r, '#08040c']]) for (let y = -Math.ceil(q); y <= q; y++) { const v = Math.floor(Math.sqrt(Math.max(0, q * q - y * y))); if (v) px(h.x - v, h.y + y, v * 2 + 1, 1, k); }
      for (let i = 0; i < 9; i++) { const a = i * 0.698 + h.n * 0.09; px(h.x + Math.cos(a) * r * 1.5, h.y + Math.sin(a) * r * 1.5, 2, 2, '#e0c4ff'); }
      for (const [x, y, k] of View.swirl(h)) px(x, y, k > 0.6 ? 2 : 1, k > 0.6 ? 2 : 1, k > 0.6 ? '#e0c4ff' : '#a45cff');
    }
    for (const q of s.sheep) {
      const f = q.face; px(q.x - 4, q.y - 3, 8, 5, '#f4f0e6'); px(q.x - 3, q.y - 4, 6, 1, '#fff'); px(q.x - 3, q.y + 2, 1, 3, '#2a2428'); px(q.x + 2, q.y + 2, 1, 3, '#2a2428');
      px(q.x + (f > 0 ? 3 : -5), q.y - 4, 3, 3, '#2a2428'); px(q.x + (f > 0 ? 4 : -4), q.y - 3, 1, 1, '#fff');
      const up = !q.ground && (s.tick >> 2) & 1, bx = q.x - (f > 0 ? 4 : 1); // wings
      if (up) { px(bx, q.y - 6, 4, 2, '#bfd8ee'); px(bx - (f > 0 ? 2 : -2), q.y - 8, 4, 2, '#bfd8ee'); px(bx + 1, q.y - 4, 3, 1, '#bfd8ee'); } else { px(bx, q.y - 3, 4, 2, '#bfd8ee'); px(bx - (f > 0 ? 2 : -2), q.y - 1, 4, 2, '#bfd8ee'); }
    }
    const cw = s.W / Sim.CELL, lit = new Set(s.fire.map(f => f.at));
    for (const f of s.fire) {
      const x = (f.at % cw) * Sim.CELL, y = Math.floor(f.at / cw) * Sim.CELL, h = f.n < 40 ? f.n / 40 : 1, inside = lit.has(f.at - cw);
      for (let c = 0; c < 4; c++) {
        const r = (f.at * 7 + c * 5 + (s.tick >> 2) * 3) % 11, t = Math.round((inside ? 8 : 4 + r) * h);
        px(x + c * 2, y + 8 - t, 2, t, FIRE[2]); px(x + c * 2, y + (r % 6), 2, Math.round((1 + r % 3) * h), FIRE[1]);
      }
    }
    for (const q of s.mercs) {
      const air = !q.n, x = Math.round(q.x + (air ? Math.sin(s.tick * 0.05) * 3 : 0)), y = Math.round(q.y);
      if (air) { px(x - 6, y - 26, 12, 2, '#d9462b'); px(x - 9, y - 24, 18, 3, '#f4f0e6'); px(x - 12, y - 22, 5, 4, '#d9462b'); px(x + 7, y - 22, 5, 4, '#d9462b'); line(x - 10, y - 18, x - 2, y - 4, '#d5d9e2'); line(x + 9, y - 18, x + 2, y - 4, '#d5d9e2'); }
      g.drawImage(hired[q.o][Math.abs(q.vx) > 0.2 ? (s.tick >> 3) & 1 : 0][q.face > 0 ? 0 : 1], x - 4 - OX, y - 5 - OY); line(x + q.ax * 2, y + q.ay * 2, x + q.ax * 7, y + q.ay * 7, '#d5d9e2');
      const up = q.n ? 0 : 15; text('MERC', x, y - 20 - up, View.tag(s, q.o), 1, 0.5); bar(x - 8, y - 13 - up, 16, 1 - q.n / Sim.HIRED, '#fff');
    }
    s.w.forEach((q, i) => {
      if (q.dead) return;
      if (q.fr) {
        const open = Sim.FRIDGE - q.fr < 26 || q.fr < 14, flat = !open && q.fr < Sim.BLAST_AT && (Math.round(q.x / 14) & 1), w = flat ? 14 : 9, h = flat ? 9 : 14;
        px(q.x - w / 2 - 1, q.y - h + 4, w + 2, h + 2, '#15101a'); px(q.x - w / 2, q.y - h + 5, w, h, '#e4e6e2');
        if (open) { px(q.x - 3, q.y - 7, 6, 11, '#3b444a'); g.drawImage(sprites[i][0][q.face > 0 ? 0 : 1], Math.round(q.x) - 4 - OX, Math.round(q.y) - 6 - OY); }
        else if (flat) { px(q.x - 2, q.y - 4, 1, 9, '#9aa3a6'); px(q.x, q.y - 3, 4, 1, '#6d7577'); } else { px(q.x - 4, q.y - 4, 9, 1, '#9aa3a6'); px(q.x + 2, q.y - 2, 1, 4, '#6d7577'); }
        return;
      }
      if (q.sh) { // tin arch and sandbags, built from the ground up
        const X = Math.round(q.x), Y = Math.round(q.y) + 5, up = Math.min(1, q.sh / Sim.BUILD), top = Math.round(17 * up);
        if (up < 1) g.drawImage(sprites[i][(s.tick >> 2) & 1][q.face > 0 ? 0 : 1], X - 4 - OX, Y - 10 - OY);
        for (let r = 0; r < top; r++) { const half = r < 9 ? 11 : [11, 10, 10, 9, 8, 7, 5, 3][r - 9]; px(X - half - 1, Y - 1 - r, half * 2 + 3, 1, '#15101a'); px(X - half, Y - 1 - r, half * 2 + 1, 1, r === top - 1 ? '#c4cfbf' : '#93a08f'); for (let u = -9; u <= 9; u += 3) if (Math.abs(u) < half) px(X + u, Y - 1 - r, 1, 1, '#5d6a5c'); if (r < 10) px(X - 4, Y - 1 - r, 9, 1, '#15101a'); }
        for (const [u, v] of [[-13, 3], [-8, 3], [5, 3], [10, 3], [-11, 6], [8, 6]]) if (v <= top) { px(X + u - 1, Y - v, 5, 3, '#8b6f42'); px(X + u, Y - v, 4, 2, '#d9bd86'); }
        if (up === 1 && s.tick % 150 > 8) for (const u of [-3, 1]) { px(X + u, Y - 7, 3, 3, '#fff'); px(X + u + (Math.sin(s.tick * 0.05) > 0 ? 2 : 0), Y - 6, 1, 1, '#111'); }
        return;
      }
      const x = Math.round(q.x), y = Math.round(q.y), a = Sim.angle(q), c = Sim.cos(a), n = Sim.sin(a);
      if (q.rope && !View.slinger(q)) { line(x, y, q.rx, q.ry, '#c8b68a'); g.fillStyle = '#fff'; g.fillRect(Math.round(q.rx) - 1, Math.round(q.ry) - 1, 3, 3); }
      const shine = View.glow(q, s.tick);
      if (shine) { for (const [k, c] of [[1, 'rgba(255,170,40,.3)'], [0.75, 'rgba(255,201,61,.45)'], [0.5, 'rgba(255,240,168,.7)']]) { const r = Math.round((8 + 7 * shine.f) * k); for (let j = -r; j <= r; j++) { const h = Math.round(Math.sqrt(r * r + r * 0.6 - j * j)); px(x - h, y - 1 + j, h * 2 + 1, 1, c); } } }
      const bx = x - (q.face > 0 ? 5 : -3);
      if (q.jet) { const h = 3 + (s.tick >> 1) % 3; px(bx, y + 3, 3, h, FIRE[2]); px(bx + 1, y + 3, 1, h - 1, FIRE[1]); }
      px(bx, y - 2, 3, 5, '#8b93a3'); px(bx, y - 1, 3, 1, '#d9462b');
      if (!q.safe || s.tick % 8 < 5) { const e = sprites[i][q.walk ? (s.tick >> 3) & 1 : 0][q.face > 0 ? 0 : 1]; g.drawImage(e, x - 4 - OX, y - 5 - OY); if (shine) { g.globalAlpha = shine.f; g.drawImage(View.gold(e), x - 4 - OX, y - 5 - OY); g.globalAlpha = 1; } }
      if (q.spin) for (const u of [0, 3.1416]) {
        const t = s.tick * 0.55 + u; for (let n = 1; n < 9; n++) px(x + Math.cos(t - n * 0.15) * 18, y + Math.sin(t - n * 0.15) * 18, n < 4 ? 2 : 1, n < 4 ? 2 : 1, n < 4 ? '#fff' : '#9fd4ff');
        line(x + Math.cos(t) * 4, y + Math.sin(t) * 4, x + Math.cos(t) * 20, y + Math.sin(t) * 20, '#eef2f8'); px(x + Math.cos(t) * 4 - 1, y + Math.sin(t) * 4 - 1, 2, 2, '#ffd23f');
      }
      for (const [k, x, y] of View.held(q).map(([k, u, v]) => [k, Math.round(q.x + u * q.face), Math.round(q.y + v)])) if (k === Sim.UZIS) { line(x + c * 2, y + n * 2, x + c * 6, y + n * 6, '#5a5868', 2); line(x + c * 6, y + n * 6, x + c * 8, y + n * 8, '#d5d9e2'); px(x + c * 3.5 - n * q.face * 2, y + n * 3.5 + Math.abs(c) * 2, 1, 2, '#ffd23f'); }
      else if (k === Sim.KATANAS) for (const v of [0, 3]) { line(x + c * 3, y + v + n * 3, x + c * 13, y + v + n * 13, v ? '#aeb6c4' : '#eef2f8'); px(x + c * 3, y + v + n * 3, 1, 1, '#ffd23f'); }
      else if (k === Sim.BOOMERANG) { const f = q.face; line(x + f * 3, y - 3, x + f * 7, y - 3, '#c98a45', 2); line(x + f * 7, y - 3, x + f * 7, y + 1, '#c98a45', 2); px(x + f * 3 - 1, y - 4, 1, 2, '#d9462b'); }
      else if (k === Sim.PORTAL) { line(x + c * 2, y + n * 2, x + c * 7, y + n * 7, '#3f6f7a', 3); px(x + c * 9 - 1, y + n * 9 - 1, 2, 2, q.gate ? '#ff5ab4' : '#5fe07a'); }
      else if (k === Sim.HAMMER) { line(x + c * 1, y + n * 1, x + c * 7, y + n * 7, '#3f5f8a'); line(x + c * 8 + n * 3, y + n * 8 - c * 3, x + c * 8 - n * 5, y + n * 8 + c * 5, '#e8c890'); line(x + c * 8 + n * 3, y + n * 8 - c * 3, x + c * 8, y + n * 8, '#b5793a', 3); }
      else if (k === Sim.WEB) { line(x + c * 1, y + n * 1, x + c * 4, y + n * 4, '#6a5aa8', 2); px(x + c * 6 - 1, y + n * 6 - 1, 3, 3, '#ffffff'); }
      else if (k === Sim.FLAME) { line(x + c * 1, y + n * 1, x + c * 5, y + n * 5, '#d9462b', 3); line(x + c * 5, y + n * 5, x + c * 9, y + n * 9, '#d5d9e2'); px(x + c * 10, y + n * 10, 1, 1, '#ffc94a'); }
      else line(x + c * 2, y + n * 2, x + c * 7, y + n * 7, '#d5d9e2', k === 1 || k === 4 ? 2 : 1);
      if (q.beam) {
        for (const r of View.rays(q, 7)) { line(r.x0, r.y0, r.x1, r.y1, '#ff3048', 3); line(r.x0, r.y0, r.x1, r.y1, '#ffe3e6'); }
      }
      if (shine) for (const [u, v, z] of shine.sparks) px(u, v, z > 1.4 ? 2 : 1, z > 1.4 ? 2 : 1, '#ffe58a');
      if (i === me) { const hx = Math.round(x + c * 24), hy = Math.round(y + n * 24); g.fillStyle = '#fff'; g.fillRect(hx - 2, hy, 2, 1); g.fillRect(hx + 1, hy, 2, 1); g.fillRect(hx, hy - 2, 1, 2); g.fillRect(hx, hy + 1, 1, 2); }
      else { const up = tall(i); text(names[i], x, y - 17 - up, View.tag(s, i), 1, 0.5); bar(x - 8, y - 10 - up, 16, q.hp / Sim.MAXHP, s.teams ? View.tag(s, i) : team(i).m); }
    });
    for (const q of s.w) for (let m = q.dead || q.fr || q.sh ? null : View.kame(q, s.tick); m; m = m.next) {
      for (const [x, y] of m.sparks) px(x, y, 1, 1, '#8fe3ff');
      const ball = (x, y, r, k) => { r = Math.round(r); for (let j = -r; j <= r; j++) { const h = Math.round(Math.sqrt(r * r + r * 0.6 - j * j)); px(Math.round(x) - h, Math.round(y) + j, h * 2 + 1, 1, k); } };
      for (const [k, c] of [[1, '#2f8fff'], [0.7, '#8fe3ff'], [0.36, '#ffffff']]) { if (m.len) { line(m.x, m.y, m.x + m.c * m.len, m.y + m.n * m.len, c, Math.max(1, Math.round(m.r * k * 2))); if (!m.next) ball(m.x + m.c * m.len, m.y + m.n * m.len, m.r * 1.25 * k, c); } ball(m.x, m.y, m.r * (m.len ? 1.25 : 1) * k, c); }
    }
    for (const q of s.w) if (q.slow && !q.dead) for (const [x, y] of View.drips(q, s.tick)) px(x, y, 1, 2, '#8fe3ff');
    for (const p of s.p) {
      if (View.ours(p)) continue;
      const x = Math.round(p.x), y = Math.round(p.y);
      if (p.k === 1) { line(x, y, x - p.vx * 1.5, y - p.vy * 1.5, '#dfe3ea', 2); g.fillStyle = s.tick & 1 ? '#ffc94a' : '#ff8a2b'; g.fillRect(Math.round(x - p.vx * 2.4), Math.round(y - p.vy * 2.4), 2, 2); }
      else if (p.k === Sim.FLAME) { const z = 2 + (p.n >> 3); px(x - (z >> 1), y - (z >> 1), z, z, FIRE[p.n < 6 ? 0 : p.n < 13 ? 1 : p.n < 20 ? 2 : 3]); }
      else if (p.k === Sim.BOOMERANG) { const t = p.n * 0.5; for (const [u, k] of [[t, '#c98a45'], [t + 1.5708, '#c98a45']]) { line(x, y, x + Math.cos(u) * 5, y + Math.sin(u) * 5, k, 2); px(x + Math.cos(u) * 5, y + Math.sin(u) * 5, 2, 2, '#d9462b'); } }
      else if (p.k === Sim.CANISTER) { px(x - 2, y - 1, 5, 3, '#c93f2c'); px(x, y - 1, 1, 3, '#ffd76a'); }
      else if (p.k === Sim.CLOD) { px(x - 2, y - 2, 5, 5, '#7a4e2e'); px(x - 1, y - 2, 2, 2, '#b27e4e'); }
      else if (p.k === Sim.RELIC) { px(x - 2, y - 2, 5, 5, p.n > 100 && p.n % 10 < 5 ? '#fff' : '#ffd23f'); px(x - 2, y, 5, 1, '#fff6c8'); px(x, y - 6, 1, 4, '#ffd23f'); px(x - 1, y - 5, 3, 1, '#ffd23f'); }
      else if (p.k === Sim.TAR) { px(x - 2, y - 2, 5, 5, '#3aa7d8'); px(x - 2, y, 5, 1, '#c8f2ff'); }
      else if (p.k === Sim.VOID) { px(x - 2, y - 2, 5, 5, '#2a1840'); px(x - 2, y, 5, 1, '#b06cff'); }
      else if (p.k === 4) { g.fillStyle = p.n > 70 && p.n % 10 < 5 ? '#ff5a4a' : '#5f8f4a'; g.fillRect(x - 1, y - 1, 3, 3); }
      else line(x, y, x - p.vx * 0.6, y - p.vy * 0.6, '#ffe9a0');
    }
    for (const e of View.extras(s)) {
      if (e.x0 !== e.x1 || e.y0 !== e.y1) { line(e.x0, e.y0, e.x1, e.y1, e.c, Math.max(1, Math.round(e.w))); continue; }
      const r = Math.max(0, Math.round(e.w / 2 - 0.3)); for (let j = -r; j <= r; j++) { const h = Math.round(Math.sqrt(r * r + r * 0.6 - j * j)); px(Math.round(e.x0) - h, Math.round(e.y0) + j, h * 2 + 1, 1, e.c); }
    }
    for (const b of s.bombs) { px(b.x - 2, b.y - 7, 5, 2, '#d9462b'); px(b.x - 1, b.y - 5, 3, 1, '#2b2833'); px(b.x - 2, b.y - 4, 5, 4, '#4e4a58'); px(b.x - 1, b.y, 3, 1, '#4e4a58'); px(b.x - 1, b.y - 4, 1, 3, '#85808f'); }
    for (const k of s.nukes) for (const [r, w, c] of [[k.r - 14, 28, 'rgba(255,138,43,.35)'], [k.r - 3, 8, '#ff8a2b'], [k.r - 4, 4, '#ffe9a0']]) if (r > 0) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(k.x, k.y, r, 0, 7); g.stroke(); }
    for (const b of bits) { g.fillStyle = b.c; g.fillRect(b.x | 0, b.y | 0, 1, 1); }
    for (const r of s.raids) { // along the top of the picture, so everyone sees it
      const X = Math.round(r.x), Y = oy + 19, p = (u, v, w, h, k) => px(X + (r.dir > 0 ? u : -u - w), Y + v, w, h, k);
      p(-23, -9, 6, 8, '#15101a'); p(-24, -5, 44, 10, '#15101a'); p(-14, -7, 32, 14, '#15101a'); p(1, -12, 12, 6, '#15101a');
      p(-22, -8, 4, 7, '#4c5630'); p(-23, -4, 42, 7, '#7d8a4a'); p(-13, -6, 30, 12, '#7d8a4a'); p(-13, 3, 30, 3, '#4c5630'); p(-12, -6, 28, 1, '#aab674');
      p(2, -11, 10, 5, '#a9d3e2'); p(5, -10, 4, 4, '#8fd14f'); p(7, -9, 2, 1, '#111');
      p(-17, -2, 4, 4, '#f2efe6'); p(-16, -1, 2, 2, '#d9462b'); p(-8, 1, 12, 3, '#aab674'); p(-11, 4, 12, 3, '#4c5630');
      p(12, -4, 3, 3, '#fff'); p(14, -3, 1, 1, '#111'); p(9, 1, 9, 3, '#15101a'); for (let u = 9; u < 18; u += 2) p(u, 1, 1, 1, '#fff');
      p(19, -2, 3, 4, '#d9462b'); const h = [18, 6, 12][(s.tick >> 1) % 3]; p(22, -h / 2, 1, h, '#d5d9e2');
    }
    g.setTransform(1, 0, 0, 1, 0, 0);

    // HUD
    Hud.draw(g, { s, me, names, note, touch, big, pixel: true, text: (a, x, y, k, c, al = 'left') => { const n = Math.max(1, Math.round(k / 7)); text(a, x, Math.round(y - 2.5 * n), c, n, al === 'center' ? 0.5 : al === 'right' ? 1 : 0); }, map: (mx, my, mw, mh) => {
    g.globalAlpha = 0.75; g.drawImage(land, mx, my, mw, mh); g.globalAlpha = 1;
    s.w.forEach((v, i) => { if (!v.dead) { g.fillStyle = View.tag(s, i); g.fillRect(mx + Math.round(v.x / W * mw) - 1, my + Math.round(v.y / H * mh) - 1, 2, 2); } });
    for (const [list, k] of [[s.boxes, '#ffd23f'], [s.sheep, '#fff'], [s.holes, '#a45cff']]) for (const v of list) { g.fillStyle = k; g.fillRect(mx + Math.round(v.x / W * mw), my + Math.round(v.y / H * mh), 1, 1); }
    if (s.crate) { g.fillStyle = '#fff'; g.fillRect(mx + Math.round(s.cx / W * mw), my + Math.round(s.cy / H * mh), 1, 1); }
    } });
  }
  function start() { canvas.width = VW; canvas.height = VH; canvas.style.imageRendering = 'pixelated'; g.imageSmoothingEnabled = false; }
  return { spot: (x, y) => spot(x, y), shape, FIXED, dress, portrait, start, draw, effect, particles, pixel: true, colors: TEAM.map(c => c.m), names: TEAM.map(c => c.l), dirt: '#81542e', rock: '#707684', air: '#241b25' };
})();
