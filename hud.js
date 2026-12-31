// Everything written over the game: scores, bars, map frame and messages. One layout for all three looks.
// Each look hands over its own way to write (text) and to draw the small map (map). Sizes are in the 320x200 picture.
'use strict';
const Hud = (() => {
  const VW = 320, VH = 200, C = { ink: '#17111c', plate: 'rgba(23,17,28,0.8)', off: '#43324d', text: '#f4ecdf', dim: '#c3b6c8', green: '#9be04f', gold: '#ffc93d', red: '#ff5a4a', blue: '#5fc4f0' };
  const FONT = 'px "Leroys Pixel", Consolas, monospace';
  function smooth(g) { // writing for the looks that draw at full size
    return (str, x, y, size, color, al = 'left') => {
      g.font = size + FONT; g.textAlign = al; g.textBaseline = 'alphabetic'; g.lineJoin = 'miter'; g.miterLimit = 3; y += size * 0.35; if (al !== 'left') x += size * (al === 'center' ? 0.05 : 0.1); // the gap after the last letter
      g.strokeStyle = C.ink; g.lineWidth = size * 0.2; g.strokeText(str, x, y); g.fillStyle = C.ink; g.fillText(str, x, y + size * 0.1); g.strokeText(str, x, y + size * 0.1); g.fillStyle = color; g.fillText(str, x, y);
    };
  }
  function draw(g, { s, me, names, note, touch, big, text, map, pixel }) {
    const w = s.w[me], R = (x, y, a, b, c) => { g.fillStyle = c; g.fillRect(x, y, a, b); };
    const wide = (str, size) => pixel ? String(str).length * 4 * Math.max(1, Math.round(size / 7)) : (g.font = size + FONT, g.measureText(str).width);
    const plate = (x, y, a, b, c = C.plate) => { R(x + 1, y, a - 2, 1, c); R(x, y + 1, a, b - 2, c); R(x + 1, y + b - 1, a - 2, 1, c); }; // corners notched like the menu buttons
    const bar = (x, y, a, f, c, h = 3) => { f = Math.max(0, Math.min(1, f)); for (let u = 0; u < a; u += 4) { const lit = Math.min(3, a * f - u); R(x + u, y, 3, h, C.off); if (lit > 0) R(x + u, y, pixel ? Math.ceil(lit) : lit, h, c); } };
    const band = (y, h) => { R(0, y, VW, h, 'rgba(23,17,28,0.72)'); R(0, y, VW, 1, C.off); R(0, y + h - 1, VW, 1, C.off); };

    const list = View.board(s, names), last = list.length - 1, m = 4 + Math.round(View.edge);
    list.forEach((v, i) => {
      const name = v.name.toUpperCase(), a = Math.round(Math.max(20, wide(name, 5.5)) + 7), x = Math.round(m + i / last * (VW - 2 * m - a));
      plate(x, 4, a, pixel ? 22 : 20); R(x + 1, 4, a - 2, 2, v.c); text(name, x + a / 2, 10.5, 5.5, v.c, 'center'); text(String(v.score), x + a / 2, 18.5, v.gone ? 5.5 : 10.6, v.gone ? C.dim : C.text, 'center');
    });
    text('FIRST TO ' + s.win, VW / 2, last > 1 || s.teams ? 29.5 : 9, 5.5, C.dim, 'center');
    if (w.web && !w.slow && !w.dead) text('STUCK IN A WEB', VW / 2, 40, 7, '#ffffff', 'center');
    if (w.slow && !w.dead) text('SLOWED ' + Math.ceil(w.slow / 60), VW / 2, 40, 7, '#8fe3ff', 'center');

    if (!touch) {
      const low = w.hp <= 30, arms = w.off ? [w.sel, w.off] : [w.sel], y = VH - 50 - (w.off ? 6 : 0);
      plate(4, y, 91, VH - 4 - y);
      [['HEALTH', w.hp / Sim.MAXHP, low ? C.red : C.green], ['JETPACK', w.fuel / Sim.FUEL, C.blue], ['LASER', Sim.charge(w), w.re[Sim.LASER] ? '#8a7d90' : '#ff7a8a']].slice(0, w.off ? 2 : 3).forEach(([n, f, c], k) => {
        text(n, 8, y + 6.5 + k * 8, 5.5, k === 0 && low && s.tick % 30 < 15 ? C.red : C.dim); bar(40, y + 5 + k * 8, 52, f, c);
      });
      const top = y + (w.off ? 20 : 28); R(8, top, 83, 1, C.off);
      arms.forEach((k, i) => { // the weapon in hand, and the second one on the battle map
        const q = Sim.gun(w, k), v = top + i * 16; text(q.name, 8, v + 6.5, 5.5, q.special ? C.gold : q.reloading ? C.dim : C.text); bar(8, v + 11, 84, q.full, q.reloading ? '#8a7d90' : View.barColor(q) || (i ? '#ff7a8a' : C.gold));
        if (i) text(document.body.classList.contains('pad') ? 'B' : 'F', 91, v + 6.5, 5.5, C.dim, 'right');
        if (q.reloading) text('RELOADING', 99, v + 12.5, 5.5, C.dim);
      });
      const a = 72, h = Math.round(a * s.H / s.W), x = VW - a - 7, v = VH - h - 7; plate(x - 3, v - 3, a + 6, h + 6); map(x, v, a, h);
    }

    if (s.over && s.over < 75) {}
    else if (s.over) {
      const won = View.winner(s, names), flaw = View.flawless(s); band(62, flaw ? 58 : 44); text(won.name.toUpperCase() + ' WINS!', VW / 2, 78, Math.min(21, 460 / (won.name.length + 6)), won.c, 'center');
      if (flaw) text('PERFECT WIN', VW / 2, 111, 8, C.red, 'center'); if (s.over > 120) text('PRESS FIRE FOR A NEW MAP', VW / 2, 97, 7, C.text, 'center');
    } else if (w.dead && !w.gone) text(View.back(w), VW / 2, 76, 14, C.text, 'center');
    if (big) text(big, VW / 2, 56, big.length > 4 ? 28 : 42, View.tint(big), 'center');
    else if (View.banner) { const b = View.banner; text(b.t, VW / 2, 52, Math.min(21, 400 / b.t.length), b.c, 'center'); if (b.sub) text(b.sub, VW / 2, 66, 7, C.text, 'center'); }
    if (note) { band(48, 20); text(note, VW / 2, 58, 7, C.gold, 'center'); }
  }
  return { C, smooth, draw };
})();
