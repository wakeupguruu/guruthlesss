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
  // ---------- the fish ----------
  const fishShade = (p, t, beat, cy, sy, o) => {
    o.inner = 0; o.boost = p.part ? 1 : 3;                          // the body reads through its own fins
    if (p.part === 0) {
      const facing = Math.abs(Math.sin(p.th) * cy) * .6 + .4 * Math.max(0, Math.cos(p.th));
      o.lum = .3 + .65 * facing + .12 * Math.sin(p.u * 70) * Math.sin(p.th * 14); o.alpha = 1.6; o.dist = p.u * .5; o.zone = 0; o.stroke = false;
      if (p.u > .1 && p.u < .14 && Math.abs(Math.abs(p.th - Math.PI) - 2.05) < .16) o.lum = 1.25;   // eye
      if (Math.abs(p.u - .25) < .012) o.lum *= .45;                                                   // gill line
    } else {
      const rays = p.part === 1 ? 34 : 24, vein = Math.pow(Math.abs(Math.sin(p.q * rays + p.r * 1.3)), .6);
      o.lum = (.16 + .56 * vein) * (1 - .2 * p.r) + (p.r > .91 ? .34 : 0) + .16 * Math.sin(p.r * 9 - beat * 10 + p.q * 5);
      o.alpha = p.part >= 4 ? .9 : .5 + .2 * (1 - p.r); o.dist = .3 + p.r * .8; o.stroke = true;
      o.zone = p.r > .72 ? 2 : p.r > .2 ? 1 : 0; if (o.zone === 1) o.inner = clamp((.45 - p.r) * 2.4, 0, 1);
    }
  };

  // ---------- the jellyfish: a pulsing bell, four frilled arms, long trailing threads ----------
  function buildJelly(step) {
    const pts = [];
    const add = (who, part, nq, nr, extra) => { for (let i = 0; i < nq; i++) for (let j = 0; j < nr; j++) pts.push({ who, part, q: nq > 1 ? i / (nq - 1) : 0, r: j / (nr - 1), ...extra(i) }); };
    const n = v => Math.max(2, Math.round(v / step));
    for (const who of [0, 1]) {                                     // one large, one small behind it
      const d = who ? 2 : 1;
      add(who, 0, n(150 / d), n(64 / d), () => ({}));                                                  // bell
      for (let k = 0; k < 4; k++) add(who, 1, n(9 / d), n(110 / d), () => ({ k }));                     // arms
      for (let k = 0; k < 22; k++) add(who, 2, 1, n(120 / d), () => ({ k, q: k / 22 }));                // threads
    }
    return pts;
  }
  const jellyModels = new Map();
  function jellyPlace(p, t, out, ahead) {
    const beat = t / T * TAU, ph = beat * 7 + p.who * 2.1;
    const squeeze = d => Math.pow(.5 + .5 * Math.sin(ph - d), 1.6);
    const r = ahead ? p.r + .03 : p.r;
    let x, y, z;
    if (p.part === 0) {
      const th = p.q * TAU, c = squeeze(r * .9), a = r * 1.62, R = .56 * Math.sin(Math.min(a, 1.5)) * (1 - .2 * c * r) - Math.max(0, a - 1.5) * .25;
      x = Math.cos(th) * R; z = Math.sin(th) * R;
      y = .42 + .4 * Math.cos(a) * (1 + .2 * c) + .03 * Math.sin(th * 16) * Math.pow(r, 8);
    } else {
      const c = squeeze(.9 + r * 3.2);
      if (p.part === 1) {
        const th = p.k / 4 * TAU + .5 + Math.sin(beat * 2 - r * 2) * .5, wide = (p.q - .5) * .2 * (1 - .6 * r), far = .07 + .12 * Math.sin(r * 2.6) * (1 - .35 * c);
        const curl = th + Math.PI / 2, ruffle = .045 * Math.sin(r * 34 - beat * 14 + p.q * 4) * Math.abs(p.q - .5) * 2;
        x = Math.cos(th) * (far + ruffle) + Math.cos(curl) * wide + .07 * r * Math.sin(beat * 4 - r * 5 + p.k);
        z = Math.sin(th) * (far + ruffle) + Math.sin(curl) * wide + .07 * r * Math.cos(beat * 3 - r * 4 + p.k);
        y = .46 - r * .98 + .05 * c * r;
      } else {
        const th = p.k / 22 * TAU, R = .5 * (1 - .2 * squeeze(.9)) * (1 - .45 * Math.sin(r * 2) * (1 - c * .6)) + .05 * r * Math.sin(r * 9 - beat * 9 + p.k);
        x = Math.cos(th) * R + .1 * r * r * Math.sin(beat * 3 - r * 6 + p.k * .7);
        z = Math.sin(th) * R + .1 * r * r * Math.cos(beat * 2 - r * 5 + p.k);
        y = .46 - r * (1 + .28 * Math.sin(p.k * 5.3)) + .09 * c * r;
      }
    }
    const lift = .07 * Math.sin(ph - 1.6);
    if (p.who) { x = x * .42 + .5 + .06 * Math.sin(beat * 2); y = y * .42 + .62 + .08 * Math.sin(beat + 2); z = z * .42 - .3; }
    else { x += -.08 + .1 * Math.sin(beat); y += .05 + .1 * Math.sin(beat * 2); }
    out[0] = x; out[1] = y + lift - .1 * p.who; out[2] = z;
  }
  function jellyShade(p, t, beat, cy, sy, o) {
    o.inner = 0; o.boost = 1;
    if (p.part === 0) {
      const th = p.q * TAU, a = p.r * 1.62, facing = Math.abs(Math.sin(a) * (-Math.cos(th) * sy + Math.sin(th) * cy));
      o.lum = .26 + .66 * Math.pow(1 - facing, 1.5) + .2 * Math.pow(Math.abs(Math.cos(th * 8)), 6) * p.r + (p.r > .94 ? .4 : 0);
      if (p.r > .24 && p.r < .5 && Math.abs(Math.sin(th * 2)) > .8) { o.lum = .95; o.boost = 2; }                   // the four rings seen through the top
      o.alpha = .55 + .5 * (1 - facing); o.dist = p.r * .55; o.stroke = true;
      o.zone = p.r > .9 ? 2 : p.r > .45 ? 1 : 0;
    } else if (p.part === 1) {
      o.lum = .34 + .36 * Math.abs(p.q - .5) * 2 + .18 * Math.sin(p.r * 26 - beat * 12); o.alpha = .7; o.dist = .35 + p.r * .5; o.zone = p.r > .7 ? 2 : 1; o.stroke = true;
    } else {
      o.lum = .6 + .24 * Math.sin(p.r * 30 - beat * 16 + p.k) - .14 * p.r; o.alpha = 1.1; o.dist = .55 + p.r * .9; o.zone = p.r > .55 ? 2 : 1; o.stroke = true;
    }
  }

  // ---------- butterflies: five, each flapping and wandering on its own loop ----------
  //          size  centre x, y, z     wander x, y   turns x, y   start
  const FLOCK = [[1,    -.12, .08, .1,    .22, .2,     1, 2,        0],
                 [.66,   .42, .62, -.1,   .14, .16,    2, 1,        1.7],
                 [.56,  -.45, .66, -.25,  .12, .2,     1, 3,        3.9],
                 [.5,    .48, -.42, -.2,  .14, .18,    2, 3,        5.1],
                 [.72,  -.36, -.6, 0,     .2, .12,     1, 2,        2.8]];
  function buildFlock(step) {
    const pts = [];
    FLOCK.forEach((f, who) => {
      const n = v => Math.max(2, Math.round(v * Math.sqrt(f[0]) / step));
      for (const side of [-1, 1]) for (const wing of [0, 1]) {
        const nq = n(wing ? 50 : 62), nr = n(32);
        for (let i = 0; i < nq; i++) for (let j = 0; j < nr; j++) pts.push({ who, side, part: wing, q: i / (nq - 1), r: Math.sqrt((j + rnd(i * 71 + j) * .8) / nr) });
      }
      for (let i = 0; i < n(40); i++) for (let k = -1; k <= 1; k++) pts.push({ who, side: k, part: 2, q: 0, r: i / (n(40) - 1) });    // body
      for (const side of [-1, 1]) for (let i = 0; i < n(26); i++) pts.push({ who, side, part: 3, q: 0, r: i / (n(26) - 1) });         // feelers
    });
    return pts;
  }
  const flockModels = new Map();
  function flockPlace(p, t, out, ahead) {
    const [big, cx, cy, cz, ax, ay, nx, ny, start] = FLOCK[p.who], beat = t / T * TAU, r = ahead ? p.r + .04 : p.r;
    const flap = beat * (26 + p.who * 3) + start * 2, lift = .2 + .95 * Math.sin(flap - (p.part === 1 ? .5 : 0));   // hind wings trail a little
    let span = 0, fwd = 0, up = 0;
    if (p.part < 2) {
      // outline of each wing, as how far it reaches in every direction from the shoulder
      const q = p.q, ang = p.part ? -1.45 + q * 1.6 : .02 + q * 1.2;
      const reach = p.part ? .34 * (.72 + .28 * Math.sin(q * Math.PI)) * (1 + .05 * Math.sin(q * 38)) + .07 * Math.exp(-Math.pow((q - .2) * 14, 2))
                           : .5 * (.6 + .4 * Math.pow(q, .7)) * (1 - .18 * Math.pow(Math.abs(q - .72) * 2.4, 2)) * (1 + .02 * Math.sin(q * 46));
      const out2 = Math.cos(ang) * r * reach;
      span = p.side * (.025 + out2 * Math.cos(lift)); up = out2 * Math.sin(lift); fwd = Math.sin(ang) * r * reach + (p.part ? -.03 : .03);
    } else if (p.part === 2) { fwd = .13 - r * .36; span = p.side * .022 * Math.sin(Math.PI * clamp(r * .9 + .05, 0, 1)); up = .02; }
    else { fwd = .13 + r * .2; span = p.side * (.015 + .11 * r * r); up = .02 + .03 * r; }
    // where it is, and which way it is heading
    const wx = beat * nx + start, wy = beat * ny + start * 2;
    const vx = ax * nx * Math.cos(wx), turn = clamp(-vx * 1.5, -.8, .8) + .12 * Math.sin(beat * 3 + start);
    const c = Math.cos(turn), s = Math.sin(turn), x = span * c - fwd * s, y = span * s + fwd * c;
    out[0] = cx + ax * Math.sin(wx) + x * big;
    out[1] = cy + ay * Math.sin(wy) + (y * .86 + up * .5) * big - .025 * big * Math.sin(flap);          // seen from a little above
    out[2] = cz + (up * .86 - y * .5) * big * .6;
  }
  function flockShade(p, t, beat, cy, sy, o) {
    o.inner = 0; o.boost = 1; o.stroke = p.part !== 2; o.dist = FLOCK[p.who][8] * .12 + p.r * .7;
    if (p.part < 2) {
      const vein = Math.pow(Math.abs(Math.cos(p.q * Math.PI * (p.part ? 7 : 8))), 14), edge = p.r > .84;
      o.lum = edge ? (Math.abs(Math.sin(p.q * 34)) > .93 && p.r < .95 ? 1 : .2 + (p.r > .96 ? .55 : 0)) : .3 + .5 * vein + .26 * Math.exp(-Math.pow((p.r - .6) * 9, 2));
      o.alpha = 1.1; o.zone = edge ? 2 : p.r > .42 ? 1 : 0;
    } else { o.lum = p.part === 2 ? .85 : .42; o.alpha = 1.4; o.zone = 2; o.boost = 3; }
  }

  const CREATURES = {
    butterfly: {
      view: (t, beat) => ({ yaw: .12 * Math.sin(beat), ox: 0, oy: 0, shift: 0, scale: .5 }),
      points: step => { if (!flockModels.has(step)) flockModels.set(step, buildFlock(step)); return flockModels.get(step); }, place: flockPlace, shade: flockShade
    },
    fish: {
      // it faces right, turns through us to face left, and later turns home
      view: (t, beat) => ({ yaw: .42 + Math.PI * (ease((t - 5.6) / 2.4) - ease((t - 11.2) / 2.4)) * .76 + .16 * Math.sin(beat * 2), ox: .14 * Math.sin(beat), oy: .1 * Math.sin(beat * 2 + 1), shift: .34, scale: .39 }),
      points: model, place: (p, t, out, ahead) => place(p, t, ahead ? 1.04 : 1, out), shade: fishShade
    },
    jelly: {
      view: (t, beat) => ({ yaw: .5 * Math.sin(beat), ox: 0, oy: -.08, shift: 0, scale: .54 }),
      points: step => { if (!jellyModels.has(step)) jellyModels.set(step, buildJelly(step)); return jellyModels.get(step); }, place: jellyPlace, shade: jellyShade
    }
  };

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
  function draw(ctx, W, H, t, mode, bg, size = 1, what = 'fish') {
    const k = Math.min(720 / Math.min(W, H), 1280 / Math.max(W, H));                // draw large frames smaller and enlarge: same characters, far less work
    if (W <= 800 && H <= 1280) return render(ctx, W, H, t, mode, bg, size, what);
    big.width = Math.round(W * k); big.height = Math.round(H * k);
    render(big.getContext('2d'), big.width, big.height, t, mode, bg, size, what); ctx.drawImage(big, 0, 0, W, H);
  }
  function render(ctx, W, H, t, mode, bg, size, what) {
    t = ((t % T) + T) % T;
    const tiny = W < 200, short = Math.min(W, H), cw = short / (tiny ? 48 : 118) , chh = cw * 1.5, cols = Math.ceil(W / cw), rows = Math.ceil(H / chh), n = cols * rows;
    const [W8, L, C, DX, DY, cover] = buffers(n);
    const beat = t / T * TAU, creature = CREATURES[what] || CREATURES.fish, view = creature.view(t, beat);
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    const S = short * view.scale * size, mx = W / 2, my = H / 2;
    const a = [0, 0, 0], b = [0, 0, 0];
    const project = (v, o) => { const x = v[0] + view.shift, X = x * cy + v[2] * sy + view.ox, Z = -x * sy + v[2] * cy, k = 3 / (3 - Z); o[0] = mx + X * S * k; o[1] = my - (v[1] + view.oy) * S * k; o[2] = Z; };
    const s0 = [0, 0, 0], s1 = [0, 0, 0], phase = t / (T / PALETTES.length);
    const pts = creature.points(tiny ? 3 : short <= 600 ? 1.15 : 1), info = {};
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      creature.place(p, t, a); project(a, s0);
      const gx = s0[0] / cw | 0, gy = s0[1] / chh | 0; if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
      const q = gy * cols + gx;
      // light, texture and which way the stroke runs
      creature.shade(p, t, beat, cy, sy, info);
      const { lum, alpha, dist, zone, inner } = info;
      let dx = 1, dy = 0;
      if (info.stroke) { creature.place(p, t, b, true); project(b, s1); dx = s1[0] - s0[0]; dy = s1[1] - s0[1]; }
      const w = alpha * Math.exp(s0[2] * 2.6) * info.boost;
      const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      // which palette has reached this point
      const at = phase - dist * .42, idx = ((Math.floor(at) % 6) + 6) % 6, front = at - Math.floor(at);
      const pal = PALETTES[idx], old = PALETTES[(idx + 5) % 6], mixIn = ease(front / .18);
      for (let c = 0; c < 3; c++) {
        let v = old[zone][c] + (pal[zone][c] - old[zone][c]) * mixIn;
        if (inner) v += (pal[0][c] - v) * inner;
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
