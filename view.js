// Picks the look (blocks, zoomer or classic), sizes the picture, and runs the phone side panels.
'use strict';
const View = (() => {
  const LOOKS = { blocks: BlocksArt, ink: InkArt, classic: ClassicArt };
  const canvas = document.getElementById('game'), $ = id => document.getElementById(id);
  const mini = document.createElement('canvas'), mg = mini.getContext('2d');
  let look = 'ink', art = InkArt, fresh = true, img, seen, colors, shown = {}, who = null;
  try { const l = localStorage.getItem('leroys-look'); if (l in LOOKS) look = l; } catch {}

  function setLook(name) {
    look = name; art = LOOKS[name]; art.start(); if (who) art.dress(who); fresh = true; seen = null; shown = {};
    document.body.dataset.look = name;
    for (const b of document.querySelectorAll('[data-look-btn]')) b.setAttribute('aria-pressed', b.dataset.lookBtn === name);
    fit();
  }
  function choose(name) { setLook(name); try { localStorage.setItem('leroys-look', name); } catch {} }

  function dress(looks) { who = looks; art.dress(looks); }
  const landscape = () => innerWidth > innerHeight;
  // Teams: each has its own colour for scores, names and dots. Without teams everyone goes by their Leroy's colour.
  const SIDES = [{ name: 'RED TEAM', c: '#ff7a6b' }, { name: 'BLUE TEAM', c: '#74b8ff' }];
  const tag = (s, i) => s.teams ? SIDES[s.w[i].team].c : art.names[who[i].c];
  const board = (s, names) => s.teams ? SIDES.map((t, k) => ({ name: names.filter((_, i) => s.w[i].team === k && !s.w[i].gone).join(' + ') || t.name, score: s.score[k], c: t.c, gone: 0 }))
    : s.w.map((w, i) => ({ name: names[i], score: w.gone ? 'LEFT' : w.kills, c: w.gone ? '#8a7f8a' : tag(s, i), gone: w.gone }));
  const winner = (s, names) => ({ name: s.teams ? SIDES[s.w[s.winner].team].name : names[s.winner], c: tag(s, s.winner) });
  function swirl(h) { // bits being dragged into a black hole: where they are, and how near (0 to 1)
    return Array.from({ length: 44 }, (_, k) => { const near = (k * 0.381 + h.n / 70) % 1, r = 6 + (Sim.GRASP - 6) * (1 - near) ** 1.5, a = k * 2.4 + near * 3.4 + h.n * 0.01; return [h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, near]; });
  }
  const holeSize = h => Math.min(1, h.n / 20) * (7 + h.n / 50) * (h.n > Sim.PULL - 20 ? 1 + (h.n - Sim.PULL + 20) / 16 * (h.n % 4 < 2 ? 1 : 0.4) : 1);
  const drips = (q, tick) => Array.from({ length: 7 }, (_, k) => [q.x + (k * 5) % 11 - 5, q.y - 7 + (tick / 4 + k * 5) % 14]); // goo on someone who is slowed
  // Kamehameha: the ball in the hands (r: its size), the sparks it draws in, and the beam once it is let go (len). Null if there is nothing to show.
  function kame(q, tick) {
    if (!q.blast && (!holds(q, Sim.KAME) || q.re[Sim.KAME] || q.beam)) return null;
    const a = Sim.angle(q), c = Sim.cos(a), n = Sim.sin(a), out = r => ({ c, n, r, x: q.x + c * (5 + r), y: q.y + n * (5 + r) }); // held out in front, so it never hides who is holding it
    if (q.blast) { const m = out(Sim.girth(q.pow) * Math.min(1, (Sim.BEAM - q.blast + 1) / 3, q.blast / 6) * (tick & 1 ? 1 : 0.92)); const bent = q.bend && q.bend < q.reach; return { ...m, len: Math.max(0, (bent ? q.bend : q.reach) - 5 - m.r), sparks: [], next: bent ? { x: q.ux, y: q.uy, c: q.uc, n: q.un, r: m.r, len: q.reach - q.bend, sparks: [] } : null }; }
    const f = q.chg / Sim.CHARGE, full = f === 1 && tick % 8 < 4;
    const m = out(1.1 + 4 * f), { x, y } = m; m.r += (q.chg ? Math.sin(tick * 0.6) * 0.35 : 0) + (full ? 0.8 : 0);
    return { ...m, len: 0, sparks: Array.from({ length: q.chg ? 4 + Math.round(f * 8) : 0 }, (_, k) => { const near = (k * 0.381 + tick / 28) % 1, r = (1 - near) * (9 + 12 * f), t = k * 2.4 + near * 2; return [x + Math.cos(t) * r, y + Math.sin(t) * r]; }) };
  }
  // The mining laser's straight pieces: one, or two if it goes through a gate.
  function rays(q, start) {
    const a = Sim.angle(q), c = Sim.cos(a), n = Sim.sin(a), bent = q.bend && q.bend < q.beam, d = Math.min(q.beam, start), e = bent ? q.bend : q.beam;
    const out = [{ x0: q.x + c * d, y0: q.y + n * d, x1: q.x + c * e, y1: q.y + n * e, c, n, len: e - d }];
    if (bent) { const l = q.beam - q.bend; out.push({ x0: q.ux, y0: q.uy, x1: q.ux + q.uc * l, y1: q.uy + q.un * l, c: q.uc, n: q.un, len: l }); }
    return out;
  }
  // Golden light round someone powering up the beam: how strong (0 to 1), and the square sparks floating up off them as [x, y, size].
  function glow(q, tick) {
    if (q.dead || q.fr || q.sh || !(q.chg || q.blast)) return null;
    const f = q.chg ? 0.35 + 0.65 * q.chg / Sim.CHARGE : 0.35 + 0.65 * q.pow / Sim.CHARGE;
    return { f: f * (0.92 + 0.08 * Math.sin(tick * 0.5)), sparks: Array.from({ length: Math.round(5 + f * 11) }, (_, k) => { const up = (k * 0.381 + tick / (46 - 18 * f)) % 1; return [q.x + ((k * 7) % 17 - 8) * (1 - up * 0.35), q.y + 6 - up * (15 + 13 * f), 0.8 + 1.3 * f * (1 - up)]; }) };
  }
  const golden = new WeakMap();
  function gold(e) { // the same picture of a Leroy, turned to gold
    if (!golden.has(e)) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = e.width; c.height = e.height; g.drawImage(e, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,205,60,0.72)'; g.fillRect(0, 0, c.width, c.height); golden.set(e, c); }
    return golden.get(e);
  }
  const back = w => w.hold ? Math.ceil((Sim.CHOOSE - w.pick + 1) / 60) + ' SEC TO CHOOSE' : 'BACK IN ' + Math.ceil(w.dead / 60);
  const barColor = q => q.charging ? '#6fd0ff' : '';
  // ---- things drawn the same way in every look, as lines and dots: [from, to, thickness, colour, how far forward, whether it glows]
  const GATE = ['#5fe07a', '#ff5ab4'], SILK = '#d4dce8', jagged = n => Math.sin(n * 127.1) * 0.5;
  const slinger = q => q.guns.includes(Sim.WEB); // carrying the web slinger as one of their three
  function extras(s) {
    const out = [], t = s.tick, L = (x0, y0, x1, y1, w, c, up = 0, glow = 0) => out.push({ x0, y0, x1, y1, w, c, up, glow }), dot = (x, y, r, c, up, glow) => L(x, y, x, y, 2 * r, c, up, glow);
    const ball = (x, y, r, cs) => cs.forEach((c, k) => dot(x, y, r * [1, 0.72, 0.38][k], c, k, 1)), HOT = ['#e8482a', '#ffb03a', '#fff6c8'], COLD = ['#3aa7d8', '#a9ecff', '#ffffff'];
    const jag = n => Math.sin(n * 127.1 + (t >> 1) * 311.7) * 0.5;
    const bolt = (x0, y0, x1, y1, id) => { const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8)); for (const [w, c, up] of [[1.7, '#5fb8ff', 2], [0.8, '#ffffff', 3]]) { let px = x0, py = y0; for (let k = 1; k <= n; k++) { const f = k / n, z = k < n ? 7 : 0, x = x0 + (x1 - x0) * f + jag(id + k) * z, y = y0 + (y1 - y0) * f + jag(id + k + 50) * z; L(px, py, x, y, w, c, up, 1); px = x; py = y; } } };
    for (const b of s.slicks) { // frost over whatever surface is there, thinning out as it melts
      const [sx, sy] = art.spot(b.x, b.y), R = Math.round(Sim.ICED * Math.min(1, 0.35 + b.n / 200)), full = (x, y) => x >= 0 && y >= 0 && x < s.W && y < s.H && s.t[y * s.W + x] !== 0; if (sx < -30 || sy < -30 || sx > 350 || sy > 230) continue;
      for (let y = Math.floor(b.y) - R; y <= b.y + R; y++) for (let x = Math.floor(b.x) - R; x <= b.x + R; x++) if ((x - b.x) ** 2 + (y - b.y) ** 2 < R * R && full(x, y) && (!full(x, y - 1) || !full(x - 1, y) || !full(x + 1, y) || !full(x, y + 1))) {
        dot(x + 0.5, y + 0.5, 1.1, COLD[(x + y) % 5 === 0 ? 2 : (x + y) % 3 ? 1 : 0], 1); if (!full(x, y - 1) && x % 5 === 0) L(x + 0.5, y, x + 0.5 + (x % 2 ? 0.8 : -0.8), y - 1.6 - (x * 7 % 3), 0.7, '#ffffff', 1);
      }
    }
    for (const b of s.webs) { // spokes, with threads strung between them that sag towards the middle
      const [sx, sy] = art.spot(b.x, b.y); if (sx < -30 || sy < -30 || sx > 350 || sy > 230) continue;
      const at = (k, f) => { const a = b.t / 512 * 6.2832 + k * 0.7854 + jagged(b.t + k) * 0.25, z = Sim.WEBBED * f * (0.92 + jagged(b.t + k * 3) * 0.3); return [b.x + Math.cos(a) * z, b.y + Math.sin(a) * z]; };
      for (let k = 0; k < 8; k++) { L(b.x, b.y, ...at(k, 1), 0.7, '#ffffff'); for (const f of [0.42, 0.8]) L(...at(k, f), ...at((k + 1) % 8, f), 0.55, SILK); }
    }
    for (const g of s.gates) { const open = s.gates.some(q => q.o === g.o && q.c !== g.c), u = -g.ny, v = g.nx; L(g.x - u * 6, g.y - v * 6, g.x + u * 6, g.y + v * 6, 4, GATE[g.c], 0, 1); L(g.x - u * 5, g.y - v * 5, g.x + u * 5, g.y + v * 5, 1.7, open ? '#f2faff' : '#1c1620', 1, open ? 1 : 0); }
    for (const p of s.p) {
      const l = Math.hypot(p.vx, p.vy) || 1, c = p.vx / l, n = p.vy / l, o = s.w[p.o];
      if (p.k === Sim.PORTAL) { L(p.x - c * 6, p.y - n * 6, p.x, p.y, 1.4, GATE[p.c], 0, 1); dot(p.x, p.y, 1.9, GATE[p.c], 1, 1); }
      else if (p.k === Sim.HADOUKEN || p.k === Sim.ICE) { const cs = p.k === Sim.ICE ? COLD : HOT, r = p.k === Sim.ICE ? 3.8 : 5; for (let k = 4; k > 0; k--) dot(p.x - c * k * 3.4, p.y - n * k * 3.4 + jag(k + p.o * 9) * 2, r * (0.75 - k * 0.14), cs[k & 1], 0, 1); ball(p.x, p.y, r + (t & 1) * 0.4, cs); }
      else if (p.k === Sim.WEB) { L(p.x - c * 11, p.y - n * 11, p.x, p.y, 0.9, SILK); dot(p.x, p.y, 2.3, '#ffffff', 1); dot(p.x - c * 1.5, p.y - n * 1.5, 1.2, '#b9c4d6', 2); }
      else if (p.k === Sim.HAMMER) {
        const a = p.stuck ? -1.2 : p.n * 0.42, u = Math.cos(a), v = Math.sin(a);
        L(p.x, p.y, p.x + u * 11, p.y + v * 11, 1.6, '#3f5f8a'); L(p.x + v * 3.4, p.y - u * 3.4, p.x - v * 3.4, p.y + u * 3.4, 3.4, '#b5793a', 1); L(p.x + v * 3.8, p.y - u * 3.8, p.x + v * 4.4, p.y - u * 4.4, 5, '#d99a52', 2); L(p.x - v * 3, p.y + u * 3, p.x - v * 7, p.y + u * 7, 1.5, '#e8c890', 1);
        if (p.stuck) { for (let k = 0; k < 5; k++) { const b = k * 1.2566 + jag(k) * 2 + (t >> 3), r = Sim.SHOCK * (0.35 + Math.abs(jag(k + 9))); bolt(p.x, p.y, p.x + Math.cos(b) * r, p.y + Math.sin(b) * r, k * 10); } s.w.forEach((e, i) => { if (e.stun && !e.froz && !e.dead && e.team !== o.team && Math.hypot(e.x - p.x, e.y - p.y) < Sim.SHOCK + 8) bolt(p.x, p.y, e.x, e.y, 90 + i * 10); }); }
        else bolt(p.x, p.y, p.x - c * 12, p.y - n * 12, 5);
      }
    }
    s.w.forEach((q, i) => {
      if (q.dead || q.fr || q.sh) return;
      if (q.rope && slinger(q)) { // the grapple works as ever, it only looks like web: two strands twisted together, stuck on at the end
        const dx = q.rx - q.x, dy = q.ry - q.y, l = Math.hypot(dx, dy) || 1, c = dx / l, n = dy / l, m = Math.max(1, Math.round(l / 7));
        for (const z of [-1, 1]) for (let k = 0; k < m; k++) { const a = l * k / m, b = l * (k + 1) / m, u = (k & 1 ? 1.1 : -1.1) * z; L(q.x + c * a - n * u, q.y + n * a + c * u, q.x + c * b + n * u, q.y + n * b - c * u, 0.6, z < 0 ? '#ffffff' : SILK); }
        if (q.rope > 1) for (let k = 0; k < 6; k++) { const a = k * 1.0472 + 0.3, z = k & 1 ? 6 : 4.4; L(q.rx, q.ry, q.rx + Math.cos(a) * z, q.ry + Math.sin(a) * z, 0.7, '#ffffff', 1); }
        dot(q.rx, q.ry, q.rope > 1 ? 1.4 : 2, '#ffffff', 1);
      }
      if (holds(q, Sim.HADOUKEN) && !q.re[Sim.HADOUKEN] && !q.beam) { const a = Sim.angle(q); ball(q.x + Sim.cos(a) * 7, q.y + Sim.sin(a) * 7, 1.9 + (t >> 2 & 1) * 0.3, HOT); }
      if (q.froz) { for (const [a, b, c, d] of [[-6, -8, 6, -8], [6, -8, 6, 5], [6, 5, -6, 5], [-6, 5, -6, -8]]) L(q.x + a, q.y + b, q.x + c, q.y + d, 1.8, '#a9ecff', 3); L(q.x - 3.5, q.y - 3, q.x, q.y - 6.5, 1, '#ffffff', 4); L(q.x + 1, q.y + 3, q.x + 4, q.y, 1, '#ffffff', 4); }
      else if (q.stun) for (let k = 0; k < 3; k++) { const a = t * 0.12 + k * 2.094; dot(q.x + Math.cos(a) * 6, q.y - 9 + Math.sin(a) * 1.8, 1.1, '#ffd23f', 3, 1); }
      if (q.flip) for (let k = 0; k < 3; k++) { const a = -t * 0.12 + k * 2.094; dot(q.x + Math.cos(a) * 7, q.y - 6 + Math.sin(a) * 2, 0.9, '#ff4a4a', 3, 1); }
    });
    return out;
  }
  const ours = p => p.k === Sim.PORTAL || p.k === Sim.HAMMER || p.k === Sim.HADOUKEN || p.k === Sim.WEB || p.k === Sim.ICE;
  const STONES = [null, ['HEAVY GEM', '#8a7aff', 'A BLACK HOLE OPENS'], ['DAZE GEM', '#ff8fd0', 'RIVALS ARE STUNNED'], ['MIX-UP GEM', '#ffb03a', 'RIVALS STEER BACKWARDS'], ['BOOM GEM', '#ff5a3a', 'A HUGE BLAST'], ['SLOWCOACH GEM', '#4ad8d0', 'RIVALS SLOWED, FULL HEALTH'], ['LEECH GEM', '#a6e35a', 'HEALTH STOLEN FROM RIVALS']];
  const COLDS = ['#8fe3ff', '#ffffff', '#3aa7d8'], sparks = v => ({ slam: [26, 2.4, ['#8fe3ff', '#ffffff', '#8a5a34']], zap: [12, 1.8, ['#8fe3ff', '#ffffff']], call: [8, 1.2, ['#8fe3ff']], smack: [18, 2.4, ['#ffd23f', '#ffffff', '#8fe3ff']], fizz: [14, 1.8, COLDS], clash: [34, 3, COLDS], gate: [14, 1.6, [GATE[v.c | 0], '#ffffff']], warp: [12, 1.5, GATE], freeze: [22, 1.8, COLDS], ice: [10, 1.4, COLDS], web: [12, 1.5, ['#ffffff', SILK]], burnt: [16, 1.6, ['#ff8a2b', '#ffd76a', '#6a5f66']], snap: [60, 3.4, [v.e === 'snap' ? STONES[v.k][1] : '#ffffff', '#ffffff', '#ffd23f']] })[v.e];

  // ---- the announcer: a nod to a lot of old fighting games
  let now = null, line = null, streak = [], lastKill = [], blood = false, finish = false; // now: the game last drawn
  const say = (t, c = '#ffd23f', sub = '') => { line = { t, c, sub, at: performance.now() }; };
  function announce(v, tick) {
    if (v.e === 'go' && (!now || now.s.w.every(w => !w.kills))) { streak = []; lastKill = []; blood = finish = false; line = null; hot = due = toast = 0; }
    if (v.e === 'snap') say(...STONES[v.k]);
    if (v.e === 'freeze') say('FROZEN!', '#8fe3ff');
    if (v.e !== 'die') return;
    const ended = streak[v.o] || 0, k = v.by; streak[v.o] = 0; if (k < 0 || !now) return;
    const cooked = v.hot && bake(tick);
    const n = streak[k] = (streak[k] || 0) + 1, fast = tick - (lastKill[k] ?? -1e6) < 180, s = now.s, who = (now.names[k] || '').toUpperCase(); lastKill[k] = tick;
    if (!finish && s.win > 2 && !s.over && Math.max(...board(s, now.names).map(b => +b.score || 0)) >= s.win - 1) { finish = blood = true; say('MATCH POINT!', '#ff4a3a', who + ' NEEDS ONE MORE'); }
    else if (!blood) { blood = true; say('FIRST BLOOD!', '#ff4a3a', who); }
    else if (cooked) say('CRISPY!', '#ffb03a');
    else if (ended >= 3) say('STREAK SMASHED!', '#8fe3ff', who);
    else if (fast) say('DOUBLE K.O.!', '#ffd23f', who);
    else if (n === 3) say('TRIPLE COMBO!', '#ffd23f', who);
    else if (n >= 5 && n % 5 === 0) say(n === 5 ? 'MEGA COMBO!' : 'UNSTOPPABLE!', '#c07aff', who);

  }
  // Every one to three kills by fire or a blast (never the same count to wait for) a face from the family leans in from the side
  let hot = 0, due = 0, toast = 0;
  const lean = new Image(); lean.src = 'leanin.png?v=65';
  function bake(tick) { if (!due) due = 1 + (Math.imul(tick + 77, 2654435761) >>> 9) % 3; if (++hot < due) return false; hot = due = 0; toast = performance.now(); Sound.play({ e: 'toast', o: 0 }, true); return true; }
  function crispy() {
    const t = toast ? (performance.now() - toast) / 1000 : 9; if (t > 1.6) { toast = 0; return; }
    if (!lean.naturalWidth) return;
    const g = canvas.getContext('2d'), out = Math.min(1, t / 0.16, (1.6 - t) / 0.22), w = lean.naturalWidth, h = lean.naturalHeight;
    g.save(); g.setTransform(canvas.width / 320, 0, 0, canvas.height / 200, 0, 0); g.imageSmoothingEnabled = false;
    const x = Math.round(321 - out * (w - 1) - edge * out); g.drawImage(lean, 0, 0, w - 1, h, x, 200 - h, w - 1, h);
    g.drawImage(lean, w - 2, 0, 1, h, x + w - 1, 200 - h, 320, h); g.restore(); // the shoulder carries on under the phone's buttons
  }
  const flawless = s => s.over > 0 && s.w.length > 1 && (s.teams ? s.score[1 - s.w[s.winner].team] === 0 : s.w.every((w, i) => i === s.winner || !w.kills)); // nobody else scored
  const tint = big => big === 'FIGHT!' ? '#a6e35a' : big === 'K.O.!' ? '#ff4a3a' : '#ffd23f';
  const holds = (q, k) => q.sel === k || (q.off > 0 && q.off === k);
  // The guns in someone's hands, back to front, each as [weapon, how far forward, how far down]. None if both hands are empty: blades out, or it has been thrown.
  function held(q) {
    if (q.beam) return [[Sim.LASER, 0, 0]];
    if (q.spin || q.blast) return [];
    const out = [], add = (k, x, y) => {
      if (k === Sim.HADOUKEN || k === Sim.KAME || ((k === Sim.HAMMER || k === Sim.BOOMERANG) && !q.ammo[k])) return;
      if (k === Sim.UZIS) out.push([k, x + 1.2, y - 1.6], [k, x - 0.2, y + 1.8]); else out.push([k, x, y]);
    };
    if (q.off) add(q.off, 0.4, -3);
    add(q.sel, 0, q.off ? 0.7 : 0); return out;
  }
  let edge = 0; // how much of the picture's sides the phone controls cover, so the scores can keep clear
  function fit() {
    const touch = document.body.classList.contains('touch');
    let w = innerWidth, h = innerHeight, side = 0;
    if (touch) { // the controls may lie over the picture's edges, but not far enough to hide the action
      const p = getComputedStyle($('insets')); side = 124 + Math.max(parseFloat(p.paddingLeft) || 0, parseFloat(p.paddingRight) || 0); w -= 2 * (side - 76);
    }
    let k = Math.min(w / 320, h / 200);
    const d = devicePixelRatio || 1; // both looks use the same size, in whole screen pixels so classic stays crisp
    if (!touch && k * d >= 2) k = Math.floor(k * d) / d;
    canvas.style.width = 320 * k + 'px'; canvas.style.height = 200 * k + 'px';
    document.body.style.setProperty('--low', (innerHeight - 200 * k) / 2 + (touch ? 20 : 8) + 'px'); // clear of the iPhone's home bar
    const gap = (innerWidth - 320 * k) / 2; edge = Math.max(0, side - gap) / k;
    document.body.style.setProperty('--side', Math.max(side, gap) + 'px');
  }
  addEventListener('resize', fit);

  function minimap(g, s, x, y, w, h) {
    if (!seen || seen.length !== s.t.length) {
      mini.width = s.W; mini.height = s.H; img = mg.createImageData(s.W, s.H); seen = new Uint8Array(s.t.length).fill(255);
      colors = [art.air, art.dirt, art.dirt, art.rock].map(c => { const n = parseInt(c.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0; });
    }
    const px = new Uint32Array(img.data.buffer); let dirty = false;
    for (let i = 0; i < s.t.length; i++) if (s.t[i] !== seen[i]) { seen[i] = s.t[i]; px[i] = colors[s.t[i]]; dirty = true; }
    if (dirty) mg.putImageData(img, 0, 0);
    const b = w * 0.018, dot = w * (w > 100 ? 0.028 : 0.019);
    g.fillStyle = '#0d0a0c'; g.fillRect(x - b, y - b, w + 2 * b, h + 2 * b); g.drawImage(mini, x, y, w, h);
    const spot = (u, v, r, c) => { for (const [z, k] of [[1.5, '#0d0a0c'], [1, c]]) { g.fillStyle = k; g.beginPath(); g.arc(x + u / s.W * w, y + v / s.H * h, r * z, 0, 7); g.fill(); } };
    if (s.crate) spot(s.cx, s.cy, dot * 0.7, '#fff');
    for (const b of s.boxes) spot(b.x, b.y, dot * 0.7, '#ffd23f');
    for (const h of s.holes) spot(h.x, h.y, dot * 1.6, '#a45cff');
    for (const q of s.mercs) spot(q.x, q.y, dot * 0.75, tag(s, q.o));
    for (const q of s.sheep) spot(q.x, q.y, dot * 0.8, '#f4ead0');
    s.w.forEach((q, i) => { if (!q.dead) spot(q.x, q.y, dot, tag(s, i)); });
  }

  const set = (key, v, apply) => { if (shown[key] !== v) { shown[key] = v; apply(v); } };
  function panels(s, me) {
    const w = s.w[me], q = Sim.gun(w), slot = w.sel + ':' + w.sp, m = $('mini'), h = Math.round(208 * s.H / s.W);
    set('mh', h, v => { m.width = 216; m.height = v + 8; });
    minimap(m.getContext('2d'), s, 4, 4, 208, h);
    set('hp', Math.round(w.hp), v => { $('hp').style.width = v + '%'; $('hp').classList.toggle('low', v <= 30); });
    set('jet', Math.round(100 * w.fuel / Sim.FUEL), v => { $('jet').style.width = v + '%'; });
    const two = w.off ? Sim.gun(w, w.off) : null; // the small button and its bar: the laser, or on the battle map the second weapon
    set('two', w.off, k => {
      const b = document.querySelector('[data-b=dig]'), name = k ? two.name : 'LASER'; b.setAttribute('aria-label', name); b.classList.toggle('icon', k > 0); $('laser').classList.toggle('second', k > 0);
      if (k) { const src = InkArt.gunIcon(k), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); b.replaceChildren(c); } else b.textContent = name;
    });
    set('laser', Math.round(100 * (two ? two.full : Sim.charge(w))), v => { $('laser').style.width = v + '%'; });
    set('hot', w.re[w.off] > 0, v => { $('laser').classList.toggle('reloading', v); });
    set('gun', slot, () => {
      $('gun').classList.toggle('special', q.special);
      $('gunName').textContent = q.name;
      const c = $('gunIcon'), g = c.getContext('2d'), sp = InkArt.gunSprite && look === 'ink' ? InkArt.gunSprite(w) : null;
      c.hidden = !sp;
      if (sp) { g.clearRect(0, 0, c.width, c.height); const k = Math.min(c.width / sp.e.width, c.height / sp.e.height); g.drawImage(sp.e, (c.width - sp.e.width * k) / 2, (c.height - sp.e.height * k) / 2, sp.e.width * k, sp.e.height * k); }
    });
    set('ammo', Math.round(100 * q.full), v => { $('ammo').style.width = v + '%'; });
    set('chg', !!q.charging, v => { $('ammo').classList.toggle('charging', v); });
    set('re', q.reloading, v => { $('ammo').classList.toggle('reloading', v); });
  }

  let goAt = -1e9;
  function draw(s, me, names, note, snap, frozen) {
    const touch = document.body.classList.contains('touch');
    now = { s, names };
    if (touch && !landscape()) return; // covered by the "turn your phone" message
    const big = frozen ? '' : s.count ? String(Math.ceil(s.count / 60)) : performance.now() - goAt < 700 ? 'FIGHT!' : s.over && s.over < 75 ? 'K.O.!' : s.raids.some(r => r.n < Sim.WARNING && r.n % 24 < 16) ? 'AIR RAID!' : '';
    art.draw(s, me, names, note, snap || fresh, touch, big); fresh = false; crispy();
    if (touch) panels(s, me);
  }
  const heard = new Map();
  function events(list, tick, me) {
    for (const v of list) {
      const key = v.e + v.o + (v.e === 'bomb' ? ':' + v.c + ':' + v.d : v.k === Sim.SLUG ? 'merc' : v.e === 'shot' ? ':' + v.k : ''), last = heard.get(key);
      const gap = v.e === 'laser' || v.e === 'scorch' ? 1 : v.e === 'shot' ? 4 : v.e === 'hurt' || v.e === 'chip' ? 3 : 8;
      // After a rewind the same event can come round again a few ticks off.
      const isNew = last === undefined || Math.abs(tick - last) >= gap;
      if (isNew) announce(v, tick);
      if (v.e === 'go' && isNew) goAt = performance.now();
      art.effect(v, isNew); if (isNew) Gore.event(v, who && who[v.o] ? who[v.o].c : 0);
      if (isNew) { heard.set(key, tick); Sound.play(v, v.o === me); }
    }
  }
  return { gold, rays, glow, extras, ours, sparks, flawless, tint, get banner() { return line && performance.now() - line.at < 1500 && now && !now.s.over ? line : null; }, spot: (x, y) => art.spot(x, y), SIDES, tag, board, winner, swirl, holeSize, drips, held, slinger, kame, back, barColor, dress, portrait: (o, gun) => art.portrait(o, gun), start: () => setLook(look), choose, fit, minimap, draw, events, particles: s => { Gore.step(s); art.particles(s); }, landscape, get edge() { return edge; }, get pixel() { return !!art.pixel; }, get colors() { return art.colors; } };
})();
