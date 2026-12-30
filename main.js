'use strict';
const $ = id => document.getElementById(id);
const KEYS = {
  ArrowLeft: Sim.L, KeyA: Sim.L, ArrowRight: Sim.R, KeyD: Sim.R, ArrowUp: Sim.U, KeyW: Sim.U, ArrowDown: Sim.D, KeyS: Sim.D,
  KeyJ: Sim.FIRE, KeyZ: Sim.FIRE, KeyK: Sim.JUMP, KeyX: Sim.JUMP, Space: Sim.JUMP, KeyL: Sim.ROPE, KeyC: Sim.ROPE,
  KeyE: Sim.NEXT, KeyQ: Sim.PREV, KeyF: Sim.DIG, KeyV: Sim.DIG,
};
const held = new Set();
let tapped = 0; // so a tap shorter than one tick still counts
const readKeys = () => { let b = tapped; tapped = 0; for (const c of held) b |= KEYS[c]; return b; };

let game = null; // { mode, me, names, state, session }
let snap = false, lastHeard = 0;

function show(id) { for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== id; }
function status(msg, bad) { $('status').textContent = msg; $('status').className = bad ? 'bad' : ''; }
function menu(msg = '', bad = false) { game = null; Link.close(); show('menu'); status(msg, bad); document.body.classList.remove('playing'); }
const cleanName = (n, fallback) => String(n || '').replace(/[^A-Za-z0-9 \-.!?']/g, '').trim().slice(0, 12) || fallback;
const myName = fallback => cleanName($('name').value, fallback);
const seed = () => crypto.getRandomValues(new Int32Array(1))[0];

function begin(g) { game = g; snap = true; held.clear(); tapped = 0; acc = 0; lastHeard = performance.now(); show(null); document.body.classList.add('playing'); }
function practice() { Sound.unlock(); Link.close(); begin({ mode: 'practice', me: 0, names: [myName('PLAYER 1'), 'DUMMY'], state: Sim.create(seed()) }); }
function online(me, names, sd) {
  const session = new Session(me, sd, m => Link.send({ ...m, g: sd }));
  begin({ mode: 'online', me, names, session, state: session.state });
}

let guestName = 'PLAYER 2';
const callbacks = isHost => ({
  ready(code) {
    $('code').textContent = code;
    const web = location.protocol.startsWith('http') && !/^(localhost|127\.)/.test(location.hostname);
    $('copy').textContent = web ? 'Copy invite link' : 'Copy code';
    $('copy').dataset.text = web ? location.href.split('#')[0] + '#' + code : code;
    show('waiting');
  },
  open() { lastHeard = performance.now(); Link.send({ t: 'hello', v: NET_VERSION, name: myName(isHost ? 'PLAYER 1' : 'PLAYER 2') }); if (!isHost) status('Connected. Starting...'); },
  message(m) {
    lastHeard = performance.now();
    if (m.t === 'hello') {
      if (m.v !== NET_VERSION) { menu('You have different versions of the game. Both reload the page and try again.', true); return; }
      if (isHost) { guestName = cleanName(m.name, 'PLAYER 2'); startMatch(); }
    } else if (m.t === 'start' && !isHost) { online(1, [cleanName(m.names[0], 'PLAYER 1'), cleanName(m.names[1], 'PLAYER 2')], m.seed | 0); game.id = m.seed | 0; }
    else if (m.t === 'i' && game && game.session && m.g === game.id) game.session.receive(m);
  },
  fail(msg) { menu(msg, true); },
});
function startMatch() {
  const sd = seed(), names = [myName('PLAYER 1'), guestName];
  Link.send({ t: 'start', seed: sd, names });
  online(0, names, sd); game.id = sd;
}
async function connect(job) {
  Sound.unlock();
  try { await job(); } catch (e) { menu(e.message, true); }
}
const host = () => { status('Setting up...'); connect(() => Link.host(callbacks(true))); };
const join = () => {
  const code = $('join').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) { status('The code has 6 letters or numbers.', true); return; }
  status('Connecting...'); connect(() => Link.join(code, callbacks(false)));
};

const TICK = 1000 / 60;
let last = performance.now(), acc = 0;
function tick() {
  if (!game) return;
  const ev = [];
  if (game.mode === 'practice') { Sim.step(game.state, readKeys(), 0, ev); }
  else {
    const s = game.session, keys = readKeys();
    if (!s.advance(keys, ev)) tapped |= keys & ~[...held].reduce((b, c) => b | KEYS[c], 0); // keep taps for the next tick
    if (s.desynced) {
      s.desynced = false;
      console.warn('Games went out of step; starting a new round.');
      if (game.me === 0) { startMatch(); return; }
    }
  }
  View.events(ev, game.state.tick, game.me);
  View.particles(game.state.t);
}
function loop(now) {
  requestAnimationFrame(loop);
  acc = Math.min(acc + now - last, 250); last = now;
  while (acc >= TICK) { acc -= TICK; tick(); }
  if (!game) return;
  let note = '';
  if (game.mode === 'online') {
    const quiet = now - lastHeard;
    if (quiet > 15000) { menu('Lost connection to the other player.', true); return; }
    if (quiet > 700 || game.session.stalled > 30) note = 'WAITING FOR ' + game.names[1 - game.me];
  }
  View.draw(game.state, game.me, game.names, note, snap); snap = false;
}
requestAnimationFrame(loop);

addEventListener('keydown', e => {
  if (!game) return;
  if (e.code === 'Escape') { $('pause').hidden = !$('pause').hidden; held.clear(); return; }
  if (e.code === 'KeyM' && !e.repeat) { Sound.toggle(); return; }
  if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || !$('pause').hidden) return;
  e.preventDefault();
  if (!e.repeat) { held.add(e.code); tapped |= KEYS[e.code]; }
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

$('host').onclick = host;
$('joinForm').onsubmit = e => { e.preventDefault(); join(); };
$('practice').onclick = practice;
$('cancel').onclick = () => menu();
$('resume').onclick = () => { $('pause').hidden = true; };
$('leave').onclick = () => menu();
$('copy').onclick = async () => {
  const b = $('copy'), t = b.textContent;
  try { await navigator.clipboard.writeText(b.dataset.text); b.textContent = 'Copied'; } catch { b.textContent = 'Copy failed, type it out'; }
  setTimeout(() => { b.textContent = t; }, 1500);
};
try { $('name').value = localStorage.getItem('leroys-name') || ''; } catch {}
$('name').onchange = () => { try { localStorage.setItem('leroys-name', $('name').value); } catch {} };
if (/^#[A-Za-z0-9]{6}$/.test(location.hash)) { $('join').value = location.hash.slice(1).toUpperCase(); status('You have an invite. Press Join.'); }
