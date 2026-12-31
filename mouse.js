// Mouse, for playing on a computer: point to aim, left button to fire, right button for the rope, wheel to change weapon, or press it for the laser or second weapon.
// Like the other controls, it only presses buttons and says where to aim. The keyboard works as before; pressing up or down there takes the aim back.
'use strict';
const Mouse = (() => {
  const canvas = document.getElementById('game'), pause = document.getElementById('pause');
  const BTN = { 0: Sim.FIRE, 1: Sim.DIG, 2: Sim.ROPE };
  let on = false, x = 0, y = 0, moved = 0, held = 0, tap = 0, aimed = 0, rolled = 0, rollAt = 0;
  const playing = () => document.body.classList.contains('playing') && pause.hidden;
  const ours = e => playing() && !e.target.closest('button, input, #swap');
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    moved += Math.abs(e.clientX - x) + Math.abs(e.clientY - y); x = e.clientX; y = e.clientY;
    if (playing() && moved > 8) on = true; // more than a nudge of the table
  });
  addEventListener('mousedown', e => {
    if (!(e.button in BTN) || !ours(e) || Touch.on) return;
    e.preventDefault(); on = true; x = e.clientX; y = e.clientY; held |= BTN[e.button]; tap |= BTN[e.button];
  });
  addEventListener('mouseup', e => { held &= ~(BTN[e.button] || 0); });
  addEventListener('contextmenu', e => { if (ours(e)) e.preventDefault(); });
  addEventListener('wheel', e => {
    if (!ours(e)) return;
    e.preventDefault(); const t = performance.now();
    if (t - rollAt > 250 || rolled * e.deltaY < 0) rolled = 0; // a touchpad sends many small turns
    rolled += e.deltaMode ? e.deltaY * 40 : e.deltaY;
    if (Math.abs(rolled) >= 40 && t - rollAt > 110) { tap |= rolled > 0 ? Sim.NEXT : Sim.PREV; rolled = 0; rollAt = t; }
  }, { passive: false });
  function clear() { held = tap = aimed = moved = 0; }
  function read(w, keys) { // keys: what the keyboard is holding
    let b = held | tap; tap = 0;
    if (keys & (Sim.U | Sim.D) && !(((keys | b) & Sim.ROPE) && w.rope > 1)) { on = false; moved = 0; } // up and down also reel the rope in, which is not aiming
    if (!on || w.dead) return b;
    const r = canvas.getBoundingClientRect(), [px, py] = View.spot(w.x, w.y), dx = (x - r.left) * 320 / r.width - px, dy = (y - r.top) * 200 / r.height - py, d = Math.hypot(dx, dy);
    if (d > 5) aimed = Sim.point(dx / d, dy / d, w.face, aimed);
    return b | aimed;
  }
  return { read, clear, get on() { return on; } };
})();
