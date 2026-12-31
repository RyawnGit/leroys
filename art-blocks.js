// Blocks look: Classic in 3D. Every pixel of the map is a block, and so is everything on it. Nothing here affects the game state.
'use strict';
const BlocksArt = (() => {
  let spot = () => [160, 100]; // where a place on the map is in the 320x200 picture just drawn
  const VW = 320, VH = 200, HUD = 58, Z = 7; // Z: how far out from the back wall everyone walks
  const canvas = document.getElementById('game'), g = canvas.getContext('2d'), glc = document.createElement('canvas');
  const TEAM = [['#8fd14f', '#4f8a2c', '#c9f28a'], ['#f2a35e', '#b0602c', '#ffd3a0'], ['#6db4f2', '#2f6cb0', '#b9e0ff'], ['#e07fd0', '#96408c', '#ffc4f3'], ['#e8584a', '#982a26', '#ff9a8a'], ['#f0cd48', '#a67c1c', '#fff0a0'], ['#a07ae0', '#5c3c9c', '#d0b4ff'], ['#e8e2d4', '#9a9284', '#ffffff']];
  const FIRE = ['#fff2b0', '#ffd045', '#ff9a2e', '#f0602a', '#b8382a'], DUST = ['#7a4e2e', '#885a36', '#523220'];

  // ---- the renderer. The map is one picture of heights that each screen pixel looks into; everything else is boxes.
  const SHARED = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
uniform sampler2D uMap; uniform sampler2DShadow uShade; uniform vec2 uSize; uniform vec3 uEye, uUp, uFwd, uSunX, uSunY, uMid; uniform vec2 uLens; uniform float uLand;
uniform vec4 uLamp[8]; uniform vec3 uLampC[8]; uniform int uLamps;
const vec3 SUN = vec3(-0.4227, -0.6178, 0.6633); const float TOP = 17.0;
vec4 at(ivec2 c) {
  if (c.x >= 0 && c.y >= 0 && c.x < int(uSize.x) && c.y < int(uSize.y)) return texelFetch(uMap, c, 0);
  uint h = uint(c.x + 4096) * 374761393u + uint(c.y + 4096) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; float n = float((h ^ (h >> 16)) % 4u); // solid rock past the edges
  return vec4((8.0 + n) / 255.0, 0.0, 0.0, (18.5 + n * 0.5) / 25.5);
}
float high(ivec2 c) { return at(c).a * 25.5 - 4.0; }
bool hidden(vec3 p) {
  if (uLand < 0.5 || p.z > TOP) return false;
  vec2 inv = 1.0 / abs(SUN.xy); ivec2 c = ivec2(floor(p.xy)), st = ivec2(sign(SUN.xy)); vec2 side = (p.xy - vec2(c)) * inv; float t, end = (TOP - p.z) / SUN.z;
  for (int i = 0; i < 44; i++) { if (side.x < side.y) { t = side.x; side.x += inv.x; c.x += st.x; } else { t = side.y; side.y += inv.y; c.y += st.y; } if (t > end) return false; if (p.z + SUN.z * t < high(c)) return true; }
  return false;
}
vec3 shade(vec3 k, vec3 p, vec3 n) {
  float d = max(dot(n, SUN), 0.0); vec3 q = p + n * 0.02;
  if (d > 0.0) { if (hidden(q)) d = 0.0; else { vec3 r = p + n * 0.5 - uMid; d *= texture(uShade, vec3(dot(r, uSunX) / 440.0 + 0.5, dot(r, uSunY) / 440.0 + 0.5, 0.5 - dot(r, SUN) / 800.0 - 0.0007)); } }
  vec3 light = vec3(1.0, 0.87, 0.69) * d + 0.56 * mix(vec3(0.147, 0.052, 0.03), vec3(0.74, 0.81, 1.0), 0.5 - 0.5 * n.y) + 0.05;
  for (int i = 0; i < uLamps; i++) { vec3 v = uLamp[i].xyz - p; float r = uLamp[i].w, l = length(v), f = max(0.0, 1.0 - l / r); light += uLampC[i] * f * f / (0.15 + l * l / (r * r) * 5.0) * (0.25 + 0.75 * max(dot(n, v / l), 0.0)); }
  vec3 c = k * light * 2.0;
  c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081);
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
const float N = 10.0, F = 900.0;
`;
  const LAND_V = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
  const LAND_F = SHARED + `uniform vec2 uPix; uniform vec3 uTint[16]; out vec4 o;
void main() {
  vec2 s = gl_FragCoord.xy / uPix * 2.0 - 1.0; vec3 rd = normalize(uFwd + vec3(1, 0, 0) * s.x * uLens.x + uUp * s.y * uLens.y);
  vec3 p = uEye + rd * ((TOP - uEye.z) / rd.z); vec2 inv = 1.0 / max(abs(rd.xy), vec2(1e-6)); ivec2 c = ivec2(floor(p.xy)), st = ivec2(rd.x < 0.0 ? -1 : 1, rd.y < 0.0 ? -1 : 1);
  vec2 side = vec2(st.x > 0 ? float(c.x + 1) - p.x : p.x - float(c.x), st.y > 0 ? float(c.y + 1) - p.y : p.y - float(c.y)) * inv; float t = 0.0; vec3 n = vec3(0, 0, 1); vec4 m; float h;
  for (int i = 0; i < 48; i++) { m = at(c); h = m.a * 25.5 - 4.0; if (p.z + rd.z * t <= h) break; float e = min(side.x, side.y); if (p.z + rd.z * e <= h) { t = (h - p.z) / rd.z; n = vec3(0, 0, 1); break; }
    t = e; if (side.x < side.y) { side.x += inv.x; c.x += st.x; n = vec3(-st.x, 0, 0); } else { side.y += inv.y; c.y += st.y; n = vec3(0, -st.y, 0); } }
  vec3 q = p + rd * t, k = uTint[int(m.r * 255.0 + 0.5)]; float b = m.g; k = mix(k, vec3(0.23, 0.008, 0.012), b * (h < 5.0 ? 0.55 : 0.88));
  float w = dot(q - uEye, uFwd); gl_FragDepth = 0.5 + 0.5 * ((F + N) - 2.0 * F * N / w) / (F - N);
  o = vec4(shade(k, q, n), 1.0);
}`;
  const BOX = `layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 iC; layout(location = 3) in vec3 iS; layout(location = 4) in vec2 iR; layout(location = 5) in vec4 iK;
vec3 turn(vec3 v) { return vec3(v.x * iR.x - v.y * iR.y, v.x * iR.y + v.y * iR.x, v.z); }
`;
  const BOX_V = SHARED + BOX + `out vec3 vP; flat out vec3 vN; flat out vec4 vK;
void main() { vP = iC + turn(aP * iS); vN = turn(aN); vK = iK; vec3 d = vP - uEye; float w = dot(d, uFwd); gl_Position = vec4(d.x / uLens.x, dot(d, uUp) / uLens.y, ((F + N) * w - 2.0 * F * N) / (F - N), w); }`;
  const BOX_F = SHARED + `in vec3 vP; flat in vec3 vN; flat in vec4 vK; out vec4 o; void main() { o = vec4(vK.a > 0.5 ? vK.rgb : shade(vK.rgb, vP, vN), 1.0); }`;
  const SUN_V = SHARED + BOX + `void main() { vec3 r = iC + turn(aP * iS) - uMid; gl_Position = vec4(dot(r, uSunX) / 220.0, dot(r, uSunY) / 220.0, -dot(r, SUN) / 400.0, 1.0); if (iK.a > 0.5) gl_Position = vec4(9, 9, 9, 1); }`;
  const SUN_F = `#version 300 es
precision mediump float; void main() {}`;

  let gl = null, broken = false, land, boxes, shadow, tex, depth, sunBuf, vao, vbo, mapW = 0, mapH = 0;
  const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, tones = new Map();
  function tone(c) { let k = tones.get(c); if (!k) { const n = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); tones.set(c, k = [n.map(lin), n]); } return k; }
  const TINT = ['#33283c', '#3a2e42', '#40344a', '#3c3046', '#68422a', '#7a4e2e', '#885a36', '#815432', '#5c6270', '#6a707e', '#767c8a', '#707684', '#8fbf4a', '#a0a8b8', '#b27e4e', '#000000'];
  function program(v, f) {
    const p = gl.createProgram();
    for (const [k, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  glc.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
  glc.addEventListener('webglcontextrestored', () => { gl = null; });
  function setup() { // true once it is ready to draw
    if (gl) return true;
    if (broken) return false;
    try {
      gl = glc.getContext('webgl2', { antialias: false, alpha: true, powerPreference: 'high-performance' });
      if (!gl) { broken = true; return false; }
      if (gl.isContextLost()) { gl = null; return false; }
      land = program(LAND_V, LAND_F); boxes = program(BOX_V, BOX_F); shadow = program(SUN_V, SUN_F);
      const cube = []; for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = u; p[(a + 2) % 3] = v; n[a] = s; cube.push(...p, ...n); }
      vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW);
      for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
      vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      for (const [i, n, at] of [[2, 3, 0], [3, 3, 12], [4, 2, 24], [5, 4, 32]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, at); gl.vertexAttribDivisor(i, 1); }
      gl.bindVertexArray(null);
      const picture = filter => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; };
      depth = picture(gl.LINEAR); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1024, 1024); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      sunBuf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sunBuf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      tex = picture(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); mapW = mapH = 0;
      return true;
    } catch (e) { console.warn('Blocks look: ' + e.message); broken = true; gl = null; return false; }
  }

  // ---- boxes to draw this frame: centre, half size, turn, colour
  const MOST = 5000, data = new Float32Array(MOST * 12); let count = 0, lamps = [];
  function box(x, y, z, w, h, d, c, glow = 0, cs = 1, sn = 0) {
    if (count >= MOST) return;
    const k = tone(c)[glow ? 1 : 0], i = count++ * 12;
    data[i] = x; data[i + 1] = y; data[i + 2] = z; data[i + 3] = w / 2; data[i + 4] = h / 2; data[i + 5] = d / 2; data[i + 6] = cs; data[i + 7] = sn; data[i + 8] = k[0]; data[i + 9] = k[1]; data[i + 10] = k[2]; data[i + 11] = glow;
  }
  // A model is a list of [x, y, width, height, colour, depth, how far forward]. It is flipped for face -1, then turned.
  function put(list, x, y, z = Z, face = 1, cs = 1, sn = 0, k = 1, glow = 0) {
    for (const [a, b, w, h, c, d = 5, dz = 0] of list) { const u = (a + w / 2) * face * k, v = (b + h / 2) * k; box(x + u * cs - v * sn, y + u * sn + v * cs, z + dz * k, w * k, h * k, d * k, c, glow, cs, sn); }
  }
  const gilt = new Map(); // a model with its colours pulled towards gold, by how much
  function gilded(list, f) {
    if (!gilt.has(list)) gilt.set(list, {}); const kept = gilt.get(list); if (gilt.size > 40) gilt.clear();
    const mix = c => { const h = c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1); return '#' + [255, 205, 60].map((v, k) => Math.round(parseInt(h.slice(k * 2, k * 2 + 2), 16) * (1 - 0.75 * f) + v * 0.75 * f).toString(16).padStart(2, '0')).join(''); };
    return kept[f] = kept[f] || list.map(b => [...b.slice(0, 4), mix(b[4]), ...b.slice(5)]);
  }
  const lamp = (x, y, z, r, c, k) => { if (lamps.length < 8 && k > 0.02) lamps.push([x, y, z, r, c.map(v => v * k)]); };
  function render(w, h, cam, useLand) {
    if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * 12);
    const S = [-0.4227, -0.6178, 0.6633], sl = Math.hypot(S[0], S[2]), sx = [S[2] / sl, 0, -S[0] / sl], sy = [S[1] * sx[2] - S[2] * sx[1], S[2] * sx[0] - S[0] * sx[2], S[0] * sx[1] - S[1] * sx[0]];
    const use = q => {
      gl.useProgram(q.p); const u = q.u, v3 = (n, v) => { if (u[n]) gl.uniform3fv(u[n], v); };
      if (u.uMap) gl.uniform1i(u.uMap, 0); if (u.uShade) gl.uniform1i(u.uShade, 1); if (u.uSize) gl.uniform2f(u.uSize, mapW, mapH);
      v3('uEye', cam.eye); v3('uUp', cam.up); v3('uFwd', cam.fwd); v3('uSunX', sx); v3('uSunY', sy); v3('uMid', cam.mid);
      if (u.uLens) gl.uniform2fv(u.uLens, cam.lens); if (u.uLand) gl.uniform1f(u.uLand, useLand ? 1 : 0); if (u.uPix) gl.uniform2f(u.uPix, w, h); if (u.uTint) gl.uniform3fv(u.uTint, TINT.flatMap(c => tone(c)[0]));
      if (u.uLamps) gl.uniform1i(u.uLamps, lamps.length); if (lamps.length && u.uLamp) { gl.uniform4fv(u.uLamp, lamps.flatMap(l => l.slice(0, 4))); gl.uniform3fv(u.uLampC, lamps.flatMap(l => l[4])); }
    };
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sunBuf); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); use(shadow); if (count) gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    if (useLand) { use(land); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    use(boxes); if (count) gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
    gl.bindVertexArray(null);
  }
  function camera(cx, cy, up = 80, half = VH / 2, aspect = VW / VH) {
    const t = Math.tan(Math.PI / 12), far = half / t + 8, l = Math.hypot(up, far - 6), fwd = [0, up / l, -(far - 6) / l], lens = [t * aspect, t];
    return { eye: [cx, cy - up, far], fwd, up: [0, fwd[2], -fwd[1]].map(v => v), lens, mid: [cx, cy, 6] };
  }
  function project(cam, x, y, z = Z) { // where a spot on the map lands in the 320x200 picture
    const d = [x - cam.eye[0], y - cam.eye[1], z - cam.eye[2]], dot = v => d[0] * v[0] + d[1] * v[1] + d[2] * v[2], w = dot(cam.fwd);
    return [(d[0] / w / cam.lens[0] + 1) * VW / 2, (1 - dot(cam.up) / w / cam.lens[1]) * VH / 2];
  }

  // ---- the map as a picture: tint, blood, spare, height. Only what changed is sent again.
  let W = 0, H = 0, seen, noise, grass, map, bloodAt = -1, blood;
  function resize(w, h) {
    W = w; H = h; seen = null; map = new Uint8Array(W * H * 4); noise = new Uint8Array(W * H); blood = new Uint8Array(W * H); bloodAt = -1;
    const hash = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) % 100; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) noise[y * W + x] = hash(x, y) < 22 ? 0 : hash(x >> 2, y >> 1) < 35 ? 1 : hash(x >> 4, y >> 3) < 40 ? 2 : 3;
  }
  function terrain(t) {
    let y0 = 1e9, y1 = -1; const fresh = !seen || mapW !== W || mapH !== H;
    const paint = i => {
      const m = t[i], n = noise[i], up = m && i >= W && !t[i - W], y = (i / W) | 0;
      map[i * 4] = up ? (m === Sim.ROCK ? 13 : grass[i] ? 12 : 14) : (m === Sim.ROCK ? 8 : m ? 4 : 0) + n;
      map[i * 4 + 3] = ((m ? 13 + n * 0.5 + (m === Sim.ROCK ? 1.5 : 0) : -3 - (n ? 0 : 0.6)) + 4) * 10;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    };
    let changed = 0; if (!fresh) for (let i = 0; i < t.length; i++) if (t[i] !== seen[i]) changed++;
    if (fresh || changed > t.length * 0.12) { // a new map: grass grows on what is there now, not on craters
      seen = t.slice(); grass = new Uint8Array(W * H); for (let i = W; i < t.length; i++) grass[i] = t[i] === Sim.DIRT && !t[i - W] ? 1 : 0;
      for (let i = 0; i < t.length; i++) paint(i);
    } else if (changed) for (let i = 0; i < t.length; i++) if (t[i] !== seen[i]) { if (t[i]) grass[i] = 0; seen[i] = t[i]; paint(i); if (i + W < t.length) paint(i + W); }
    if (bloodAt !== Gore.version && Gore.stain && Gore.stain.length === t.length) {
      bloodAt = Gore.version; const b = Gore.stain;
      for (let i = 0; i < b.length; i++) if (b[i] !== blood[i]) { blood[i] = map[i * 4 + 1] = b[i]; const y = (i / W) | 0; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (mapW !== W || mapH !== H) { mapW = W; mapH = H; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, map); }
    else if (y1 >= 0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, W, y1 - y0 + 1, gl.RGBA, gl.UNSIGNED_BYTE, map, y0 * W * 4);
  }

  // ---- Leroys, in the same outfits as Classic
  let who, models;
  const NOSE = { m: 0, d: 1, l: 2 };
  function model(o, pose) {
    const c = o.bb && !o.c ? ['#cfe02c', '#93a51c', '#e4f05a'] : TEAM[o.c];
    return ClassicArt.shape(o, pose).map(([x, y, w, h, k, part]) => {
      if (part === 'body') { const eye = k === 'K' || k === 'W', col = k === 'W' && !o.bb ? c[0] : k in NOSE ? c[NOSE[k]] : ClassicArt.FIXED[k]; return [x - 4, y - 5, w, h, col, o.bb ? (eye || k === 'o' ? 6.6 : k === 'w' ? 2 : 6) : k === 'K' ? 6.5 : x > 2 && x < 6 ? 6 : 4.4]; }
      return [x - 4, y - 5, w, h, k, part === 'hat' ? (h === 1 && w > 6 ? 8 : 6.6) : part === 'shades' ? 6.8 : part === 'scarf' ? 6.6 : 5.6];
    });
  }
  let hired = [];
  function dress(looks) { who = looks; models = looks.map(o => [model(o, 0), model(o, 1)]); hired = looks.map(o => [0, 1].map(p => model(Gore.hired(o), p))); }
  dress([0, 1, 2, 3].map(c => ({ c, hair: 0, hat: 0, scarf: 0, shades: 0, bb: 0 })));
  const team = i => TEAM[who[i].c];
  const tall = i => { const o = who[i]; return o.bb ? 3 : o.hat ? (o.hat === 3 || o.hat === 7 ? 5 : 3) : o.hair ? 3 : 0; };
  const S1 = '#c3c8d4', S2 = '#5a5868', WD = '#8a4b25', RD = '#d9462b', GD = '#ffd23f', BK = '#1c1620';
  const GUNS = [
    [[-1, -1, 7, 2, S1, 2], [6, -0.6, 2, 1.2, '#ff3048', 1.2], [0, 1, 2, 1.4, WD, 1.4], [1, -2, 3, 1, RD, 1.4]],
    [[-1, -1, 8, 2, S1, 2.2], [6, -1.5, 1.6, 3, RD, 3], [0, 1, 2, 1.4, WD, 1.4]],
    [[1, -0.8, 7, 0.9, S1, 1.8], [-1, -0.8, 3, 1.6, WD, 1.6], [3, 0.1, 2.4, 0.9, WD, 1.8]],
    [[-1.6, -1, 5.4, 1.9, S2, 1.8], [3.8, -0.6, 2.4, 1, S1, 1], [0.4, 0.9, 1.3, 2.6, GD, 1.3], [-0.4, -1.5, 2, 0.6, RD, 1]], // an uzi; there are always two
    [[-1, -1, 4, 2.2, S2, 2.2], [3, -1.2, 2, 2.4, '#5f8f4a', 2.4], [0, 1, 1.6, 1.4, WD, 1.4]],
    [[-2, -1.4, 5, 3, RD, 3], [3, -0.8, 5, 1.4, S1, 1.4], [7.6, -1.2, 1.4, 2.2, S2, 2.2], [0, 1.4, 1.4, 1.6, BK, 1.4], [8.8, -0.5, 1, 1, '#ffc94a', 1]],
    [[0, -3, 5.4, 1.7, '#c98a45', 1.6], [3.7, -3, 1.7, 5.6, '#c98a45', 1.6], [0, -3, 1.4, 1.7, RD, 1.7], [3.7, 1.2, 1.7, 1.4, RD, 1.7]],
    [[2, -0.6, 12, 1.1, '#eef2f8', 0.8], [1.2, -1.4, 0.9, 2.7, GD, 2.4], [-2, -0.5, 3.2, 1, BK, 1], [2, 1.6, 12, 1.1, '#cfd6e2', 0.8, -9], [1.2, 0.8, 0.9, 2.7, GD, 2.4, -9], [-2, 1.7, 3.2, 1, BK, 1, -9]],
    [[3, -2.6, 5.2, 5.2, '#2f8fff', 5.2], [3.8, -1.8, 3.6, 3.6, '#8fe3ff', 5.8], [4.6, -1, 2, 2, '#ffffff', 6.4]],
    [[-2, -1, 10, 2, '#3f6f7a', 2.4], [1, -2, 1.4, 4, '#5fe07a', 4], [4, -2, 1.4, 4, '#ff5ab4', 4], [7.6, -2.4, 1.4, 4.8, '#24343a', 4.4]],
    [[-3, -0.7, 10, 1.4, '#3f5f8a', 1.4], [6.4, -2, 3, 4, '#b5793a', 3], [5.9, -4.2, 4, 2.4, '#d99a52', 4], [7.2, 2, 1.4, 3.4, '#e8c890', 1.4]],
    [[3, -2.2, 4.4, 4.4, '#e8482a', 4.4], [3.8, -1.4, 2.8, 2.8, '#ffb03a', 5], [4.5, -0.7, 1.4, 1.4, '#fff6c8', 5.6]],
    [[-1.4, -1.2, 4.6, 2.6, '#6a5aa8', 2.4], [3.2, -0.8, 1.6, 1.8, S2, 1.8], [4.8, -1.3, 2.8, 2.8, '#ffffff', 2.8], [0, -1.9, 1.8, 0.8, S1, 1.4]], // a launcher with a ball of web in it
  ], SWORD = [[4, -0.7, 16, 1.4, '#eef2f8', 1], [3.2, -1.5, 1, 3, GD, 2.6], [0.6, -0.5, 2.6, 1, BK, 1]], SPECIAL = [[-1, -1, 5, 2.4, GD, 2.4], [4, -1.4, 1.4, 3.2, RD, 3], [0, 1.2, 1.6, 1.4, BK, 1.4]];
  const PACK = [[-6, -2, 3, 5, '#8b93a3', 4], [-6, -1, 3, 1, RD, 4.3]];
  const CRATE = [[-5, -5, 10, 10, '#e0a92e', 10], [-5.4, -5.4, 10.8, 1.6, '#a5681a', 10.8], [-5.4, 3.6, 10.8, 1.8, '#a5681a', 10.8], [-5.4, -5.4, 1.6, 10.8, '#a5681a', 10.8], [3.8, -5.4, 1.6, 10.8, '#a5681a', 10.8]];
  const ICON = [null, [[-1, -3, 3, 2, BK], [-3, 1, 2, 2, BK], [2, 1, 2, 2, BK], [0, 0, 1, 1, BK]], [[0, -3, 1, 2, RD], [-1, -1, 3, 4, RD], [0, 1, 1, 2, '#ffe07a', 1.4]], [[-3, -2, 5, 3, '#fff'], [2, -2, 1.6, 2, BK], [-2, 1, 1, 2, BK], [1, 1, 1, 2, BK]], [[-2, -2, 5, 5, '#5a3820'], [-3, -1, 7, 3, '#5a3820'], [-1, -2, 2, 2, '#9a6a40', 1.4]], [[-1, -3, 3, 1, RD], [-1, -1, 3, 3, BK], [0, -2, 1, 1, BK], [0, 2, 1, 1, BK]],
    [[-2, -1, 5, 4, '#fff6c8'], [0, -4, 1, 3, RD, 1.6], [-1, -3, 3, 1, RD, 1.6]], [[-3, -3, 6, 6, '#7b35d6'], [-2, -2, 4, 4, BK, 1.6]],
    [[-3, -3, 7, 2, RD], [-2, -4, 5, 1, RD], [-3, -1, 1, 2, BK], [3, -1, 1, 2, BK], [-1, 1, 3, 3, '#4c5630']], [[-3, -3, 6, 6, '#3aa7d8'], [-1, -1, 2, 2, '#fff', 1.4]], [[-3, -3, 6, 5, '#2f8f8a'], [3, -1, 1, 3, '#2f8f8a'], [-2, 2, 5, 2, '#f4f0e6'], [-1, -2, 2, 2, '#ff5ab4', 1.5]]].map(l => l && l.map(([x, y, w, h, c, d = 1]) => [x, y, w, h, c, d, 5.3]));
  const TAR = [[-2.5, -2.5, 5, 5, '#3aa7d8', 5], [-3, -0.6, 6, 1.4, '#c8f2ff', 5.6]], CHUTE = [[-9, -24, 18, 3, '#f4f0e6', 10], [-12, -22, 5, 4, RD, 10], [7, -22, 5, 4, RD, 10], [-6, -26, 12, 2, RD, 8], [-10, -18, 0.7, 13, '#d5d9e2', 0.7], [9, -18, 0.7, 13, '#d5d9e2', 0.7]];
  const RELIC = [[-2.5, -2, 5, 5, GD, 5], [-3, 0, 6, 1, '#fff6c8', 5.6], [-0.6, -6, 1.2, 4, GD, 1.4], [-1.8, -5, 3.6, 1.2, GD, 1.4]], VOID = [[-2.5, -2.5, 5, 5, '#2a1840', 5], [-3, -0.6, 6, 1.4, '#b06cff', 5.6]];
  const MEDIC = [[-4, -4, 8, 8, '#e9e4da', 8], [-1, -3, 2, 6, '#d8303a', 8.6], [-3, -1, 6, 2, '#d8303a', 8.6]];
  const SHEEP = [[-4, -3, 8, 5, '#f4f0e6', 6], [-3, -4, 6, 1, '#fff', 5], [3, -5, 3.4, 3.6, '#6b5560', 4], [4.8, -4, 1, 1, '#fff', 4.5], [-3, 2, 1, 3, '#2a2428', 4], [2, 2, 1, 3, '#2a2428', 4]];
  const PLANE = [[-22, -8, 4, 7, '#4c5630', 2], [-23, -4, 42, 7, '#7d8a4a', 7], [-13, -6, 30, 12, '#7d8a4a', 9], [-12, -6.6, 28, 1, '#aab674', 7], [-9, 0, 13, 2, '#5f6b38', 44], [-23, -3, 5, 1.4, '#5f6b38', 18], [2, -11, 10, 5, '#a9d3e2', 6], [5, -10, 4, 4, '#8fd14f', 6.6], [7, -9, 1.4, 1.4, '#111111', 7.2], [-17, -2, 4, 4, '#f2efe6', 9.4], [-16, -1, 2, 2, RD, 9.8], [12, -4, 3, 3, '#ffffff', 9.6], [13.6, -3, 1.4, 1.6, '#111111', 10], [9, 1, 9, 3, '#15101a', 9.4], [9, 1, 1, 1.4, '#ffffff', 9.9], [11, 1, 1, 1.4, '#ffffff', 9.9], [13, 1, 1, 1.4, '#ffffff', 9.9], [15, 1, 1, 1.4, '#ffffff', 9.9], [19, -2, 3, 4, RD, 4]];
  const BOMB = [[-2, -7, 5, 2, RD, 5], [-1, -5, 3, 1, '#2b2833', 3], [-2, -4, 5, 4, '#4e4a58', 5], [-1, 0, 3, 1, '#4e4a58', 3], [-1, -4, 1, 3, '#85808f', 5.4]];
  const partColour = { K: '#111111', R: Gore.RED, P: Gore.PINK };

  // ---- effects
  let bits = [], booms = [], shake = 0, flash = 0;
  function scatter(x, y, n, speed, colors, life, size, glow = 0) {
    for (let i = 0; i < n && bits.length < 600; i++) { const a = Math.random() * 6.283, v = Math.random() * speed; bits.push({ x, y, z: 5 + Math.random() * 7, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, vz: (Math.random() - 0.35) * speed * 0.4, n: life * (0.5 + Math.random() * 0.5), life, s: size * (0.6 + Math.random() * 0.8), c: colors[(Math.random() * colors.length) | 0], glow, a: Math.random() * 6 }); }
  }
  function boom(x, y, r, n) {
    const q = []; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random(); q.push([Math.cos(a) * e * r, Math.sin(a) * e * r * 0.85, 9 + 8 * Math.random(), (0.42 - 0.24 * e) * r, e]); }
    booms.push({ x, y, r, n: 0, q }); if (booms.length > 14) booms.shift();
  }
  function effect(v, fresh) {
    if (v.e === 'chip') scatter(v.x, v.y, 2, 0.8, DUST, 18, 1.2);
    if (!fresh) return;
    if (v.e === 'holy') { flash = 0.7; shake = 11; scatter(v.x, v.y, 50, 4, ['#fff6c8', '#ffd23f'], 70, 1.6, 1); }
    if (v.e === 'slow') { scatter(v.x, v.y, 90, 3.4, ['#8fe3ff', '#3aa7d8', '#ffffff'], 50, 1.8); shake = Math.min(5, shake + 2); }
    if (v.e === 'bye') scatter(v.x, v.y, 20, 1.2, ['#ffffff', '#cfc7c4'], 30, 1.8);
    if (v.e === 'hole') scatter(v.x, v.y, 20, 2, ['#a45cff', '#e0c4ff'], 30, 1.2, 1);
    if (v.e === 'boom' || v.e === 'holy') { boom(v.x, v.y, v.r, v.e === 'holy' ? 80 : 34); scatter(v.x, v.y, 26, 2.4, DUST, 60, 1.7); scatter(v.x, v.y, 14, 2.8, FIRE, 34, 1.3, 1); shake = Math.min(6, shake + 4); }
    if (v.e === 'bomb') { boom(v.x, v.y, v.r, 18); scatter(v.x, v.y, 8, 2.2, DUST, 45, 1.7); shake = Math.min(5, shake + 1.2); }
    if (v.e === 'raid') scatter(v.x, v.y, 16, 1.6, ['#c9ab74', '#93a08f', ...DUST], 40, 1.5);
    if (v.e === 'nuke') { boom(v.x, v.y, 34, 60); flash = 1; shake = 14; }
    if (v.e === 'flame') shake = Math.min(6, shake + 2);
    if (v.e === 'pile') scatter(v.x, v.y, 26, 2, DUST, 45, 1.8);
    const fx = View.sparks(v); if (fx) scatter(v.x, v.y, ...fx, 28, 1.3, 1); if (v.e === 'slam' || v.e === 'snap') shake = Math.min(7, shake + 4);
    if (v.e === 'scorch') { scatter(v.x, v.y, 2 + (v.r >> 2), 2, DUST, 30, 1.5); scatter(v.x, v.y, 2, 2, ['#8fe3ff', '#ffffff'], 18, 1.3, 1); shake = Math.min(3, shake + v.r * 0.05); }
    if (v.e === 'laser' && Math.random() < 0.3) scatter(v.x, v.y, 1, 0.9, DUST, 26, 1.2);
    if (v.e === 'pick') scatter(v.x, v.y, 12, 1.2, ['#ffd23f', '#ffffff'], 30, 1.1, 1);
    if (v.e === 'heal') scatter(v.x, v.y, 12, 1, ['#ffffff', '#7fe3a0'], 30, 1.1, 1);
    if (v.e === 'laser') scatter(v.x, v.y, 1, 1.1, ['#ff5a6a', '#ffd0d4'], 12, 1, 1);
  }
  function particles(s) {
    for (const p of s.p) if (p.k === 1 && s.tick % 2 === 0 && p.n > 2 && bits.length < 600) { const a = Math.random(); bits.push({ x: p.x - p.vx * 1.6, y: p.y - p.vy * 1.6, z: Z, vx: 0, vy: -0.05, vz: 0, n: 24, life: 24, s: 2, c: '#cfc7c4', up: 1, glow: 0, a: a * 6 }); }
    bits = bits.filter(b => {
      if (!b.up) b.vy += s.map ? 0.025 : 0.05; b.n--; b.z = Math.max(-2, Math.min(22, b.z + b.vz));
      const nx = b.x + b.vx, ny = b.y + b.vy;
      if (b.z < 13 && s.t[(ny | 0) * s.W + (nx | 0)]) { b.vx *= 0.3; b.vy = 0; } else { b.x = nx; b.y = ny; }
      return b.n > 0;
    });
    booms = booms.filter(b => ++b.n < 26);
    if (s.nukes.length) shake = Math.max(shake, 5);
    shake *= 0.85; flash *= 0.93;
  }

  // ---- everything on the map
  function scene(s, me, ox, oy) {
    count = 0; lamps = []; const near = (x, y, r = 24) => x > ox - r && x < ox + VW + r && y > oy - r && y < oy + VH + r;
    const flat = a => [Math.cos(a), Math.sin(a)];
    for (const b of booms) if (near(b.x, b.y, 60)) {
      const f = b.n / 26, grow = Math.min(1, 0.35 + b.n * 0.13); lamp(b.x, b.y, 22, b.r * 5.5, [1, 0.42, 0.12], 1.5 * (1 - f) * (1 - f));
      for (const [x, y, z, k, e] of b.q) { const z2 = k * (1 - f ** 2) * 1.25, hot = Math.min(4, Math.floor(e * 4 + f * 3)); if (z2 > 0.2) box(b.x + x * grow, b.y + y * grow - f * 3, z + f * 4, z2, z2, z2, f > 0.7 && e > 0.4 ? '#5a4a50' : FIRE[hot], f > 0.7 && e > 0.4 ? 0 : 1); }
    }
    for (const k of s.nukes) { // the wave front
      lamp(k.x, k.y, 40, k.r * 1.7 + 30, [1, 0.5, 0.18], 1.6); const n = Math.min(200, Math.floor(k.r * 1.6) + 8);
      for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + (i % 3) * 0.02, r = k.r - (i % 4) * 4, z = 4 + (i * 7) % 5; if (r > 0) box(k.x + Math.cos(a) * r, k.y + Math.sin(a) * r, 6 + (i * 5) % 12, z, z, z, FIRE[i % 4], 1); }
    }
    for (const h of s.holes) if (near(h.x, h.y, 150)) {
      const r = View.holeSize(h); lamp(h.x, h.y, 26, 95, [0.6, 0.25, 1], 1.1);
      for (let i = 0; i < 26; i++) { const [cs, sn] = flat(i / 26 * 6.2832 + h.n * 0.09), q = r * (1.45 + (i % 3) * 0.18), z = r * 0.36; box(h.x + cs * q, h.y + sn * q, 6 + (i * 5) % 7, z, z * 0.7, z, ['#7b35d6', '#a45cff', '#e0c4ff'][i % 3], 1, cs, sn); }
      for (let i = 0; i < 4; i++) { const [cs, sn] = flat(i * 0.3927); box(h.x, h.y, 1, r * 2, r * 2 * 0.9, 3, '#08040c', 1, cs, sn); }
      for (const [x, y, k] of View.swirl(h)) { const z = 1 + k * 1.2; box(x, y, 9, z, z, z, k > 0.6 ? '#e0c4ff' : '#a45cff', 1); }
    }
    if (s.crate) put(MEDIC, s.cx, s.cy);
    for (const b of s.boxes) { put(CRATE, b.x, b.y); put(ICON[b.k], b.x, b.y); }
    for (const p of Gore.parts) if (near(p.x, p.y)) { const c = TEAM[p.c], [cs, sn] = flat(p.a); for (const [x, y, w, h, k] of Gore.PARTS[p.k]) { const u = (x + w / 2) * p.f, v = y + h / 2 - 0.4; box(p.x + u * cs - v * sn, p.y + u * sn + v * cs, p.z, w, h, k === 'K' ? 3.4 : 3, partColour[k] || c[NOSE[k]], 0, cs, sn); } }
    for (const d of Gore.drops) if (near(d.x, d.y)) { const z = d.big ? 1.6 : 1; box(d.x, d.y, d.z, z, z, z, '#c0202c'); }
    const cw = s.W / Sim.CELL, lit = new Set(s.fire.map(f => f.at)); let burning = 0;
    for (const f of s.fire) {
      const x = (f.at % cw) * Sim.CELL, y = Math.floor(f.at / cw) * Sim.CELL, h = f.n < 40 ? f.n / 40 : 1, inside = lit.has(f.at - cw); if (!near(x, y)) continue;
      if (burning++ % 9 === 0 && lamps.length < 6) lamp(x + 4, y, 14, 46, [1, 0.42, 0.12], 0.7 + 0.15 * Math.sin(s.tick * 0.3 + f.at));
      for (let c = 0; c < 4; c++) { const r = (f.at * 7 + c * 5 + (s.tick >> 2) * 3) % 11, t = (inside ? 8 : 4 + r) * h; if (t > 0.5) { box(x + c * 2 + 1, y + 8 - t / 2, -1 + (c * 3 + f.at) % 4, 2, t, 3, r % 3 ? '#ff8a2b' : '#e8502a', 1); box(x + c * 2 + 1, y + 8 - t * 0.3, 2 + (c + f.at) % 2, 1.6, t * 0.6, 2, '#ffd257', 1); } }
    }
    for (const q of s.sheep) {
      put(SHEEP, q.x, q.y, Z, q.face); const up = !q.ground && (s.tick >> 2) & 1, y = up ? -7 : -3;
      for (const z of [-4, 4]) put([[-4, y, 4, 2, '#bfd8ee', 1.6], [-6, y + (up ? -2 : 2), 4, 2, '#bfd8ee', 1.6]], q.x, q.y, Z + z, q.face);
    }
    for (const q of s.mercs) if (near(q.x, q.y, 40)) {
      const air = !q.n, z = air ? 24 : Z, x = q.x + (air ? Math.sin(s.tick * 0.05) * 3 : 0);
      put(hired[q.o][Math.abs(q.vx) > 0.2 && (s.tick >> 3) & 1 ? 1 : 0], x, q.y, z, q.face); put(GUNS[3], x + q.face, q.y + 0.6, z + 4.2, 1, q.ax, q.ay);
      if (air) put(CHUTE, x, q.y, z);
    }
    s.w.forEach((q, i) => { if (q.slow && !q.dead) for (const [x, y] of View.drips(q, s.tick)) box(x, y, Z + 6, 1.7, 2.2, 1.7, '#8fe3ff', 1); });
    s.w.forEach((q, i) => {
      if (q.dead) return;
      const [stand, step] = models[i], x = q.x, y = q.y;
      if (q.fr) {
        const age = Sim.FRIDGE - q.fr, open = age < 26 || q.fr < 14, [cs, sn] = flat(!open && q.fr < Sim.BLAST_AT ? q.x * 0.11 : 0), K = '#e4e6e2';
        if (open) { put([[-5, -10, 10, 1, K, 12], [-5, 4, 10, 1, K, 12], [-5, -10, 1, 15, K, 12], [4, -10, 1, 15, K, 12], [-5, -10, 10, 15, '#3b444a', 1, -5]], x, y, 11); put([[5, -10, 1, 15, K, 10, 7]], x, y, 11); put(stand, x, y, 11, q.face); }
        else put([[-5, -10, 10, 15, K, 12], [-5, -5, 10, 0.8, '#9aa3a6', 12.4], [2.4, -3.6, 1, 4, '#6d7577', 13], [2.4, -8.4, 1, 2.4, '#6d7577', 13]], x, y, 11, 1, cs, sn);
        return;
      }
      if (q.sh) { // tin arch and sandbags, built from the ground up
        const up = Math.min(1, q.sh / Sim.BUILD), top = Math.round(17 * up), base = y + 5; if (up < 1) put((s.tick >> 2) & 1 ? step : stand, x, y, Z, q.face);
        for (let r = 0; r < top; r++) { const half = r < 9 ? 11 : [11, 10, 10, 9, 8, 7, 5, 3][r - 9]; box(x, base - r - 0.5, 10, half * 2 + 1, 1, 14 + (r % 2) * 0.8, r % 2 ? '#93a08f' : '#7f8c7b'); }
        if (top > 3) box(x, base - Math.min(top, 10) / 2, 17.2, 10, Math.min(top, 10), 1, '#1d161b');
        for (const [u, v] of [[-13, 3], [-8, 3], [5, 3], [10, 3], [-11, 6], [8, 6]]) if (v <= top) box(x + u + 2, base - v + 1.4, 18, 4.6, 2.7, 4, v === 3 ? '#c9ab74' : '#d9bd86');
        if (up === 1 && s.tick % 150 > 8) for (const u of [-2, 2]) { box(x + u, y - 1.5, 18, 2.6, 2.6, 1, '#ffffff'); box(x + u + Math.sin(s.tick * 0.05) * 0.7, y - 1.4, 18.6, 1, 1.2, 1, '#111111'); }
        return;
      }
      const a = Sim.angle(q), cs = Sim.cos(a), sn = Sim.sin(a);
      if (q.rope && !View.slinger(q)) { const dx = q.rx - x, dy = q.ry - y, l = Math.sqrt(dx * dx + dy * dy) || 1; box(x + dx / 2, y + dy / 2, Z, l, 0.8, 0.8, '#e0cf9c', 0, dx / l, dy / l); box(q.rx, q.ry, Z, 3, 3, 3, '#ffffff'); }
      if (!q.safe || s.tick % 8 < 5) { const lit = View.glow(q, s.tick), list = q.walk && (s.tick >> 3) & 1 ? step : stand; put(lit ? gilded(list, Math.round(lit.f * 4) / 4) : list, x, y, Z, q.face); put(PACK, x, y, Z, q.face); }
      if (q.jet) { for (let n = 0; n < 5; n++) { const k = 2.6 - n * 0.4; box(x - 4.5 * q.face, y + 4 + n * 1.8 + (s.tick * 7 % 5) * 0.2, Z, k, 2, k, FIRE[n], 1); } lamp(x - 4.5 * q.face, y + 8, 12, 30, [1, 0.5, 0.2], 0.5); }
      if (q.spin) for (const [u, k] of [[0, 1], [3.1416, 1]]) { // two blades and the light they leave behind
        const t = s.tick * 0.55 + u, [c1, s1] = flat(t); put(SWORD, x, y, Z + 5, 1, c1, s1);
        for (let n = 1; n < 9; n++) { const [c2, s2] = flat(t - n * 0.15), z = 2.4 - n * 0.24; box(x + c2 * 18, y + s2 * 18, Z + 5, z, z, 0.8, n < 4 ? '#ffffff' : '#9fd4ff', 1, c2, s2); }
      }
      for (const [k, u, v] of View.held(q)) put(k >= Sim.SLOT ? SPECIAL : GUNS[k], x + (1 + u) * q.face, y + 0.6 + v, Z + 4.2 + v * 0.3, 1, cs, sn);
      const shine = View.glow(q, s.tick);
      if (shine) {
        const f = shine.f; for (const [k, c] of [[1, '#c98a1c'], [0.74, '#ffc93d'], [0.46, '#fff0a8']]) { const z = (13 + 13 * f) * k; box(x, y - 1, Z - 5 + k * -3, z, z * 0.6, 1, c, 1); box(x, y - 1, Z - 5 + k * -3, z * 0.6, z, 1, c, 1); } // a halo behind them
        for (const [u, v, z] of shine.sparks) box(u, v, Z + 5, z, z, z, '#ffe58a', 1); lamp(x, y, 15, 26 + 34 * f, [1, 0.78, 0.2], 0.8 + 1.1 * f);
      }
      for (let m = View.kame(q, s.tick); m; m = m.next) {
        for (const [u, v] of m.sparks) box(u, v, Z + 5, 1.1, 1.1, 1.1, '#8fe3ff', 1);
        const [u, v] = m.len ? [m.c, m.n] : flat(s.tick * 0.12), x1 = m.x + m.c * m.len, y1 = m.y + m.n * m.len;
        for (const [k, z, c] of [[1, 0, '#2f8fff'], [0.7, 0.8, '#8fe3ff'], [0.36, 1.6, '#ffffff']]) {
          const w = 2 * m.r * k, b = m.len ? w * 1.25 : w, deep = 2 * m.r + z;
          if (m.len) { box((m.x + x1) / 2, (m.y + y1) / 2, Z + 3, m.len, w, deep, c, 1, u, v); if (!m.next) box(x1, y1, Z + 3.4, b, b, deep, c, 1, 0.7071, 0.7071); }
          box(m.x, m.y, Z + 4.4, b, b, deep, c, 1, u, v);
        }
        lamp(m.x, m.y, 16, 20 + m.r * 9, [0.25, 0.6, 1], 0.3 + m.r * 0.12); if (m.len) for (let k = 60; k < m.len; k += 90) lamp(m.x + m.c * k, m.y + m.n * k, 16, 60, [0.25, 0.6, 1], 0.9);
      }
      if (q.beam) {
        let ex = x, ey = y; for (const r of View.rays(q, 7)) { const X = (r.x0 + r.x1) / 2, Y = (r.y0 + r.y1) / 2; ex = r.x1; ey = r.y1; if (r.len > 0) { box(X, Y, Z + 3, r.len, 2.4, 2.4, '#ff3048', 1, r.c, r.n); box(X, Y, Z + 3.4, r.len, 1, 2.6, '#ffe3e6', 1, r.c, r.n); } }
        const k = 3 + (s.tick & 1) * 1.4; box(ex, ey, Z + 4, k, k, k, '#ffd0d4', 1, 0.7071, 0.7071); lamp(ex, ey, 16, 40, [1, 0.12, 0.12], 1.1);
      }
    });
    for (const p of s.p) {
      if (View.ours(p)) continue;
      const l = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1, cs = p.vx / l, sn = p.vy / l;
      if (p.k === 1) { put([[-3, -1.5, 6, 3, '#f4f1ea', 3], [3, -1, 2, 2, RD, 2], [-3.6, -2.4, 1.6, 4.8, RD, 1]], p.x, p.y, Z, 1, cs, sn); put([[-6, -1, 3, 2, s.tick & 1 ? '#ffc94a' : '#ff8a2b', 2], [-8, -0.6, 2, 1.2, '#ff7a2a', 1.2]], p.x, p.y, Z, 1, cs, sn, 1, 1); lamp(p.x - cs * 6, p.y - sn * 6, 14, 34, [1, 0.5, 0.2], 0.6); }
      else if (p.k === Sim.FLAME) { const [u, v] = flat(p.n * 0.3 + p.x), z = 1.6 + p.n * 0.17; box(p.x, p.y, Z, z, z, z, p.n < 6 ? '#fff3b0' : p.n < 13 ? '#ffc94a' : p.n < 20 ? '#ff8a2b' : '#d9462b', 1, u, v); if (p.n % 9 === 0) lamp(p.x, p.y, 14, 42, [1, 0.45, 0.12], 0.7); }
      else if (p.k === Sim.BOOMERANG) { const [u, v] = flat(p.n * 0.5); put(GUNS[Sim.BOOMERANG].map(([a, b, ...r]) => [a - 3, b + 1, ...r]), p.x, p.y, Z + 4, 1, u, v, 1.35); }
      else if (p.k === Sim.CANISTER) { const [u, v] = flat(p.n * 0.2); put([[-2.5, -1.5, 5, 3, '#c93f2c', 3], [-0.5, -1.6, 1, 3.2, '#ffd76a', 3.2]], p.x, p.y, Z, 1, u, v); }
      else if (p.k === Sim.CLOD) { const [u, v] = flat(p.n * 0.15); put([[-2.5, -2.5, 5, 5, '#7a4e2e', 5]], p.x, p.y, Z, 1, u, v); }
      else if (p.k === Sim.RELIC) { put(RELIC, p.x, p.y); lamp(p.x, p.y, 16, 34, [1, 0.8, 0.3], p.n > 100 && p.n % 10 < 5 ? 1.2 : 0.6); }
      else if (p.k === Sim.TAR) { const [u, v] = flat(p.n * 0.12); put(TAR, p.x, p.y, Z, 1, u, v); }
      else if (p.k === Sim.VOID) { const [u, v] = flat(p.n * 0.12); put(VOID, p.x, p.y, Z, 1, u, v); lamp(p.x, p.y, 16, 30, [0.6, 0.25, 1], 0.8); }
      else if (p.k === 4) { const [u, v] = flat(p.n * 0.12), hot = p.n > 70 && p.n % 10 < 5; box(p.x, p.y, Z, 3, 3, 3, hot ? '#ff5a4a' : '#5f8f4a', hot ? 1 : 0, u, v); }
      else box(p.x - p.vx * 0.3, p.y - p.vy * 0.3, Z + 3, l * 0.7, 0.9, 0.9, '#ffe9a0', 1, cs, sn);
    }
    for (const e of View.extras(s)) {
      const dx = e.x1 - e.x0, dy = e.y1 - e.y0, l = Math.sqrt(dx * dx + dy * dy);
      if (l) box((e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, Z + 3 + e.up, l + e.w * 0.3, e.w, e.w + 0.4, e.c, e.glow, dx / l, dy / l); else box(e.x0, e.y0, Z + 3 + e.up * 1.2, e.w * 0.9, e.w * 0.9, e.w * 0.9 + (e.up < 3 ? e.up * 5 : 0), e.c, e.glow);
    }
    for (const p of s.p) if (p.k === Sim.HADOUKEN || p.k === Sim.ICE || p.stuck) lamp(p.x, p.y, 16, p.stuck ? 60 : 44, p.k === Sim.HADOUKEN ? [1, 0.5, 0.15] : [0.25, 0.6, 1], 0.9);
    for (const v of s.gates) lamp(v.x + v.nx * 4, v.y + v.ny * 4, 14, 30, v.c ? [1, 0.3, 0.7] : [0.3, 1, 0.45], 0.7);
    for (const b of s.bombs) if (near(b.x, b.y)) put(BOMB, b.x, b.y, Z + 2);
    for (const r of s.raids) { const y = oy + 25; put(PLANE, r.x, y + Math.sin(s.tick * 0.09) * 1.5, 34, r.dir); const h = [18, 6, 12][(s.tick >> 1) % 3]; box(r.x + 22.5 * r.dir, y, 34, 1, h, 20 - h, '#d5d9e2'); }
    for (const b of bits) { const k = b.up ? b.s * (0.7 + 0.8 * (1 - b.n / b.life)) * Math.min(1, b.n / 8) : b.s * Math.min(1, b.n / 10); if (k > 0.1) box(b.x, b.y, b.z, k, k, k, b.c, b.glow); }
  }

  // ---- names, scores and bars, on top in ordinary 2D
  function text(str, x, y, size, color, align = 'center') { Hud.smooth(g)(str, x, y, size, color, align); }
  function bar(x, y, w, h, f, c) { g.fillStyle = '#1a121a'; g.fillRect(x - 0.7, y - 0.7, w + 1.4, h + 1.4); g.fillStyle = c; g.fillRect(x, y, w * Math.max(0, Math.min(1, f)), h); }

  // ---- sizes: the picture matches the screen, and the 3D part gets coarser if the device can't keep up
  let frames = 0, S = 4, sized = false, fine = 1.25, last = 0, slow = 0, trial = null, fixed = false, cx = 0, cy = 0;
  addEventListener('resize', () => { sized = false; });
  function measure(touch) { sized = true; const w = parseFloat(canvas.style.width) || 1280; S = Math.max(2, Math.min(touch ? 3 : 5, w * (devicePixelRatio || 1) / VW)); canvas.width = Math.round(VW * S); canvas.height = Math.round(VH * S); }
  function keepUp() { // averages the time between frames
    const now = performance.now(), d = now - last; last = now; if (d > 120) return;
    slow = slow ? slow * 0.95 + d * 0.05 : d;
    if (trial) { // did going coarser help? If not, something else sets the pace (a phone saving power, say), so keep the detail
      if (++trial.n < 90) return;
      if (slow > trial.slow * 0.88) { fine = trial.fine; fixed = true; } trial = null;
    } else if (!fixed && ++frames > 90 && slow > 20 && fine > 0.5) { trial = { n: 0, slow, fine }; fine *= 0.75; }
  }
  function draw(s, me, names, note, snap, touch, big) {
    if (!sized) measure(touch);
    const w = s.w[me], maxX = s.W - VW, maxY = s.H - VH + (touch ? 0 : HUD), clamp = (v, m, e = 0) => Math.max(-e, Math.min(m + e, v)), e = View.edge, tx = clamp(w.x - VW / 2, maxX, e), ty = clamp(w.y - VH / 2, maxY);
    if (snap) { cx = tx; cy = ty; bits = []; booms = []; flash = 0; }
    cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18;
    const ox = clamp(cx + (Math.random() - 0.5) * shake, maxX, e), oy = clamp(cy + (Math.random() - 0.5) * shake, maxY), cam = camera(ox + VW / 2, oy + VH / 2);
    spot = (x, y) => project(cam, x, y);
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (setup()) {
      keepUp(); if (s.W !== W || s.H !== H) resize(s.W, s.H);
      terrain(s.t); scene(s, me, ox, oy); const k = Math.min(fine, 2400 / canvas.width); render(Math.round(canvas.width * k), Math.round(canvas.height * k), cam, true); g.drawImage(glc, 0, 0, canvas.width, canvas.height);
    } else { g.fillStyle = '#141017'; g.fillRect(0, 0, canvas.width, canvas.height); if (broken) note = 'THIS DEVICE CAN\'T SHOW BLOCKS. PICK ANOTHER LOOK.'; }
    g.setTransform(S, 0, 0, S, 0, 0);
    if (flash > 0.02) { g.fillStyle = `rgba(255,246,214,${flash * 0.85})`; g.fillRect(0, 0, VW, VH); }
    s.w.forEach((q, i) => {
      if (q.dead) return;
      if (i !== me) { const [x, y] = project(cam, q.x, q.y - 10 - tall(i)); text(names[i].toUpperCase(), x, y - 4.6, 4.6, View.tag(s, i)); bar(x - 8, y - 1, 16, 1.5, q.hp / Sim.MAXHP, s.teams ? View.tag(s, i) : team(i)[0]); return; }
      const a = Sim.angle(q), [x, y] = project(cam, q.x + Sim.cos(a) * 24, q.y + Sim.sin(a) * 24);
      for (const [c, k] of [['#1a121a', 0.5], ['#fff', 0]]) { g.fillStyle = c; for (const [u, v, a1, b1] of [[-2.8, -0.35, 1.7, 0.7], [1.1, -0.35, 1.7, 0.7], [-0.35, -2.8, 0.7, 1.7], [-0.35, 1.1, 0.7, 1.7]]) g.fillRect(x + u - k, y + v - k, a1 + 2 * k, b1 + 2 * k); }
    });
    for (const q of s.mercs) { const [x, y] = project(cam, q.x, q.y - (q.n ? 14 : 30)); text('MERC', x, y - 4.6, 4.6, View.tag(s, q.o)); bar(x - 8, y - 1, 16, 1.5, 1 - q.n / Sim.HIRED, '#fff'); }
    Hud.draw(g, { s, me, names, note, touch, big, text: (a, b, c, d, e, f = 'left') => text(a, b, c, d, e, f), map: (x, y, a, b) => View.minimap(g, s, x, y, a, b) });
  }
  function start() { sized = false; slow = 0; frames = 0; trial = null; fixed = false; fine = 1.25; canvas.style.imageRendering = 'auto'; }
  // For the customise screen: the player, large, holding their first weapon. foot is how far down the ground is.
  function portrait(o, gun) {
    const e = document.createElement('canvas'); e.width = 560; e.height = 620;
    if (!setup()) return ClassicArt.portrait(o, gun);
    count = 0; lamps = []; put(model(o, 0), 0, 0); put(PACK, 0, 0); put(GUNS[gun] || GUNS[1], 1, 0.6, Z + 4.2); if (gun === Sim.UZIS) put(GUNS[gun], 2.4, -2.2, Z + 3.4);
    render(560, 620, camera(0.5, -2.5, 14, 10.5, 560 / 620), false); e.getContext('2d').drawImage(glc, 0, 0);
    return { e, foot: 0.86 };
  }
  return { spot: (x, y) => spot(x, y), dress, portrait, start, draw, effect, particles, colors: TEAM.map(c => c[0]), names: TEAM.map(c => c[2]), dirt: '#81542e', rock: '#707684', air: '#2a2030', get info() { return { fine, S, slow, count, broken }; } };
})();
