/* mosaic engine: photo -> hexagon kaleidoscope. runs fully in the browser. */
(function () {
  const SQ3 = Math.sqrt(3);
  const cache = {};

  function rng(seed) {                       // seeded random: the same seed always gives the same look
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function look(seed) {
    const r = rng(seed);
    return { seed, zoom: +(0.55 + r() * 0.5).toFixed(2), cx: 0.35 + r() * 0.3, cy: 0.35 + r() * 0.3, rot: Math.round(r() * 60) };
  }

  function fromBitmap(bmp, max, upscale) {
    const s = upscale ? max / Math.max(bmp.width, bmp.height) : Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(2, Math.round(bmp.width * s)), h = Math.max(2, Math.round(bmp.height * s));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, w, h);
    return { w, h, canvas: c, data: g.getImageData(0, 0, w, h).data };
  }

  function hexIds(w, h, R) {
    const key = w + 'x' + h + '@' + R.toFixed(3);
    if (cache[key]) return cache[key];
    const ks = Object.keys(cache); if (ks.length > 5) delete cache[ks[0]];   // keep a few sizes: preview, sharp, export
    const off = Math.ceil(h / (3 * R)) + 3, str = Math.ceil(w * 0.5774 / R) + off + 4, rows = Math.ceil(2 * h / (3 * R)) + 4;
    const ids = new Int32Array(w * h);
    for (let y = 0; y < h; y++) {
      const z = (2 / 3 * y) / R;
      for (let x = 0; x < w; x++) {
        const q = (SQ3 / 3 * x - y / 3) / R, yy = -q - z;
        let rx = Math.round(q), ry = Math.round(yy), rz = Math.round(z);
        const dx = Math.abs(rx - q), dy = Math.abs(ry - yy), dz = Math.abs(rz - z);
        if (dx > dy && dx > dz) rx = -ry - rz; else if (!(dy > dz)) rz = -rx - ry;
        ids[y * w + x] = rz * str + (rx + off);
      }
    }
    return (cache[key] = { ids, size: rows * str + str, str, off });
  }

  // src: from fromBitmap. p: {tile (% of short side), zoom, rot (deg), cx, cy (0-1)}. both: draw the original above.
  function field(src, p) {
    const { w, h, data } = src;
    const R = Math.max(2.5, (p.tile / 100) * Math.min(w, h));
    const zoom = p.zoom, rot = p.rot * Math.PI / 180;
    const kal = new Float32Array(w * h * 3);
    const cx = p.cx * w, cy = p.cy * h, px = w / 2, py = h / 2, T = Math.PI / 3, H6 = Math.PI / 6;
    const rf = (v, n) => { if (v < 0) v = -v; if (v > n - 1) v = 2 * (n - 1) - v; return v < 0 ? 0 : v > n - 1 ? n - 1 : v; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x - px, dy = y - py, r = Math.sqrt(dx * dx + dy * dy);
      let th = Math.atan2(dy, dx) % T; if (th < 0) th += T; if (th > H6) th = T - th;
      const sx = rf(cx + r * zoom * Math.cos(th + rot), w), sy = rf(cy + r * zoom * Math.sin(th + rot), h);
      const x0 = sx | 0, y0 = sy | 0, x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1), fx = sx - x0, fy = sy - y0;
      const a = (y0 * w + x0) * 4, b = (y0 * w + x1) * 4, c = (y1 * w + x0) * 4, d = (y1 * w + x1) * 4, o = (y * w + x) * 3;
      for (let k = 0; k < 3; k++)
        kal[o + k] = (data[a + k] * (1 - fx) + data[b + k] * fx) * (1 - fy) + (data[c + k] * (1 - fx) + data[d + k] * fx) * fy;
    }
    const hc = hexIds(w, h, R), ids = hc.ids;
    const sum = new Float32Array(hc.size * 3), cnt = new Uint32Array(hc.size);
    for (let q = 0; q < w * h; q++) { const id = ids[q]; cnt[id]++; sum[id * 3] += kal[q * 3]; sum[id * 3 + 1] += kal[q * 3 + 1]; sum[id * 3 + 2] += kal[q * 3 + 2]; }
    return { hc, ids, sum, cnt, R, w, h };
  }

  function render(src, p, out, both) {
    const { ids, sum, cnt, w, h } = field(src, p);
    out.width = w; out.height = both ? h * 2 : h;
    const g = out.getContext('2d');
    if (both) g.drawImage(src.canvas, 0, 0);
    const img = g.createImageData(w, h), dd = img.data;
    for (let q = 0; q < w * h; q++) { const id = ids[q], n = cnt[id] || 1;
      dd[q * 4] = sum[id * 3] / n; dd[q * 4 + 1] = sum[id * 3 + 1] / n; dd[q * 4 + 2] = sum[id * 3 + 2] / n; dd[q * 4 + 3] = 255; }
    g.putImageData(img, 0, both ? h : 0);
  }

  // every hexagon as its own piece: true centre plus average colour. same grid for the same image size.
  function cells(src, p) {
    const { hc, sum, cnt, R, w, h } = field(src, p), { str, off } = hc;
    const xs = [], ys = [], rgb = [];
    for (let id = 0; id < cnt.length; id++) {
      const n = cnt[id]; if (!n) continue;
      const rz = Math.floor(id / str), rx = id - rz * str - off;
      xs.push(SQ3 * R * (rx + rz / 2)); ys.push(1.5 * R * rz);
      rgb.push(sum[id * 3] / n, sum[id * 3 + 1] / n, sum[id * 3 + 2] / n);
    }
    return { n: xs.length, x: Float32Array.from(xs), y: Float32Array.from(ys), rgb: Float32Array.from(rgb), R, w, h };
  }

  // built-in pictures to try without a photo. each is a flat-colour composition that folds into an intricate pattern.
  const SAMPLES = [
    { style: 'shapes', seed: 5,  bg: '#f3ead6', pal: ['#e8381c', '#0d0d0f', '#f2a81d', '#1f3fae', '#2f8f6b', '#f08cb0'], look: 41 }, // red / yellow stars
    { style: 'blobs',  seed: 8,  bg: '#f6efe2', pal: ['#ff5a36', '#ffb3c7', '#1a1a8c', '#ffd23f', '#0d0d0f'], look: 41 },             // pink / navy
    { style: 'rings',  seed: 7,  bg: '#f3ead6', pal: ['#0d0d0f', '#e8381c', '#f3ead6', '#1f3fae'], look: 88 },                       // blue / red flower
    { style: 'blobs',  seed: 10, bg: '#e9d9b4', pal: ['#2d5a45', '#e9d9b4', '#c9553a', '#14281f', '#d9a441'], look: 88 }              // deep green
  ];

  function makeSample(def) {
    def = def || SAMPLES[2];
    const c = document.createElement('canvas'); c.width = 900; c.height = 1200;
    const g = c.getContext('2d'), r = rng(def.seed), pal = def.pal, n = pal.length;
    g.fillStyle = def.bg; g.fillRect(0, 0, 900, 1200);
    if (def.style === 'shapes') {
      for (let i = 0; i < 90; i++) {
        g.fillStyle = pal[i % n];
        const x = r() * 900, y = r() * 1200, s = 90 + r() * 300, k = i % 3;
        g.beginPath();
        if (k === 0) g.arc(x, y, s / 2, 0, 7);
        else if (k === 1) g.rect(x - s / 2, y - s / 4, s, s / 2);
        else { g.moveTo(x, y - s / 2); g.lineTo(x + s / 2, y + s / 2); g.lineTo(x - s / 2, y + s / 2); g.closePath(); }
        g.fill();
      }
    } else if (def.style === 'blobs') {
      for (let i = 0; i < 40; i++) {
        g.fillStyle = pal[i % n]; g.beginPath();
        const x = r() * 900, y = r() * 1200, R = 80 + r() * 200;
        for (let a = 0; a <= 6.3; a += .3) { const rr = R * (.7 + .3 * Math.sin(a * 3 + i)); g[a ? 'lineTo' : 'moveTo'](x + rr * Math.cos(a), y + rr * Math.sin(a)); }
        g.fill();
      }
    } else {
      for (let j = 0; j < 5; j++) {
        const x = r() * 900, y = r() * 1200;
        for (let i = 14; i > 0; i--) { g.fillStyle = pal[(i + j) % n]; g.beginPath(); g.arc(x, y, i * 45, 0, 7); g.fill(); }
      }
    }
    return createImageBitmap(c);
  }

  // a photo from a phone: if the quick decoder refuses it (some formats and very large shots), try an <img>,
  // and keep it within what a phone can hold in one canvas
  async function readPhoto(f) {
    let pic;
    try { pic = await createImageBitmap(f, { imageOrientation: 'from-image' }); }
    catch (_) {
      const url = URL.createObjectURL(f); pic = new Image(); pic.src = url;
      try { await pic.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
    const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, k = Math.min(1, 3200 / Math.max(w, h));
    if (k === 1 && !(pic instanceof HTMLImageElement)) return pic;
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height);
    return c;
  }

  window.Mosaic = { readPhoto, look, fromBitmap, render, cells, makeSample, samples: SAMPLES };
})();
