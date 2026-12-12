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
  const atlases = new Map();
  function glyph(ch, cw, chh) {                               // each character is drawn once in white, then stamped
    const key = ch + '|' + cw.toFixed(2);
    let g = atlases.get(key);
    if (!g) {
      if (atlases.size > 600) atlases.clear();
      g = document.createElement('canvas'); g.width = Math.ceil(cw) + 2; g.height = Math.ceil(chh) + 2;
      const x = g.getContext('2d'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '500 ' + Math.min(chh * .92, cw * 1.65) + 'px ' + FONT; x.fillText(ch, g.width / 2, g.height / 2);
      atlases.set(key, g);
    }
    return g;
  }
  const small = document.createElement('canvas'), layer = document.createElement('canvas');
  // src: image/video/canvas with sw×sh. o: {cols, set, text, fg ('#..' or 'photo'), bg, contrast, pan:{x,y}, zoom, poke:{x,y,k}}
  function draw(ctx, W, H, src, sw, sh, o) {
    const cols = Math.max(8, Math.round(o.cols)), cw = W / cols, rows = Math.max(4, Math.round(H / (cw * 1.6))), chh = H / rows;
    small.width = cols; small.height = rows;
    const sg = small.getContext('2d', { willReadFrequently: true });
    const s = Math.max(W / sw, H / sh) * (o.zoom || 1), vw = W / s, vh = H / s, pan = o.pan || { x: .5, y: .5 };
    sg.drawImage(src, (sw - vw) * pan.x, (sh - vh) * pan.y, vw, vh, 0, 0, cols, rows);
    const d = sg.getImageData(0, 0, cols, rows).data;
    const lightBg = lum(o.bg) > .5, con = o.contrast || 1;
    let ramp = (SETS[o.set] || SETS.classic).ramp, word = null;
    if (o.set === 'mine') ramp = ' ' + ((o.text || '').replace(/\s/g, '') || '.:*#');
    if (o.set === 'word') word = [...((o.text || '').replace(/\s/g, '') || 'guruthlesss')];
    const chars = word || [...ramp];
    layer.width = W; layer.height = H; const lx = layer.getContext('2d');
    let n = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const p = (j * cols + i) * 4;
      // in matching colours, go by the strongest channel: a deep blue is a colour to draw, not a shadow to leave empty
      let v = (o.fg === 'photo' ? Math.max(d[p], d[p + 1], d[p + 2]) : d[p] * .299 + d[p + 1] * .587 + d[p + 2] * .114) / 255;
      v = Math.min(1, Math.max(0, (v - .5) * con + .5));
      const ink = lightBg ? 1 - v : v;                        // how much character this cell wants
      let ch;
      if (word) { if (ink < .3) continue; ch = word[n++ % word.length]; }
      else { ch = chars[Math.min(chars.length - 1, Math.floor(ink * chars.length))]; if (ch === ' ') continue; }
      let x = (i + .5) * cw, y = (j + .5) * chh;
      if (o.poke && o.poke.k > .01) {                         // characters step away from the pointer
        const dx = x - o.poke.x * W, dy = y - o.poke.y * H, r = Math.hypot(dx, dy), R = W * .16;
        if (r < R) { const f = Math.pow(1 - r / R, 2) * o.poke.k * R * .7 / (r || 1); x += dx * f; y += dy * f; }
      }
      const g = glyph(ch, cw, chh); lx.drawImage(g, x - g.width / 2, y - g.height / 2);
    }
    lx.globalCompositeOperation = 'source-in';
    if (o.fg === 'photo') { lx.imageSmoothingEnabled = false; lx.drawImage(small, 0, 0, W, H); lx.imageSmoothingEnabled = true; }
    else { lx.fillStyle = o.fg; lx.fillRect(0, 0, W, H); }
    lx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = o.bg; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(layer, 0, 0);
    if (o.fg === 'photo') ctx.drawImage(layer, 0, 0);       // twice, so thin coloured strokes hold their colour
  }
  function lum(hex) { const n = parseInt(hex.slice(1), 16); return (((n >> 16) & 255) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) / 255; }
  window.Ascii = { SETS, FONT, draw };
})();
