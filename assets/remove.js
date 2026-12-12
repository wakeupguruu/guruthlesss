/* everything about removing a photo or video, on every page that takes one:
   a remove button under the preview, the D shortcut with its "are you sure", a remembered switch for that question,
   and the hexagon keys used wherever a shortcut is named. it presses the page's own reset (#again, or #unput for the
   clip under an overlay), so there is one place that knows how to clear things. */
(() => {
  const view = document.getElementById('view'), stage = document.querySelector('.stage'), reset = document.getElementById('again') || document.getElementById('unput');

  const css = document.createElement('style');
  css.textContent = `
  /* keys: a long hexagon that sinks and fills when the real key is pressed */
  .hk{position:relative;isolation:isolate;display:inline-block;min-width:26px;padding:0 9px;font:inherit;font-size:11px;line-height:20px;text-align:center;text-transform:uppercase;color:var(--ink);transition:transform .12s,color .12s}
  .hk::before,.hk::after{content:'';position:absolute;z-index:-1;clip-path:polygon(7px 0,calc(100% - 7px) 0,100% 50%,calc(100% - 7px) 100%,7px 100%,0 50%)}
  .hk::before{inset:0;background:var(--ink)}
  .hk::after{inset:1.5px 1.5px 3.5px;background:var(--paper);transition:inset .12s,background .12s}
  .hk.down{transform:translateY(2px);color:var(--paper)}
  .hk.down::after{inset:1.5px;background:var(--ink)}
  .hk.big{min-width:40px;line-height:30px;font-size:13px}

  .rmbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px 22px;padding:12px;font-size:12px}
  .rmbar[hidden]{display:none}
  .stagecol>.rmbar{border-top:1px solid var(--ink)}
  .rm{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 14px;border:1px solid var(--ink);background:var(--paper);color:var(--ink);font:inherit;touch-action:manipulation;transition:background .3s,color .3s}
  .rm:hover{background:var(--ink);color:var(--paper)}

  /* the switch: a hexagon that rolls across its track */
  .sw{display:flex;align-items:center;gap:10px;min-height:44px;padding:0;border:0;background:none;color:var(--ink);font:inherit;font-size:12px}
  .sw i{position:relative;width:48px;height:22px;border:1px solid var(--ink);overflow:hidden}
  .sw i::before{content:'';position:absolute;inset:0;background:var(--ink);transform-origin:0 50%;transform:scaleX(0);transition:transform .5s cubic-bezier(.7,0,.2,1)}
  .sw i::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;background:var(--ink);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);transition:transform .5s cubic-bezier(.7,0,.2,1),background .5s}
  .sw[aria-checked=true] i::before{transform:scaleX(1)}
  .sw[aria-checked=true] i::after{background:var(--paper);transform:translateX(26px) rotate(360deg)}

  .rmask{position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:20px;background:color-mix(in srgb,var(--paper) 80%,transparent);backdrop-filter:blur(3px);animation:rmfade .25s both}
  .rmask[hidden]{display:none}
  .rmbox{position:relative;width:min(100%,360px);padding:30px 26px 18px;border:1px solid var(--ink);background:var(--paper);color:var(--ink);text-align:center;outline:none;animation:rmopen .45s cubic-bezier(.2,.8,.2,1) both}
  .rmbox h2{margin:0 0 8px;font-size:22px;font-weight:500}
  .rmbox p{margin:0 0 22px;font-size:12px;line-height:1.6}
  .rmbox .acts{display:flex;gap:10px;margin-bottom:12px}
  .rmbox .acts button{flex:1;justify-content:center}
  .rmx{position:absolute;top:4px;right:4px;width:40px;height:40px;border:0;background:none;color:var(--ink);font:inherit;font-size:22px;transition:transform .4s}
  .rmx:hover{transform:rotate(90deg)}
  .rmbox .sw{margin:0 auto}
  @keyframes rmfade{from{opacity:0}}
  @keyframes rmopen{from{opacity:0;clip-path:polygon(50% 40%,56% 45%,56% 55%,50% 60%,44% 55%,44% 45%)}to{clip-path:polygon(50% -90%,190% 0,190% 100%,50% 190%,-90% 100%,-90% 0)}}
  @media (hover:none){.rmbar .hk,.rmbar .sw{display:none}}
  @media (prefers-reduced-motion:reduce){.rmask,.rmbox{animation:none}.sw i::before,.sw i::after{transition:none}}`;
  document.head.append(css);

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (tag === 'button') { e.type = 'button'; e.dataset.cur = 'pick'; } return e; };
  const cap = (k, big) => '<kbd class="hk' + (big ? ' big' : '') + '" data-key="' + k + '">' + k + '</kbd>';

  // every shortcut already named on a page gets the same keys, with nothing to add per page
  document.querySelectorAll('small.d-only').forEach(s => { s.innerHTML = s.textContent.trim().split(/\s+/).map(cap).join(' '); });
  const press = (e, on) => { const k = e.code === 'Space' ? 'space' : e.key === 'Control' || e.key === 'Meta' ? 'ctrl' : String(e.key).toLowerCase(); document.querySelectorAll('.hk[data-key="' + CSS.escape(k) + '"]').forEach(x => x.classList.toggle('down', on)); };
  addEventListener('keydown', e => press(e, true), true); addEventListener('keyup', e => press(e, false), true);
  addEventListener('blur', () => document.querySelectorAll('.hk.down').forEach(x => x.classList.remove('down')));

  if (!view || !stage || !reset) return;

  // whether D asks first: kept on this device
  const KEY = 'guruthlesss-ask-remove'; let ask = true;
  try { ask = localStorage.getItem(KEY) !== '0'; } catch (_) {}
  const switches = [], paintSwitches = () => switches.forEach(s => s.setAttribute('aria-checked', ask));
  const makeSwitch = () => {
    const s = el('button', 'sw', '<i aria-hidden="true"></i><span>ask before removing</span>'); s.setAttribute('role', 'switch');
    s.onclick = () => { ask = !ask; try { localStorage.setItem(KEY, ask ? '1' : '0'); } catch (_) {} paintSwitches(); };
    switches.push(s); return s;
  };
  addEventListener('storage', e => { if (e.key === KEY) { ask = e.newValue !== '0'; paintSwitches(); } });

  const bar = el('div', 'rmbar'), btn = el('button', 'rm', '<span>remove</span>' + cap('d'));
  btn.setAttribute('aria-label', 'remove this photo or video (shortcut D)');
  bar.hidden = true; bar.append(btn, makeSwitch());
  if (stage.parentElement.classList.contains('stagecol')) stage.after(bar); else stage.append(bar);

  const mask = el('div', 'rmask'), box = el('div', 'rmbox', '<h2 id="rmT">remove this?</h2><p>it leaves this page only.<br>the file on your device stays.</p>');
  const x = el('button', 'rmx', '×'), acts = el('div', 'acts'), yes = el('button', 'rm', cap('d', true) + '<span>remove</span>'), no = el('button', 'rm', cap('z', true) + '<span>go back</span>');
  x.setAttribute('aria-label', 'go back'); box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'rmT'); box.tabIndex = -1;
  acts.append(yes, no); box.append(x, acts, makeSwitch()); mask.append(box); mask.hidden = true; document.body.append(mask);
  paintSwitches();

  const can = () => !(reset.disabled || reset.hidden);
  let before = null;
  const close = () => { mask.hidden = true; if (before && before.focus) before.focus(); };
  const remove = () => { if (!mask.hidden) close(); if (can()) reset.click(); update(); };
  const open = () => { before = document.activeElement; mask.hidden = false; box.focus(); };
  btn.onclick = yes.onclick = remove; x.onclick = no.onclick = close;
  mask.addEventListener('click', e => { if (e.target === mask) close(); });
  mask.addEventListener('wheel', e => e.preventDefault(), { passive: false });

  const typing = t => t.isContentEditable || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(t.type));
  addEventListener('keydown', e => {
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (mask.hidden) {
      if (e.code !== 'KeyD' || !plain || e.repeat || typing(e.target) || !can()) return;
      e.preventDefault(); e.stopPropagation(); ask ? open() : remove(); return;
    }
    e.stopPropagation();                                       // the page's own shortcuts wait while the question is up
    if (plain && !e.repeat && e.code === 'KeyD') { e.preventDefault(); remove(); }
    else if (e.code === 'Escape' || (plain && e.code === 'KeyZ')) { e.preventDefault(); close(); }
    else if (e.code === 'Tab') { const f = [...box.querySelectorAll('button')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
  }, true);

  const update = () => { bar.hidden = !can(); if (bar.hidden && !mask.hidden) close(); };
  setInterval(update, 150); update();
})();
