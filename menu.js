// The scenery behind the menus: a slice of ground in big pixels, with grass, tunnels, rocks and bones. Drawn once per size.
'use strict';
(() => {
  const c = document.getElementById('backdrop'), g = c.getContext('2d'); let was = '';
  function paint() {
    const p = 5, W = Math.ceil(innerWidth / p), H = Math.ceil(innerHeight / p); if (was === W + 'x' + H || document.body.classList.contains('playing')) return; was = W + 'x' + H;
    c.width = W; c.height = H; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const wave = x => Math.sin(x * 0.05) * 5 + Math.sin(x * 0.021 + 2) * 7 + Math.sin(x * 0.13) * 1.6, top = Array.from({ length: W }, (_, x) => Math.round(H * 0.3 + wave(x)));
    const holes = []; for (let k = 0; k < Math.max(3, W * H / 6500); k++) { let x = rnd() * W, y = H * (0.5 + rnd() * 0.5), a = rnd() * 6; for (let j = 0; j < 26; j++) { holes.push([x, y, 6 + rnd() * 3]); a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 4; y += Math.sin(a) * 1.8; } }
    const open = new Uint8Array(W * H); for (const [x, y, r] of holes) for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (i >= 0 && j >= 0 && i < W && j < H && (i - x) ** 2 + (j - y) ** 2 < r * r) open[j * W + i] = 1;
    const R = (x, y, w, h, k) => { g.fillStyle = k; g.fillRect(x, y, w, h); };
    ['#1d1526', '#241a2f', '#2c2038', '#352742'].forEach((k, i) => R(0, Math.round(H * 0.1 * i), W, H, k));
    for (let k = 0; k < W * 0.18; k++) R(Math.floor(rnd() * W), Math.floor(rnd() * H * 0.22), 1, 1, '#6a5478');
    for (let x = 0; x < W; x++) for (let y = top[x]; y < H; y++) {
      const d = y - top[x], n = rnd(), hole = open[y * W + x], lid = hole && !(y && open[(y - 1) * W + x]);
      R(x, y, 1, 1, hole ? (lid ? '#120d16' : '#1c1422') : d < 2 ? '#9be04f' : d < 3 + (x * 7 % 3) ? '#5a9a2c' : n < 0.05 ? '#3c2734' : n > 0.96 ? '#5c4048' : d > H * 0.4 ? '#432c37' : '#4b323c');
    }
    for (let k = 0; k < W * H / 2600; k++) { const x = Math.floor(rnd() * W), y = Math.floor(H * 0.42 + rnd() * H * 0.55), a = 5 + Math.floor(rnd() * 6), b = 4 + Math.floor(rnd() * 3); if (open[Math.min(H - 1, y) * W + x]) continue; R(x + 1, y, a - 2, b, '#6d6478'); R(x, y + 1, a, b - 2, '#6d6478'); R(x + 1, y, a - 3, 1, '#8c8298'); R(x + 1, y + b - 1, a - 2, 1, '#504858'); }
    for (let k = 0; k < W / 45; k++) { const x = Math.floor(rnd() * W), y = Math.floor(H * 0.45 + rnd() * H * 0.5); R(x, y, 7, 1, '#cfc4b8'); for (const [u, v] of [[-1, -1], [-1, 1], [7, -1], [7, 1]]) R(x + u, y + v, 1, 1, '#cfc4b8'); }
  }
  addEventListener('resize', paint); new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ['class'] }); paint();
})();
