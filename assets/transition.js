/* page changes: a wave of hexagon tiles sweeps out from where you clicked and covers the screen,
   the next page loads underneath, and the tiles drop away (no fading) to show it.
   loaded in <head> and blocking, so on arrival the cover is already up before the page paints. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const S3 = Math.sqrt(3), WAVE = 520, POP = 240, KEY = 'hxwave';
  const ease = t => 1 - Math.pow(1 - t, 3);
  let cv = null, g = null, busy = false;

  function build(ox, oy) {
    const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    const size = W < 700 ? 24 : 34;
    cv = document.createElement('canvas'); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;height:100dvh;z-index:2147483000;pointer-events:none;display:block';
    document.documentElement.appendChild(cv); g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tiles = [], dx = size * S3, dy = size * 1.5; let maxD = 1;
    for (let r = -1, y = -dy; y < H + dy * 2; r++, y += dy) for (let x = (r & 1 ? dx / 2 : 0) - dx; x < W + dx * 2; x += dx) {
      const d = Math.hypot(x - ox, y - oy); if (d > maxD) maxD = d; tiles.push({ x, y, d, j: Math.random() * 90 });
    }
    tiles.forEach(t => t.at = t.d / maxD * WAVE + t.j);
    return { W, H, size, tiles };
  }
  function hex(x, y, s) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g[i ? 'lineTo' : 'moveTo'](x + s * Math.cos(a), y + s * Math.sin(a)); } g.closePath(); g.fill(); }
  function paint(m, t, mode) {                                 // mode 'in': tiles grow in. 'out': tiles shrink to nothing
    g.clearRect(0, 0, m.W, m.H); g.fillStyle = '#0a0a0a';
    for (const k of m.tiles) {
      const p = Math.min(1, Math.max(0, (t - k.at) / POP)), s = mode === 'in' ? ease(p) : 1 - ease(p);
      if (s > .01) hex(k.x, k.y, m.size * 1.04 * s);
    }
  }
  function run(m, mode, done) {
    const total = WAVE + 90 + POP + 20, t0 = performance.now();
    const f = now => { const t = now - t0; paint(m, t, mode); if (t < total) requestAnimationFrame(f); else done(); };
    requestAnimationFrame(f);
  }

  // arriving: the screen is already covered; hold a beat for the page to be ready, then let the tiles go.
  // the same happens when you come by the browser's back/forward buttons (those cannot be intercepted on the way out)
  const ptr = () => { try { const p = JSON.parse(sessionStorage.getItem('hxptr') || 'null'); if (p) return { x: p.x / innerWidth, y: p.y / innerHeight }; } catch (_) {} return { x: .5, y: .5 }; };
  function arrival(o, waitLoad) {
    const m = build(o.x * innerWidth, o.y * innerHeight); paint(m, 1e6, 'in'); let started = false;
    const go = () => { if (started) return; started = true; run(m, 'out', () => { cv.remove(); cv = null; }); };
    if (waitLoad && document.readyState !== 'complete') { addEventListener('load', () => setTimeout(go, 60)); setTimeout(go, 2500); } else setTimeout(go, 30);
  }
  let arrive = null; try { arrive = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); } catch (_) {}
  const nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
  if (arrive && Date.now() - arrive.t < 8000) arrival(arrive, true);
  else if (nav.type === 'back_forward') arrival(ptr(), true);

  // leaving: cover, then follow the link
  document.addEventListener('click', e => {
    if (e.defaultPrevented || busy || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
    if (a.target && a.target !== '_self' || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !/^https?:$/.test(u.protocol)) return;
    if (u.pathname === location.pathname && u.search === location.search) return;   // same page or just a #hash
    e.preventDefault(); busy = true;
    const x = e.clientX || innerWidth / 2, y = e.clientY || innerHeight / 2;
    try { sessionStorage.setItem(KEY, JSON.stringify({ x: x / innerWidth, y: y / innerHeight, t: Date.now() })); } catch (_) {}
    const m = build(x, y); run(m, 'in', () => { location.href = u.href; });
  }, true);

  // coming back with the back button: never leave a cover on screen
  addEventListener('pageshow', e => { if (e.persisted) { busy = false; if (cv) { cv.remove(); cv = null; } arrival(ptr(), false); } });
})();
