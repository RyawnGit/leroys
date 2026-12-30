// On-screen controls for phones. They only press the same buttons a keyboard would.
'use strict';
const Touch = (() => {
  const pad = document.getElementById('touch'), stick = document.getElementById('stick'), knob = document.getElementById('knob');
  const BTN = { fire: Sim.FIRE, jump: Sim.JUMP, rope: Sim.ROPE, dig: Sim.DIG, swap: Sim.NEXT };
  let held = 0, tap = 0, pull = null, pulse = 0; // pull: how far the stick is pushed, -1..1
  let on = false;
  function enable() { if (on) return; on = true; document.body.classList.add('touch'); View.fit(); }
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) enable();
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') enable(); }, true);

  for (const b of pad.querySelectorAll('[data-b]')) {
    const bit = BTN[b.dataset.b];
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held |= bit; tap |= bit; b.classList.add('down'); });
    const up = () => { held &= ~bit; b.classList.remove('down'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  }
  let id = null;
  function move(e) {
    const r = stick.getBoundingClientRect(), k = r.width / 2;
    let x = (e.clientX - r.left - k) / k, y = (e.clientY - r.top - k) / k;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    pull = { x, y }; knob.style.transform = `translate(${x * k * 0.6}px, ${y * k * 0.6}px)`;
  }
  stick.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); id = e.pointerId; stick.setPointerCapture(id); move(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
  const end = e => { if (e.pointerId === id) { id = null; pull = null; knob.style.transform = ''; } };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end); stick.addEventListener('lostpointercapture', end);
  pad.addEventListener('contextmenu', e => e.preventDefault());
  function clear() { held = tap = 0; pull = null; id = null; knob.style.transform = ''; }

  // The stick points where to aim; pushing it well to one side also walks.
  function read(w) {
    if (on && !View.landscape()) { clear(); return 0; }
    let b = held | tap; tap = 0;
    if (!pull || Math.hypot(pull.x, pull.y) < 0.25) return b;
    const { x, y } = pull, dir = x < 0 ? Sim.L : Sim.R;
    if ((held & Sim.ROPE) && w.rope > 1) { // reel in and out, and swing
      if (Math.abs(y) > 0.35) b |= y < 0 ? Sim.U : Sim.D;
      if (Math.abs(x) > 0.5) b |= dir;
      return b;
    }
    if (Math.abs(x) > 0.6 || (Math.abs(x) > 0.2 && Math.sign(x) !== w.face)) b |= dir;
    const want = Math.max(-126, Math.min(100, Math.atan2(y, Math.abs(x)) / 6.2832 * 512)), off = want - w.aim;
    // Hold to turn fast, then tap to settle without overshooting.
    if (Math.abs(off) > 14 || (Math.abs(off) > 2 && ++pulse & 1)) b |= off < 0 ? Sim.U : Sim.D;
    return b;
  }
  return { read, clear, enable, get on() { return on; } };
})();
