/* our own play / pause and timeline, for every moving preview.
   Player(afterElement, { get, play, pause, seek })  get() returns { playing, t, d } or null when there is nothing to play.
   t and d are seconds; d = 0 (a camera) shows the button without a timeline. */
window.Player = (after, api) => {
  const el = document.createElement('div'); el.className = 'player'; el.hidden = true;
  // six small hexagons: a triangle when paused, two bars when playing. they slide from one shape to the other
  const PLAY = [[7, 5], [7, 12], [7, 19], [13.2, 8.5], [13.2, 15.5], [19.4, 12]], PAUSE = [[7, 5], [7, 12], [7, 19], [17, 5], [17, 12], [17, 19]];
  const hex = '0,-3.9 3.4,-1.95 3.4,1.95 0,3.9 -3.4,1.95 -3.4,-1.95';
  el.innerHTML = '<button type="button" class="pp" data-cur="go"><svg viewBox="0 0 24 24" aria-hidden="true">' + PLAY.map(() => '<polygon points="' + hex + '"/>').join('') + '</svg></button>' +
    '<div class="tl" data-cur="drag" role="slider" tabindex="0" aria-label="position"><i class="rail"></i><i class="done"></i><i class="knob"></i></div><span class="tm"></span>';
  after.after(el);
  const btn = el.querySelector('.pp'), dots = [...el.querySelectorAll('polygon')], tl = el.querySelector('.tl'), tm = el.querySelector('.tm');
  let shown = null, dragging = false, resume = false, text = '';
  const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const icon = playing => {
    if (playing === shown) return; shown = playing;
    dots.forEach((p, i) => { const [x, y] = (playing ? PAUSE : PLAY)[i]; p.style.transform = 'translate(' + x + 'px,' + y + 'px)'; p.style.transitionDelay = i * 22 + 'ms'; });
    btn.setAttribute('aria-label', playing ? 'pause' : 'play');
  };
  function update() {
    const s = api.get(); el.hidden = !s; if (!s) return;
    icon(dragging ? resume : s.playing);
    const long = s.d > 0 && isFinite(s.d); tl.style.visibility = long ? '' : 'hidden';
    const p = long ? Math.min(1, s.t / s.d) : 0; el.style.setProperty('--p', p);
    const now = long ? clock(s.t) + ' / ' + clock(s.d) : s.playing ? 'live' : 'held';
    if (now !== text) { tm.textContent = text = now; tl.setAttribute('aria-valuetext', now); }
  }
  const toggle = () => { const s = api.get(); if (!s) return; s.playing ? api.pause() : api.play(); update(); };
  const seekTo = e => { const s = api.get(), r = tl.getBoundingClientRect(); if (s && s.d) { api.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * s.d * .999); update(); } };
  btn.onclick = toggle;
  tl.addEventListener('pointerdown', e => { const s = api.get(); if (!s) return; dragging = true; resume = s.playing; api.pause(); tl.setPointerCapture(e.pointerId); el.classList.add('drag'); seekTo(e); });
  tl.addEventListener('pointermove', e => { if (dragging) seekTo(e); });
  const drop = () => { if (!dragging) return; dragging = false; el.classList.remove('drag'); if (resume) api.play(); };
  tl.addEventListener('pointerup', drop); tl.addEventListener('pointercancel', drop);
  tl.addEventListener('keydown', e => { const s = api.get(); if (s && s.d && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); api.seek((s.t + (e.key === 'ArrowLeft' ? -1 : 1) + s.d) % s.d); update(); } });
  setInterval(update, 80); update();
};

/* space pauses and plays, whatever was clicked last. only typing in a text box keeps its space.
   works for our player and for the dvd page's own video bar: nothing to add per page */
(() => {
  const typing = t => t.isContentEditable || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(t.type));
  const handle = e => {
    if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('.rmask:not([hidden])')) return;
    const b = [...document.querySelectorAll('.player .pp, #vplay')].find(x => x.offsetParent);
    if (!b) return;                                          // nothing to play: space scrolls the page as usual
    e.preventDefault(); e.stopPropagation();                 // so it does not also press the focused button, or a page's own space shortcut
    if (e.type === 'keydown' && !e.repeat) b.click();
  };
  addEventListener('keydown', handle, true); addEventListener('keyup', handle, true);
})();
