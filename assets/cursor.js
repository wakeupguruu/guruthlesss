/* cursor: a solid hexagon, a different shape for each kind of thing under it, and a trail of inverted hexagons that fades fast.
   only on devices with a real mouse. what to show is set per element with data-cur="open|soon|go|drop|drag|press|pick". */
(() => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const root = document.documentElement;
  root.classList.add('cur');

  const hex = (r, a0) => Array.from({ length: 6 }, (_, k) => { const a = a0 + k * Math.PI / 3; return (r * Math.cos(a)).toFixed(2) + ',' + (r * Math.sin(a)).toFixed(2); }).join(' ');
  const spokes = Array.from({ length: 6 }, (_, k) => { const a = k * Math.PI / 3; return '<line x1="' + (21 * Math.cos(a)).toFixed(1) + '" y1="' + (21 * Math.sin(a)).toFixed(1) + '" x2="' + (27 * Math.cos(a)).toFixed(1) + '" y2="' + (27 * Math.sin(a)).toFixed(1) + '"/>'; }).join('');

  const core = document.createElement('div'); core.className = 'cur-core';
  core.innerHTML = '<svg viewBox="-10 -10 20 20" aria-hidden="true"><polygon points="' + hex(9, Math.PI / 6) + '"/></svg>';
  const ring = document.createElement('div'); ring.className = 'cur-ring';
  ring.innerHTML = '<svg viewBox="-20 -20 40 40" aria-hidden="true"><polygon points="' + hex(18, Math.PI / 6) + '"/><g>' + spokes + '</g></svg><span></span>';
  const label = ring.querySelector('span');
  const trail = document.createElement('canvas'); trail.className = 'cur-trail';
  trail.style.display = 'none';                 // a full-screen blended layer is costly, so it is only there while tiles are
  document.body.append(trail, ring, core);
  const tg = trail.getContext('2d');

  const LABELS = { open: 'open', soon: 'soon', go: '↗', drop: 'drop', drag: '↔', press: 'click', pick: '', pic: '' };
  let x = -100, y = -100, rx = -100, ry = -100, state = '', seen = false, lx = -1e4, ly = -1e4, dpr = 1, running = false;
  
  function fit() { dpr = 1; trail.width = innerWidth * dpr; trail.height = innerHeight * dpr; }
  fit(); addEventListener('resize', fit);

  function stateOf(t) {
    const el = t.closest && t.closest('[data-cur]');
    if (el) return el.dataset.cur;
    if (t.closest && t.closest('input[type=range]')) return 'drag';
    if (t.closest && t.closest('button')) return 'pick';
    if (t.closest && t.closest('a, label, summary')) return 'go';
    return '';
  }
  function set(s) {
    if (s === state) return;
    state = s;
    root.dataset.cs = s;
    label.textContent = LABELS[s] || '';
  }

  addEventListener('pointermove', e => {
    x = e.clientX; y = e.clientY;
    if (!seen) { seen = true; rx = x; ry = y; lx = x; ly = y; root.classList.add('cur-on'); }
    set(stateOf(e.target));
    // lay hex tiles along the path (not over text-bearing cursors)
    if (state === '' && document.body.dataset.trail === 'all') {
      const dist = Math.hypot(x - lx, y - ly), steps = Math.max(1, Math.ceil(dist / (R * .6)));
      for (let i = 1; i <= steps; i++) mark(lx + (x - lx) * i / steps, ly + (y - ly) * i / steps);
    }
    lx = x; ly = y;
  }, { passive: true });
  // the browser sends no pointer event after a page change until the mouse moves, so the last position is carried between pages
  let saveQ = 0;
  const save = () => { saveQ = 0; try { sessionStorage.setItem('hxptr', JSON.stringify({ x, y })); } catch (_) {} };
  addEventListener('pointermove', () => { if (!saveQ) saveQ = requestAnimationFrame(save); }, { passive: true });
  function restore() {                                        // snap to where the mouse was last seen, with no trail streak
    let p = null; try { p = JSON.parse(sessionStorage.getItem('hxptr') || 'null'); } catch (_) {}
    if (!p) return;
    x = rx = lx = p.x; y = ry = ly = p.y; seen = true; root.classList.add('cur-on');
    const el = document.elementFromPoint(x, y); if (el) set(stateOf(el));
  }
  restore(); addEventListener('pageshow', e => { if (e.persisted) restore(); });
  addEventListener('pointerdown', () => root.classList.add('cur-down'));
  addEventListener('pointerup', () => root.classList.remove('cur-down'));
  document.addEventListener('mouseleave', () => { root.classList.remove('cur-on'); try { sessionStorage.removeItem('hxptr'); } catch (_) {} });
  document.addEventListener('mouseenter', () => seen && root.classList.add('cur-on'));

  // trail: tiles on a hexagon grid. a tile appears when the pointer enters its cell and vanishes (no fade) after LIFE.
  const R = 17, LIFE = 520, MAXT = 14, SQ3 = Math.sqrt(3), tiles = new Map();
  function cellAt(px, py) {
    const q = (SQ3 / 3 * px - py / 3) / R, r = (2 / 3 * py) / R, s3 = -q - r;
    let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s3);
    const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s3);
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    return [rq, rr];
  }
  function mark(px, py) {
    const [q, r] = cellAt(px, py), k = q + ',' + r;
    tiles.delete(k); tiles.set(k, { q, r, t: performance.now() });   // re-entering a cell restarts its clock and makes it the newest
    while (tiles.size > MAXT) tiles.delete(tiles.keys().next().value);  // a long trail loses its oldest tiles at once; a short one just waits out LIFE
    if (!running) { running = true; trail.style.display = ''; requestAnimationFrame(draw); }
  }
  function draw(now) {
    tg.setTransform(dpr, 0, 0, dpr, 0, 0); tg.clearRect(0, 0, innerWidth, innerHeight);
    tg.fillStyle = '#fff';
    const rad = R - .8;
    for (const [k, b] of tiles) {
      if (now - b.t > LIFE) { tiles.delete(k); continue; }
      const cx = SQ3 * R * (b.q + b.r / 2), cy = 1.5 * R * b.r;
      tg.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3, px = cx + rad * Math.cos(a), py = cy + rad * Math.sin(a); i ? tg.lineTo(px, py) : tg.moveTo(px, py); }
      tg.closePath(); tg.fill();
    }
    if (tiles.size) requestAnimationFrame(draw); else { running = false; tg.clearRect(0, 0, innerWidth, innerHeight); trail.style.display = 'none'; }
  }

  let n = 0, drawn = '', then = 0;
  (function tick(now = 0) {
    const k = 1 - Math.pow(.78, then ? Math.min(100, now - then) / 16.7 : 1); then = now;
    rx += (x - rx) * k; ry += (y - ry) * k;
    // cards slide under a still pointer, so keep re-reading what is under it
    if (seen && ++n % 5 === 0) { const el = document.elementFromPoint(x, y); if (el) set(stateOf(el)); }
    const at = x + ',' + y + ',' + rx.toFixed(1) + ',' + ry.toFixed(1);
    if (at !== drawn) {                                        // nothing to move, nothing to repaint
      drawn = at;
      core.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
      ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px) translate(-50%,-50%)';
    }
    requestAnimationFrame(tick);
  })();
})();
