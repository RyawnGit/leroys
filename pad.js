// Game controllers. Like the on-screen controls, they only press the buttons a player has, plus a direction to aim in.
'use strict';
const Pad = (() => {
  const $ = id => document.getElementById(id);
  // Standard layout: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 9 Start, 12 to 15 the D-pad.
  const MAP = [[0, Sim.JUMP], [4, Sim.JUMP], [1, Sim.DIG], [5, Sim.DIG], [2, Sim.PREV], [3, Sim.NEXT], [6, Sim.ROPE], [7, Sim.FIRE], [12, Sim.U], [13, Sim.D], [14, Sim.L], [15, Sim.R]];
  const seen = () => document.body.classList.add('pad');
  addEventListener('gamepadconnected', seen);
  function pad() { // the one touched last
    let best = null;
    for (const p of navigator.getGamepads ? navigator.getGamepads() : []) if (p && p.connected && p.axes.length > 1 && (!best || p.timestamp > best.timestamp)) best = p;
    return best;
  }
  const down = (p, i) => { const b = p.buttons[i]; return !!b && (b.pressed || b.value > 0.35); };
  let last = null, wait = new Set(); // wait: buttons still held from a menu, which must not fire or jump in the game
  function read(w) {
    const p = pad(); if (!p) return 0;
    let b = 0;
    for (const [i, bit] of MAP) if (down(p, i)) { if (!wait.has(i)) b |= bit; } else wait.delete(i);
    const x = p.axes[0], y = p.axes[1];
    if (Math.abs(x) > 0.35) b |= x < 0 ? Sim.L : Sim.R;
    if ((b & Sim.ROPE) && w.rope > 1 && Math.abs(y) > 0.4) b |= y < 0 ? Sim.U : Sim.D; // reel in and out
    if (p.axes.length > 3 && Math.hypot(p.axes[2], p.axes[3]) > 0.35) { last = Sim.point(p.axes[2], p.axes[3], w.face, last); b |= last; } else last = null;
    if (y > 0.5 && !(b & Sim.ROPE)) { if (!(b >> Sim.AIMBIT & 255)) b |= Sim.hold(w, b & Sim.R || (!(b & Sim.L) && w.face > 0)); b |= Sim.D; } // only for the secret move: this stick doesn't aim
    return b;
  }

  // ---- menus: stick or D-pad to move, A to press, B to go back, Start for the menu in a match
  const BACK = { kit: 'kitCancel', botMenu: 'botBack', waiting: 'cancel', joined: 'leaveLobby', pause: 'resume' };
  let was = {}, again = 0;
  function menus(playing, toggle) { // once a frame
    const p = pad(); if (!p) return;
    const now = { a: down(p, 0), b: down(p, 1), start: down(p, 9), x: down(p, 14) || p.axes[0] < -0.6 ? -1 : down(p, 15) || p.axes[0] > 0.6 ? 1 : 0, y: down(p, 12) || p.axes[1] < -0.6 ? -1 : down(p, 13) || p.axes[1] > 0.6 ? 1 : 0 };
    const hit = k => now[k] && !was[k], t = performance.now(), hold = () => { wait = new Set(MAP.map(m => m[0]).filter(i => down(p, i))); };
    if (now.a || now.b || now.start || now.x || now.y) seen();
    const panel = [...document.querySelectorAll('.panel')].find(e => !e.hidden);
    if (playing && hit('start')) { toggle(); hold(); }
    else if (panel) {
      const list = [...panel.querySelectorAll('button, input')].filter(e => !e.disabled && e.offsetParent !== null), cur = list.indexOf(document.activeElement);
      if ((now.x || now.y) && (now.x !== was.x || now.y !== was.y || t > again)) {
        again = t + (now.x !== was.x || now.y !== was.y ? 380 : 120);
        let to = null;
        if (cur < 0) to = list[0];
        else { // the nearest one that way
          const a = list[cur].getBoundingClientRect(); let best = 1e9;
          for (const e of list) {
            if (e === list[cur]) continue; const r = e.getBoundingClientRect();
            const along = now.y ? (now.y > 0 ? r.top - a.bottom : a.top - r.bottom) : now.x > 0 ? r.left - a.right : a.left - r.right;
            const aside = now.y ? Math.max(0, Math.max(r.left, a.left) - Math.min(r.right, a.right)) : Math.max(0, Math.max(r.top, a.top) - Math.min(r.bottom, a.bottom));
            if (along < -4 || (now.x && !now.y && aside > 0)) continue;
            const far = along + aside * 2 + Math.abs(now.y ? r.left - a.left : 0) * 0.01; if (far < best) { best = far; to = e; }
          }
        }
        if (to) { to.focus({ focusVisible: true }); to.scrollIntoView({ block: 'nearest' }); }
      }
      if (hit('a') && cur >= 0 && list[cur].tagName === 'BUTTON') { list[cur].click(); hold(); }
      if (hit('b') && BACK[panel.id]) { $(BACK[panel.id]).click(); hold(); }
    }
    was = now;
  }
  return { read, menus };
})();
