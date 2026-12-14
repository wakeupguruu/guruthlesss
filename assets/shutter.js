/* slow shutter: keep the last moments of a clip and lay them over each other, the way an open shutter would.
   a photo has no moments, so it can be dragged instead: pan, zoom or spin while the shutter is open. */
(() => {
  const make = () => document.createElement('canvas');
  const fit = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext('2d').clearRect(0, 0, w, h); return c.getContext('2d'); };

  function create(cap = 960, max = 30) {
    const ring = [], a = make(), b = make(), e = make(), f = make();
    return {
      get size() { return ring.length; },
      reset() { ring.length = 0; },
      // remember one moment of a moving source
      push(src, sw, sh) {
        const k = Math.min(1, cap / Math.max(sw, sh)), c = ring.length >= max ? ring.shift() : make();
        fit(c, Math.round(sw * k), Math.round(sh * k)).drawImage(src, 0, 0, c.width, c.height);
        ring.push(c);
      },
      // o: { look: 'light'|'smear'|'dark'|'echo', drag: 'none'|'pan'|'zoom'|'spin', len (moments), amount 0..1, tone: 'colour'|'mono', exposure -1..1, zoom, pan }
      draw(ctx, W, H, src, sw, sh, o) {
        const place = (x, img, iw, ih) => {                      // cover-crop with the page's zoom and pan
          const ar = W / H, s = Math.max(ar / iw, 1 / ih) * (o.zoom || 1), vw = ar / s, vh = 1 / s, p = o.pan || { x: .5, y: .5 };
          x.drawImage(img, (iw - vw) * p.x, (ih - vh) * p.y, vw, vh, 0, 0, W, H);
        };
        const x = fit(a, W, H);
        let list = ring.slice(-Math.max(1, o.len));
        if (!list.length) list = null;
        if (list && o.sharp) list[list.length - 1] = src;         // saving at full size: the present moment stays crisp
        if (!list) place(x, src, sw, sh);
        else if (o.look === 'echo') {                             // a few separate ghosts, the older the fainter
          const n = Math.min(5, list.length), picks = Array.from({ length: n }, (_, i) => list[list.length - 1 - Math.round(i * (list.length - 1) / Math.max(1, n - 1))]);
          picks.forEach((m, i) => { x.globalCompositeOperation = i ? 'lighten' : 'source-over'; x.globalAlpha = i ? 1 - i / n : 1; place(x, m, m.width, m.height); });
        } else list.forEach((m, i) => {
          x.globalCompositeOperation = o.look === 'light' && i ? 'lighten' : o.look === 'dark' && i ? 'darken' : 'source-over';
          x.globalAlpha = o.look === 'smear' ? 1 / (i + 1) : 1;
          place(x, m, m.width, m.height);
        });
        x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';

        let done = a;
        if (o.drag !== 'none' && o.amount > 0) {                  // move the frame while the shutter is open
          // each pass lays the picture over a moved copy of itself, doubling the move: 5 passes make 32 positions
          const m = o.amount, S = 1 + m * (o.drag === 'pan' ? .22 : o.drag === 'spin' ? .25 : 0);
          for (let i = 0, k = 1; i < 5; i++, k *= 2) {
            const to = done === b ? e : b, y = fit(to, W, H);
            y.drawImage(done, 0, 0);
            y.save(); y.translate(W / 2, H / 2);
            if (o.drag === 'pan') y.translate(k * m * .22 * W / S / 31, 0);
            else if (o.drag === 'zoom') { const z = Math.pow(1 + m * .4, k / 31); y.scale(z, z); }
            else y.rotate(k * m * .4 / 31);
            y.globalAlpha = .5; y.drawImage(done, -W / 2, -H / 2); y.restore(); done = to;
          }
          if (o.drag !== 'zoom') {                                // centre the sweep and grow it enough to hide the edges
            const to = done === b ? e : b, y = fit(to, W, H);
            y.save(); y.translate(W / 2, H / 2);
            if (o.drag === 'pan') y.translate(-m * .11 * W, 0); else y.rotate(-m * .2);
            y.scale(S, S); y.drawImage(done, -W / 2, -H / 2); y.restore(); done = to;
          }
        }
        const d = done.getContext('2d');
        if (o.exposure > 0) { fit(f, W, H).drawImage(done, 0, 0); d.globalCompositeOperation = 'lighter'; d.globalAlpha = o.exposure; d.drawImage(f, 0, 0); }
        else if (o.exposure < 0) { d.fillStyle = '#000'; d.globalAlpha = -o.exposure * .85; d.fillRect(0, 0, W, H); }
        if (o.tone === 'mono') { d.globalAlpha = 1; d.globalCompositeOperation = 'saturation'; d.fillStyle = '#808080'; d.fillRect(0, 0, W, H); }
        d.globalAlpha = 1; d.globalCompositeOperation = 'source-over';
        ctx.drawImage(done, 0, 0, W, H);
      }
    };
  }
  window.Shutter = { create };
})();
