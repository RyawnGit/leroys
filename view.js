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
    for (const q of s.sheep) spot(q.x, q.y, dot * 0.8, '#f4ead0');
    s.w.forEach((q, i) => { if (!q.dead) spot(q.x, q.y, dot, art.names[who[i].c]); });
  }

  const set = (key, v, apply) => { if (shown[key] !== v) { shown[key] = v; apply(v); } };
  function panels(s, me) {
    const w = s.w[me], q = Sim.gun(w), slot = w.sel + ':' + w.sp, m = $('mini'), h = Math.round(208 * s.H / s.W);
    set('mh', h, v => { m.width = 216; m.height = v + 8; });
    minimap(m.getContext('2d'), s, 4, 4, 208, h);
    set('hp', Math.round(w.hp), v => { $('hp').style.width = v + '%'; });
    set('jet', Math.round(100 * w.fuel / Sim.FUEL), v => { $('jet').style.width = v + '%'; });
    set('laser', Math.round(100 * Sim.charge(w)), v => { $('laser').style.width = v + '%'; });
    set('hot', w.re[Sim.LASER] > 0, v => { $('laser').classList.toggle('reloading', v); });
    set('gun', slot, () => {
      $('gun').classList.toggle('special', q.special);
      $('gunName').textContent = q.name;
      const c = $('gunIcon'), g = c.getContext('2d'), sp = InkArt.gunSprite && look === 'ink' ? InkArt.gunSprite(w) : null;
      c.hidden = !sp;
      if (sp) { g.clearRect(0, 0, c.width, c.height); const k = Math.min(c.width / sp.e.width, c.height / sp.e.height); g.drawImage(sp.e, (c.width - sp.e.width * k) / 2, (c.height - sp.e.height * k) / 2, sp.e.width * k, sp.e.height * k); }
    });
    set('ammo', Math.round(100 * q.full), v => { $('ammo').style.width = v + '%'; });
    set('re', q.reloading, v => { $('ammo').classList.toggle('reloading', v); });
  }

  let goAt = -1e9;
  function draw(s, me, names, note, snap, frozen) {
    const touch = document.body.classList.contains('touch');
    if (touch && !landscape()) return; // covered by the "turn your phone" message
    const big = frozen ? '' : s.count ? String(Math.ceil(s.count / 60)) : performance.now() - goAt < 700 ? 'GO!' : s.raids.some(r => r.n < Sim.WARNING && r.n % 24 < 16) ? 'AIR RAID!' : '';
    art.draw(s, me, names, note, snap || fresh, touch, big); fresh = false;
    if (touch) panels(s, me);
  }
  const heard = new Map();
  function events(list, tick, me) {
    for (const v of list) {
      const key = v.e + v.o + (v.e === 'bomb' ? ':' + v.c + ':' + v.d : ''), last = heard.get(key);
      const gap = v.e === 'laser' ? 1 : v.e === 'shot' ? 4 : v.e === 'hurt' || v.e === 'chip' ? 3 : 8;
      // After a rewind the same event can come round again a few ticks off.
      const isNew = last === undefined || Math.abs(tick - last) >= gap;
      if (v.e === 'go' && isNew) goAt = performance.now();
      art.effect(v, isNew); if (isNew) Gore.event(v, who && who[v.o] ? who[v.o].c : 0);
      if (isNew) { heard.set(key, tick); Sound.play(v, v.o === me); }
    }
  }
  return { dress, portrait: (o, gun) => art.portrait(o, gun), start: () => setLook(look), choose, fit, minimap, draw, events, particles: s => { Gore.step(s); art.particles(s); }, landscape, get edge() { return edge; }, get pixel() { return !!art.pixel; }, get colors() { return art.colors; } };
})();
