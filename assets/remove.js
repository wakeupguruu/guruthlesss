/* "remove" on the preview itself, on every page that takes a photo or video. it presses the page's own reset
   (#again, or #unput for the clip under an overlay), so there is one place that knows how to clear things. */
(() => {
  const view = document.getElementById('view'), reset = document.getElementById('again') || document.getElementById('unput');
  if (!view || !reset) return;
  const css = document.createElement('style');
  css.textContent = '.rm{position:absolute;top:8px;right:8px;z-index:6;display:flex;align-items:center;gap:8px;min-height:36px;padding:0 12px;border:1px solid var(--ink);background:var(--paper);color:var(--ink);font:inherit;font-size:12px;line-height:1;touch-action:manipulation;transition:background .3s,color .3s}.rm:hover{background:var(--ink);color:var(--paper)}.rm[hidden]{display:none}.rm b{font-size:17px;font-weight:400}';
  document.head.append(css);
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'rm'; btn.dataset.cur = 'pick'; btn.hidden = true;
  btn.setAttribute('aria-label', 'remove this photo or video'); btn.innerHTML = 'remove<b aria-hidden="true">×</b>';
  if (getComputedStyle(view).position === 'static') view.style.position = 'relative';
  view.append(btn);
  // the preview underneath drags and zooms; presses on this button are not for it
  ['pointerdown', 'pointerup', 'wheel'].forEach(n => btn.addEventListener(n, e => e.stopPropagation()));
  btn.onclick = e => { e.stopPropagation(); reset.click(); update(); };
  const update = () => { btn.hidden = reset.disabled || reset.hidden; };
  setInterval(update, 150); update();
})();
