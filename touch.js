// On-screen controls for phones. They only press the same buttons a keyboard would.
'use strict';
const Touch = (() => {
  const pad = document.getElementById('touch'), stick = document.getElementById('stick'), knob = document.getElementById('knob');
  const BTN = { fire: Sim.FIRE, jump: Sim.JUMP, rope: Sim.ROPE, dig: Sim.DIG };
  let held = 0, tap = 0, pull = null, aimed = 0; // pull: how far the stick is pushed, -1..1
  let on = false;
  function enable() { if (on) return; on = true; document.body.classList.add('touch'); View.fit(); }
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) enable();
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') enable(); }, true);

  // The weapon box switches weapons. Holding a special, a tap uses it and a long press switches.
  const box = document.getElementById('gun'); let press = 0;
  const letGo = () => { clearTimeout(press); press = 0; box.classList.remove('down'); };
  box.addEventListener('pointerdown', e => {
    e.preventDefault(); box.setPointerCapture(e.pointerId); letGo(); box.classList.add('down');
    if (box.classList.contains('special')) press = setTimeout(() => { press = 0; tap |= Sim.NEXT; }, 400); else tap |= Sim.NEXT;
  });
  box.addEventListener('pointerup', () => { if (press) tap |= Sim.FIRE; letGo(); });
  box.addEventListener('pointercancel', letGo); box.addEventListener('lostpointercapture', letGo);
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
  // Phones zoom in on a double tap, a pinch (two thumbs count) or a long press, which cuts off one side of the game. Not while playing.
  const playing = () => document.body.classList.contains('playing') && document.getElementById('pause').hidden;
  for (const n of ['touchstart', 'touchmove', 'touchend']) document.addEventListener(n, e => { if (playing() && e.cancelable && !e.target.closest('#pauseBtn, #swap')) e.preventDefault(); }, { passive: false });
  for (const n of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(n, e => { if (playing() && on) e.preventDefault(); }, { passive: false });
  // If it is zoomed all the same, or was before the match began, put it back. Menus can still be zoomed.
  const view = document.querySelector('meta[name=viewport]'), normal = view.content;
  let tried = 0;
  function unzoom() {
    const lock = on && playing(), want = lock ? normal + ', maximum-scale=1, user-scalable=no' : normal;
    if (view.content !== want) view.content = want;
    if (lock && window.visualViewport && visualViewport.scale > 1.01 && performance.now() - tried > 1000) {
      tried = performance.now(); view.content = normal + ', maximum-scale=1.001'; setTimeout(() => { view.content = want; scrollTo(0, 0); View.fit(); }, 50); }
  }
  new MutationObserver(unzoom).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(unzoom).observe(document.getElementById('pause'), { attributes: true, attributeFilter: ['hidden'] });
  if (window.visualViewport) visualViewport.addEventListener('resize', unzoom);
  function clear() { letGo(); held = tap = 0; pull = null; id = null; knob.style.transform = ''; }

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
    if (Math.abs(x) > 0.6) b |= dir;
    aimed = Sim.point(x, y, w.face, aimed); b |= aimed;
    if (y > 0.5) b |= Sim.D; // only for the secret move: the stick itself aims
    return b;
  }
  return { read, clear, enable, get on() { return on; } };
})();
