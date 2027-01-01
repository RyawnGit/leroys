// Game rules. Both browsers run this and must get bit-identical results, so:
// no Math.random, sin, cos, hypot or pow here, only + - * / and sqrt.
'use strict';
const Sim = (() => {
  const BORDER = 4, MAXP = 4;
  const sizeFor = n => n > 2 ? [640, 400] : [480, 320];
  const EMPTY = 0, DIRT = 1, ROCK = 3;
  const L = 1, R = 2, U = 4, D = 8, FIRE = 16, JUMP = 32, ROPE = 64, NEXT = 128, PREV = 256, DIG = 512;
  const LEFT = 1024; // sent by the host in place of a player who has gone
  const WIN = 10, MAXHP = 100, ANG = 512;
  // Sticks say where to aim: the aim they want (1 to 227, 0 for none) from bit 11, and bit 19 for facing right.
  const AIMBIT = 11, RIGHT = 1 << 19, HIGHEST = -126, LOWEST = 100;
  function point(x, y, face, was) { // from a stick, not part of the game itself, so ordinary maths is fine. was: the last answer, kept if the stick only trembled
    const right = Math.abs(x) < 0.12 ? face > 0 : x > 0, want = Math.max(HIGHEST, Math.min(LOWEST, Math.round(Math.atan2(y, Math.abs(x)) / 6.283185307 * ANG))) - HIGHEST + 1;
    return was && !!(was & RIGHT) === right && Math.abs((was >> AIMBIT & 255) - want) < 2 ? was : want << AIMBIT | (right ? RIGHT : 0);
  }

  // reload/delay are in ticks (60 a second)
  const WEAPONS = [
    { name: 'MINING LASER', ammo: 60, delay: 0, reload: 150 }, // cuts a walkable tunnel, barely hurts
    { name: 'BAZOOKA',  ammo: 2,  delay: 35, reload: 150, speed: 2.2, recoil: 0.5 },
    { name: 'SHOTGUN',  ammo: 2,  delay: 32, reload: 120, speed: 5,   recoil: 0.8, count: 9, spread: 26 },
    { name: 'TWIN UZIS', ammo: 40, delay: 5,  reload: 160, speed: 5.5, recoil: 0.08, count: 2, spread: 24 }, // one in each hand, so two bullets a time
    { name: 'GRENADE',  ammo: 2,  delay: 35, reload: 170, speed: 3,   recoil: 0.2 },
    { name: 'FLAMETHROWER', ammo: 110, delay: 2, reload: 170, speed: 4.4, recoil: 0.01, count: 1, spread: 28 },
    { name: 'BOOMERANG', ammo: 1, delay: 15, reload: 240, speed: 4.8, recoil: 0 }, // ready again as soon as it is caught
    { name: 'KATANAS',  ammo: 72, delay: 0,  reload: 110 }, // hold fire to spin; ammo is how long for
    { name: 'SUPER BEAM', ammo: 1, delay: 0, reload: 260 }, // hold fire to charge, let go to fire (see stepBeam)
    { name: 'WARP GUN', ammo: 2, delay: 12, reload: 45, speed: 8, recoil: 0 }, // green, then pink (see openGate)
    { name: 'STORM HAMMER', ammo: 1, delay: 15, reload: 0, speed: 4.6, recoil: 0.1 }, // fire again to call it back (see stepHammer)
    { name: 'FIREBALL', ammo: 2, delay: 35, reload: 120, speed: 3.4, recoil: 0.3 },
    { name: 'WEB SLINGER', ammo: 3, delay: 22, reload: 170, speed: 6, recoil: 0 }, // leaves a web where it lands (see splat)
  ];
  const LASER = 0, BAZOOKA = 1, SHOTGUN = 2, UZIS = 3, GRENADE = 4, FLAME = 5, BOOMERANG = 6, KATANAS = 7, KAME = 8, PORTAL = 9, HAMMER = 10, HADOUKEN = 11, WEB = 12;
  // One-shot weapons from crates. They sit in an extra slot after the normal weapons.
  const SPECIALS = [null, { name: 'NUKE' }, { name: 'NAPALM', speed: 3.4, recoil: 0.4 }, { name: 'SHEEP' }, { name: 'DIRT BOMB', speed: 3.4, recoil: 0.2 }, { name: 'AIR RAID' },
    { name: 'HOLY HAND GRENADE', speed: 3.4, recoil: 0.2 }, { name: 'BLACK HOLE GRENADE', speed: 3.4, recoil: 0.2 },
    { name: 'MERCENARY' }, { name: 'SLOW GRENADE', speed: 3.4, recoil: 0.2 }, { name: 'GEM GLOVE' }];
  const FUEL = 100; // jetpack: under two seconds of thrust
  const NUKE = 1, NAPALM = 2, SHEEP = 3, DIRTBOMB = 4, RAID = 5, HOLY = 6, HOLE = 7, MERC = 8, SLOW = 9, GAUNTLET = 10, SLOT = WEAPONS.length;
  const CANISTER = 20, CLOD = 21, RELIC = 22, VOID = 23, TAR = 24, SLUG = 25, ICE = 26; // specials in flight: napalm, dirt bomb, holy, black hole and slow grenades, a mercenary's bullets, and the secret ice blast
  const FLYING = { [NAPALM]: CANISTER, [DIRTBOMB]: CLOD, [HOLY]: RELIC, [HOLE]: VOID, [SLOW]: TAR };
  const HIRED = 600, SLOWED = 600;    // ticks a mercenary fights for, and that a slow grenade lasts
  const PULL = 300, GRASP = 120;      // black hole: how long it sucks people in, and from how far
  const FRIDGE = 190, BLAST_AT = 130; // ticks inside the fridge, and how many are left when the nuke goes off
  const BUILD = 40, WARNING = 80;     // ticks to put the shelter up, and from the siren to the plane
  const CELL = 8, BURN = 240;         // napalm burns in 8x8 cells
  const LISTS = ['p', 'boxes', 'fire', 'sheep', 'nukes', 'raids', 'bombs', 'holes', 'mercs', 'gates', 'webs', 'slicks'];
  const SLICK = 600, ICED = 15; // an ice blast leaves a slippery spot: ticks it lasts, and how far it reaches
  const WEBBED = 17; // how far a web spreads. It stays until it is blown up, and anyone in it moves at half speed.
  const SHOCK = 55; // how far the landed hammer's lightning reaches
  const FROZEN = 90, ICY = 300; // ice blast: ticks someone stays frozen, and before it can be thrown again
  const PELLET_DMG = { [SHOTGUN]: 8, [UZIS]: 4, [FLAME]: 3, [SLUG]: 7 };
  const CHARGE = 150, BEAM = 30; // Kamehameha: ticks to charge fully, and that the beam lasts
  const girth = n => Math.round(2 + 6 * n / CHARGE); // half its thickness, after n ticks of charging
  // Someone who is dead can send the three weapons they want next, packed into the bits from 20 up. Doing so holds their return for up to ten seconds.
  const KITBIT = 20, HOLD = 60, CHOOSE = 600;
  const kitBits = g => (g[0] + g[1] * 16 + g[2] * 256) << KITBIT;
  function kitFrom(inp) { const n = inp >>> KITBIT, g = [n & 15, n >> 4 & 15, n >> 8]; return new Set(g).size === 3 && g.every(k => k > LASER && k < SLOT) ? g : null; }
  const BLADE = 22; // how far katanas reach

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

  function disc(s, cx, cy, r, from, to) {
    const { t, W, H } = s;
    cx = Math.floor(cx); cy = Math.floor(cy);
    const r2 = r * r + r * 0.6;
    for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) {
        const dx = x - cx, dy = y - cy, i = y * W + x;
        if (dx * dx + dy * dy <= r2 && t[i] === from) t[i] = to;
      }
  }
  const carve = (s, x, y, r) => disc(s, x, y, r, DIRT, EMPTY);
  function solidAt(s, x, y) {
    x = Math.floor(x); y = Math.floor(y);
    return x < 0 || y < 0 || x >= s.W || y >= s.H || s.t[y * s.W + x] !== EMPTY;
  }
  function solidBox(s, x, y) { // worm body: 7 wide, 9 tall, centred
    x = Math.floor(x); y = Math.floor(y);
    const { t, W, H } = s;
    if (x < 3 || y < 4 || x > W - 4 || y > H - 5) return true;
    for (let j = y - 4; j <= y + 4; j++) for (let i = x - 3; i <= x + 3; i++) if (t[j * W + i] !== EMPTY) return true;
    return false;
  }

  // The battle map: no dirt at all, just three to five very large rocks with plenty of room between them, some growing out of the walls, and half the gravity.
  const pull = s => s.map ? 0.5 : 1;
  function edge(s) { const { t, W, H } = s; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < BORDER || y < BORDER || x >= W - BORDER || y >= H - BORDER) t[y * W + x] = ROCK; }
  function buildRocks(s) {
    const { W, H } = s, want = 3 + ri(s, 3), k = Math.sqrt(W * H / 256000), rocks = []; s.t.fill(EMPTY);
    for (let n = 0; rocks.length < want && n < 900; n++) {
      const r = Math.max(Math.floor(40 * k), Math.floor((60 + ri(s, 34)) * k) - Math.floor(n / 14)), room = r + BORDER + 16; // smaller ones if they won't fit
      let x = room + ri(s, W - 2 * room), y = room + ri(s, H - 2 * room);
      if (rocks.length < 2 || (rocks.length === 3 && n % 2)) { // stuck in a wall, the floor or the ceiling, about half of it showing
        const sunk = Math.floor(r * (rnd(s) * 0.5 - 0.15)), side = ri(s, 4);
        if (side === 0) x = sunk; else if (side === 1) x = W - sunk; else if (side === 2) y = sunk; else y = H - sunk;
      }
      if (rocks.some(q => (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) < (q.r + r + 45) * (q.r + r + 45))) continue;
      rocks.push({ x, y, r });
      disc(s, x, y, Math.floor(r * 0.68), EMPTY, ROCK);
      for (let j = 0, a = ri(s, ANG); j < 7; j++, a += 45 + ri(s, 60)) { const b = Math.floor(r * (0.2 + rnd(s) * 0.4)), out = (r - b) * (0.75 + rnd(s) * 0.25); disc(s, x + cos(a) * out, y + sin(a) * out, b, EMPTY, ROCK); } // craggy
    }
    edge(s);
  }
  function buildMap(s) {
    if (s.map) { buildRocks(s); return; }
    const { t, W, H } = s, area = W * H / 153600; t.fill(DIRT);
    for (let c = 0; c < Math.round(15 * area); c++) { // wandering tunnels
      let x = 20 + ri(s, W - 40), y = 20 + ri(s, H - 40), a = ri(s, ANG);
      const len = 25 + ri(s, 45), r = 7 + ri(s, 9);
      for (let k = 0; k < len; k++) {
        disc(s, x, y, r + ri(s, 3), DIRT, EMPTY);
        a += ri(s, 71) - 35; x += cos(a) * 5; y += sin(a) * 3.5;
        if (x < 15 || x > W - 15 || y < 15 || y > H - 15) { a += ANG / 2; x = Math.max(15, Math.min(W - 15, x)); y = Math.max(15, Math.min(H - 15, y)); }
      }
    }
    for (let c = 0; c < Math.round(16 * area); c++) { // rocks can't be dug
      let x = 15 + ri(s, W - 30), y = 15 + ri(s, H - 30);
      for (let k = 0; k < 4; k++) {
        const r = 4 + ri(s, 7);
        disc(s, x, y, r, DIRT, ROCK); disc(s, x, y, r, EMPTY, ROCK);
        x += ri(s, 17) - 8; y += ri(s, 11) - 5;
      }
    }
    edge(s);
  }

  function rockFree(s, x, y) {
    for (let j = y - 5; j <= y + 5; j++) for (let i = x - 4; i <= x + 4; i++) if (s.t[j * s.W + i] === ROCK) return false;
    return true;
  }
  function roomy(s, x, y) { // room to stand, and a good stretch of joined-up tunnel to move about in
    if (solidBox(s, x, y)) return false;
    let air = 0;
    for (let j = -24; j <= 24; j += 8) for (let i = -24; i <= 24; i += 8) if (!solidAt(s, x + i, y + j)) air++;
    if (air < 21) return false; // of 49: mostly walls
    const cw = s.W / CELL, line = [Math.floor(y / CELL) * cw + Math.floor(x / CELL)], seen = new Set(line);
    for (let k = 0; k < line.length; k++) {
      if (line.length >= 45) return true;
      for (const n of [line[k] - 1, line[k] + 1, line[k] - cw, line[k] + cw]) // the map's edge is rock, so this can't run off it
        if (!seen.has(n)) { seen.add(n); if (!solidAt(s, (n % cw) * CELL + 4, Math.floor(n / cw) * CELL + 4)) line.push(n); }
    }
    return false;
  }
  // A random spot well away from everyone alive; if there is none, the farthest one found. For player i it is out in the open and only rivals count.
  function freeSpot(s, i = -1, open = i >= 0) {
    let bx = 0, by = 0, best = -1;
    const enough = s.W * 0.35, near = (o, x, y, r) => (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) < r * r;
    for (let n = 0, found = 0; n < 400 && found < 40; n++) {
      const x = 14 + ri(s, s.W - 28), y = 14 + ri(s, s.H - 28);
      if (!rockFree(s, x, y) || (open && !roomy(s, x, y))) continue;
      found++;
      let d = 1e9;
      for (const w of s.w) if (!w.dead && (i < 0 || w.team !== s.w[i].team)) { const dx = x - w.x, dy = y - w.y; d = Math.min(d, dx * dx + dy * dy); }
      if (s.sheep.some(q => near(q, x, y, 70)) || s.nukes.some(k => near(k, x, y, k.m)) || s.holes.some(h => near(h, x, y, GRASP + 20)) || s.fire.some(f => near({ x: (f.at % (s.W / CELL)) * CELL + 4, y: Math.floor(f.at / (s.W / CELL)) * CELL + 4 }, x, y, 24))) d = 0;
      if (d > best) { best = d; bx = x; by = y; }
      if (d >= enough * enough) break;
    }
    if (best < 0 && open) return freeSpot(s, i, false); // nowhere open left
    if (best < 0) { bx = 20; by = 20; disc(s, bx, by, 9, ROCK, EMPTY); }
    return { x: bx, y: by };
  }
  // On the battle map there is nothing to dig, so instead of the laser everyone holds a second weapon: the next one on from the one in hand.
  function other(s, w) {
    if (!s.map) return 0;
    const g = w.guns, k = g[(g.indexOf(w.sel < SLOT ? w.sel : w.was) + 1) % g.length]; return k === w.sel ? 0 : k;
  }
  function spawn(s, i) {
    const w = s.w[i], p = freeSpot(s, i);
    carve(s, p.x, p.y, 9);
    w.x = p.x; w.y = p.y; w.vx = w.vy = 0; w.hp = MAXHP; w.dead = 0; w.safe = 60;
    w.rope = 0; w.beam = 0; w.spin = 0; w.chg = 0; w.blast = 0; w.pow = 0; w.reach = 0; w.pick = 0; w.hold = 0; w.cool = 0; w.stun = w.numb = w.froz = w.flip = w.web = w.slip = w.warp = w.gate = w.qs = w.qt = w.qd = w.icy = w.mute = 0; w.face = p.x < s.W / 2 ? 1 : -1; w.aim = 0; w.aimT = 0;
    w.sp = 0; w.wait = 0; w.slow = 0; w.fr = 0; w.sh = 0; w.fuel = FUEL; w.jet = 0; if (!w.guns.includes(w.sel)) w.sel = w.guns[0]; w.cool2 = 0; w.off = other(s, w);
    w.hurtBy = Array(MAXP).fill(0); w.hurtAt = Array(MAXP).fill(-1e6);
    w.ammo = WEAPONS.map(q => q.ammo); w.re = WEAPONS.map(() => 0);
  }
  const EVERY = WEAPONS.map((_, k) => k).slice(1); // all but the laser, which everyone has
  // bot: 0 for a person, else skill 1 to 3. The b fields are a bot's memory: target, waypoint, timers (see think).
  // team: 0 or 1, or the player's own number when there are no teams, so nobody shares one
  const newWorm = (guns = EVERY, bot = 0, team = 0) => ({ guns: guns.slice(), bot, team, bt: -1, bg: 0, bx: 0, by: 0, bn: 0, bs: 0, bk: 0, be: 0, bm: 0, bi: 0, ox: 0, oy: 0, x: 0, y: 0, vx: 0, vy: 0, hp: 0, dead: 0, gone: 0, safe: 0, face: 1, aim: 0, aimT: 0, prev: 0, sel: 0, cool: 0, off: 0, cool2: 0, sp: 0, wait: 0, slow: 0, was: guns[0], fr: 0, sh: 0, fuel: 0, jet: 0,
    beam: 0, spin: 0, chg: 0, blast: 0, pow: 0, reach: 0, pick: 0, hold: 0, stun: 0, numb: 0, froz: 0, flip: 0, web: 0, slip: 0, warp: 0, gate: 0, qs: 0, qt: 0, qd: 0, icy: 0, mute: 0, bend: 0, ux: 0, uy: 0, uc: 0, un: 0, kills: 0, ground: 0, walk: 0, rope: 0, rt: 0, rx: 0, ry: 0, rvx: 0, rvy: 0, rl: 0, ammo: [], re: [], hurtBy: [], hurtAt: [] }); // hurtBy, hurtAt: damage each player did to this one, and when last

  const COUNT = 180; // three seconds of 3, 2, 1
  function startRound(s) {
    const [W, H] = sizeFor(Math.max(2, s.w.filter(w => !w.gone).length)); // players may have come or gone since the last map
    if (W !== s.W || H !== s.H) { s.W = W; s.H = H; s.t = new Uint8Array(W * H); }
    buildMap(s); s.count = COUNT;
    for (const k of LISTS) s[k] = [];
    s.flows = []; s.boxT = 420; s.over = 0; s.winner = -1; s.crate = 0; s.cx = 0; s.cy = 0; s.crateT = 600;
    s.score = [0, 0];
    const here = s.w.filter(w => !w.gone);
    if (s.teams && here.length > 1 && here.every(w => w.team === here[0].team)) here[here.length - 1].team = 1 - here[0].team; // everyone on the other side has left
    for (const w of s.w) { w.kills = 0; w.dead = 1; w.x = s.W / 2; w.y = s.H / 2; }
    s.w.forEach((w, i) => { if (!w.gone) spawn(s, i); });
  }
  function create(seed, players = 2, guns = [], bots = [], { win = WIN, ff = 1, sides = null, map = 0 } = {}) { // guns: which weapons each player brought; bots: skill, or 0 for a person; win: kills needed; ff: friendly fire, 0 if your own weapons can't hurt you or your team; sides: each player's team, or null for none; map: 1 for the battle map
    const [W, H] = sizeFor(players);
    const s = { tick: 0, rng: seed | 0, win, ff, map: map ? 1 : 0, teams: sides ? 1 : 0, score: [0, 0], round: 0, count: 0, W, H, t: new Uint8Array(W * H), w: Array.from({ length: players }, (_, i) => newWorm(guns[i], bots[i], sides ? sides[i] : i)), p: [] };
    for (const k of LISTS) s[k] = [];
    startRound(s);
    return s;
  }
  // Someone new takes slot i in a match that is under way. Everyone else keeps their place and score.
  function join(s, i, guns) {
    const on = t => s.w.filter((w, j) => j !== i && !w.gone && w.team === t).length, old = s.w[i];
    s.w[i] = newWorm(guns, 0, !s.teams ? i : on(0) === on(1) ? (old ? old.team : 0) : on(0) < on(1) ? 0 : 1); // the smaller team
    for (const w of s.w) if (w.hurtBy.length) { w.hurtBy[i] = 0; w.hurtAt[i] = -1e6; } // not the last owner's damage
    if (s.over) { s.round++; startRound(s); } else spawn(s, i);
    s.count = COUNT;
  }
  function pack(s) { // the whole game as text, for sending to someone who joins
    let map = '', from = 0;
    for (let i = 1; i <= s.t.length; i++) if (s.t[i] !== s.t[from]) { map += 'WXYZ'[s.t[from]] + (i - from).toString(32); from = i; }
    return JSON.stringify({ ...s, t: map });
  }
  function unpack(text) {
    const s = JSON.parse(text), t = new Uint8Array(s.W * s.H); let at = 0;
    for (const [, k, n] of s.t.matchAll(/([WXYZ])([0-9a-v]+)/g)) { const to = at + parseInt(n, 32); t.fill('WXYZ'.indexOf(k), at, to); at = to; }
    if (at !== t.length || !Array.isArray(s.w) || s.w.length < 2 || s.w.length > MAXP) throw new Error('bad game');
    s.t = t; return s;
  }
  function copyInto(dst, src) {
    const t = dst.t && dst.t.length === src.t.length ? dst.t : new Uint8Array(src.t.length);
    Object.assign(dst, src);
    dst.t = t; t.set(src.t);
    dst.w = src.w.map(w => ({ ...w, ammo: w.ammo.slice(), re: w.re.slice(), hurtBy: w.hurtBy.slice(), hurtAt: w.hurtAt.slice() }));
    for (const k of LISTS) dst[k] = src[k].map(p => ({ ...p }));
    dst.score = src.score.slice();
    dst.flows = src.flows.map(f => ({ ...f, q: f.q.slice() }));
    return dst;
  }
  function hash(s) {
    let h = 2166136261;
    const add = v => { h = Math.imul(h ^ v, 16777619); };
    for (let i = 0; i < s.t.length; i++) add(s.t[i]);
    const nums = [s.tick, s.rng, s.win, s.ff, s.map, s.teams, ...s.score, s.round, s.over, s.winner, s.crate, s.cx, s.cy, s.crateT, s.boxT, s.count];
    for (const w of s.w) for (const k in w) typeof w[k] === 'number' ? nums.push(w[k]) : nums.push(...w[k]);
    for (const k of LISTS) { nums.push(s[k].length); for (const p of s[k]) nums.push(...Object.values(p)); }
    for (const f of s.flows) nums.push(f.o, f.left, ...f.q);
    for (const b of new Int32Array(new Float64Array(nums).buffer)) add(b);
    return h >>> 0;
  }

  const CREDIT = 300; // ticks
  function hurt(s, i, amount, by, ev, hot) { // hot: burnt or blown up
    const w = s.w[i];
    if (w.dead || w.safe || w.fr || w.sh || s.over || (!s.ff && w.team === s.w[by].team)) return;
    if (by !== i) { w.hurtBy[by] += Math.min(amount, w.hp); w.hurtAt[by] = s.tick; } // only the health it really took
    w.hp -= amount;
    ev.push({ e: 'hurt', o: i, x: w.x, y: w.y, n: amount });
    if (w.hp > 0) return;
    w.hp = 0; w.dead = 120; w.rope = 0; w.beam = 0; w.spin = 0; w.chg = 0; w.blast = 0; w.stun = w.froz = w.flip = w.web = 0;
    const die = { e: 'die', o: i, x: w.x, y: w.y, by: -1, hot: hot ? 1 : 0 }; ev.push(die);
    // The kill goes to whoever did the most damage this life, if they landed some in the last five seconds. Ties go to the last hit.
    const score = (j, n) => { const e = s.w[j]; e.kills = Math.max(0, e.kills + n); if (s.teams) s.score[e.team] = Math.max(0, s.score[e.team] + n); return s.teams ? s.score[e.team] : e.kills; };
    let killer = s.w[by].team === w.team ? -1 : by;
    s.w.forEach((e, j) => { if (e.team !== w.team && !e.gone && s.tick - w.hurtAt[j] <= CREDIT && (killer < 0 || w.hurtBy[j] > w.hurtBy[killer])) killer = j; });
    if (killer < 0) { // blew yourself or a team mate up: a point to the only rival, or one off your own score
      if (s.w.length > 2 || by !== i) { score(by, -1); return; }
      killer = 1 - i;
    } else die.by = killer;
    if (score(killer, 1) >= s.win) { s.over = 1; s.winner = killer; }
  }
  function explode(s, x, y, r, dmg, o, ev, note = { e: 'boom', o, x, y, r }) {
    carve(s, x, y, r); s.webs = s.webs.filter(q => far(q, { x, y }) > r + WEBBED / 2);
    ev.push(note);
    for (let i = 0; i < s.w.length; i++) {
      const w = s.w[i], dx = w.x - x, dy = w.y - y, d = Math.sqrt(dx * dx + dy * dy), reach = r + 10;
      if (w.dead || w.sh || d >= reach) continue;
      const f = 1 - d / reach, m = d || 1;
      w.vx += dx / m * f * 3; w.vy += (d ? dy / m : -1) * f * 3;
      hurt(s, i, Math.min(MAXHP, dmg * Math.min(1, f * 1.4) * (i === o ? 0.7 : 1)), o, ev, true); // Infinity kills anyone it reaches. Your own blast hurts you less.
    }
  }
  const target = (s, i, x, y) => s.w.findIndex((w, j) => j !== i && hits(w, x, y));
  const hits = (w, x, y) => !w.dead && x >= w.x - 4 && x <= w.x + 4 && y >= w.y - 5 && y <= w.y + 5;

  // Held still for a while: can't move, aim or shoot. Afterwards it can't happen again for a moment, unless forced. Never your own side.
  function stun(s, i, n, by, force) {
    const w = s.w[i];
    if (w.dead || w.safe || w.fr || w.sh || s.over || w.team === s.w[by].team || (w.numb && !force)) return false;
    w.stun = n; w.numb = n + 100; w.chg = 0; w.rope = 0; return true;
  }
  // Gem glove: one of six gems, picked at random
  function snap(s, i, ev) {
    const w = s.w[i], k = 1 + ri(s, 6), foes = s.w.map((e, j) => j).filter(j => s.w[j].team !== w.team && !s.w[j].dead);
    ev.push({ e: 'snap', o: i, x: w.x, y: w.y, k });
    if (k === 1) { let e = null; for (const j of foes) if (!e || far(w, s.w[j]) < far(w, e)) e = s.w[j]; if (e) { s.holes.push({ o: i, x: e.x, y: e.y, n: 0 }); ev.push({ e: 'hole', o: i, x: e.x, y: e.y }); } } // space: a black hole on the nearest rival
    if (k === 2) for (const j of foes) stun(s, j, 180, i, true); // mind
    if (k === 3) for (const j of foes) s.w[j].flip = 480; // reality: left is right and up is down
    if (k === 4) { const { safe, vx, vy } = w; w.safe = 1; explode(s, w.x, w.y, 57, 150, i, ev, { e: 'boom', o: i, x: w.x, y: w.y, r: 57 }); w.safe = safe; w.vx = vx; w.vy = vy; } // power
    if (k === 5) { for (const j of foes) s.w[j].slow = SLOWED; w.hp = MAXHP; } // time
    if (k === 6) for (const j of foes) { const had = s.w[j].hp; hurt(s, j, 25, i, ev); w.hp = Math.min(MAXHP, w.hp + had - s.w[j].hp); } // soul
  }
  function fireSpecial(s, i, ev) {
    const w = s.w[i], k = w.sp, a = angle(w), c = cos(a), n = sin(a);
    if (k === NUKE) { w.fr = FRIDGE; w.rope = 0; w.vx = 0; ev.push({ e: 'siren', o: i, x: w.x, y: w.y }); }
    else if (k === RAID) {
      w.sh = 1; w.rope = 0; carve(s, w.x, w.y - 3, 12);
      s.raids.push({ o: i, n: 0, dir: w.face, x: w.face > 0 ? -60 : s.W + 60, at: w.face > 0 ? 11 : s.W - 11, c: 0 });
      ev.push({ e: 'raid', o: i, x: w.x, y: w.y });
    }
    else if (k === MERC) {
      const p = dropSpot(s, i);
      s.mercs.push({ o: i, x: p.x, y: BORDER + 5, ly: p.y, vx: 0, vy: 0, ground: 0, face: w.face, n: 0, t: -1, see: 0, ax: w.face, ay: 0, tx: p.x, ty: p.y, up: 0 });
      ev.push({ e: 'merc', o: i, x: p.x, y: BORDER + 5 });
    }
    else if (k === GAUNTLET) snap(s, i, ev);
    else if (FLYING[k]) {
      const kind = FLYING[k];
      s.p.push({ k: kind, o: i, x: w.x + c * 5, y: w.y + n * 5, vx: c * SPECIALS[k].speed + w.vx * 0.3, vy: n * SPECIALS[k].speed + w.vy * 0.3, n: 0 });
      w.vx -= c * SPECIALS[k].recoil; w.vy -= n * SPECIALS[k].recoil;
      ev.push({ e: 'shot', o: i, k: kind, x: w.x + c * 8, y: w.y + n * 8 });
    } else { s.sheep.push({ o: i, x: w.x, y: w.y, vx: w.face * 0.8, vy: -1.2, ground: 0, face: w.face, n: 0, tx: w.x, ty: w.y, up: 0 }); ev.push({ e: 'baa', o: i, x: w.x, y: w.y }); }
    w.sp = 0; w.sel = w.was; w.cool = 20;
  }
  // A beam that meets a gate carries on from its twin. Gives its one or two straight pieces, and notes the turn on the worm so it can be drawn.
  // bend: how far along the turn is (0: none), ux, uy: where it comes out, uc, un: which way it goes from there.
  function bendBeam(s, w, c, n, most) {
    w.bend = 0; let at = most, g = null, out = 0;
    for (const q of s.gates) {
      const o = -(c * q.nx + n * q.ny); if (o < 0.1 || !twin(s, q)) continue;
      const px = q.x + q.nx * 3, py = q.y + q.ny * 3, d = ((w.x - px) * q.nx + (w.y - py) * q.ny) / o, side = (w.x + c * d - px) * -q.ny + (w.y + n * d - py) * q.nx;
      if (d > 0 && d < at && Math.abs(side) <= 8) { at = d; g = q; out = o; }
    }
    const first = { x: w.x, y: w.y, c, n, from: 0, out }; if (!g) return [first];
    const h = twin(s, g), along = n * g.nx - c * g.ny;
    w.bend = at; w.ux = h.x + h.nx * 2; w.uy = h.y + h.ny * 2; w.uc = h.nx * out + h.ny * along; w.un = h.ny * out - h.nx * along;
    return [first, { x: w.ux, y: w.uy, c: w.uc, n: w.un, from: at, out }];
  }
  function laser(s, i, ev) { // everyone's way of digging: it has its own button and charge, and works beside the weapon in hand
    const w = s.w[i], q = WEAPONS[LASER];
    if (w.re[LASER] || !w.ammo[LASER]) return;
    const a = angle(w), c = cos(a), n = sin(a);
    if (w.ammo[LASER] % 6 === 0) carve(s, w.x + c * 5, w.y + n * 5, 6); // the beam is thin, so clear the ledges it slips past too
    const legs = bendBeam(s, w, c, n, 800); let d = 4, x = w.x, y = w.y;
    for (; d < 800; d++) {
      const l = d > w.bend && legs[1] || legs[0], u = d - l.from; x = l.x + l.c * u; y = l.y + l.n * u;
      const j = target(s, i, x, y);
      if (j >= 0) { hurt(s, j, 0.4, i, ev); s.w[j].vx += l.c * 0.02; break; }
      if (solidAt(s, x, y)) { if (w.ammo[LASER] % 2 === 0) carve(s, x + l.c * 2, y + l.n * 2, 7); break; }
    }
    if (d <= w.bend) w.bend = 0; // something was in the way of the gate
    w.beam = d;
    ev.push({ e: 'laser', o: i, x, y });
    if (--w.ammo[LASER] === 0) w.re[LASER] = q.reload;
  }
  // hand: which hand's wait between shots it uses, 'cool' or 'cool2'
  function use(s, i, k, held, press, hand, ev) { // a weapon's own button: held down, just pressed, or let go
    const w = s.w[i];
    if (k === LASER || k >= SLOT) return;
    if (k === KAME) {
      if (held && !w.re[KAME] && !w[hand]) {
        if (w.chg % 20 === 0 && w.chg < CHARGE) ev.push({ e: 'charge', o: i, x: w.x, y: w.y, n: w.chg / CHARGE });
        if (w.chg < CHARGE && ++w.chg === CHARGE) ev.push({ e: 'full', o: i, x: w.x, y: w.y });
      } else if (w.chg) { w.blast = BEAM; w.pow = w.chg; w.chg = 0; w.reach = 0; ev.push({ e: 'kame', o: i, x: w.x, y: w.y, n: w.pow / CHARGE }); }
    }
    else if (w.chg || w.blast) return; // the beam takes both hands
    else if (k === HAMMER && !w.ammo[HAMMER]) { if (press) for (const p of s.p) if (p.k === HAMMER && p.o === i && !p.back) { p.back = 1; p.stuck = 0; p.hit = 0; ev.push({ e: 'call', o: i, x: w.x, y: w.y }); } }
    else if (held) fire(s, i, k, hand, ev);
  }
  function fire(s, i, k, hand, ev) {
    const w = s.w[i], q = WEAPONS[k];
    if (w[hand] || w.re[k] || !w.ammo[k]) return;
    if (k === KATANAS) { slash(s, i, ev); return; }
    const a = angle(w), c = cos(a), n = sin(a);
    for (let j = 0; j < (q.count || 1); j++) {
      const b = q.spread ? a + ri(s, q.spread + 1) - q.spread / 2 : a, v = q.spread ? q.speed * (0.85 + rnd(s) * 0.3) : q.speed;
      const straight = k >= PORTAL, off = straight ? 0 : 5, drift = straight ? 0 : 0.3, side = k === UZIS ? j * 4 - 2 : 0;
      s.p.push({ k, o: i, x: w.x + c * off - n * side, y: w.y + n * off + c * side, vx: cos(b) * v + w.vx * drift, vy: sin(b) * v + w.vy * drift, n: 0, ...(k === BOOMERANG ? { dx: c, dy: n, back: 0, hit: 0 } : k === HAMMER ? { back: 0, stuck: 0, hit: 0 } : k === PORTAL ? { c: w.gate } : null) });
      if (k === PORTAL) w.gate = 1 - w.gate;
    }
    w.vx -= c * q.recoil; w.vy -= n * q.recoil;
    ev.push({ e: 'shot', o: i, k, x: w.x + c * 8, y: w.y + n * 8 });
    w[hand] = q.delay;
    if (--w.ammo[k] === 0) w.re[k] = q.reload; // the hammer has none: it is ready when it is caught
  }
  function slash(s, i, ev) { // both blades out, whirling: cuts everyone close by, all the way round
    const w = s.w[i], left = w.ammo[KATANAS]; w.spin = 1;
    if (left % 12 === 0) ev.push({ e: 'spin', o: i, x: w.x, y: w.y });
    if (left % 6 === 0) s.w.forEach((e, j) => {
      const d = far(w, e);
      if (j === i || e.dead || e.sh || d >= BLADE || !sees(s, w, e)) return;
      hurt(s, j, 14, i, ev);
    });
    if (--w.ammo[KATANAS] === 0) w.re[KATANAS] = WEAPONS[KATANAS].reload;
  }
  // Kamehameha: the charge decides how thick the beam is and what it does. It goes through dirt and people, but rock stops it.
  function stepBeam(s, i, ev) {
    const w = s.w[i], a = angle(w), c = cos(a), n = sin(a), f = w.pow / CHARGE, r = girth(w.pow), old = w.blast % 6 === 0 ? 0 : w.reach;
    const rock = (x, y) => { x = Math.floor(x); y = Math.floor(y); return x < 0 || y < 0 || x >= s.W || y >= s.H || s.t[y * s.W + x] === ROCK; };
    let d = 0; while (d < w.reach + 60 && !rock(w.x + c * d, w.y + n * d)) d++;
    const legs = bendBeam(s, w, c, n, d); let end = null; if (legs[1]) d = w.reach + 60;
    for (const l of legs) {
      const last = l === legs[legs.length - 1]; let to = last ? d - l.from : Math.min(d, w.bend) - l.from; if (to < 0) break;
      if (l.from) { let k = 0; while (k < to && !rock(l.x + l.c * k, l.y + l.n * k)) k++; if (k < to) d = l.from + k; to = k; }
      // It leaves the walls the gates hang on alone, or they would fall off.
      const head = l.from ? Math.min(40, (r + 2) / l.out) : 0, tail = last ? to : to - Math.min(40, r / l.out);
      for (let k = Math.max(head, Math.min(old - l.from, to)); k <= tail; k += Math.max(2, r >> 1)) carve(s, l.x + l.c * k, l.y + l.n * k, r);
      s.w.forEach((e, j) => {
        const dx = e.x - l.x, dy = e.y - l.y, along = l.c * dx + l.n * dy, side = l.c * dy - l.n * dx;
        if (j === i || e.dead || along < 0 || along > to + (last ? 5 : 0) || Math.abs(side) > r + 5) return;
        for (let k = 0; k < Math.abs(side); k++) if (rock(l.x + l.c * along - l.n * Math.sign(side) * k, l.y + l.n * along + l.c * Math.sign(side) * k)) return; // sheltered
        e.vx += l.c * 0.06; e.vy += l.n * 0.06;
        hurt(s, j, (25 + 87 * f * f) / BEAM, i, ev);
      });
      end = { x: l.x + l.c * to, y: l.y + l.n * to };
    }
    w.reach = d; if (d <= w.bend) w.bend = 0;
    if (w.blast % 2 === 0) ev.push({ e: 'scorch', o: i, x: end.x, y: end.y, r });
    w.vx = w.vx * 0.8 - c * 0.1 * f; w.vy = w.vy * 0.8 - n * 0.1 * f; // it holds you up, and pushes you back a little
    if (--w.blast === 0) { w.ammo[KAME] = 0; w.re[KAME] = 80 + Math.round(180 * f); w.pow = 0; w.reach = 0; }
  }
  const angle = w => w.face > 0 ? w.aim : ANG / 2 - w.aim;

  function stepRope(s, i, ev) {
    const w = s.w[i];
    if (w.rope === 1) {
      w.rvy += 0.03 * pull(s);
      for (let k = 0; k < 6 && w.rope === 1; k++) {
        w.rx += w.rvx / 6; w.ry += w.rvy / 6;
        const j = target(s, i, w.rx, w.ry);
        if (j >= 0) { w.rope = 3; w.rt = j; }
        else if (solidAt(s, w.rx, w.ry)) w.rope = 2;
      }
      if (w.rope > 1) { w.rl = 28; ev.push({ e: 'hook', o: i, x: w.rx, y: w.ry }); }
      const dx = w.rx - w.x, dy = w.ry - w.y;
      if (dx * dx + dy * dy > 260 * 260) w.rope = 0;
    }
    const e = s.w[w.rt];
    if (w.rope === 3) { if (e.dead) { w.rope = 0; return; } w.rx = e.x; w.ry = e.y; }
    if (w.rope === 2 && !solidAt(s, w.rx, w.ry)) w.rope = 1; // the dirt it held was blown away
    if (w.rope < 2) return;
    const dx = w.rx - w.x, dy = w.ry - w.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d <= w.rl) return;
    const f = Math.min(0.17, (d - w.rl) * 0.008) / d;
    w.vx += dx * f; w.vy += dy * f;
    if (w.rope === 3) { e.vx -= dx * f * 0.6; e.vy -= dy * f * 0.6; }
  }

  function moveWorm(s, w, bounce = 0.2) {
    const was = w.ground;
    let n = Math.ceil(Math.abs(w.vx)), d = n ? w.vx / n : 0;
    for (; n > 0; n--) {
      const nx = w.x + d;
      if (!solidBox(s, nx, w.y)) { w.x = nx; continue; }
      let up = 1;
      while (up <= 3 && solidBox(s, nx, w.y - up)) up++;
      if (up > 3) { w.vx *= -bounce; break; }
      w.x = nx; w.y -= up;
    }
    if (was && w.vy >= 0) for (let k = 0; k < 2 && !solidBox(s, w.x, w.y + 1); k++) w.y += 1; // hug slopes
    n = Math.ceil(Math.abs(w.vy)); d = n ? w.vy / n : 0;
    for (; n > 0; n--) {
      if (solidBox(s, w.x, w.y + d)) { w.vy = w.vy > 1.5 ? -w.vy * bounce : 0; break; }
      w.y += d;
    }
    w.ground = solidBox(s, w.x, w.y + 1) ? 1 : 0;
  }

  const mirror = n => (n & ~15) ^ (n >> AIMBIT & 255 ? RIGHT : 0) | (n & 5) << 1 | (n & 10) >> 1; // left for right, up for down
  // The secret move: roll from down to forward, then fire. qs: how far through it they are, qt: ticks left to finish, qd: which way.
  function motion(w, inp) {
    const side = inp & L && !(inp & R) ? -1 : inp & R && !(inp & L) ? 1 : 0, down = inp & D && !(inp & ROPE);
    if (down && !side) { w.qs = 1; w.qt = 18; }
    else if (down && w.qs === 1) { w.qs = 2; w.qt = 18; w.qd = side; }
    else if (!down && side && w.qs === 2 && side === w.qd) { w.qs = 3; w.qt = 15; }
    else if (w.qt && --w.qt === 0) w.qs = 0;
  }
  function stepWorm(s, i, raw, ev) {
    const w = s.w[i], fresh = raw & ~w.prev;
    w.prev = raw; w.beam = 0; w.spin = 0; w.bend = 0;
    let inp = w.stun ? 0 : w.flip ? mirror(raw) : raw, press = w.stun ? 0 : w.flip ? mirror(fresh) : fresh;
    if (raw & LEFT) { w.gone = 1; w.dead = 1; w.rope = 0; return; }
    if (w.dead) {
      const g = w.bot ? null : kitFrom(raw); w.hold = 0;
      if (g) { w.guns = g; if (w.dead <= HOLD && w.pick < CHOOSE) { w.pick++; w.hold = 1; return; } } // still choosing
      if (--w.dead === 0) spawn(s, i);
      return;
    }
    if (w.safe) w.safe--;
    if (w.slow) w.slow--;
    if (w.cool) w.cool--;
    if (w.cool2) w.cool2--;
    for (const k of ['stun', 'numb', 'froz', 'flip', 'icy']) if (w[k]) w[k]--;
    if (w.mute && !(raw & FIRE)) w.mute = 0;
    if (w.fr) { // riding out a nuke in the fridge
      if (--w.fr === BLAST_AT) {
        s.nukes.push({ o: i, x: w.x, y: w.y, r: 0, m: nukeReach(s, w.x, w.y), hit: 0 });
        w.vx = (ri(s, 2) ? 1 : -1) * (3 + rnd(s) * 1.5); w.vy = -4.2; w.ground = 0;
        ev.push({ e: 'nuke', o: i, x: w.x, y: w.y });
      }
      if (w.fr === 0) w.safe = 30;
      w.vy = Math.min(5, w.vy + 0.065 * pull(s)); if (w.ground) w.vx *= 0.95;
      moveWorm(s, w, 0.6);
      return;
    }
    for (let k = 0; k < WEAPONS.length; k++) if (w.re[k] && --w.re[k] === 0) w.ammo[k] = WEAPONS[k].ammo;
    if (w.sh) { // sitting out an air raid. Jump or fire leaves early.
      const over = !s.raids.some(r => r.o === i) && !s.bombs.some(b => b.o === i);
      if (++w.sh > BUILD && (over || press & (JUMP | FIRE))) { w.sh = 0; w.safe = 30; }
      w.fuel = Math.min(FUEL, w.fuel + 0.5); w.vx *= 0.5; w.vy = Math.min(5, w.vy + 0.065 * pull(s));
      moveWorm(s, w, 0);
      return;
    }
    if (w.blast) { stepBeam(s, i, ev); stepRope(s, i, ev); moveWorm(s, w); return; } // can't do anything else meanwhile
    motion(w, inp);
    if (press & FIRE && w.qs === 3 && !w.icy) {
      s.p.push({ k: ICE, o: i, x: w.x, y: w.y, vx: w.qd * 4.2, vy: 0, n: 0 }); ev.push({ e: 'ice', o: i, x: w.x + w.qd * 6, y: w.y });
      w.icy = ICY; w.qs = 0; w.mute = 1; w.chg = 0;
    }
    if (w.mute) { inp &= ~FIRE; press &= ~FIRE; } // that press was the move, so the weapon stays quiet until fire is let go
    const slots = w.sp ? [...w.guns, SLOT] : w.guns, at = slots.indexOf(w.sel);
    if (press & NEXT) w.sel = slots[(at + 1) % slots.length];
    if (press & PREV) w.sel = slots[(at + slots.length - 1) % slots.length];
    w.off = other(s, w);

    const both = (inp & L) && (inp & R), dir = both ? 0 : inp & L ? -1 : inp & R ? 1 : 0;
    if (dir) { w.face = dir; w.walk++; if (w.vx * dir < (((w.sel === KATANAS && inp & FIRE) || (w.off === KATANAS && inp & DIG)) && !w.re[KATANAS] ? 1.5 : 0.95)) /* spinning blades carry you along */ w.vx += dir * (w.ground && !w.slip ? 0.13 : 0.05); } else w.walk = 0;
    const ud = inp & U ? -1 : inp & D ? 1 : 0, to = inp >> AIMBIT & 255;
    if (to) w.face = inp & RIGHT ? 1 : -1;
    if ((inp & ROPE) && w.rope > 1) { if (ud) w.rl = Math.max(8, Math.min(200, w.rl + ud * 1.5)); }
    else if (ud && !to) { // a tap is one small step, holding speeds up. People slow down over someone they could hit, so they don't shoot past; bots have slower hands.
      w.aimT++;
      const step = w.bot ? Math.min(SKILL[w.bot].turn, w.aimT < 8 ? 1 : w.aimT < 20 ? 2 : 3) : overFoe(s, i) ? 1 : w.aimT < 5 ? 1 : w.aimT < 9 ? 2 : w.aimT < 14 ? 4 : 6;
      w.aim = Math.max(HIGHEST, Math.min(LOWEST, w.aim + ud * step));
    } else w.aimT = 0;
    if (to) { const d = Math.min(LOWEST, to - 1 + HIGHEST) - w.aim, far = Math.abs(d); w.aim += (d < 0 ? -1 : 1) * Math.min(far, Math.max(1, Math.min(9, Math.ceil(far * 0.35)))); }

    if (press & JUMP) {
      if (w.rope) { w.rope = 0; if (w.ground) w.vy = -1.8; }
      else if (w.ground) { w.vy = -1.8; w.ground = 0; ev.push({ e: 'jump', o: i, x: w.x, y: w.y }); }
    }
    // Jetpack: hold jump in the air. Slower than swinging, runs dry, and fills up again when it is off (fastest on the ground).
    w.jet = (inp & JUMP) && !w.ground && !w.rope && w.fuel >= 1 && w.vy > -1.3 ? 1 : 0;
    if (w.jet) { w.fuel--; w.vy = Math.max(-1.3, w.vy - 0.15); if (s.tick % 8 === 0) ev.push({ e: 'jet', o: i, x: w.x, y: w.y }); }
    else if (!(inp & JUMP) || w.ground) w.fuel = Math.min(FUEL, w.fuel + (w.ground ? 0.5 : 0.2));
    if ((press & ROPE) && w.rope < 2) {
      const a = angle(w);
      w.rope = 1; w.rx = w.x; w.ry = w.y; w.rvx = cos(a) * 5.5; w.rvy = sin(a) * 5.5;
      ev.push({ e: 'rope', o: i, x: w.x, y: w.y });
    }
    if (s.map) {} // see use, below
    else if ((inp & DIG) || both) laser(s, i, ev);
    else if (!w.re[LASER] && w.ammo[LASER] < WEAPONS[LASER].ammo && s.tick % 5 < 2) w.ammo[LASER]++; // fills up again while it rests
    // A special goes off on a fresh press, or half a second into holding fire, so grabbing a crate mid-fight doesn't waste it at once.
    w.wait = w.sel === SLOT && (inp & FIRE) ? w.wait + 1 : 0;
    if (w.sel === SLOT) { if ((press & FIRE || w.wait > 30) && w.sp && !s.over) fireSpecial(s, i, ev); }
    else use(s, i, w.sel, inp & FIRE, press & FIRE, 'cool', ev);
    if (w.off) use(s, i, w.off, inp & DIG, press & DIG, 'cool2', ev);
    if (w.sel !== KAME && w.off !== KAME) w.chg = 0; // putting it away loses the charge
    if (w.dead || w.fr || w.sh) return;
    stepRope(s, i, ev);
    w.vy += 0.065 * pull(s);
    w.slip = w.ground && s.slicks.some(q => far(q, { x: w.x, y: w.y + 4 }) < ICED) ? 1 : 0; // no grip on ice
    if (w.ground && !dir && !w.slip) w.vx *= 0.8; else w.vx *= w.ground && !w.slip ? 0.97 : 0.995;
    w.vx = Math.max(-5, Math.min(5, w.vx)); w.vy = Math.max(-5, Math.min(5, w.vy));
    w.web = s.webs.some(q => far(q, w) < WEBBED) ? 1 : 0;
    if (w.slow || w.web) { w.vx /= 2; w.vy /= 2; moveWorm(s, w); w.vx *= 2; w.vy *= 2; } else moveWorm(s, w); // half speed at everything
    if (w.warp) w.warp--;
    else if (s.gates.length) { const g = s.gates.find(g => far(g, w) < 9 && twin(s, g)); if (g && warp(s, w, g)) { w.warp = 25; w.rope = 0; w.ground = 0; ev.push({ e: 'warp', o: i, x: w.x, y: w.y }); } }
    if (s.crate && Math.abs(w.x - s.cx) < 8 && Math.abs(w.y - s.cy) < 9) {
      s.crate = 0; s.crateT = 700 + ri(s, 500); w.hp = Math.min(MAXHP, w.hp + 40);
      ev.push({ e: 'heal', o: i, x: w.x, y: w.y });
    }
    const b = s.boxes.findIndex(b => Math.abs(w.x - b.x) < 9 && Math.abs(w.y - b.y) < 10);
    if (b >= 0) {
      if (w.sel < SLOT) w.was = w.sel;
      w.sp = s.boxes[b].k; if (!w.chg) w.sel = SLOT; /* a charge isn't lost to a crate */ s.boxes.splice(b, 1);
      ev.push({ e: 'pick', o: i, x: w.x, y: w.y, k: w.sp });
    }
  }

  // ---- napalm: floods the open tunnel cell by cell, eating a bit of the walls
  function ignite(s, p, x, y, ev) {
    carve(s, x, y, 7);
    s.flows.push({ o: p.o, left: 120, q: [Math.floor(y / CELL) * (s.W / CELL) + Math.floor(x / CELL)] });
    ev.push({ e: 'flame', o: p.o, x, y });
  }
  // ---- dirt bomb: puts ground back, leaving a pocket round anyone inside so they can dig out
  function pileUp(s, p, x, y, ev) {
    const blobs = [[x, y, 26]];
    for (let k = 0; k < 4; k++) blobs.push([x + ri(s, 37) - 18, y + ri(s, 37) - 18, 15 + ri(s, 9)]);
    const bodies = [...s.w.filter(w => !w.dead), ...s.sheep, ...s.mercs];
    for (let j = Math.max(0, Math.floor(y - 44)); j <= Math.min(s.H - 1, y + 44); j++) for (let i = Math.max(0, Math.floor(x - 44)); i <= Math.min(s.W - 1, x + 44); i++) {
      if (s.t[j * s.W + i] !== EMPTY || !blobs.some(b => (i - b[0]) * (i - b[0]) + (j - b[1]) * (j - b[1]) < b[2] * b[2])) continue;
      if (!bodies.some(w => Math.abs(i - w.x) < 6 && Math.abs(j - w.y) < 7)) s.t[j * s.W + i] = DIRT;
    }
    ev.push({ e: 'pile', o: p.o, x, y });
  }
  function stepFire(s, ev) {
    const cw = s.W / CELL, ch = s.H / CELL;
    for (const f of s.flows) for (let k = 0; k < 2 && f.q.length && f.left > 0;) {
      const at = f.q.shift(), cx = at % cw, cy = Math.floor(at / cw), x = cx * CELL + 4, y = cy * CELL + 4;
      if (solidAt(s, x, y) || s.fire.some(c => c.at === at && c.o === f.o)) continue;
      carve(s, x, y, 7);
      s.fire.push({ at, o: f.o, n: BURN }); f.left--; k++;
      if (cx > 0) f.q.push(at - 1);
      if (cx < cw - 1) f.q.push(at + 1);
      if (cy < ch - 1) f.q.push(at + cw);
      if (cy > 0) f.q.push(at - cw);
    }
    s.flows = s.flows.filter(f => f.left > 0 && f.q.length);
    if (!s.fire.length) return;
    for (let i = 0; i < s.w.length; i++) {
      const w = s.w[i];
      if (w.dead) continue;
      const at = Math.floor(w.y / CELL) * cw + Math.floor(w.x / CELL), c = s.fire.find(c => c.at === at && c.o !== i); // the one who fired it is safe
      if (c) hurt(s, i, 0.8, c.o, ev, true);
    }
    s.fire = s.fire.filter(c => --c.n > 0 && !solidAt(s, (c.at % cw) * CELL + 4, Math.floor(c.at / cw) * CELL + 4)); // dirt smothers it
  }

  // ---- nuke: a wave that takes a third of the stage with it
  function nukeReach(s, x, y) { // near an edge the circle has to be bigger to cover the same share
    for (let r = 60; ; r += 4) {
      let area = 0;
      for (let j = 0; j < s.H; j += 4) { const d = j - y, a = Math.sqrt(Math.max(0, r * r - d * d)); area += 4 * Math.max(0, Math.min(s.W, x + a) - Math.max(0, x - a)); }
      if (area >= s.W * s.H / 3) return r;
    }
  }
  function stepNuke(s, k, ev) { // returns false once it is spent
    const { t, W, H } = s, r0 = k.r, r1 = k.r = Math.min(k.m, k.r + 6);
    for (let y = Math.max(0, Math.ceil(k.y - r1)); y <= Math.min(H - 1, k.y + r1); y++) {
      const dy = y - k.y, a = Math.sqrt(Math.max(0, r1 * r1 - dy * dy)), b = r0 * r0 > dy * dy ? Math.sqrt(r0 * r0 - dy * dy) - 1 : 0;
      const wipe = (from, to) => { for (let x = Math.max(0, Math.floor(from)); x <= Math.min(W - 1, to); x++) if (t[y * W + x] === DIRT) t[y * W + x] = EMPTY; };
      wipe(k.x - a, k.x - b); wipe(k.x + b, k.x + a);
    }
    for (let i = 0; i < s.w.length; i++) {
      const w = s.w[i], dx = w.x - k.x, dy = w.y - k.y, d = Math.sqrt(dx * dx + dy * dy);
      if (w.dead || w.sh || i === k.o || d > r1 || (k.hit >> i) & 1) continue;
      k.hit |= 1 << i;
      const m = d || 1; w.rope = 0; w.vx += dx / m * 4; w.vy += dy / m * 3 - 1.5;
      hurt(s, i, MAXHP, k.o, ev, true); // no one it reaches survives
    }
    const clear = q => { const dx = q.x - k.x, dy = q.y - k.y; return dx * dx + dy * dy > r1 * r1; };
    s.sheep = s.sheep.filter(clear); s.webs = s.webs.filter(clear); s.mercs = s.mercs.filter(clear);
    return r1 < k.m;
  }

  // ---- air raid: a plane crosses the top, dropping a row of bombs. Each blasts its way down through a quarter of
  // the stage's worth of dirt. Falling through a tunnel costs it nothing, and rock stops it dead.
  const BOMB = 14;
  function stepRaid(s, r, ev) { // returns false once the plane has gone
    if (++r.n < WARNING) return true;
    if (r.n === WARNING) ev.push({ e: 'plane', o: r.o, x: r.x, y: 0 });
    r.x += r.dir * 5;
    for (; (r.x - r.at) * r.dir >= 0 && r.at > BORDER && r.at < s.W - BORDER; r.at += r.dir * 22)
      s.bombs.push({ o: r.o, x: r.at + ri(s, 7) - 3, y: BORDER + 1, v: 1, left: s.H / 4 - BORDER - 1, c: r.c++ });
    return r.x > -60 && r.x < s.W + 60;
  }
  function stepBomb(s, b, ev) { // returns false once spent
    b.v = Math.min(4.5, b.v + 0.12 * pull(s));
    const n = Math.ceil(b.v), blast = () => explode(s, b.x, b.y, BOMB, Infinity, b.o, ev, { e: 'bomb', o: b.o, x: b.x, y: b.y, r: BOMB, c: b.c, d: Math.round(b.left) });
    for (let k = 0; k < n; k++) {
      b.y += b.v / n;
      if (s.w.some(w => hits(w, b.x, b.y))) { blast(); return false; }
      if (!solidAt(s, b.x, b.y)) continue;
      const rock = b.y >= s.H - BORDER || s.t[Math.floor(b.y) * s.W + Math.floor(b.x)] === ROCK;
      blast();
      b.left -= BOMB + 1; b.v = 1.2;
      return !rock && b.left > BOMB;
    }
    return true;
  }

  // ---- black hole: drags everyone near towards it, eating the dirt round it, then blows up
  function stepHole(s, h, ev) { // returns false once it has gone off
    if (++h.n > PULL) { explode(s, h.x, h.y, 36, 150, h.o, ev); return false; }
    if (h.n % 12 === 1) carve(s, h.x, h.y, 6 + Math.floor(h.n / 15));
    for (const w of s.w) {
      const dx = h.x - w.x, dy = h.y - w.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (w.dead || w.safe || w.fr || w.sh || d >= GRASP) continue;
      const a = 0.05 + 0.25 * (1 - d / GRASP);
      w.vx += dx / d * a; w.vy += dy / d * a;
      if (d < 14) { w.vx *= 0.8; w.vy *= 0.8; } // caught
    }
    return true;
  }

  // ---- sheep: hops after the owner's best-scoring rival, chewing through dirt. Only a nuke stops it.
  function sheepPath(s, q, goal) { // shortest way round the rocks: where to head next, and how high to hop
    const cw = s.W / CELL, ch = s.H / CELL, cell = o => Math.floor(o.y / CELL) * cw + Math.floor(o.x / CELL);
    const from = cell(q), to = cell(goal), next = new Int32Array(cw * ch).fill(-1), line = [to];
    const clear = at => {
      const x = (at % cw) * CELL + 4, y = Math.floor(at / cw) * CELL + 4;
      for (let dy = -4; dy <= 4; dy += 4) for (let dx = -4; dx <= 4; dx += 4) {
        const px = x + dx, py = y + dy;
        if (px < 0 || py < 0 || px >= s.W || py >= s.H || s.t[py * s.W + px] === ROCK) return false;
      }
      return true;
    };
    next[to] = to;
    for (let k = 0; k < line.length && next[from] < 0; k++) {
      const at = line[k], cx = at % cw;
      for (const n of [cx > 0 ? at - 1 : -1, cx < cw - 1 ? at + 1 : -1, at - cw, at + cw]) {
        if (n >= 0 && n < cw * ch && next[n] < 0 && (n === from || clear(n))) { next[n] = at; line.push(n); }
      }
    }
    q.tx = goal.x; q.ty = goal.y; q.up = Math.max(0, q.y - goal.y);
    if (next[from] < 0 || from === to) return;
    q.up = 0;
    for (let k = 0, at = from; k < 14 && at !== to; k++) {
      at = next[at];
      const y = Math.floor(at / cw) * CELL + 4;
      // aim two steps ahead on a straight, one at corners
      if (k === 0 || (k === 1 && at - next[from] === next[from] - from)) { q.tx = (at % cw) * CELL + 4; q.ty = y; }
      q.up = Math.max(q.up, q.y - y);
    }
  }
  function chase(s, q, goal, k, ev) { // run, hop and dig towards someone. k: how fast
    if (q.n % 12 === 1) sheepPath(s, q, goal);
    const dx = q.tx - q.x, dy = q.ty - q.y, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d;
    if (Math.abs(dx) > 3) q.face = dx > 0 ? 1 : -1;
    const digging = solidBox(s, q.x + ux * 4, q.y + uy * 4), flap = !q.ground && q.vy > 0.2 && uy < -0.3; // little wings: it can hop again in mid-air
    if (digging && q.n % 16 === 0) carve(s, q.x + ux * 5, q.y + uy * 5, 6);
    if ((q.ground && q.n % 30 === 0) || (flap && q.n % 5 === 0)) {
      q.vy = flap ? -1.1 : -Math.min(4.4, Math.max(1.3, Math.sqrt(0.13 * pull(s) * (q.up + 6)))); q.ground = 0;
      ev.push({ e: q.n % 120 === 0 && k === 1 ? 'baa' : 'hop', o: q.o, x: q.x, y: q.y });
    }
    const top = (digging ? 0.4 : 0.75) * k;
    q.vx = Math.max(-top, Math.min(top, dx * 0.1));
    if (digging && uy < -0.3 && q.vy > -0.4) q.vy = -0.4; // holds on while it chews upwards
  }

  // ---- mercenary: parachutes in near a rival, then hunts whoever is closest. His kills are his boss's. Only a nuke stops him.
  function dropSpot(s, o) {
    const me = s.w[o]; let best = 1e9, at = { x: me.x, y: me.y };
    for (let n = 0, found = 0; n < 300 && found < 25; n++) {
      const x = 14 + ri(s, s.W - 28), y = 14 + ri(s, s.H - 28);
      if (!roomy(s, x, y)) continue;
      found++;
      let d = 1e9; for (const w of s.w) if (w.team !== me.team && !w.dead) d = Math.min(d, far(w, { x, y }));
      if (Math.abs(d - 90) < best) { best = Math.abs(d - 90); at = { x, y }; }
    }
    return at;
  }
  function stepMerc(s, q, ev) { // returns false once his time is up
    if (q.y < q.ly && !q.n) { // on the parachute, in front of everything
      q.y = Math.min(q.ly, q.y + 2);
      if (q.y < q.ly) return true;
      carve(s, q.x, q.y, 9);
    }
    if (++q.n > HIRED) { ev.push({ e: 'bye', o: q.o, x: q.x, y: q.y }); return false; }
    const team = s.w[q.o].team, open = w => w.team !== team && !w.dead;
    if (q.n % 12 === 1 || q.t < 0 || !open(s.w[q.t])) { q.t = -1; let best = 1e9; s.w.forEach((w, i) => { if (open(w) && far(w, q) < best) { best = far(w, q); q.t = i; } }); }
    const w = q.t < 0 ? null : s.w[q.t], d = w ? far(w, q) : 0, see = w && !w.safe && !w.fr && !w.sh && d < 200 && sees(s, q, w);
    q.see = see ? q.see + 1 : 0;
    if (w && !(see && d < 60)) chase(s, q, w, 1.2, ev); else q.vx *= 0.8;
    if (see) {
      const m = d || 1; q.ax = (w.x - q.x) / m; q.ay = (w.y - q.y) / m; q.face = q.ax < 0 ? -1 : 1;
      if (q.see > 25 && q.n % 7 === 0) { // a moment to aim first
        const b = (rnd(s) - 0.5) * 0.24, c = q.ax - q.ay * b, n = q.ay + q.ax * b;
        s.p.push({ k: SLUG, o: q.o, x: q.x + c * 5, y: q.y + n * 5, vx: c * 5.5, vy: n * 5.5, n: 0 });
        ev.push({ e: 'shot', o: q.o, k: SLUG, x: q.x + c * 8, y: q.y + n * 8 });
      }
    } else { q.ax = q.face; q.ay = 0; }
    q.vy = Math.min(4, q.vy + 0.065 * pull(s));
    moveWorm(s, q);
    return true;
  }
  function gum(s, p, x, y, ev) { // slow grenade: rivals caught in it move at half speed until it wears off or they die
    for (const w of s.w) if (w.team !== s.w[p.o].team && !w.dead && !w.safe && !w.fr && !w.sh && far(w, { x, y }) < 50) w.slow = SLOWED;
    ev.push({ e: 'slow', o: p.o, x, y, r: 45 });
  }
  function stepSheep(s, q, ev) { // returns false once it has gone off
    q.n++;
    let goal = null;
    s.w.forEach((w, i) => { if (w.team !== s.w[q.o].team && !w.dead && (!goal || w.kills > goal.kills)) goal = w; });
    for (let i = 0; i < s.w.length; i++) {
      const w = s.w[i];
      if (w.team !== s.w[q.o].team && !w.dead && !w.safe && !w.fr && !w.sh && Math.abs(w.x - q.x) < 9 && Math.abs(w.y - q.y) < 10) { explode(s, q.x, q.y, 20, Infinity, q.o, ev); return false; }
    }
    if (goal) {
      chase(s, q, goal, 1, ev);
    } else q.vx *= 0.8;
    q.vy = Math.min(4, q.vy + 0.065 * pull(s));
    moveWorm(s, q);
    return true;
  }

  // ---- boomerang: out along the aim, curling upwards, then home to whoever threw it. It can hit each person once on each leg.
  function stepBoomerang(s, p, ev) { // returns false once caught or lost
    const w = s.w[p.o];
    if (++p.n > 240 || w.dead) return false;
    if (!p.back) {
      const up = p.dx < 0 ? -0.025 : 0.025;
      p.vx += p.dy * up - p.dx * 0.095; p.vy -= p.dx * up + p.dy * 0.095;
      if (p.n >= 45) { p.back = 1; p.hit = 0; }
    } else {
      const dx = w.x - p.x, dy = w.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 10) { w.ammo[BOOMERANG] = 1; w.re[BOOMERANG] = 0; w[w.off === BOOMERANG ? 'cool2' : 'cool'] = 20; ev.push({ e: 'catch', o: p.o, x: w.x, y: w.y }); return false; }
      p.vx = p.vx * 0.93 + dx / d * 0.35; p.vy = p.vy * 0.93 + dy / d * 0.35;
    }
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy))));
    for (let j = 0; j < n; j++) {
      const nx = p.x + p.vx / n, ny = p.y + p.vy / n;
      if (!p.back && solidAt(s, nx, ny)) { p.back = 1; p.hit = 0; p.vx *= -0.4; p.vy *= -0.4; ev.push({ e: 'clack', o: p.o, x: p.x, y: p.y }); break; } // on the way home nothing stops it
      p.x = nx; p.y = ny;
      s.w.forEach((e, i) => {
        if (i === p.o || e.dead || (p.hit >> i) & 1 || Math.abs(e.x - nx) > 7 || Math.abs(e.y - ny) > 8) return;
        p.hit |= 1 << i; e.vx += p.vx * 0.3; e.vy += p.vy * 0.3 - 0.4;
        hurt(s, i, 40, p.o, ev);
      });
    }
    return true;
  }

  // ---- portals: one green and one pink each. Whoever or whatever goes in one comes out of the other just as fast.
  const twin = (s, g) => s.gates.find(q => q.o === g.o && q.c !== g.c);
  const spill = (s, g) => { for (let k = 6; k < 16; k++) if (!solidBox(s, g.x + g.nx * k, g.y + g.ny * k)) return { x: g.x + g.nx * k, y: g.y + g.ny * k }; return null; }; // the first spot in front with room to stand
  function openGate(s, p, ev) {
    let nx = 0, ny = 0; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (!solidAt(s, p.x + i, p.y + j)) { nx += i; ny += j; } // which way the wall faces
    const m = Math.sqrt(nx * nx + ny * ny), g = { o: p.o, c: p.c, x: p.x, y: p.y, nx: m ? nx / m : 0, ny: m ? ny / m : -1 };
    if (!s.gates.some(q => q.o === g.o && q.c !== g.c && far(q, g) < 16)) {
      carve(s, g.x + g.nx * 7, g.y + g.ny * 7, 7);
      if (spill(s, g)) { s.gates = s.gates.filter(q => q.o !== g.o || q.c !== g.c); s.gates.push(g); ev.push({ e: 'gate', o: p.o, x: g.x, y: g.y, c: g.c }); return; }
    }
    ev.push({ e: 'clack', o: p.o, x: p.x, y: p.y }); // no room for one here
  }
  function warp(s, b, g) { // b: anything with a place and a speed
    const h = twin(s, g), at = h && spill(s, h); if (!at) return false;
    const out = Math.max(1.2, -(b.vx * g.nx + b.vy * g.ny)), along = b.vy * g.nx - b.vx * g.ny;
    b.x = at.x; b.y = at.y; b.vx = h.nx * out + h.ny * along; b.vy = h.ny * out - h.nx * along; return true;
  }
  function throughGate(s, p, ev) {
    if (!s.gates.length || p.k === PORTAL || p.back || p.stuck) return;
    if (p.wp) { p.wp--; return; }
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy))));
    for (let k = 0; k <= n; k++) {
      const q = { x: p.x + p.vx * k / n, y: p.y + p.vy * k / n }, g = s.gates.find(g => far(g, q) < 6 && p.vx * g.nx + p.vy * g.ny < 0);
      if (g && warp(s, p, g)) { p.wp = 10; ev.push({ e: 'warp', o: p.o, x: p.x, y: p.y }); return; }
    }
  }
  const held = (s, g) => { for (let k = 1; k < 5; k++) if (solidAt(s, g.x - g.nx * k, g.y - g.ny * k)) return !s.w[g.o].gone; return false; }; // gone once its wall is

  // ---- storm hammer: stays where it lands, shocking rivals who come near, until it is called back
  function stepHammer(s, p, ev) { // returns false once caught or lost
    const w = s.w[p.o]; p.n++;
    if (w.dead) return false;
    const strike = dmg => s.w.forEach((e, i) => {
      if (i === p.o || e.dead || (p.hit >> i) & 1 || Math.abs(e.x - p.x) > 8 || Math.abs(e.y - p.y) > 9) return;
      p.hit |= 1 << i; e.vx += p.vx * 0.4; e.vy += p.vy * 0.3 - 0.6; ev.push({ e: 'smack', o: i, x: e.x, y: e.y }); hurt(s, i, dmg, p.o, ev);
    });
    if (p.back) { // nothing stops it on the way home
      const dx = w.x - p.x, dy = w.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 11 || ++p.back > 240) { w.ammo[HAMMER] = 1; w[w.off === HAMMER ? 'cool2' : 'cool'] = 25; ev.push({ e: 'catch', o: p.o, x: w.x, y: w.y }); return false; }
      p.vx = p.vx * 0.9 + dx / d * 0.65; p.vy = p.vy * 0.9 + dy / d * 0.65; p.x += p.vx; p.y += p.vy; strike(25);
      return true;
    }
    if (p.stuck) {
      let rests = false; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) rests = rests || solidAt(s, p.x + i, p.y + j);
      if (!rests) { p.stuck = 0; return true; } // what it lay on was blown away
      if (++p.stuck % 20 === 10) s.w.forEach((e, i) => { if (far(p, e) < SHOCK && sees(s, p, e) && stun(s, i, 35, p.o)) { ev.push({ e: 'zap', o: i, x: e.x, y: e.y }); hurt(s, i, 8, p.o, ev); } });
      return true;
    }
    p.vy += 0.05 * pull(s);
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy))));
    for (let j = 0; j < n; j++) {
      const nx = p.x + p.vx / n, ny = p.y + p.vy / n;
      if (solidAt(s, nx, ny)) { p.stuck = 1; p.vx = p.vy = 0; ev.push({ e: 'slam', o: p.o, x: p.x, y: p.y }); break; }
      p.x = nx; p.y = ny; strike(35);
    }
    return true;
  }

  // ---- things that fly dead straight: portal shots, the Hadouken, webs and the ice blast
  const LIFE = { [PORTAL]: 160, [HADOUKEN]: 130, [WEB]: 24, [ICE]: 70 };
  function freeze(s, x, y) { // ice on the wall it hit, or on the ground below whoever it hit
    for (let k = 0; k < 40 && !solidAt(s, x, y + 1); k++) { if ([-3, 3].some(d => solidAt(s, x + d, y)) && k === 0) break; y++; }
    if (solidAt(s, x, y + 1) || solidAt(s, x - 3, y) || solidAt(s, x + 3, y)) { s.slicks = s.slicks.filter(q => far(q, { x, y }) > 9); s.slicks.push({ x, y, n: SLICK }); }
  }
  const burns = (s, q, d) => s.p.some(p => (p.k === FLAME || p.k === HADOUKEN) && far(p, q) < d) || s.fire.some(c => far({ x: (c.at % (s.W / CELL)) * CELL + 4, y: Math.floor(c.at / (s.W / CELL)) * CELL + 4 }, q) < d);
  function stepGround(s, ev) { // webs and ice: both go in a fire, and ice melts by itself
    if (s.webs.length) s.webs = s.webs.filter(q => { if (!burns(s, q, WEBBED - 3)) return true; ev.push({ e: 'burnt', o: q.o, x: q.x, y: q.y }); return false; });
    if (s.slicks.length) s.slicks = s.slicks.filter(q => --q.n > 0 && !burns(s, q, ICED - 3));
  }
  function splat(s, p, x, y, ev, hit = 0) { // one spot holds one web
    if (!s.webs.some(q => far(q, { x, y }) < 9)) s.webs.push({ o: p.o, x, y, t: ri(s, ANG) });
    ev.push({ e: 'web', o: p.o, x, y, hit });
  }
  function stepBolt(s, p, ev) { // returns false once spent
    if (++p.n > LIFE[p.k]) { if (p.k === WEB) splat(s, p, p.x, p.y, ev); return false; } // out in the open a web bursts and sticks to the back wall
    const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1, n = Math.max(1, Math.ceil(speed)), fat = p.k === HADOUKEN || p.k === ICE ? 4 : 2;
    for (let j = 0; j < n; j++) {
      const nx = p.x + p.vx / n, ny = p.y + p.vy / n;
      if (solidAt(s, nx, ny)) {
        if (p.k === PORTAL) openGate(s, p, ev); else if (p.k === WEB) splat(s, p, p.x, p.y, ev); else { if (p.k === HADOUKEN) carve(s, nx, ny, 9); else freeze(s, p.x, p.y); ev.push({ e: 'fizz', o: p.o, x: p.x, y: p.y }); }
        return false;
      }
      p.x = nx; p.y = ny;
      if (p.k === PORTAL) continue;
      for (let i = 0; i < s.w.length; i++) {
        const e = s.w[i];
        if (i === p.o || e.dead || Math.abs(e.x - nx) > 4 + fat || Math.abs(e.y - ny) > 5 + fat || (e.team === s.w[p.o].team && (!s.ff || p.k !== HADOUKEN))) continue;
        if (p.k === HADOUKEN) { e.vx += p.vx / speed * 3.4; e.vy += p.vy / speed * 2.4 - 1.4; ev.push({ e: 'smack', o: i, x: nx, y: ny }); hurt(s, i, 34, p.o, ev, true); }
        else if (p.k === WEB) { splat(s, p, e.x, e.y, ev, 1); hurt(s, i, 20, p.o, ev); }
        else { if (stun(s, i, FROZEN, p.o)) { e.froz = FROZEN; e.vx = 0; ev.push({ e: 'freeze', o: i, x: e.x, y: e.y }); } freeze(s, e.x, e.y); hurt(s, i, 15, p.o, ev); }
        return false;
      }
    }
    return true;
  }

  function stepShot(s, p, ev) { // returns false once spent
    if (p.k === HAMMER) return stepHammer(s, p, ev);
    if (p.k in LIFE) return stepBolt(s, p, ev);
    if (p.k === BOOMERANG) return stepBoomerang(s, p, ev);
    const bouncy = p.k === GRENADE || (p.k >= RELIC && p.k <= TAR);
    p.n++;
    if (p.k === BAZOOKA) { if (p.n < 40) { p.vx *= 1.025; p.vy *= 1.025; } p.vy += 0.008 * pull(s); }
    else if (p.k === FLAME) { if (p.n > 28) return false; p.vx *= 0.96; p.vy = p.vy * 0.96 - 0.01; } // reaches about 70
    else p.vy += (p.k === GRENADE ? 0.055 : p.k >= CANISTER && p.k !== SLUG ? 0.04 : 0.012) * pull(s);
    if (p.k === RELIC && p.n > 150) { explode(s, p.x, p.y, 57, 180, p.o, ev, { e: 'holy', o: p.o, x: p.x, y: p.y, r: 57 }); return false; } // three grenades' worth
    if (p.k === VOID && p.n > 90) { s.holes.push({ o: p.o, x: p.x, y: p.y, n: 0 }); ev.push({ e: 'hole', o: p.o, x: p.x, y: p.y }); return false; }
    if (p.k === TAR && p.n > 110) { gum(s, p, p.x, p.y, ev); return false; }
    if (p.k === GRENADE && p.n > 110) { explode(s, p.x, p.y, 19, 85, p.o, ev); return false; }
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy))));
    for (let j = 0; j < n; j++) {
      const nx = p.x + p.vx / n, ny = p.y + p.vy / n;
      if (bouncy) {
        const hx = solidAt(s, nx, p.y), hy = solidAt(s, p.x, ny);
        if (hx || hy || solidAt(s, nx, ny)) {
          if (hx || !hy) p.vx *= -0.55; else p.vx *= 0.8;
          if (hy || !hx) p.vy *= -0.55; else p.vy *= 0.8;
          break;
        }
      }
      p.x = nx; p.y = ny;
      if (p.k === RELIC || p.k === VOID) continue; // these two only go by the clock
      for (let i = 0; i < s.w.length; i++) {
        const e = s.w[i], wide = p.k === FLAME ? p.n * 0.15 : 0; // flames spread as they go
        if ((i === p.o && (p.n < 25 || wide)) || !hits(e, Math.abs(nx - e.x) < wide ? e.x : nx - Math.sign(nx - e.x) * wide, Math.abs(ny - e.y) < wide ? e.y : ny - Math.sign(ny - e.y) * wide)) continue;
        if (p.k >= TAR && s.w[i].team === s.w[p.o].team) continue; // slow grenades and mercenaries leave their own side alone
        if (p.k === BAZOOKA) explode(s, nx, ny, 21, 65, p.o, ev);
        else if (p.k === TAR) gum(s, p, nx, ny, ev);
        else if (p.k === CANISTER) ignite(s, p, nx, ny, ev);
        else if (p.k === CLOD) pileUp(s, p, nx, ny, ev);
        else if (p.k === GRENADE) explode(s, nx, ny, 19, 85, p.o, ev);
        else { if (!wide) { e.vx += p.vx * 0.05; e.vy += p.vy * 0.05; } hurt(s, i, p.k === UZIS && p.n > 18 ? 3 : PELLET_DMG[p.k], p.o, ev, p.k === FLAME); }
        return false;
      }
      if (!bouncy && solidAt(s, nx, ny)) {
        if (p.k === FLAME) return false;
        if (p.k === BAZOOKA) explode(s, nx, ny, 21, 65, p.o, ev);
        else if (p.k === CANISTER) ignite(s, p, nx - p.vx / n * 3, ny - p.vy / n * 3, ev);
        else if (p.k === CLOD) pileUp(s, p, nx, ny, ev);
        else { carve(s, nx, ny, 2); ev.push({ e: 'chip', o: p.o, x: nx, y: ny }); }
        return false;
      }
    }
    return true;
  }

  // ---- bots: they press the same buttons a player would. They decide from the game alone, so every copy agrees.
  // react: ticks before shooting at someone who comes into view. miss: how far off the aim is. idle: how often they dawdle.
  // turn: how fast its aim moves at most. It starts to aim halfway through react.
  // rest: ticks off the trigger in every 150. lead: aims ahead of someone moving. greed: how far it will go for a crate. charge: how long it charges a Kamehameha.
  const SKILL = [null, { react: 80, miss: 0.3, idle: 0.5, rest: 70, lead: 0, greed: 70, turn: 1, charge: 60 }, { react: 34, miss: 0.1, idle: 0.1, rest: 0, lead: 1, greed: 220, turn: 2, charge: 100 }, { react: 9, miss: 0.025, idle: 0, rest: 0, lead: 1, greed: 220, turn: 3, charge: 130 }];
  const REACH = [[0, 150], [45, 260], [0, 95], [0, 220], [50, 170], [0, 66], [30, 115], [0, 34], [50, 240], [1e6, 0], [20, 130], [15, 220], [40, 220]], FAVOUR = [WEB, KATANAS, FLAME, SHOTGUN, HAMMER, KAME, HADOUKEN, BAZOOKA, UZIS, BOOMERANG, GRENADE]; // by weapon: useful range; and which to try first
  const FLIGHT = [[1e6, 0], [3.3, 0.008], [5, 0.012], [5.5, 0.012], [3, 0.055], [3, 0], [3.4, 0], [1e6, 0], [60, 0], [8, 0], [4.6, 0.05], [3.4, 0], [6, 0], [3.4, 0.04]]; // speed and drop, by slot
  const far = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); };
  function sees(s, a, b) {
    const n = Math.ceil(far(a, b) / 3);
    for (let k = 1; k < n; k++) if (solidAt(s, a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n)) return false;
    return true;
  }
  function overFoe(s, i) { // is the aim passing over someone in view, allowing for how this weapon's shots drop?
    const w = s.w[i], [v, g] = FLIGHT[w.prev & DIG ? w.off : w.sel], c = cos(w.aim), n = sin(w.aim);
    return s.w.some((e, j) => {
      const dx = (e.x - w.x) * w.face;
      if (e.team === w.team || e.dead || e.safe || e.fr || e.sh || dx <= 0) return false;
      const d = far(w, e); if (d > 260) return false;
      const t = d / v, y = e.y - w.y - g * pull(s) * t * t / 2;
      return c * dx + n * y > 0 && Math.abs(c * y - n * dx) < Math.min(10, d * 0.13) && sees(s, w, e);
    });
  }
  function mateInWay(s, i, d) { // would a shot this far go past a team mate it could hurt?
    if (!s.teams || !s.ff) return false;
    const w = s.w[i], a = angle(w), c = cos(a), n = sin(a);
    return s.w.some((e, j) => { const x = e.x - w.x, y = e.y - w.y, f = c * x + n * y; return j !== i && e.team === w.team && !e.dead && f > 0 && f < d + 20 && Math.abs(c * y - n * x) < 10; });
  }
  function burning(s, i, at) { return s.fire.some(c => c.at === at && c.o !== i); }
  function botPath(s, i, goal) { // cheapest way there: open air, then dirt, never rock or someone else's fire
    const w = s.w[i], cw = s.W / CELL, ch = s.H / CELL, cell = o => Math.floor(o.y / CELL) * cw + Math.floor(o.x / CELL);
    const from = cell(w), to = cell(goal), cost = new Int32Array(cw * ch), dist = new Int32Array(cw * ch).fill(1e9), next = new Int32Array(cw * ch).fill(-1), line = [[to]];
    for (const c of s.fire) if (c.o !== i) cost[c.at] = 99;
    const price = at => {
      if (cost[at]) return cost[at];
      const x = (at % cw) * CELL + 4, y = Math.floor(at / cw) * CELL + 4; let p = 2;
      for (let dy = -4; dy <= 4; dy += 4) for (let dx = -4; dx <= 4; dx += 4) {
        const px = x + dx, py = y + dy, t = px < 0 || py < 0 || px >= s.W || py >= s.H ? ROCK : s.t[py * s.W + px];
        if (t === ROCK) p = 99; else if (t === DIRT && p < 4) p = 4;
      }
      return cost[at] = p;
    };
    dist[to] = 0;
    for (let c = 0; c < line.length && dist[from] > c; c++) for (const at of line[c] || []) {
      if (dist[at] !== c) continue;
      const cx = at % cw;
      for (const n of [cx > 0 ? at - 1 : -1, cx < cw - 1 ? at + 1 : -1, at - cw, at + cw]) {
        if (n < 0 || n >= cw * ch) continue;
        const p = n === from ? 2 : price(n), d = c + p + (n === at + cw ? 1 : 0); // climbing is a bit dearer
        if (p < 99 && d < dist[n]) { dist[n] = d; next[n] = at; (line[d] = line[d] || []).push(n); }
      }
    }
    w.bx = goal.x; w.by = goal.y;
    if (next[from] < 0 || from === to) return;
    const a = next[from], b = a === to ? a : next[a], at = b - a === a - from ? b : a; // two cells ahead on a straight, one at corners
    w.bx = (at % cw) * CELL + 4; w.by = Math.floor(at / cw) * CELL + 4;
  }
  function botPlan(s, i) { // a few times a second: who to fight and where to go
    const w = s.w[i], k = SKILL[w.bot];
    let best = 1e9, goal = null, loot = 1e9;
    w.bt = -1;
    s.w.forEach((e, j) => {
      if (e.team === w.team || e.dead) return;
      const d = far(w, e) * (sees(s, w, e) ? 0.5 : 1) * (e.fr || e.sh ? 3 : 1);
      if (d < best) { best = d; w.bt = j; goal = e; }
    });
    w.bg = 0;
    if (!w.sp) for (const b of s.boxes) { const d = far(w, b); if (d < loot && d < Math.min(k.greed, best)) { loot = d; goal = b; w.bg = 1; } }
    if (s.crate && w.hp < 60) { goal = { x: s.cx, y: s.cy }; w.bg = 1; }
    if (w.y < s.H * 0.32 && (s.raids.some(r => r.o !== i) || s.bombs.some(b => b.o !== i))) { goal = { x: w.x, y: s.H * 0.5 }; w.bg = 1; } // siren: get underground
    const hole = s.holes.find(h => far(w, h) < GRASP + 25);
    if (hole) { goal = { x: Math.max(20, Math.min(s.W - 20, w.x + (w.x > hole.x ? 150 : -150))), y: w.y }; w.bg = 1; } // run
    if (goal) botPath(s, i, goal); else { w.bx = w.x; w.by = w.y; }
    if (w.bk < 0) w.bk++; else if (Math.abs(w.x - w.ox) + Math.abs(w.y - w.oy) < 4 && !w.bs && goal) { if (++w.bk > 9) w.bk = -5; } else w.bk = 0; // stuck: scramble for a second
    w.ox = w.x; w.oy = w.y;
    if (rnd(s) < 0.35) { w.be = rnd(s) * 2 - 1; w.bm = ri(s, 3) - 1; }
    w.bi = rnd(s) < k.idle ? 1 : 0;
    w.bn = 11;
  }
  function think(s, i) { // the buttons a bot holds this tick
    const w = s.w[i], k = SKILL[w.bot], e0 = w.bt;
    if (w.dead || w.fr || w.sh || s.over) { w.bs = 0; w.bn = 0; return 0; }
    if (--w.bn < 0) botPlan(s, i);
    let out = 0, dir = 0, up = false, off = 9;
    const tap = b => { if (!(w.prev & b)) out |= b; };
    const steer = (dx, dy) => { // turn the aim towards a direction; off: how far off it still is
      const d = Math.sqrt(dx * dx + dy * dy) || 1; off = (cos(w.aim) * dy - sin(w.aim) * Math.abs(dx)) / d;
      if (Math.abs(off) > 0.012 && !(Math.abs(off) < 0.08 && w.aimT > 5)) out |= off > 0 ? D : U;
      off = Math.abs(off);
    };
    const e = w.bt >= 0 ? s.w[w.bt] : null, d = e ? far(w, e) : 1e9, see = e && !e.dead && !e.safe && !e.fr && !e.sh && d < 260 && sees(s, w, e);
    w.bs = see && w.bt === e0 ? w.bs + 1 : 0;
    // which weapon
    let want = -1;
    const alone = w.sp === SHEEP || w.sp === NUKE || w.sp === RAID || w.sp === MERC || w.sp === GAUNTLET; // needs no aiming
    if (w.chg) want = see ? KAME : -1; // finish what it started
    else if (w.sp === SHEEP || ((w.sp === MERC || w.sp === GAUNTLET) && e) || (w.sp === NUKE && d < 130) || (w.sp === RAID && e && (e.y < s.H * 0.45 || w.hp < 45 || (s.tick >> 9) % 4 === 0)) || (w.sp && !alone && see && d > (w.sp === HOLY || w.sp === HOLE ? 90 : 40) && d < 200)) want = SLOT;
    else if (see) want = FAVOUR.find(g => w.guns.includes(g) && !w.re[g] && w.ammo[g] && d >= REACH[g][0] && d <= REACH[g][1] && !(g === WEB && (e.web || w.bs < 40))) ?? (!s.map && !w.re[LASER] && d <= REACH[LASER][1] ? LASER : -1);
    if (w.guns.includes(HAMMER) && !w.ammo[HAMMER] && !w.chg && w.sel !== SLOT && (s.tick + i * 60) % 300 < 24) { want = -1; tap(w.sel === HAMMER ? FIRE : w.off === HAMMER ? DIG : NEXT); } // now and then, call the hammer back
    if (want > LASER && w.sel !== want && w.off !== want) tap(NEXT);
    const inHand = w.sel === want || (want >= LASER && w.off === want), btn = want >= LASER && w.sel !== want && w.off === want ? DIG : FIRE; // off is 0, the laser, when there is no second weapon
    // where to go
    const dx = w.bx - w.x, dy = w.by - w.y, r = Math.sqrt(dx * dx + dy * dy) || 1;
    const here = Math.floor(w.y / CELL) * (s.W / CELL) + Math.floor(w.x / CELL), hot = s.fire.length > 0 && burning(s, i, here);
    const fight = see && !w.bg && !hot, ready = g => w.guns.includes(g) && !w.re[g];
    const near = w.hp < 35 ? 110 : ready(KATANAS) ? 14 : ready(FLAME) ? 40 : 110; // how close it wants to get
    if (w.bk < 0) { dir = w.bm || w.face; up = true; }
    else if (!w.bi || hot) {
      if (!fight || d > near) { if (Math.abs(dx) > 2) dir = dx > 0 ? 1 : -1; up = dy < -5; }
      else { up = w.bot > 1 && w.bm > 0; if (want < 0) dir = w.bm; }
    }
    const climb = dy < -8 && w.fuel < 40 && w.bk >= 0; // jetpack nearly dry: haul yourself up on the rope
    // aim and shoot, or dig through whatever is in the way
    if (want === SLOT && w.sel === SLOT && alone) tap(FIRE);
    else if (see && want >= 0) {
      const [v, g] = FLIGHT[want], t = d / v, miss = w.be * k.miss, tx = e.x - w.x + e.vx * t * k.lead, ty = e.y - w.y + (e.ground ? 0 : e.vy * t * 0.5 * k.lead) - g * pull(s) * t * t / 2, ax = tx - ty * miss, ay = ty + tx * miss;
      const side = Math.abs(ax) < 3 ? w.face : ax > 0 ? 1 : -1;
      if (side !== w.face) dir = side; else { if (dir !== side) dir = 0; if (w.bs * 2 > k.react) steer(ax, ay); else off = 9; }
      if (want === KAME) { // hold it until it is strong enough and lined up, sooner if they get close
        if (inHand && !(side === w.face && w.chg >= (d < 60 ? 40 : k.charge) && off * d < 8 && !mateInWay(s, i, d)) && (w.chg || w.bs > k.react)) out |= btn;
      } else if (side === w.face && inHand && w.bs > k.react && w.bs % 150 >= k.rest && off * d < 9 && !mateInWay(s, i, d)) { if (want === SLOT) tap(FIRE); else out |= btn; }
    } else {
      if (w.chg) out |= w.sel === KAME ? FIRE : DIG;
      const wall = w.bk < 0 || solidBox(s, w.x + dx / r * 4, w.y + dy / r * 4) || (dy < -8 && solidBox(s, w.x, w.y - 8)); // or a low ceiling
      if (wall) { steer(w.bk < 0 ? w.bm * 2 : dx, w.bk < 0 ? -2 : dy); if (!s.map && off < 0.35 && (!dir || dir === w.face)) out |= DIG; }
      else if (climb && w.rope < 2) { steer(dx * 0.5, -Math.abs(dy)); if (off < 0.15) tap(ROPE); }
      else if (Math.abs(dx) > 2 && !w.rope) steer(1, 0);
    }
    if (dir) out |= dir > 0 ? R : L;
    if (w.rope > 1) { // let go at the top, or once it pulls the wrong way
      const hx = w.rx - w.x, hy = w.ry - w.y, h = Math.sqrt(hx * hx + hy * hy);
      if (hx * dx + hy * dy <= 0 || (h < 44 && w.vy > -0.6) || w.fuel > 85) tap(JUMP);
    } else if (w.rope) up = false;
    else if (up) { if (w.ground) { if (w.fuel > 25 || dy > -20) tap(JUMP); } else if (w.fuel > 15 || (w.fuel >= 1 && w.prev & JUMP)) out |= JUMP; }
    return out;
  }

  function step(s, inputs, ev) {
    if (s.count) { // everything holds still until GO
      if (s.count % 60 === 0) ev.push({ e: 'beep', o: 0, x: 0, y: 0 });
      if (--s.count === 0) ev.push({ e: 'go', o: 0, x: 0, y: 0 });
      s.w.forEach((w, i) => { w.prev = inputs[i]; }); s.tick++;
      return;
    }
    if (s.over) {
      s.over++;
      if (s.over > 120 && inputs.some((n, i) => n & ~s.w[i].prev & FIRE)) {
        s.round++; startRound(s); s.w.forEach((w, i) => { w.prev = inputs[i]; }); s.tick++;
        return;
      }
    }
    for (let i = 0; i < s.w.length; i++) stepWorm(s, i, s.w[i].bot ? think(s, i) : inputs[i], ev);
    const shots = s.p; s.p = [];
    const left = shots.filter(p => { throughGate(s, p, ev); return stepShot(s, p, ev); });
    s.p = left.filter(p => { // two fireballs that meet cancel out
      const q = (p.k === HADOUKEN || p.k === ICE) && left.find(q => (q.k === HADOUKEN || q.k === ICE) && q.o !== p.o && far(p, q) < 10);
      if (q) ev.push({ e: 'clash', o: Math.min(p.o, q.o), x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      return !q;
    });
    s.gates = s.gates.filter(g => held(s, g));
    stepFire(s, ev); stepGround(s, ev);
    s.sheep = s.sheep.filter(q => stepSheep(s, q, ev));
    s.mercs = s.mercs.filter(q => stepMerc(s, q, ev));
    s.nukes = s.nukes.filter(k => stepNuke(s, k, ev));
    s.raids = s.raids.filter(r => stepRaid(s, r, ev));
    s.bombs = s.bombs.filter(b => stepBomb(s, b, ev));
    s.holes = s.holes.filter(h => stepHole(s, h, ev));
    const falls = !s.map || s.tick & 1; // crates sink at half speed too
    for (const b of s.boxes) if (falls && !solidAt(s, b.x, b.y + 5)) b.y += 1;
    if (--s.boxT <= 0) {
      s.boxT = 420 + ri(s, 360);
      const luck = rnd(s), k = luck < 0.08 ? NUKE : NAPALM + Math.floor((luck - 0.08) / 0.92 * 9); // the nuke is a bit rarer than the rest
      if (s.boxes.length < s.w.length + 1) for (let n = 0; n < 60; n++) {
        const x = 14 + ri(s, s.W - 28), y = 14 + ri(s, s.H - 28);
        if (rockFree(s, x, y)) { carve(s, x, y, 7); s.boxes.push({ x, y, k }); break; }
      }
    }
    if (s.crate) { if (falls && !solidAt(s, s.cx, s.cy + 4)) s.cy += 1; }
    else if (--s.crateT <= 0) { const p = freeSpot(s); carve(s, p.x, p.y, 7); s.crate = 1; s.cx = p.x; s.cy = p.y; }
    s.tick++;
  }

  const charge = w => w.re[LASER] ? 1 - w.re[LASER] / WEAPONS[LASER].reload : w.ammo[LASER] / WEAPONS[LASER].ammo; // the laser's, 0 to 1
  // What the player is holding, for the displays: name, how full, and whether it is reloading.
  function gun(w, k = w.sel) {
    if (k >= SLOT) return { name: w.sp ? SPECIALS[w.sp].name : '', full: 1, reloading: false, special: true };
    const q = WEAPONS[k], re = w.re[k] || 0;
    return { name: q.name, full: re ? 1 - re / q.reload : k === KAME && w.chg ? w.chg / CHARGE : k === KAME && w.blast ? w.blast / BEAM : w.ammo[k] / q.ammo, reloading: re > 0, charging: k === KAME && w.chg + w.blast > 0, special: false };
  }

  const hold = (w, right) => (w.aim - HIGHEST + 1) << AIMBIT | (right ? RIGHT : 0); // a stick's way of saying: keep the aim where it is
  return { AIMBIT, hold, UZIS, PORTAL, HAMMER, HADOUKEN, WEB, WEBBED, ICED, ICE, SHOCK, KAME, CHARGE, BEAM, girth, CHOOSE, kitBits, BOOMERANG, FLAME, KATANAS, BLADE, point, hurt, gun, charge, LASER, SPECIALS, SLOT, CELL, BURN, FRIDGE, BLAST_AT, BUILD, WARNING, CANISTER, CLOD, RELIC, VOID, TAR, SLUG, HIRED, PULL, GRASP, FUEL, MAXP, LEFT, sizeFor, EMPTY, DIRT, ROCK, WEAPONS, WIN, MAXHP, L, R, U, D, FIRE, JUMP, ROPE, NEXT, PREV, DIG, sin, cos, angle, create, join, pack, unpack, step, copyInto, hash };
})();
