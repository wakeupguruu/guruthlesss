/* a long-finned fighting fish in 3d, drawn with characters. an original model and motion, written for this site
   (the look was inspired by @dwcminh.ascii). everything is a function of time and repeats every T seconds. */
(() => {
  const T = 16, TAU = Math.PI * 2;
  const canvas = () => typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');   // also runs in a worker
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const rnd = n => { const s = Math.sin(n * 127.1 + 31.7) * 43758.5453; return s - Math.floor(s); };

  // ---------- the model: points on the body and on each fin. x is forward, y up, z sideways ----------
  const tallAt = u => .2 * Math.pow(Math.sin(Math.PI * clamp(u * .86 + .07, 0, 1)), .75) * (1 - .45 * u) + .012;
  function build(step) {
    const pts = [];
    for (let i = 0; i < 72 / step; i++) for (let j = 0; j < 72 / step; j++) {
      const u = i / (72 / step - 1), th = j / (72 / step) * TAU, h = tallAt(u);
      pts.push({ part: 0, u, th, x: .72 - u * 1.12, y: Math.cos(th) * h + .02 * Math.sin(u * 3), z: Math.sin(th) * h * .55, r: 0, q: th / TAU });
    }
    // fins: q runs along the base, r runs from the base out to the hem
    const fin = (part, nq, nr, base, angle, length, side) => {
      for (let i = 0; i < nq / step; i++) for (let j = 0; j < nr / step; j++) {
        const q = i / (nq / step - 1), r = (j + rnd(i * 97 + j) * .7) / (nr / step), [bx, by] = base(q), a = angle(q), L = length(q);
        pts.push({ part, q, r, bx, by, a, L, side: side || 0 });
      }
    };
    fin(1, 130, 60, q => [-.38, -.075 + q * .15], q => Math.PI + (q - .5) * -3.5, q => .84 * (1 + .09 * Math.sin(q * 19) + .12 * Math.sin(q * Math.PI) + .06 * Math.sin(q * 67)));   // tail
    fin(2, 80, 40, q => [.18 - q * .52, tallAt((.72 - (.18 - q * .52)) / 1.12) * .85], q => 1.75 + q * 1.0, q => .34 + .3 * Math.sin(q * 2.6) + .04 * Math.sin(q * 23) + .035 * Math.sin(q * 71));   // top fin
    fin(3, 92, 42, q => [.3 - q * .66, -tallAt((.72 - (.3 - q * .66)) / 1.12) * .85], q => -1.72 - q * 1.02, q => .36 + .36 * Math.sin(q * 2.2) + .04 * Math.sin(q * 29) + .04 * Math.sin(q * 59));   // belly fin
    for (const s of [-1, 1]) {
      fin(4, 9, 60, q => [.34 + q * .03, -.13], q => -1.95 - q * .12, q => .46 + .08 * q, s);       // two long feelers
      fin(5, 30, 20, q => [.36, -.05 + q * .08], q => 3.5 - q * .9, q => .2, s);                    // small side fins
    }
    return pts;
  }
  const models = new Map(), model = step => { if (!models.has(step)) models.set(step, build(step)); return models.get(step); };

  // ---------- colours: body, inner fin, hem. a new set sweeps out from the gills six times a loop ----------
  const PALETTES = [
    [[50, 120, 255], [190, 60, 200], [255, 150, 210]],
    [[255, 90, 40], [210, 30, 30], [255, 190, 90]],
    [[30, 170, 180], [200, 160, 40], [255, 240, 150]],
    [[60, 200, 110], [20, 120, 140], [190, 255, 200]],
    [[110, 140, 255], [70, 60, 190], [235, 240, 255]],
    [[240, 190, 90], [170, 100, 40], [255, 235, 190]]
  ];

  // where a model point is at time t, before the camera: swimming, unfurling and turning
  function place(p, t, grow, out) {
    let x, y, z;
    const beat = t / T * TAU;
    if (p.part === 0) { x = p.x; y = p.y; z = p.z; }
    else {
      const r = p.r * grow, a = p.a + Math.sin(beat * 6 - p.r * 2.4 + p.q * 3) * .11 * p.r;
      x = p.bx + Math.cos(a) * r * p.L; y = p.by + Math.sin(a) * r * p.L - .13 * r * r * p.L;
      z = p.side * (.07 + .16 * r) + .2 * r * Math.sin(beat * 8 - r * 4.2 + p.q * (p.part === 1 ? 6 : 9)) + .07 * r * Math.sin(beat * 14 + p.q * 17);
    }
    z += .11 * Math.sin(beat * 8 + x * 3.1) * clamp(.5 - x, 0, 1.3);     // the whole body swims in an s
    out[0] = x; out[1] = y; out[2] = z;
  }
  const masks = new Map(), pen = canvas(), pc = pen.getContext('2d', { willReadFrequently: true });
  function glyph(ch, cw, chh) {                                // each character once, as a small mask of how much ink per pixel
    const key = ch + cw.toFixed(2); let g = masks.get(key);
    if (!g) {
      if (masks.size > 400) masks.clear();
      const w = pen.width = Math.ceil(cw) + 2, h = pen.height = Math.ceil(chh) + 2;
      pc.fillStyle = '#fff'; pc.textAlign = 'center'; pc.textBaseline = 'middle'; pc.font = '600 ' + Math.min(chh, cw * 1.75) + 'px "IBM Plex Mono",ui-monospace,monospace'; pc.fillText(ch, w / 2, h / 2);
      const d = pc.getImageData(0, 0, w, h).data, m = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) m[i] = Math.pow(d[i * 4 + 3] / 255, .7);     // a little heavier, so thin strokes keep their colour
      masks.set(key, g = { m, w, h });
    }
    return g;
  }
  const hex = c => { const v = parseInt(c.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };

  let pool = [];
  function buffers(n) {
    if (!pool.length || pool[0].length !== n) pool = [1, 1, 3, 1, 1, 1].map(k => new Float32Array(n * k)); else pool.forEach(a => a.fill(0));
    return pool;
  }
  // mode: 'colour' | a hex colour for a plain one-colour version
  const big = canvas();
  function draw(ctx, W, H, t, mode, bg, size = 1) {
    const k = Math.min(720 / Math.min(W, H), 1280 / Math.max(W, H));                // draw large frames smaller and enlarge: same characters, far less work
    if (W <= 800 && H <= 1280) return render(ctx, W, H, t, mode, bg, size);
    big.width = Math.round(W * k); big.height = Math.round(H * k);
    render(big.getContext('2d'), big.width, big.height, t, mode, bg, size); ctx.drawImage(big, 0, 0, W, H);
  }
  function render(ctx, W, H, t, mode, bg, size) {
    t = ((t % T) + T) % T;
    const tiny = W < 200, short = Math.min(W, H), cw = short / (tiny ? 48 : 118) , chh = cw * 1.5, cols = Math.ceil(W / cw), rows = Math.ceil(H / chh), n = cols * rows;
    const [W8, L, C, DX, DY, cover] = buffers(n);
    // swimming path: it faces right, turns through us to face left, and later turns home
    const beat = t / T * TAU, turn = Math.PI * (ease((t - 5.6) / 2.4) - ease((t - 11.2) / 2.4)), yaw = .42 + turn * .76 + .16 * Math.sin(beat * 2);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), ox = .14 * Math.sin(beat), oy = .1 * Math.sin(beat * 2 + 1);
    const S = short * .39 * size, mx = W / 2, my = H / 2;
    const a = [0, 0, 0], b = [0, 0, 0];
    const project = (v, o) => { const x = v[0] + .34, X = x * cy + v[2] * sy + ox, Z = -x * sy + v[2] * cy, k = 3 / (3 - Z); o[0] = mx + X * S * k; o[1] = my - (v[1] + oy) * S * k; o[2] = Z; };
    const s0 = [0, 0, 0], s1 = [0, 0, 0], pts = model(tiny ? 3 : short <= 600 ? 1.15 : 1), phase = t / (T / PALETTES.length);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      place(p, t, 1, a); project(a, s0);
      const sx = s0[0], sy_ = s0[1];
      const gx = sx / cw | 0, gy = sy_ / chh | 0; if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
      const q = gy * cols + gx;
      // light, texture and which way the stroke runs
      let lum, alpha, dx = 1, dy = 0, dist;
      if (p.part === 0) {
        const nz = -Math.cos(p.th) * 0 + Math.sin(p.th) * cy - 0, facing = Math.abs(Math.sin(p.th) * cy) * .6 + .4 * Math.max(0, Math.cos(p.th));
        lum = .3 + .65 * facing + .12 * Math.sin(p.u * 70) * Math.sin(p.th * 14); alpha = 1.6; dist = p.u * .5;
        if (p.u > .1 && p.u < .14 && Math.abs(Math.abs(p.th - Math.PI) - 2.05) < .16) lum = 1.25;   // eye
        if (Math.abs(p.u - .25) < .012) lum *= .45;                                                   // gill line
      } else {
        const rays = p.part === 1 ? 34 : 24, vein = Math.pow(Math.abs(Math.sin(p.q * rays + p.r * 1.3)), .6);
        lum = (.16 + .56 * vein) * (1 - .2 * p.r) + (p.r > .91 ? .34 : 0) + .16 * Math.sin(p.r * 9 - beat * 10 + p.q * 5);
        alpha = p.part >= 4 ? .9 : .5 + .2 * (1 - p.r); dist = .3 + p.r * .8;
        place(p, t, 1.04, b); project(b, s1); dx = s1[0] - s0[0]; dy = s1[1] - s0[1];
      }
      const w = alpha * Math.exp(s0[2] * 2.6) * (p.part ? 1 : 3);            // the body reads through its own fins
      const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      // which palette has reached this point
      const at = phase - dist * .42, idx = ((Math.floor(at) % 6) + 6) % 6, front = at - Math.floor(at);
      const pal = PALETTES[idx], old = PALETTES[(idx + 5) % 6], mixIn = ease(front / .18);
      const zone = p.part === 0 ? 0 : p.r > .72 ? 2 : p.r > .2 ? 1 : 0;
      for (let c = 0; c < 3; c++) {
        let v = old[zone][c] + (pal[zone][c] - old[zone][c]) * mixIn;
        if (zone === 1) v += (pal[0][c] - v) * clamp((.45 - p.r) * 2.4, 0, 1);
        if (front < .09) v += (255 - v) * .6 * (1 - front / .09);              // the crest of the colour wave
        C[q * 3 + c] += v * w;
      }
      W8[q] += w; L[q] += lum * w; DX[q] += (ux * ux - uy * uy) * w; DY[q] += 2 * ux * uy * w; cover[q] += alpha;
    }
    // ---------- cells to characters ----------
    const img = ctx.createImageData(W, H), px = img.data, back = hex(bg), one = mode !== 'colour' ? hex(mode) : null;
    for (let i = 0; i < px.length; i += 4) { px[i] = back[0]; px[i + 1] = back[1]; px[i + 2] = back[2]; px[i + 3] = 255; }
    const mono = mode !== 'colour', heavy = 'OB8&%$@0', tick = Math.floor(t * 12);
    const put = (gx, gy, ch, r, g, b, alpha = 1) => {
      const q = glyph(ch, cw, chh), x0 = Math.round((gx + .5) * cw - q.w / 2), y0 = Math.round((gy + .5) * chh - q.h / 2);
      if (one) { r = one[0]; g = one[1]; b = one[2]; }
      for (let y = Math.max(0, -y0); y < q.h && y0 + y < H; y++) for (let x = Math.max(0, -x0); x < q.w && x0 + x < W; x++) {
        const a = q.m[y * q.w + x] * alpha; if (!a) continue;
        const i = ((y0 + y) * W + x0 + x) * 4; px[i] += (r - px[i]) * a; px[i + 1] += (g - px[i + 1]) * a; px[i + 2] += (b - px[i + 2]) * a;
      }
    };
    for (let q = 0; q < n; q++) {
      if (!W8[q]) continue;
      const gx = q % cols, gy = q / cols | 0, lum = L[q] / W8[q], full = clamp(cover[q] / (tiny ? .7 : 1.6), .25, 1);
      const v = clamp(lum * (.55 + .45 * full), 0, 1);
      let ch;
      if (v < .16) ch = '.'; else if (v < .26) ch = ':';
      else if (v > .74) ch = heavy[(q * 7 + (rnd(q) > .9 ? tick : 0)) % heavy.length];
      else {
        const ang = Math.atan2(DY[q], DX[q]) / 2;
        ch = Math.abs(ang) < .39 ? '=' : Math.abs(ang) > 1.18 ? '|' : ang > 0 ? '\\' : '/';
        if (rnd(q * 3) > .74) ch = 'ijlrtcvxz1()[]{}'[q % 16];
      }
      const boost = .6 + .9 * v, lift = v > .85 ? 70 : 0, w = W8[q];
      put(gx, gy, ch, Math.min(255, C[q * 3] / w * boost + lift), Math.min(255, C[q * 3 + 1] / w * boost + lift), Math.min(255, C[q * 3 + 2] / w * boost + lift), mono ? .35 + .65 * v : 1);
    }
    // specks drifting up through the water
    const speck = (x, y, ch, c, alpha) => { const gx = x / cw | 0, gy = y / chh | 0; if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return; const q = gy * cols + gx; if (W8[q]) return; put(gx, gy, ch, c[0], c[1], c[2], alpha); };
    for (let i = 0; i < (tiny ? 40 : 170); i++) {
      const y = 1 - ((rnd(i + 3) + t / T * (1 + i % 3)) % 1), tw = .35 + .45 * Math.abs(Math.sin(beat * (3 + i % 5) + i));
      speck(rnd(i) * W + Math.sin(beat * 2 + i) * cw * 4, y * H, i % 7 ? '·' : '+', [210, 225, 255], tw);
    }
    ctx.putImageData(img, 0, 0);
  }
  self.Betta = { T, draw };
})();
