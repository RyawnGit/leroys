'use strict';
const $ = id => document.getElementById(id);
const KEYS = {
  ArrowLeft: Sim.L, KeyA: Sim.L, ArrowRight: Sim.R, KeyD: Sim.R, ArrowUp: Sim.U, KeyW: Sim.U, ArrowDown: Sim.D, KeyS: Sim.D,
  KeyJ: Sim.FIRE, KeyZ: Sim.FIRE, KeyK: Sim.JUMP, KeyX: Sim.JUMP, Space: Sim.JUMP, KeyL: Sim.ROPE, KeyC: Sim.ROPE,
  KeyE: Sim.NEXT, KeyQ: Sim.PREV, KeyF: Sim.DIG, KeyV: Sim.DIG,
};
const held = new Set();
let tapped = 0; // so a tap shorter than one tick still counts
const heldBits = () => [...held].reduce((b, c) => b | KEYS[c], 0);
// Online, a tick may have to wait. A press made meanwhile must not get lost, nor a second one run into the first, so presses are owed until they are played.
const TAPS = Sim.FIRE | Sim.JUMP | Sim.ROPE | Sim.NEXT | Sim.PREV | Sim.DIG;
let seen = 0, owed = 0, played = 0;
const due = keys => { owed |= keys & ~seen & TAPS; seen = keys; return (keys | owed) & ~(owed & played); };
const play = keys => { played = keys; owed &= ~keys; };
const readKeys = w => { const k = tapped | heldBits(), pad = $('pause').hidden ? Pad.read(w) : 0, m = Mouse.read(w, k); tapped = 0; return k | Touch.read(w) | pad | (pad >> Sim.AIMBIT ? m & (1 << Sim.AIMBIT) - 1 : m); }; // a stick in use beats a resting mouse

let game = null; // { mode, id, me, names, state, session }
let snap = false;
let lobby = null; // host only: { guests: [{ conn, name, heard, player }] }
let hostConn = null, hostHeard = 0, parcel = null; // parcel: the pieces of a game we are being sent

function show(id) { for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== id; if (id === 'menu') Kit.face(); }
function status(msg, bad) { $('status').textContent = msg; $('status').className = bad ? 'bad' : ''; }
function menu(msg = '', bad = false) {
  game = lobby = hostConn = parcel = null; Kit.between(null, false); Link.close(); Touch.clear(); Mouse.clear(); show('menu'); status(msg, bad);
  document.body.classList.remove('playing');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
const cleanName = (n, fallback) => String(n || '').replace(/[^A-Za-z0-9 \-.!?']/g, '').trim().slice(0, 12) || fallback;
const myName = fallback => cleanName($('name').value, fallback);
const seed = () => crypto.getRandomValues(new Int32Array(1))[0];

function begin(g) {
  game = g; snap = true; View.dress(g.looks); held.clear(); Touch.clear(); Mouse.clear(); tapped = seen = owed = played = 0; acc = 0; hostHeard = performance.now();
  Kit.between(null, false); show(null); document.body.classList.add('playing'); View.fit();
}
// Phones only allow this straight after a tap. iPhones don't allow it at all, which is fine.
function goFullscreen() {
  if (!Touch.on || !document.documentElement.requestFullscreen) return;
  document.documentElement.requestFullscreen().then(() => screen.orientation.lock('landscape')).catch(() => {});
}
function practice() {
  Sound.unlock(); goFullscreen(); Link.close(); $('invite').hidden = true;
  begin({ mode: 'practice', me: 0, names: [myName('PLAYER 1'), 'DUMMY'], looks: Kit.looks([Kit.mine, Kit.clean(null)]), state: Sim.create(seed(), 2, [Kit.mine.guns]) });
}

// ---- bots
const bots = { alone: 2, online: 0, skill: 2, win: Sim.WIN, ff: 1, teams: 0, map: 0 }; // how many in each kind of game, how good, kills to win, friendly fire, teams, and which map
const WINS = [5, 10, 15, 20, 30];
try { const b = JSON.parse(localStorage.getItem('leroys-bots')) || {}; if ([1, 2, 3].includes(b.alone)) bots.alone = b.alone; if ([1, 2, 3].includes(b.skill)) bots.skill = b.skill; if (WINS.includes(b.win)) bots.win = b.win; if (b.ff === 0) bots.ff = 0; if (b.teams === 1) bots.teams = 1; if (b.map === 1) bots.map = 1; } catch {}
function showBots() { for (const b of document.querySelectorAll('[data-bots]')) b.setAttribute('aria-pressed', bots[b.dataset.bots] === +b.dataset.n); }
for (const b of document.querySelectorAll('[data-bots]')) b.onclick = () => {
  bots[b.dataset.bots] = +b.dataset.n; showBots();
  try { localStorage.setItem('leroys-bots', JSON.stringify({ alone: bots.alone, skill: bots.skill, win: bots.win, ff: bots.ff, teams: bots.teams, map: bots.map })); } catch {}
  if (lobby && !game) updateLobby();
};
function againstBots() {
  Sound.unlock(); goFullscreen(); $('invite').hidden = true;
  const crew = Kit.crew().slice(0, bots.alone), all = [Kit.mine, ...crew.map(b => b.kit)];
  begin({ mode: 'bots', me: 0, names: [myName('PLAYER 1'), ...crew.map(b => b.name)], looks: Kit.looks(all), state: Sim.create(seed(), all.length, all.map(k => k.guns), [0, ...crew.map(() => bots.skill)], { ...bots, sides: bots.teams ? all.map((_, i) => i % 2) : null }) });
}

// ---- hosting
const crew = () => lobby.crew.slice(0, Math.min(bots.online, Sim.MAXP - 1 - lobby.guests.length)); // people come first
const names = () => [myName('PLAYER 1'), ...lobby.guests.map((g, i) => cleanName(g.name, 'PLAYER ' + (i + 2))), ...crew().map(b => b.name)];
const kits = () => [Kit.mine, ...lobby.guests.map(g => g.kit), ...crew().map(b => b.kit)];
// Teams: whoever has no side yet goes to the smaller one. The host can tap a name to swap it.
const crowd = () => [lobby, ...lobby.guests, ...crew()];
function sides() {
  const all = crowd(), on = t => all.filter(p => p.side === t).length;
  for (const p of all) if (p.side === undefined) p.side = on(1) < on(0) ? 1 : 0;
  return all.map(p => p.side);
}
let listed = '';
function listPlayers(list, cols, on = null) {
  const now = JSON.stringify([list, cols, on, !!lobby, View.colors]); if (now === listed) return; listed = now; // left alone while nothing changes, so a tap is never lost
  for (const ul of document.querySelectorAll('.players')) ul.replaceChildren(...list.map((n, i) => {
    const li = document.createElement('li'), t = on && View.SIDES[on[i]]; li.textContent = n; li.style.setProperty('--c', View.colors[cols[i]] || '#fff');
    if (t) {
      const b = document.createElement(lobby ? 'button' : 'span'); b.className = 'squad'; b.textContent = t.name[0] + t.name.slice(1).toLowerCase(); b.style.color = t.c;
      if (lobby) { b.type = 'button'; b.setAttribute('aria-label', `${n}: ${b.textContent}. Swap team`); b.onclick = () => { const p = lobby && crowd()[i]; if (p) { p.side = 1 - p.side; updateLobby(); } }; }
      li.append(b);
    }
    return li;
  }));
}
function updateLobby() {
  const list = names(), cols = Kit.looks(kits()).map(o => o.c);
  const on = bots.teams ? sides() : null, lopsided = on && new Set(on).size < 2;
  listPlayers(list, cols, on); $('teamTip').hidden = !on;
  $('start').disabled = list.length < 2 || lopsided;
  $('start').textContent = list.length < 2 ? 'Waiting for players' : lopsided ? 'Both teams need a player' : crew().length ? `Start with ${lobby.guests.length + 1} player${lobby.guests.length ? 's' : ''} and ${crew().length} bot${crew().length > 1 ? 's' : ''}` : `Start with ${list.length} players`;
  for (const g of lobby.guests) Link.send(g.conn, { t: 'lobby', names: list, cols, win: bots.win, ff: bots.ff, map: bots.map, sides: on });
}
// Freezes the game while everyone gets an exact copy of it, then the 3, 2, 1 starts.
const CHUNK = 7000;
let shares = 0; // so a late piece of an older copy is never mistaken for the new one
function share(state, list, looks, why) {
  const id = seed(), text = Sim.pack(state), parts = [];
  for (let i = 0; i < text.length; i += CHUNK) parts.push(text.slice(i, i + CHUNK));
  const session = new Session(0, state.w.length, Sim.unpack(text), (p, m) => { const g = lobby && lobby.guests.find(g => g.player === p); if (g) Link.send(g.conn, { ...m, g: id }); });
  for (const g of lobby.guests) { g.heard = performance.now(); g.missing = new Set(parts.keys()); }
  for (let p = 1; p < state.w.length; p++) if (!lobby.guests.some(g => g.player === p)) session.drop(p);
  begin({ mode: 'online', id, me: 0, names: list, looks, session, state: session.state, frozen: why, parts, no: ++shares, sent: -1e9 });
}
function startMatch() {
  lobby.guests.forEach((g, i) => { g.player = i + 1; });
  const all = kits();
  share(Sim.create(seed(), all.length, all.map(k => k.guns), all.map((_, i) => i > lobby.guests.length ? bots.skill : 0), { ...bots, sides: bots.teams ? sides() : null }), names(), Kit.looks(kits()), 'GETTING EVERYONE READY');
}
function addToMatch(g) {
  const w = game.state.w, free = [1, 2, 3].filter(p => !lobby.guests.some(o => o !== g && o.player === p));
  g.player = free.find(p => !w[p] || !w[p].bot) || free[0]; // an empty place, or else a bot makes way
  const list = game.names.slice(); list[g.player] = cleanName(g.name, 'PLAYER ' + (g.player + 1));
  const looks = game.looks.slice(), taken = looks.filter((_, p) => p !== g.player && (p === 0 || w[p].bot || lobby.guests.some(o => o !== g && o.player === p))).map(o => o.c);
  looks[g.player] = Kit.look(g.kit, taken);
  Sim.join(game.state, g.player, g.kit.guns);
  share(game.state, list, looks, list[g.player].toUpperCase() + ' IS JOINING');
}
// While frozen: keep sending until every piece has arrived everywhere.
function whileFrozen(now) {
  if (now - game.sent < 200) return;
  game.sent = now;
  if (!lobby) { Link.send(hostConn, { t: 'alive' }); return; }
  if (lobby.guests.every(g => !g.missing.size)) { game.frozen = ''; game.parts = null; return; }
  for (const g of lobby.guests) {
    if (!g.missing.size) Link.send(g.conn, { t: 'alive' });
    for (const n of [...g.missing].slice(0, 12)) Link.send(g.conn, { t: 'game', id: game.id, no: game.no, n, of: game.parts.length, d: game.parts[n], names: game.names, looks: game.looks, you: g.player, why: game.frozen });
  }
}
function guestGone(conn) {
  if (!lobby) return;
  const g = lobby.guests.find(g => g.conn === conn);
  if (!g) return;
  lobby.guests.splice(lobby.guests.indexOf(g), 1);
  if (!game) { updateLobby(); return; }
  if (!lobby.guests.length && !game.state.w.some(w => w.bot)) { menu(game.names.length > 2 ? 'Everyone else left.' : 'The other player left.', true); return; }
  game.session.drop(g.player); // works while frozen too
}
const hosting = {
  ready(code) {
    lobby = { guests: [], crew: Kit.crew() }; bots.online = 0; showBots();
    $('code').textContent = $('pauseCode').textContent = code; $('invite').hidden = false;
    const web = location.protocol.startsWith('http') && !/^(localhost|127\.)/.test(location.hostname);
    $('copy').textContent = web ? 'Copy invite link' : 'Copy code';
    $('copy').dataset.text = web ? location.href.split('#')[0] + '#' + code : code;
    show('waiting'); updateLobby();
  },
  open() {},
  message(conn, m) {
    if (!lobby) return;
    const g = lobby.guests.find(g => g.conn === conn);
    if (m.t === 'hello' && !g) {
      const no = m.v !== NET_VERSION ? 'You have different versions of the game. Everyone reload the page and try again.'
        : lobby.guests.length >= Sim.MAXP - 1 ? 'That game is full.' : '';
      if (no) { Link.send(conn, { t: 'no', why: no }); Link.kick(conn); return; }
      const guest = { conn, name: m.name, kit: Kit.clean(m.kit), heard: performance.now() };
      lobby.guests.push(guest);
      if (game) addToMatch(guest); else updateLobby();
    } else if (g) {
      g.heard = performance.now();
      if (m.t === 'hello' && !game) updateLobby(); // our answer got lost
      if (m.t === 'got' && game && m.id === game.id && g.missing) g.missing.delete(m.n);
      if (m.t === 'i' && game && m.g === game.id) game.session.receive(g.player, m);
    }
  },
  gone: guestGone,
  fail(msg) { menu(msg, true); },
};

// ---- joining
const joining = {
  open(conn) {
    hostConn = conn; hostHeard = performance.now();
    const hello = () => { if (hostConn !== conn || game || conn.in) return; Link.send(conn, { t: 'hello', v: NET_VERSION, name: myName(''), kit: Kit.mine }); setTimeout(hello, 700); };
    hello();
  },
  message(conn, m) {
    hostHeard = performance.now(); conn.in = true;
    if (m.t === 'no') menu(String(m.why).slice(0, 120), true);
    else if (m.t === 'lobby' && !game && Array.isArray(m.names)) { listPlayers(m.names.slice(0, Sim.MAXP).map(n => cleanName(n, 'PLAYER')), Array.isArray(m.cols) ? m.cols : [], Array.isArray(m.sides) ? m.sides.map(t => t ? 1 : 0) : null); $('joinedWin').textContent = m.win > 0 ? `First to ${m.win | 0} kills, friendly fire ${m.ff ? 'on' : 'off'}${m.map ? ', on the low gravity map' : ''}. ` : ''; show('joined'); }
    else if (m.t === 'game') {
      if (!(m.of > 0 && m.of <= 300 && m.n >= 0 && m.n < m.of) || !Array.isArray(m.names)) return;
      if (parcel && m.no < parcel.no) return;
      Link.send(conn, { t: 'got', id: m.id, n: m.n });
      if (game && game.id === m.id) return; // already have it all
      if (!parcel || parcel.id !== m.id) parcel = { id: m.id, no: m.no, d: [], left: m.of };
      if (parcel.d[m.n] === undefined) { parcel.d[m.n] = String(m.d); parcel.left--; }
      if (parcel.left) { if (game) game.frozen = String(m.why).slice(0, 40) || 'WAITING'; return; }
      let state; try { state = Sim.unpack(parcel.d.join('')); } catch { menu('The game could not be loaded. Try joining again.', true); return; }
      const you = m.you | 0, n = state.w.length, id = m.id;
      if (you < 1 || you >= n) return;
      const session = new Session(you, n, state, (p, x) => Link.send(conn, { ...x, g: id }));
      begin({ mode: 'online', id, me: you, names: Array.from({ length: n }, (_, i) => cleanName(m.names[i], 'PLAYER ' + (i + 1))), looks: Array.from({ length: n }, (_, i) => Kit.cleanLook(m.looks && m.looks[i])), session, state: session.state, frozen: String(m.why).slice(0, 40) || 'WAITING', sent: -1e9 });
    } else if (m.t === 'i' && game && m.g === game.id) { game.frozen = ''; game.session.receive(0, m); }
  },
  gone() { menu(game ? 'The host left, so the match is over.' : 'The host closed the game.', true); },
  fail(msg) { menu(msg, true); },
};
async function connect(job) {
  Sound.unlock();
  try { await job(); } catch (e) { menu(e.message, true); }
}
const host = () => { status('Setting up...'); connect(() => Link.host(hosting)); };
const join = () => {
  $('invite').hidden = true;
  const code = $('join').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) { status('The code has 6 letters or numbers.', true); return; }
  goFullscreen();
  status('Connecting...'); connect(() => Link.join(code, joining));
};

// ---- game loop
const TICK = 1000 / 60, GIVE_UP = 12000;
let last = performance.now(), acc = 0, pace = 16;
// So a slow connection can be told from a slow phone or computer.
setInterval(() => {
  if (lobby && !game) updateLobby(); // in case the last one got lost
  $('speed').textContent = game && game.mode === 'online' && !$('pause').hidden ? `Connection: ${game.session.ping} ms. This device: ${Math.round(1000 / pace)} frames a second.` : '';
}, 1000);
// The same, small, on the game screen while playing online. Green is good, yellow is so-so, red is trouble.
setInterval(() => {
  const e = $('monitor'), online = !!game && game.mode === 'online' && !game.frozen; e.hidden = !online; if (!online) return;
  const s = game.session, fps = Math.round(1000 / pace), level = (v, ok, bad) => v <= ok ? 'good' : v <= bad ? 'fair' : 'bad';
  $('monPing').textContent = s.stalled > 5 ? 'waiting' : s.ping + ' ms'; $('monPing').className = s.stalled > 5 ? 'bad' : level(s.ping, 100, 180);
  $('monFps').textContent = fps + ' fps'; $('monFps').className = level(-fps, -50, -35);
}, 500);
function tick() {
  if (!game || game.frozen || (game.mode === 'bots' && !$('pause').hidden)) return;
  const ev = [], me = game.state.w[game.me], keys = readKeys(me) | Kit.between(me, me.dead > 0 && !me.gone && !game.state.over);
  if (game.mode === 'bots') Sim.step(game.state, game.names.map((_, i) => i ? 0 : keys), ev);
  else if (game.mode === 'practice') { Sim.step(game.state, [keys, 0], ev); game.state.boxT = Math.min(game.state.boxT, 150); } // plenty of crates to try things out
  else {
    const s = game.session;
    const now = due(keys); if (s.advance(now, ev)) play(now);
    if (s.desynced) {
      s.desynced = false;
      console.warn('Games went out of step; starting a new round.');
      if (game.me === 0) { startMatch(); return; }
    }
  }
  View.events(ev, game.state.tick, game.me);
  View.particles(game.state);
}
function loop(now) {
  requestAnimationFrame(loop);
  pace += (Math.min(500, now - last) - pace) * 0.05;
  Pad.menus(!!game, togglePause);
  if (now - last > 1000) { // we were asleep (tab hidden, phone locked), so don't blame the others
    hostHeard = now; if (lobby) for (const g of lobby.guests) g.heard = now;
  }
  acc = Math.min(acc + now - last, 250); last = now;
  while (acc >= TICK) { acc -= TICK; tick(); }
  if (!game) return;
  let note = '';
  if (game.frozen) { note = game.frozen; whileFrozen(now); }
  if (game.mode === 'online') {
    if (lobby) {
      for (const g of [...lobby.guests]) if (now - g.heard > GIVE_UP) { Link.send(g.conn, { t: 'no', why: 'You lost connection to the match.' }); Link.kick(g.conn); guestGone(g.conn); if (!game) return; }
    } else if (now - hostHeard > GIVE_UP) { menu('Lost connection to the host.', true); return; }
    if (game.session.stalled > 30) note = 'WAITING FOR ' + game.names[game.session.slowest()];
  }
  View.draw(game.state, game.me, game.names, note, snap, game.frozen); snap = false;
}
requestAnimationFrame(loop);

const togglePause = () => { $('pauseNote').textContent = game && game.mode === 'bots' ? 'Paused.' : 'The fight carries on while this is open.'; $('pause').hidden = !$('pause').hidden; held.clear(); Touch.clear(); Mouse.clear(); };
const toggleSound = () => { $('sound').textContent = Sound.toggle() ? 'Sound is off' : 'Sound is on'; };
addEventListener('keydown', e => {
  if (!game) return;
  if (e.code === 'Escape') { togglePause(); return; }
  if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
  if (!$('swap').hidden && $('pause').hidden && !e.repeat) { const at = /^(Digit|Numpad)\d$/.test(e.code) ? (+e.code.slice(-1) + 9) % 10 : e.code === 'Minus' ? 10 : e.code === 'Equal' ? 11 : -1; if (at >= 0) { Kit.choose(at); return; } if (e.code === 'Enter' && !$('swap').contains(document.activeElement)) { Kit.ready(); return; } }
  if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || !$('pause').hidden) return;
  e.preventDefault();
  if (!e.repeat) { held.add(e.code); tapped |= KEYS[e.code]; }
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => { held.clear(); Touch.clear(); Mouse.clear(); });

for (const b of document.querySelectorAll('[data-look-btn]')) b.onclick = () => { View.choose(b.dataset.lookBtn); if (!$('menu').hidden) Kit.face(); };
View.start();
$('host').onclick = host;
$('joinForm').onsubmit = e => { e.preventDefault(); join(); };
$('practice').onclick = practice;
$('bots').onclick = () => { show('botMenu'); showBots(); };
$('botStart').onclick = againstBots;
$('botBack').onclick = () => show('menu');
$('customise').onclick = () => { show('kit'); Kit.open(); scrollTo(0, 0); };
$('kitDone').onclick = () => { Kit.save(); show('menu'); };
$('kitCancel').onclick = () => show('menu');
$('kitShuffle').onclick = Kit.shuffle;
$('swapReady').onclick = Kit.ready;
$('start').onclick = () => { if (lobby && names().length > 1) { goFullscreen(); startMatch(); } };
$('cancel').onclick = $('leaveLobby').onclick = $('leave').onclick = () => menu();
$('resume').onclick = $('pauseBtn').onclick = togglePause;
$('sound').onclick = toggleSound;
if (Sound.muted) $('sound').textContent = 'Sound is off';
for (const b of [$('copy'), $('pauseCopy')]) b.onclick = async () => {
  const t = b.textContent;
  try { await navigator.clipboard.writeText($('copy').dataset.text); b.textContent = 'Copied'; } catch { b.textContent = 'Copy failed, type it out'; }
  setTimeout(() => { b.textContent = t; }, 1500);
};
try { $('name').value = localStorage.getItem('leroys-name') || ''; } catch {}
Kit.face();
$('name').onchange = () => { try { localStorage.setItem('leroys-name', $('name').value); } catch {} };
if (/^#[A-Za-z0-9]{6}$/.test(location.hash)) { $('join').value = location.hash.slice(1).toUpperCase(); status('You have an invite. Press Join.'); }
