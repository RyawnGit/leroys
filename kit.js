// Your Leroy: colours, outfit and weapons, and the screen for choosing them.
'use strict';
const Kit = (() => {
  const ITEMS = {
    hair: ['Bald', 'Mohawk', 'Afro', 'Long', 'Quiff'],
    hat: ['None', 'Beanie', 'Cowboy', 'Top hat', 'Miner', 'Viking', 'Cap', 'Propeller'],
    scarf: ['None', 'Red scarf', 'Striped', 'Bandana', 'Boa'],
    shades: ['None', 'Classic', 'Round', 'Hearts', '3D'],
  };
  const TITLES = { hair: 'Hair', hat: 'Hat', scarf: 'Scarf', shades: 'Sunglasses' };
  const COLORS = ['Green', 'Orange', 'Blue', 'Pink', 'Red', 'Yellow', 'Purple', 'White'], PICKS = 3;
  const $ = id => document.getElementById(id);

  // Anything may arrive here (old saves, other players), so keep only what makes sense.
  const list = (v, max, n, min = 0) => { const out = [...new Set(Array.isArray(v) ? v : [])].filter(x => Number.isInteger(x) && x >= min && x < max).slice(0, n); for (let k = min; out.length < n; k++) if (!out.includes(k)) out.push(k); return out; };
  const index = (v, key) => Number.isInteger(v) && v >= 0 && v < ITEMS[key].length ? v : 0;
  function clean(k) {
    k = k && typeof k === 'object' ? k : {};
    const out = { cols: list(k.cols, COLORS.length, 4), guns: list(k.guns, Sim.WEAPONS.length, PICKS, 1) };
    for (const key in ITEMS) out[key] = index(k[key], key);
    return out;
  }
  const isSecret = k => !k.hair && k.hat === 7 && !k.scarf && !k.shades && k.cols.join() === '0,1,4,2';
  // What a player ends up wearing: their first colour that nobody else has.
  function look(k, taken = []) {
    const c = [...k.cols, ...COLORS.keys()].find(c => !taken.includes(c)), out = { c, bb: isSecret(k) ? 1 : 0 };
    for (const key in ITEMS) out[key] = k[key];
    return out;
  }
  const KEYCAPS = '1234567890-=', GUNS = Sim.WEAPONS.map((_, k) => k).slice(1); // the laser is not a pick: everyone has it
  const looks = kits => kits.reduce((out, k) => [...out, look(k, out.map(o => o.c))], []);
  function cleanLook(o) {
    o = o && typeof o === 'object' ? o : {};
    const out = { c: Number.isInteger(o.c) && o.c >= 0 && o.c < COLORS.length ? o.c : 0, bb: o.bb ? 1 : 0 };
    for (const key in ITEMS) out[key] = index(o[key], key);
    return out;
  }

  let mine = clean(null), draft = null;
  try { mine = clean(JSON.parse(localStorage.getItem('leroys-kit'))); } catch {}

  // ---- the screen
  // Pressing a picked one drops it and the rest move up. When all places are taken, a new one replaces the last.
  function toggle(picks, v, max) { const at = picks.indexOf(v); if (at >= 0) picks.splice(at, 1); else { if (picks.length === max) picks.pop(); picks.push(v); } }
  let was = 0;
  function refresh() {
    const whole = { ...draft, cols: list(draft.cols, COLORS.length, 4), guns: list(draft.guns, Sim.WEAPONS.length, PICKS, 1) }, o = look({ ...draft, cols: whole.cols });
    o.bb = isSecret(draft) ? 1 : 0;
    const p = View.portrait(o, whole.guns[0]), stage = $('kitStage');
    p.e.style.setProperty('--foot', p.foot); p.e.className = View.pixel ? 'pixel' : ''; stage.replaceChildren(p.e);
    $('kitName').textContent = o.bb ? 'BING BONG' : ($('name').value.trim() || 'LEROY').toUpperCase(); $('kitName').style.color = View.colors[o.c];
    if (o.bb && !was) Sound.play({ e: 'pick', o: 0 }, true);
    was = o.bb;
    $('kitColors').querySelectorAll('button').forEach((b, i) => { const n = draft.cols.indexOf(i); b.textContent = n < 0 ? '' : n + 1; b.setAttribute('aria-pressed', n >= 0); b.style.background = View.colors[i]; });
    $('kitGuns').querySelectorAll('button').forEach((b, i) => { const n = draft.guns.indexOf(GUNS[i]); b.dataset.n = n < 0 ? '' : n + 1; b.setAttribute('aria-pressed', n >= 0); });
    for (const key in ITEMS) $('kit-' + key).textContent = ITEMS[key][draft[key]];
  }
  function build() {
    const button = (label, act) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = () => { Sound.unlock(); act(); refresh(); }; return b; };
    COLORS.forEach((n, i) => $('kitColors').append(button(n, () => toggle(draft.cols, i, 4))));
    for (const key in ITEMS) {
      const row = document.createElement('div'), name = document.createElement('span'), title = document.createElement('small'), value = document.createElement('b'), n = ITEMS[key].length;
      const step = d => () => { draft[key] = (draft[key] + d + n) % n; }, back = button(TITLES[key] + ': previous', step(-1)), next = button(TITLES[key] + ': next', step(1));
      back.textContent = '<'; next.textContent = '>'; title.textContent = TITLES[key]; value.id = 'kit-' + key;
      row.className = 'pick'; name.setAttribute('aria-live', 'polite'); name.append(title, ' ', value); row.append(back, name, next); $('kitRows').append(row);
    }
    GUNS.forEach(i => { const b = button(Sim.WEAPONS[i].name, () => toggle(draft.guns, i, PICKS)); label(b, i); $('kitGuns').append(b); });
  }
  function label(b, i) { const src = InkArt.gunIcon(i), c = document.createElement('canvas'), t = document.createElement('span'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); t.textContent = Sim.WEAPONS[i].name; b.append(c, t); }

  // ---- new weapons while waiting to come back. Only for this match: what you saved stays as it is.
  let life = null; // null while alive, else { guns, touched, ready }
  function mark() { $('swapGuns').querySelectorAll('button').forEach((b, k) => { const n = life.guns.indexOf(GUNS[k]); b.dataset.n = n < 0 ? '' : n + 1; b.setAttribute('aria-pressed', n >= 0); }); $('swapReady').disabled = !life.touched || life.guns.length < PICKS; }
  function choose(k) { if (!life || life.ready || !(k in GUNS)) return; toggle(life.guns, GUNS[k], PICKS); life.touched = true; mark(); }
  function ready() { if (life && life.touched && life.guns.length === PICKS) { life.ready = true; $('swap').hidden = true; } }
  // Once a tick: shows or hides the choice, and gives the bits to send.
  function between(w, on) {
    if (!on) { if (life) { life = null; $('swap').hidden = true; } return 0; }
    if (!life) {
      if (!$('swapGuns').children.length) GUNS.forEach((i, k) => { const b = document.createElement('button'), n = document.createElement('kbd'); b.type = 'button'; b.setAttribute('aria-label', Sim.WEAPONS[i].name); n.textContent = KEYCAPS[k]; label(b, i); b.append(n); b.onclick = e => { choose(k); if (e.detail) b.blur(); }; $('swapGuns').append(b); });
      life = { guns: w.guns.slice(), touched: false, ready: false }; mark(); $('swap').hidden = false;
    }
    if (!life.touched) return 0;
    if (life.guns.length === PICKS) life.sent = Sim.kitBits(life.guns);
    // After Ready, send it only until the game has it, because sending it is what holds the clock.
    return life.ready && Sim.kitBits(w.guns) === life.sent ? 0 : life.sent || Sim.kitBits(w.guns);
  }
  function face() { const o = look(mine), p = View.portrait(o, mine.guns[0]); p.e.style.setProperty('--foot', p.foot); p.e.className = View.pixel ? 'pixel' : ''; $('youStage').replaceChildren(p.e); } // your Leroy on the first screen
  function open() { if (!$('kitGuns').children.length) build(); draft = structuredClone(mine); was = isSecret(draft) ? 1 : 0; refresh(); }
  function save() { mine = clean(draft); try { localStorage.setItem('leroys-kit', JSON.stringify(mine)); } catch {} }
  const mix = n => [...Array(n).keys()].map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  function random() {
    const k = { cols: mix(COLORS.length).slice(0, 4), guns: mix(GUNS.length).map(i => GUNS[i]).filter(k => k !== Sim.PORTAL).slice(0, PICKS) }; // bots can't use portals
    for (const key in ITEMS) k[key] = Math.floor(Math.random() * ITEMS[key].length);
    return k;
  }
  function shuffle() { draft = { ...random(), guns: draft.guns }; refresh(); }
  const BOTS = ['WIGGLES', 'NOODLE', 'SPUD', 'GRUB', 'SQUIRM', 'MUDGE', 'BISCUIT', 'TURNIP'];
  const crew = () => mix(BOTS.length).slice(0, Sim.MAXP - 1).map(i => ({ name: BOTS[i] + ' BOT', kit: random() })); // three bots, dressed and armed
  return { face, ITEMS, clean, cleanLook, look, looks, open, save, shuffle, crew, choose, ready, between, get mine() { return mine; } };
})();
