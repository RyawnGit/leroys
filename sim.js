// Game rules. Both browsers run this and must get bit-identical results, so:
// no Math.random, sin, cos, hypot or pow here, only + - * / and sqrt.
'use strict';
const Sim = (() => {
  const W = 480, H = 320, BORDER = 4;
  const EMPTY = 0, DIRT = 1, ROCK = 3;
  const L = 1, R = 2, U = 4, D = 8, FIRE = 16, JUMP = 32, ROPE = 64, NEXT = 128, PREV = 256, DIG = 512;
  const WIN = 10, MAXHP = 100, ANG = 512;

  // reload/delay are in ticks (60 a second)
  const WEAPONS = [
    { name: 'LASER',    ammo: 45, delay: 0,  reload: 150 },
    { name: 'BAZOOKA',  ammo: 2,  delay: 35, reload: 150, speed: 2.2, recoil: 0.5 },
    { name: 'SHOTGUN',  ammo: 2,  delay: 32, reload: 120, speed: 5,   recoil: 0.8, count: 9, spread: 26 },
    { name: 'CHAINGUN', ammo: 40, delay: 5,  reload: 160, speed: 5.5, recoil: 0.08, count: 1, spread: 12 },
    { name: 'GRENADE',  ammo: 2,  delay: 35, reload: 170, speed: 3,   recoil: 0.2 },
  ];
  const LASER = 0, BAZOOKA = 1, SHOTGUN = 2, CHAINGUN = 3, GRENADE = 4;
  const PELLET_DMG = { [SHOTGUN]: 6, [CHAINGUN]: 4 };

  const SIN = new Float64Array(ANG);
  for (let i = 0; i < ANG; i++) {
    let x = (i <= ANG / 2 ? i : i - ANG) * 6.283185307179586 / ANG, term = x, sum = x;
    for (let n = 1; n < 14; n++) { term = -term * x * x / ((2 * n) * (2 * n + 1)); sum += term; }
    SIN[i] = sum;
  }
  const sin = a => SIN[a & (ANG - 1)], cos = a => SIN[(a + ANG / 4) & (ANG - 1)];

  function rnd(s) { // mulberry32
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const ri = (s, n) => Math.floor(rnd(s) * n);

  function disc(t, cx, cy, r, from, to) {
    cx = Math.floor(cx); cy = Math.floor(cy);
    const r2 = r * r + r * 0.6;
    for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) {
        const dx = x - cx, dy = y - cy, i = y * W + x;
        if (dx * dx + dy * dy <= r2 && t[i] === from) t[i] = to;
      }
  }
  const carve = (s, x, y, r) => disc(s.t, x, y, r, DIRT, EMPTY);
  function solidAt(t, x, y) {
    x = Math.floor(x); y = Math.floor(y);
    return x < 0 || y < 0 || x >= W || y >= H || t[y * W + x] !== EMPTY;
  }
  function solidBox(t, x, y) { // worm body: 7 wide, 9 tall, centred
    x = Math.floor(x); y = Math.floor(y);
    if (x < 3 || y < 4 || x > W - 4 || y > H - 5) return true;
    for (let j = y - 4; j <= y + 4; j++) for (let i = x - 3; i <= x + 3; i++) if (t[j * W + i] !== EMPTY) return true;
    return false;
  }

  function buildMap(s) {
    const t = s.t; t.fill(DIRT);
    for (let c = 0; c < 15; c++) { // wandering tunnels
      let x = 20 + ri(s, W - 40), y = 20 + ri(s, H - 40), a = ri(s, ANG);
      const len = 25 + ri(s, 45), r = 7 + ri(s, 9);
      for (let k = 0; k < len; k++) {
        disc(t, x, y, r + ri(s, 3), DIRT, EMPTY);
        a += ri(s, 71) - 35; x += cos(a) * 5; y += sin(a) * 3.5;
        if (x < 15 || x > W - 15 || y < 15 || y > H - 15) { a += ANG / 2; x = Math.max(15, Math.min(W - 15, x)); y = Math.max(15, Math.min(H - 15, y)); }
      }
    }
    for (let c = 0; c < 16; c++) { // rocks can't be dug
      let x = 15 + ri(s, W - 30), y = 15 + ri(s, H - 30);
      for (let k = 0; k < 4; k++) {
        const r = 4 + ri(s, 7);
        disc(t, x, y, r, DIRT, ROCK); disc(t, x, y, r, EMPTY, ROCK);
        x += ri(s, 17) - 8; y += ri(s, 11) - 5;
      }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (x < BORDER || y < BORDER || x >= W - BORDER || y >= H - BORDER) t[y * W + x] = ROCK;
  }

  function rockFree(s, x, y) {
    for (let j = y - 5; j <= y + 5; j++) for (let i = x - 4; i <= x + 4; i++) if (s.t[j * W + i] === ROCK) return false;
    return true;
  }
  function freeSpot(s, avoid) {
    let bx = 0, by = 0, best = -1;
    for (let n = 0, found = 0; n < 200 && found < 8; n++) {
      const x = 14 + ri(s, W - 28), y = 14 + ri(s, H - 28);
      if (!rockFree(s, x, y)) continue;
      found++;
      const dx = x - avoid.x, dy = y - avoid.y, d = dx * dx + dy * dy;
      if (d > best) { best = d; bx = x; by = y; }
    }
    if (best < 0) { bx = 20; by = 20; disc(s.t, bx, by, 9, ROCK, EMPTY); }
    return { x: bx, y: by };
  }
  function spawn(s, i) {
    const w = s.w[i], p = freeSpot(s, s.w[1 - i]);
    carve(s, p.x, p.y, 9);
    w.x = p.x; w.y = p.y; w.vx = w.vy = 0; w.hp = MAXHP; w.dead = 0; w.safe = 60;
    w.rope = 0; w.beam = 0; w.cool = 0; w.face = p.x < W / 2 ? 1 : -1; w.aim = 0; w.aimT = 0;
    w.ammo = WEAPONS.map(q => q.ammo); w.re = WEAPONS.map(() => 0);
  }
  const newWorm = () => ({ x: 0, y: 0, vx: 0, vy: 0, hp: 0, dead: 0, safe: 0, face: 1, aim: 0, aimT: 0, prev: 0, sel: 0, cool: 0,
    beam: 0, kills: 0, ground: 0, walk: 0, digT: 0, rope: 0, rx: 0, ry: 0, rvx: 0, rvy: 0, rl: 0, ammo: [], re: [] });

  function startRound(s) {
    buildMap(s);
    s.p = []; s.over = 0; s.winner = -1; s.crate = 0; s.cx = 0; s.cy = 0; s.crateT = 600;
    for (const w of s.w) { w.kills = 0; w.x = W / 2; w.y = H / 2; }
    spawn(s, 0); spawn(s, 1);
  }
  function create(seed) {
    const s = { tick: 0, rng: seed | 0, round: 0, t: new Uint8Array(W * H), w: [newWorm(), newWorm()], p: [] };
    startRound(s);
    return s;
  }
  function copyInto(dst, src) {
    const t = dst.t || new Uint8Array(W * H);
    Object.assign(dst, src);
    dst.t = t; t.set(src.t);
    dst.w = src.w.map(w => ({ ...w, ammo: w.ammo.slice(), re: w.re.slice() }));
    dst.p = src.p.map(p => ({ ...p }));
    return dst;
  }
  function hash(s) {
    let h = 2166136261;
    const add = v => { h = Math.imul(h ^ v, 16777619); };
    for (let i = 0; i < s.t.length; i++) add(s.t[i]);
    const nums = [s.tick, s.rng, s.round, s.over, s.winner, s.crate, s.cx, s.cy, s.crateT];
    for (const w of s.w) for (const k in w) typeof w[k] === 'number' ? nums.push(w[k]) : nums.push(...w[k]);
    for (const p of s.p) nums.push(p.k, p.o, p.x, p.y, p.vx, p.vy, p.n);
    for (const b of new Int32Array(new Float64Array(nums).buffer)) add(b);
    return h >>> 0;
  }

  function hurt(s, i, amount, by, ev) {
    const w = s.w[i];
    if (w.dead || w.safe || s.over) return;
    w.hp -= amount;
    ev.push({ e: 'hurt', o: i, x: w.x, y: w.y, n: amount });
    if (w.hp > 0) return;
    w.hp = 0; w.dead = 120; w.rope = 0; w.beam = 0;
    ev.push({ e: 'die', o: i, x: w.x, y: w.y });
    const killer = by === i ? 1 - i : by;
    if (++s.w[killer].kills >= WIN) { s.over = 1; s.winner = killer; }
  }
  function explode(s, x, y, r, dmg, o, ev) {
    carve(s, x, y, r);
    ev.push({ e: 'boom', o, x, y, r });
    for (let i = 0; i < 2; i++) {
      const w = s.w[i], dx = w.x - x, dy = w.y - y, d = Math.sqrt(dx * dx + dy * dy), reach = r + 10;
      if (w.dead || d >= reach) continue;
      const f = 1 - d / reach, m = d || 1;
      w.vx += dx / m * f * 3; w.vy += (d ? dy / m : -1) * f * 3;
      hurt(s, i, dmg * Math.min(1, f * 1.4), o, ev);
    }
  }
  const hits = (w, x, y) => !w.dead && x >= w.x - 4 && x <= w.x + 4 && y >= w.y - 5 && y <= w.y + 5;

  function fire(s, i, ev) {
    const w = s.w[i], k = w.sel, q = WEAPONS[k];
    if (w.cool || w.re[k] || !w.ammo[k]) return;
    const a = angle(w), c = cos(a), n = sin(a);
    if (k === LASER) {
      let d = 4, x = w.x, y = w.y;
      for (; d < 600; d++) {
        x = w.x + c * d; y = w.y + n * d;
        if (hits(s.w[1 - i], x, y)) { hurt(s, 1 - i, 1.3, i, ev); s.w[1 - i].vx += c * 0.04; break; }
        if (solidAt(s.t, x, y)) { if (w.ammo[k] % 3 === 0) carve(s, x, y, 2); break; }
      }
      w.beam = d;
      ev.push({ e: 'laser', o: i, x, y });
    } else {
      for (let j = 0; j < (q.count || 1); j++) {
        const b = q.spread ? a + ri(s, q.spread + 1) - q.spread / 2 : a, v = q.spread ? q.speed * (0.85 + rnd(s) * 0.3) : q.speed;
        s.p.push({ k, o: i, x: w.x + c * 5, y: w.y + n * 5, vx: cos(b) * v + w.vx * 0.3, vy: sin(b) * v + w.vy * 0.3, n: 0 });
      }
      w.vx -= c * q.recoil; w.vy -= n * q.recoil;
      ev.push({ e: 'shot', o: i, k, x: w.x + c * 8, y: w.y + n * 8 });
    }
    w.cool = q.delay;
    if (--w.ammo[k] === 0) w.re[k] = q.reload;
  }
  const angle = w => w.face > 0 ? w.aim : ANG / 2 - w.aim;

  function stepRope(s, i, ev) {
    const w = s.w[i], e = s.w[1 - i];
    if (w.rope === 1) {
      w.rvy += 0.03;
      for (let k = 0; k < 6 && w.rope === 1; k++) {
        w.rx += w.rvx / 6; w.ry += w.rvy / 6;
        if (hits(e, w.rx, w.ry)) w.rope = 3;
        else if (solidAt(s.t, w.rx, w.ry)) w.rope = 2;
      }
      if (w.rope > 1) { w.rl = 28; ev.push({ e: 'hook', o: i, x: w.rx, y: w.ry }); }
      const dx = w.rx - w.x, dy = w.ry - w.y;
      if (dx * dx + dy * dy > 260 * 260) w.rope = 0;
    }
    if (w.rope === 3) { if (e.dead) { w.rope = 0; return; } w.rx = e.x; w.ry = e.y; }
    if (w.rope === 2 && !solidAt(s.t, w.rx, w.ry)) w.rope = 1; // the dirt it held was blown away
    if (w.rope < 2) return;
    const dx = w.rx - w.x, dy = w.ry - w.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d <= w.rl) return;
    const f = Math.min(0.17, (d - w.rl) * 0.008) / d;
    w.vx += dx * f; w.vy += dy * f;
    if (w.rope === 3) { e.vx -= dx * f * 0.6; e.vy -= dy * f * 0.6; }
  }

  function moveWorm(s, w) {
    const t = s.t, was = w.ground;
    let n = Math.ceil(Math.abs(w.vx)), d = n ? w.vx / n : 0;
    for (; n > 0; n--) {
      const nx = w.x + d;
      if (!solidBox(t, nx, w.y)) { w.x = nx; continue; }
      let up = 1;
      while (up <= 3 && solidBox(t, nx, w.y - up)) up++;
      if (up > 3) { w.vx *= -0.2; break; }
      w.x = nx; w.y -= up;
    }
    if (was && w.vy >= 0) for (let k = 0; k < 2 && !solidBox(t, w.x, w.y + 1); k++) w.y += 1; // hug slopes
    n = Math.ceil(Math.abs(w.vy)); d = n ? w.vy / n : 0;
    for (; n > 0; n--) {
      if (solidBox(t, w.x, w.y + d)) { w.vy = w.vy > 1.5 ? -w.vy * 0.2 : 0; break; }
      w.y += d;
    }
    w.ground = solidBox(t, w.x, w.y + 1) ? 1 : 0;
  }

  function stepWorm(s, i, inp, ev) {
    const w = s.w[i], press = inp & ~w.prev;
    w.prev = inp; w.beam = 0;
    if (w.dead) { if (--w.dead === 0) spawn(s, i); return; }
    if (w.safe) w.safe--;
    if (w.cool) w.cool--;
    for (let k = 0; k < WEAPONS.length; k++) if (w.re[k] && --w.re[k] === 0) w.ammo[k] = WEAPONS[k].ammo;
    if (press & NEXT) w.sel = (w.sel + 1) % WEAPONS.length;
    if (press & PREV) w.sel = (w.sel + WEAPONS.length - 1) % WEAPONS.length;

    const both = (inp & L) && (inp & R), dir = both ? 0 : inp & L ? -1 : inp & R ? 1 : 0;
    if (dir) { w.face = dir; w.walk++; if (w.vx * dir < 0.95) w.vx += dir * (w.ground ? 0.13 : 0.05); } else w.walk = 0;
    const ud = inp & U ? -1 : inp & D ? 1 : 0;
    if ((inp & ROPE) && w.rope > 1) { if (ud) w.rl = Math.max(8, Math.min(200, w.rl + ud * 1.5)); }
    else if (ud) { w.aimT++; w.aim = Math.max(-126, Math.min(100, w.aim + ud * (w.aimT < 8 ? 1 : w.aimT < 20 ? 2 : 3))); }
    else w.aimT = 0;

    if (press & JUMP) {
      if (w.rope) { w.rope = 0; if (w.ground) w.vy = -1.8; }
      else if (w.ground) { w.vy = -1.8; w.ground = 0; ev.push({ e: 'jump', o: i, x: w.x, y: w.y }); }
    }
    if ((press & ROPE) && w.rope < 2) {
      const a = angle(w);
      w.rope = 1; w.rx = w.x; w.ry = w.y; w.rvx = cos(a) * 5.5; w.rvy = sin(a) * 5.5;
      ev.push({ e: 'rope', o: i, x: w.x, y: w.y });
    }
    if (w.digT) w.digT--;
    if (((inp & DIG) || both) && !w.digT) {
      const a = angle(w), x = w.x + cos(a) * 5, y = w.y + sin(a) * 5;
      carve(s, x, y, 6); w.digT = 7;
      ev.push({ e: 'dig', o: i, x: x + cos(a) * 5, y: y + sin(a) * 5 });
    }
    if (inp & FIRE) fire(s, i, ev);
    if (w.dead) return;
    stepRope(s, i, ev);
    w.vy += 0.065;
    if (w.ground && !dir) w.vx *= 0.8; else w.vx *= w.ground ? 0.97 : 0.995;
    w.vx = Math.max(-5, Math.min(5, w.vx)); w.vy = Math.max(-5, Math.min(5, w.vy));
    moveWorm(s, w);
    if (s.crate && Math.abs(w.x - s.cx) < 8 && Math.abs(w.y - s.cy) < 9) {
      s.crate = 0; s.crateT = 700 + ri(s, 500); w.hp = Math.min(MAXHP, w.hp + 40);
      ev.push({ e: 'heal', o: i, x: w.x, y: w.y });
    }
  }

  function stepShot(s, p, ev) { // returns false once spent
    p.n++;
    if (p.k === BAZOOKA) { if (p.n < 40) { p.vx *= 1.025; p.vy *= 1.025; } p.vy += 0.008; }
    else p.vy += p.k === GRENADE ? 0.055 : 0.012;
    if (p.k === GRENADE && p.n > 110) { explode(s, p.x, p.y, 19, 60, p.o, ev); return false; }
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy))));
    for (let j = 0; j < n; j++) {
      const nx = p.x + p.vx / n, ny = p.y + p.vy / n;
      if (p.k === GRENADE) {
        const hx = solidAt(s.t, nx, p.y), hy = solidAt(s.t, p.x, ny);
        if (hx || hy || solidAt(s.t, nx, ny)) {
          if (hx || !hy) p.vx *= -0.55; else p.vx *= 0.8;
          if (hy || !hx) p.vy *= -0.55; else p.vy *= 0.8;
          break;
        }
      }
      p.x = nx; p.y = ny;
      for (let i = 0; i < 2; i++) {
        if ((i === p.o && p.n < 25) || !hits(s.w[i], nx, ny)) continue;
        if (p.k === BAZOOKA) explode(s, nx, ny, 15, 45, p.o, ev);
        else if (p.k === GRENADE) explode(s, nx, ny, 19, 60, p.o, ev);
        else { s.w[i].vx += p.vx * 0.05; s.w[i].vy += p.vy * 0.05; hurt(s, i, PELLET_DMG[p.k], p.o, ev); }
        return false;
      }
      if (p.k !== GRENADE && solidAt(s.t, nx, ny)) {
        if (p.k === BAZOOKA) explode(s, nx, ny, 15, 45, p.o, ev);
        else { carve(s, nx, ny, 2); ev.push({ e: 'chip', o: p.o, x: nx, y: ny }); }
        return false;
      }
    }
    return true;
  }

  function step(s, a, b, ev) {
    if (s.over) {
      s.over++;
      if (s.over > 120 && ((a & ~s.w[0].prev) | (b & ~s.w[1].prev)) & FIRE) {
        s.round++; startRound(s); s.w[0].prev = a; s.w[1].prev = b; s.tick++;
        return;
      }
    }
    stepWorm(s, 0, a, ev); stepWorm(s, 1, b, ev);
    const shots = s.p; s.p = [];
    const left = shots.filter(p => stepShot(s, p, ev));
    s.p = left;
    if (s.crate) { if (!solidAt(s.t, s.cx, s.cy + 4)) s.cy += 1; }
    else if (--s.crateT <= 0) { const p = freeSpot(s, s.w[ri(s, 2)]); carve(s, p.x, p.y, 7); s.crate = 1; s.cx = p.x; s.cy = p.y; }
    s.tick++;
  }

  return { W, H, EMPTY, DIRT, ROCK, WEAPONS, WIN, MAXHP, L, R, U, D, FIRE, JUMP, ROPE, NEXT, PREV, DIG, sin, cos, angle, create, step, copyInto, hash };
})();
