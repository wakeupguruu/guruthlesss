/* Fish.frame({t, W, H, mode, bg, size, blob}) resolves to a picture of that moment (or a jpeg). needs betta.js loaded first. */
(() => {
  const url = new URL('fish-worker.js', document.currentScript.src);
  function direct(j) {                                         // older browsers: draw on the page itself
    const c = document.createElement('canvas'); c.width = j.W; c.height = j.H; Betta.draw(c.getContext('2d'), j.W, j.H, j.t, j.mode, j.bg, j.size, j.what);
    return j.blob ? new Promise(r => c.toBlob(r, 'image/jpeg', .92)) : Promise.resolve(c);
  }
  // one drawing line = one background worker. Fish.own() gives a second one, so a download never holds up the preview
  function line() {
    let worker = null, n = 0; const waiting = new Map();
    if (window.Worker && window.OffscreenCanvas) {
      worker = new Worker(url);
      worker.onmessage = e => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (w) w.ok(e.data.out); };
      worker.onerror = () => { worker = null; waiting.forEach(w => direct(w.job).then(w.ok)); waiting.clear(); };
    }
    return {
      frame(job) {
        job = { size: 1, ...job };
        if (!worker) return direct(job);
        return new Promise(ok => { const id = ++n; waiting.set(id, { ok, job }); worker.postMessage({ id, ...job }); });
      },
      close() { if (worker) worker.terminate(); worker = null; waiting.clear(); }
    };
  }
  const main = line(), frame = job => main.frame(job);
  // keeps canvas c showing the fish while visible() says so; opts() gives the look for each frame
  function live(c, opts, visible, after) {
    const g = c.getContext('2d'); let busy = false, last = 0;
    const loop = now => {
      requestAnimationFrame(loop);
      if (busy || document.hidden || now - last < 31 || !visible()) return;
      busy = true; last = now;
      frame({ ...opts(now / 1000), W: c.width, H: c.height }).then(b => { g.drawImage(b, 0, 0, c.width, c.height); if (b.close) b.close(); if (after) after(g); busy = false; });
    };
    requestAnimationFrame(loop);
  }
  window.Fish = { frame, live, own: line };
})();
