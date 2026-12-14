/* our own play / pause, timeline and mute, for every moving preview.
   Player(afterElement, { get, play, pause, seek, video })  video() returns the element whose sound can be muted, or null.  get() returns { playing, t, d } or null when there is nothing to play.
   t and d are seconds; d = 0 (a camera) shows the button without a timeline. */
// icons made of small hexagons that slide from one shape to another, one after the next
(() => {
  const hex = '0,-3.9 3.4,-1.95 3.4,1.95 0,3.9 -3.4,1.95 -3.4,-1.95';
  // play (a triangle) and pause (two bars); a speaker with a wave or a cross
  const SHAPES = {
    play: [[7, 5], [7, 12], [7, 19], [13.2, 8.5], [13.2, 15.5], [19.4, 12]], pause: [[7, 5], [7, 12], [7, 19], [17, 5], [17, 12], [17, 19]],
    // the speaker is full-size hexagons; its wave is small ones, which cross over into an x when muted. [x, y, size]
    on: [[4, 8.5], [4, 15.5], [10.4, 5], [10.4, 12], [10.4, 19], [17, 6.2, .55], [19.4, 8.8, .55], [20.4, 12, .55], [19.4, 15.2, .55], [17, 17.8, .55]],
    off: [[4, 8.5], [4, 15.5], [10.4, 5], [10.4, 12], [10.4, 19], [16.4, 8.8, .55], [19.4, 12, .55], [22.4, 15.2, .55], [22.4, 8.8, .55], [16.4, 15.2, .55]]
  };
  // fills a button with the icon and returns set(name)
  window.HexIcon = (button, first) => {
    button.innerHTML = '<svg class="hexi" viewBox="0 0 24 24" aria-hidden="true">' + SHAPES[first].map(() => '<polygon points="' + hex + '"/>').join('') + '</svg>';
    const dots = [...button.querySelectorAll('polygon')];
    let shown = null;
    const set = name => {
      if (name === shown) return; shown = name;
      dots.forEach((p, i) => { const [x, y, k = 1] = SHAPES[name][i]; p.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')'; p.style.transitionDelay = i * 22 + 'ms'; });
    };
    set(first);
    return set;
  };
})();
window.Player = (after, api) => {
  const el = document.createElement('div'); el.className = 'player'; el.hidden = true;
  el.innerHTML = '<button type="button" class="pp" data-cur="go"></button>' +
    '<div class="tl" data-cur="drag" role="slider" tabindex="0" aria-label="position"><i class="rail"></i><i class="done"></i><i class="knob"></i></div><span class="tm"></span><button type="button" class="snd" data-cur="go" title="mute (m)" hidden></button>';
  after.after(el);
  const btn = el.querySelector('.pp'), tl = el.querySelector('.tl'), tm = el.querySelector('.tm');
  const snd = el.querySelector('.snd'), playIcon = HexIcon(btn, 'play'), soundIcon = HexIcon(snd, 'on');
  let shown = null, dragging = false, resume = false, text = '';
  const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const icon = playing => {
    if (playing === shown) return; shown = playing;
    playIcon(playing ? 'pause' : 'play');
    btn.setAttribute('aria-label', playing ? 'pause' : 'play');
  };
  function update() {
    const s = api.get(); el.hidden = !s; if (!s) return;
    icon(dragging ? resume : s.playing);
    const v = api.video && api.video(); snd.hidden = !v;
    if (v && snd.getAttribute('aria-pressed') !== String(!v.muted)) { soundIcon(v.muted ? 'off' : 'on'); snd.setAttribute('aria-pressed', !v.muted); snd.setAttribute('aria-label', v.muted ? 'unmute' : 'mute'); }
    const long = s.d > 0 && isFinite(s.d); tl.style.visibility = long ? '' : 'hidden';
    const p = long ? Math.min(1, s.t / s.d) : 0; el.style.setProperty('--p', p);
    const now = long ? clock(s.t) + ' / ' + clock(s.d) : s.playing ? 'live' : 'held';
    if (now !== text) { tm.textContent = text = now; tl.setAttribute('aria-valuetext', now); }
  }
  const toggle = () => { const s = api.get(); if (!s) return; s.playing ? api.pause() : api.play(); update(); };
  const seekTo = e => { const s = api.get(), r = tl.getBoundingClientRect(); if (s && s.d) { api.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * s.d * .999); update(); } };
  btn.onclick = toggle;
  snd.onclick = () => { const v = api.video(); if (v) { v.muted = !v.muted; update(); } };
  tl.addEventListener('pointerdown', e => { const s = api.get(); if (!s) return; dragging = true; resume = s.playing; api.pause(); tl.setPointerCapture(e.pointerId); el.classList.add('drag'); seekTo(e); });
  tl.addEventListener('pointermove', e => { if (dragging) seekTo(e); });
  const drop = () => { if (!dragging) return; dragging = false; el.classList.remove('drag'); if (resume) api.play(); };
  tl.addEventListener('pointerup', drop); tl.addEventListener('pointercancel', drop);
  tl.addEventListener('keydown', e => { const s = api.get(); if (s && s.d && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); api.seek((s.t + (e.key === 'ArrowLeft' ? -1 : 1) + s.d) % s.d); update(); } });
  setInterval(update, 80); update();
};

/* m mutes and unmutes, on any page with a sound button */
addEventListener('keydown', e => {
  const t = e.target;
  if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(t.type))) return;
  const b = [...document.querySelectorAll('.player .snd, #vsound')].find(x => x.offsetParent);
  if (b) { e.preventDefault(); b.click(); }
});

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
