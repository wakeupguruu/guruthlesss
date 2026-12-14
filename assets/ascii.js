/* text art: a picture is read as a small grid of brightness, and each cell gets a character */
(() => {
  const SETS = {
    classic: { label: '@ # + .', ramp: ' .:-=+*#%@' },
    detail:  { label: 'detailed', ramp: ' .\'`^",:;Il!i><~+_-?][}{1)(|tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$' },
    blocks:  { label: '░▒▓█', ramp: ' ░▒▓█' },
    binary:  { label: '0 1', ramp: ' 01' },
    dots:    { label: '· • ●', ramp: ' ·∙•●' },
    symbols: { label: '+ × # §', ramp: ' ·-+×=≠#§&@' },
    stars:   { label: '✦ ★', ramp: ' .·+*✦✶★' },
    hearts:  { label: '♡ ♥', ramp: ' .·♡♥' },
    lines:   { label: '/ \\ |', ramp: ' -~/\\|X#' },
    mine:    { label: 'your symbols' },
    word:    { label: 'your word' }
  };
  const FONT = '"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace';
  const atlases = new Map(), pad = document.createElement('canvas');
  // each character is drawn once and kept as a list of its inked pixels, then written straight into the picture:
  // tens of thousands of characters a frame is far too many to stamp one drawImage at a time
  function glyph(ch, cw, chh, strong) {
    const key = ch + '|' + cw.toFixed(2) + '|' + chh.toFixed(2) + (strong ? '!' : '');
    let g = atlases.get(key);
    if (!g) {
      if (atlases.size > 900) atlases.clear();
      const w = pad.width = Math.ceil(cw) + 2, h = pad.height = Math.ceil(chh) + 2;
      const x = pad.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '500 ' + Math.min(chh * .92, cw * 1.65) + 'px ' + FONT; x.fillText(ch, w / 2, h / 2);
      const d = x.getImageData(0, 0, w, h).data, dots = [];
      for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
        let a = d[(v * w + u) * 4 + 3] / 255;
        if (a < .04) continue;
        if (strong) a = 1 - (1 - a) * (1 - a);                // thin coloured strokes need more body to hold their colour
        dots.push(u, v, a);
      }
      atlases.set(key, g = { w, h, dots });
    }
    return g;
  }
  const small = document.createElement('canvas'), layer = document.createElement('canvas');
  // dark footage is lifted by itself. it reads how dark this picture is and returns how to brighten one value (0..1).
  // remembered per source and eased, so a video does not flicker as the levels move
  const levels = new WeakMap();
  function tone(src, d, lift, exposure) {
    const hist = new Array(256).fill(0), n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) hist[Math.max(d[i], d[i + 1], d[i + 2])]++;
    const at = share => { let k = 0, c = 0; while (k < 255 && (c += hist[k]) < n * share) k++; return k / 255; };
    const low = Math.min(at(.03), .08), high = Math.max(at(.98), low + .2), mid = Math.min(.98, Math.max(.02, (at(.5) - low) / (high - low)));
    const now = { low, high, gamma: Math.min(1, Math.max(.4, Math.log(.42) / Math.log(mid))) }, was = levels.get(src);
    if (was) for (const k in now) now[k] = was[k] + (now[k] - was[k]) * .15;
    levels.set(src, now);
    const gain = Math.pow(2, exposure || 0);               // exposure is in stops: +1 doubles the light
    return v => Math.min(1, Math.max(0, gain * Math.pow(Math.min(1, Math.max(0, (v - now.low) / (now.high - now.low))), now.gamma) + (lift || 0)));
  }

  // a video bigger than 1080p is shrunk on the graphics card before its pixels are read: reading a whole 4K frame back costs ~45ms
  const shrunk = document.createElement('canvas');
  function fitted(src, sw, sh, W, H, zoom) {
    const k = Math.max(W / sw, H / sh) * (zoom || 1);
    if (!(src instanceof HTMLVideoElement) || sw * sh <= 2.5e6 || k >= .75) return [src, sw, sh];
    const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    if (shrunk.width !== w || shrunk.height !== h) { shrunk.width = w; shrunk.height = h; }
    shrunk.getContext('2d').drawImage(src, 0, 0, w, h);
    return [shrunk, w, h];
  }

  // src: image/video/canvas with sw×sh. o: {cols, set, text, fg ('#..' or 'photo'), bg, contrast, lift, exposure, pan:{x,y}, zoom}
  function draw(ctx, W, H, src, sw, sh, o) {
    const cols = Math.max(8, Math.round(o.cols)), cw = W / cols, rows = Math.max(4, Math.round(H / (cw * 1.6))), chh = H / rows;
    small.width = cols; small.height = rows;
    const sg = small.getContext('2d', { willReadFrequently: true });
    const [pic, pw, ph] = fitted(src, sw, sh, W, H, o.zoom);
    const s = Math.max(W / pw, H / ph) * (o.zoom || 1), vw = W / s, vh = H / s, pan = o.pan || { x: .5, y: .5 };
    sg.drawImage(pic, (pw - vw) * pan.x, (ph - vh) * pan.y, vw, vh, 0, 0, cols, rows);
    const img = sg.getImageData(0, 0, cols, rows), d = img.data, up = tone(src, d, o.lift, o.exposure);
    for (let i = 0; i < d.length; i += 4) {                   // brighten, keeping each colour's hue
      const top = Math.max(d[i], d[i + 1], d[i + 2]) / 255, k = top > 0 ? up(top) / top : 0;
      if (top > 0) { d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } else { d[i] = d[i + 1] = d[i + 2] = up(0) * 255; }
    }
    const lightBg = lum(o.bg) > .5, con = o.contrast || 1;
    let ramp = (SETS[o.set] || SETS.classic).ramp, word = null;
    if (o.set === 'mine') ramp = ' ' + ((o.text || '').replace(/\s/g, '') || '.:*#');
    if (o.set === 'word') word = [...((o.text || '').replace(/\s/g, '') || 'guruthlesss')];
    const chars = word || [...ramp];
    W = Math.round(W); H = Math.round(H);
    if (layer.width !== W || layer.height !== H || !page) { layer.width = W; layer.height = H; page = layer.getContext('2d').createImageData(W, H); }
    const px = page.data, bg = rgb(o.bg), match = o.fg === 'photo', fg = match ? null : rgb(o.fg);
    new Uint32Array(px.buffer).fill((255 << 24 | bg[2] << 16 | bg[1] << 8 | bg[0]) >>> 0);
    const cache = new Map();
    let n = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const p = (j * cols + i) * 4;
      // in matching colours, go by the strongest channel: a deep blue is a colour to draw, not a shadow to leave empty
      let v = (match ? Math.max(d[p], d[p + 1], d[p + 2]) : d[p] * .299 + d[p + 1] * .587 + d[p + 2] * .114) / 255;
      v = Math.min(1, Math.max(0, (v - .5) * con + .5));
      const ink = lightBg ? 1 - v : v;                        // how much character this cell wants
      let ch;
      if (word) { if (ink < .3) continue; ch = word[n++ % word.length]; }
      else { ch = chars[Math.min(chars.length - 1, Math.floor(ink * chars.length))]; if (ch === ' ') continue; }
      let g = cache.get(ch); if (!g) cache.set(ch, g = glyph(ch, cw, chh, match));
      const r = match ? d[p] : fg[0], gr = match ? d[p + 1] : fg[1], b = match ? d[p + 2] : fg[2];
      const x0 = Math.round((i + .5) * cw - g.w / 2), y0 = Math.round((j + .5) * chh - g.h / 2), dots = g.dots;
      for (let k = 0; k < dots.length; k += 3) {
        const x = x0 + dots[k], y = y0 + dots[k + 1];
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const q = (y * W + x) * 4, a = dots[k + 2];
        px[q] += (r - px[q]) * a; px[q + 1] += (gr - px[q + 1]) * a; px[q + 2] += (b - px[q + 2]) * a;
      }
    }
    layer.getContext('2d').putImageData(page, 0, 0);
    ctx.drawImage(layer, 0, 0);
  }
  let page = null;
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function lum(hex) { const n = parseInt(hex.slice(1), 16); return (((n >> 16) & 255) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) / 255; }
  window.Ascii = { SETS, FONT, draw, tone };
})();
