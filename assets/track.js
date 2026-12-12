/* blob tracking: find what moves (or what is bright, dark or sharp), follow it between frames, and draw boxes on it.
   const t = Track.create(); t.draw(ctx, W, H, source, sw, sh, options) */
(() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const rnd = n => { const s = Math.sin(n * 127.1 + 31.7) * 43758.5453; return s - Math.floor(s); };

  function create() {
    const small = document.createElement('canvas'), sx = small.getContext('2d', { willReadFrequently: true });
    const base = document.createElement('canvas'), bx = base.getContext('2d');
    let prev = null, heat = null, tracks = [], nextId = 1, frame = 0, kept = null;

    // o: { find: 'motion'|'light'|'dark'|'edges', look: 'lines'|'colour'|'reveal'|'zoom', ink, sens 0..1, max, pad, links, zoom, pan }
    function draw(ctx, W, H, src, sw, sh, o) {
      if (base.width !== W || base.height !== H) { base.width = W; base.height = H; }
      const a = W / H, s = Math.max(a / sw, 1 / sh) * (o.zoom || 1), vw = a / s, vh = 1 / s, pan = o.pan || { x: .5, y: .5 };
      bx.drawImage(src, (sw - vw) * pan.x, (sh - vh) * pan.y, vw, vh, 0, 0, W, H);
      // held (paused): keep the boxes and only repaint them, so a new look or colour shows without losing them
      if (o.hold && kept) return paint(ctx, W, H, tracks.slice(0, o.max || 14), kept.on, kept.w, kept.h, o);
      // ---------- look at a small copy ----------
      const w = a >= 1 ? 128 : Math.round(128 * a), h = a >= 1 ? Math.round(128 / a) : 128, n = w * h;
      if (small.width !== w || small.height !== h) { small.width = w; small.height = h; prev = heat = null; tracks = []; }
      sx.drawImage(base, 0, 0, w, h);
      const d = sx.getImageData(0, 0, w, h).data, lum = new Float32Array(n);
      for (let i = 0; i < n; i++) lum[i] = (d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114) / 255;
      if (!heat) heat = new Float32Array(n);
      const sens = o.sens == null ? .5 : o.sens, on = new Uint8Array(n);
      if (o.find === 'motion') {
        // grain: compare small neighbourhoods, not single dots
        const now = new Float32Array(n * 3);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          let r = 0, g = 0, b = 0, k = 0;
          for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) { const q = (v * w + u) * 4; r += d[q]; g += d[q + 1]; b += d[q + 2]; k++; }
          const q = (y * w + x) * 3; now[q] = r / k / 255; now[q + 1] = g / k / 255; now[q + 2] = b / k / 255;
        }
        const diff = new Float32Array(n);
        if (prev) {
          // a flare or an exposure jump changes everything alike: take that shared shift out first
          const shift = [0, 0, 0];
          for (let i = 0; i < n * 3; i++) shift[i % 3] += (now[i] - prev[i]) / n;
          for (let i = 0; i < n; i++) diff[i] = Math.max(Math.abs(now[i * 3] - prev[i * 3] - shift[0]), Math.abs(now[i * 3 + 1] - prev[i * 3 + 1] - shift[1]), Math.abs(now[i * 3 + 2] - prev[i * 3 + 2] - shift[2]));
        }
        // movement has to stand out from this clip's own noise, and only the strongest part of the picture counts
        const sorted = diff.slice().sort(), share = .04 + .2 * sens;
        const cut = Math.max(.11 - .095 * sens, sorted[n >> 1] * 3, sorted[Math.floor(n * (1 - share))]);
        for (let i = 0; i < n; i++) { heat[i] = Math.max(heat[i] * .6, diff[i] > cut ? 1 : 0); on[i] = heat[i] > .3 ? 1 : 0; }    // lingers a moment, so boxes do not blink
        prev = now;
      } else if (o.find === 'light') { const cut = .92 - .6 * sens; for (let i = 0; i < n; i++) on[i] = lum[i] > cut ? 1 : 0; }
      else if (o.find === 'dark') { const cut = .08 + .5 * sens; for (let i = 0; i < n; i++) on[i] = lum[i] < cut ? 1 : 0; }
      else { const cut = .5 - .42 * sens; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; on[i] = Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + w] - lum[i - w]) > cut ? 1 : 0; } }
      // ---------- group touching dots into blobs; very large ones are cut into tiles so several boxes can sit on them ----------
      const seen = new Uint8Array(n), found = [], tile = Math.round(Math.max(w, h) * .2), queue = new Int32Array(n);
      for (let i = 0; i < n; i++) {
        if (!on[i] || seen[i]) continue;
        const tx = (i % w) / tile | 0, ty = (i / w | 0) / tile | 0; let head = 0, len = 1, x0 = w, y0 = h, x1 = 0, y1 = 0; queue[0] = i; seen[i] = 1;
        while (head < len) {
          const q = queue[head++], x = q % w, y = q / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]]) {
            const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= w || v >= h) continue;
            const j = v * w + u; if (seen[j] || !on[j] || (u / tile | 0) !== tx || (v / tile | 0) !== ty) continue; seen[j] = 1; queue[len++] = j;
          }
        }
        if (len >= 6) found.push({ x: (x0 + x1 + 1) / 2 / w, y: (y0 + y1 + 1) / 2 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h, mass: len / ((x1 - x0 + 1) * (y1 - y0 + 1)), size: len });
      }
      found.sort((p, q) => q.size - p.size); found.length = Math.min(found.length, o.max || 14);
      // ---------- follow each box from frame to frame ----------
      const free = new Set(found);
      for (const t of tracks) {
        let best = null, near = .16;
        for (const f of free) { const dist = Math.hypot(f.x - t.x, f.y - t.y); if (dist < near) { near = dist; best = f; } }
        if (best) { free.delete(best); for (const k of ['x', 'y', 'w', 'h']) t[k] += (best[k] - t[k]) * .45; t.mass = best.mass; t.lost = 0; t.age++; } else t.lost++;
      }
      for (const f of free) tracks.push({ ...f, id: nextId++, lost: 0, age: 0 });
      tracks = tracks.filter(t => t.lost < 5).slice(-(o.max || 14) - 6);
      kept = { on, w, h };
      paint(ctx, W, H, tracks.slice(0, o.max || 14), on, w, h, o); frame++;
    }

    function paint(ctx, W, H, list, on, w, h, o) {
      const unit = Math.min(W, H) / 720, pad = o.pad == null ? 1 : o.pad;
      const boxes = list.map(t => { const bw = clamp(t.w * pad * W + 14 * unit, 26 * unit, W * .4), bh = clamp(t.h * pad * H + 14 * unit, 26 * unit, H * .4); return { t, x: Math.round(clamp(t.x * W - bw / 2, 0, W - bw)), y: Math.round(clamp(t.y * H - bh / 2, 0, H - bh)), w: Math.round(bw), h: Math.round(bh) }; });
      ctx.save();
      if (o.look === 'reveal') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
      else if (o.look === 'colour') { ctx.filter = 'grayscale(1) contrast(1.35) brightness(1.3)'; ctx.drawImage(base, 0, 0); ctx.filter = 'none'; }
      else ctx.drawImage(base, 0, 0);
      if (o.look === 'colour' || o.look === 'reveal') for (const b of boxes) ctx.drawImage(base, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h);
      if (o.look === 'zoom') boxes.slice(0, 6).forEach(b => { ctx.drawImage(base, b.x + b.w * .25, b.y + b.h * .25, b.w * .5, b.h * .5, b.x, b.y, b.w, b.h); });
      ctx.strokeStyle = ctx.fillStyle = o.ink; ctx.lineWidth = Math.max(1, 1.4 * unit);
      if (o.links) {                                     // join each box to its two nearest
        ctx.globalAlpha = .6; ctx.beginPath();
        boxes.forEach((b, i) => boxes.map((c, j) => ({ c, j, d: Math.hypot(b.t.x - c.t.x, b.t.y - c.t.y) })).filter(e => e.j > i).sort((p, q) => p.d - q.d).slice(0, 2).forEach(({ c }) => { ctx.moveTo(b.x + b.w / 2, b.y + b.h / 2); ctx.lineTo(c.x + c.w / 2, c.y + c.h / 2); }));
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.font = '500 ' + Math.max(8, Math.round(13 * unit)) + 'px "IBM Plex Mono",ui-monospace,monospace'; ctx.textBaseline = 'bottom';
      boxes.forEach((b, i) => {
        ctx.strokeRect(b.x + .5, b.y + .5, b.w, b.h);
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2, c = 5 * unit; ctx.beginPath(); ctx.moveTo(cx - c, cy); ctx.lineTo(cx + c, cy); ctx.moveTo(cx, cy - c); ctx.lineTo(cx, cy + c); ctx.stroke();
        const label = String(b.t.id % 1000).padStart(3, '0') + '  ' + b.t.mass.toFixed(2), ty = b.y > 20 * unit ? b.y - 2 * unit : b.y + 18 * unit;
        if (i % 3 === 0) { const tw = ctx.measureText(label).width + 8 * unit; ctx.fillRect(b.x, ty - 16 * unit, tw, 16 * unit); ctx.save(); ctx.fillStyle = o.ink === '#0a0a0a' ? '#fff' : '#000'; ctx.fillText(label, b.x + 4 * unit, ty - 1 * unit); ctx.restore(); }
        else ctx.fillText(label, b.x, ty);
      });
      // small flickering squares over the spots that triggered
      const cw = W / w, ch = H / h, tick = frame >> 1;
      for (let i = 0; i < on.length; i += 3) if (on[i] && rnd(i + tick * 97) > .965) { const q = (2 + rnd(i) * 5) * unit; if (rnd(i + tick) > .5) ctx.fillRect((i % w) * cw, (i / w | 0) * ch, q, q); else ctx.strokeRect((i % w) * cw, (i / w | 0) * ch, q * 2.4, q * 1.4); }
      ctx.restore();
    }
    return { draw, reset() { prev = heat = kept = null; tracks = []; nextId = 1; } };
  }
  window.Track = { create };
})();
