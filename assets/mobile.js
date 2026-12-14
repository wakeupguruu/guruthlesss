/* the phone editor, shared by every tool. on a narrow screen it takes the whole screen from the start:
   picture (or the place to choose one) on top and never scrolled away, one group of controls below it. it has no settings of its own: it borrows
   the page's own chips, drives its own sliders, and presses its own buttons, so a new control shows up by itself. */
(() => {
  const view = document.getElementById('view'), side = document.querySelector('.side'), studio = document.querySelector('.studio'), stage = document.querySelector('.stage');
  if (!view || !side || !studio || !stage) return;
  const narrow = matchMedia('(max-width:860px)'), name = document.querySelector('h1').getAttribute('aria-label');

  const css = document.createElement('style');
  css.textContent = `
  .me-top,.me-dock,.me-sheet{display:none}
  body.me>.about{display:none}
  body.me .me-sheet.open{display:block;position:fixed;inset:0;z-index:60;overflow-y:auto;background:var(--paper)}
  .me-close{position:sticky;top:0;display:block;width:100%;height:48px;padding:0 16px;text-align:right;border:0;border-bottom:1px solid var(--ink);background:var(--paper);color:var(--ink);font:inherit}
  .me-sheet .about{border-top:0}
  .me-top .me-how{text-decoration:underline;text-underline-offset:4px}
  body.me{overflow:hidden;--top:48px;--dock:150px;padding:0!important}
  body.me.tuning{--top:0px}
  body.me .studio{position:fixed;top:var(--top);bottom:var(--dock);left:0;right:0;z-index:40;display:flex;flex-direction:column;min-height:0;margin:0;border:0;background:var(--paper);animation:none;opacity:1;transition:top .45s cubic-bezier(.2,.8,.2,1)}
  body.me .side,body.me .hist,body.me .origbtn,body.me .hint,body.me .rmbar{display:none!important}
  body.me:not(.me-empty) .empty,body.me:not(.me-empty) .drop,body.me:not(.me-empty) #starts{display:none!important}
  body.me.me-empty .stage{justify-content:safe center;overflow-y:auto}
  body.me.me-empty .empty{margin:auto;width:100%;height:auto;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:10px}
  body.me.me-empty .drop{flex:none;width:100%;height:auto;min-height:0;display:flex;flex-direction:column;align-items:center;gap:10px;padding:44px 16px;border:1px dashed var(--ink);text-align:center}
  body.me .stagecol{flex:1;min-height:0;display:flex;flex-direction:column}
  body.me .stage{order:0;flex:1;min-height:0;padding:10px;gap:8px;border:0;overflow:hidden;justify-content:center}
  body.me .player{margin:0 auto}
  body.me .stage>.vbar{position:static;width:100%;flex:none}
  body.me .stage:has(>.vbar:not([hidden])){flex-direction:column}
  body.me .msg{position:absolute;left:50%;top:10px;right:auto;bottom:auto;transform:translateX(-50%);z-index:4;min-height:0;white-space:nowrap}
  body.me .msg:not(:empty){background:var(--paper);padding:4px 8px}
  body.me .job{bottom:calc(var(--dock) + 8px)}
  body.me .me-top{position:fixed;left:0;right:0;top:0;height:48px;z-index:41;display:flex;justify-content:space-between;align-items:center;background:var(--paper);border-bottom:1px solid var(--ink);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
  .me-top>*{height:100%;display:flex;align-items:center;padding:0 16px;border:0;background:none;color:var(--ink);font:inherit}
  .me-top .me-save{background:var(--ink);color:var(--paper)}
  body.tuning .me-top{transform:translateY(-101%)}
  body.me .me-dock{position:fixed;left:0;right:0;bottom:0;padding-bottom:env(safe-area-inset-bottom);z-index:41;display:block;background:var(--paper);border-top:1px solid var(--ink)}
  .me-control{min-height:92px;max-height:44svh;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;justify-content:safe center;gap:8px;padding:12px 0;min-width:0}
  .me-cap{color:var(--mute);font-size:11px;padding:0 16px;flex:none}
  .me-row{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px;align-items:stretch;flex:none}
  .me-row>*{flex:1 0 auto}
  .me-row .chips{display:flex;flex-wrap:wrap;gap:6px;width:100%;margin:0}
  .me-row .chips button{flex:1 0 auto}
  .me-row button,.me-row label.btn{width:auto;min-height:44px;margin:0;padding:0 12px;display:flex;align-items:center;justify-content:center;gap:8px;border:1px solid var(--ink);white-space:nowrap;font:inherit;font-size:13px}
  .me-row button[hidden]{display:none}
  .me-row button[aria-pressed=true],.me-row .seg button.on,.me-row .ratios button[aria-pressed=true]{background:var(--ink);color:var(--paper)}
  .me-row button:disabled{opacity:.35}
  .me-row .seg{width:100%;margin:0;border:0;gap:6px}
  .me-row .vbar{display:flex;width:100%;gap:6px}
  .me-row .vbar button{flex:1}
  .me-row .vbar button[hidden]{display:none}
  .me-row .ratios:not([hidden]){display:flex;width:100%;margin:0;gap:6px}
  .me-row .ratios canvas{display:block;border:1px solid var(--line,#bbb);padding:2px}
  .me-row .ratios button[aria-pressed=true] canvas{border-color:var(--paper)}
  .me-row .ratios button{flex:1;flex-direction:column;justify-content:flex-end;gap:4px;padding:6px 4px}
  .me-names button{min-height:36px}
  .me-row .txt{width:100%;margin:0;min-height:44px}
  .me-row a{color:var(--mute);text-align:center;font-size:12px}
  .me-val{display:flex;justify-content:space-between;padding:0 16px;font-size:12px}
  .me-val button{border:0;background:none;color:inherit;font:inherit;text-decoration:underline;text-underline-offset:3px}
  /* the ruler: the scale slides under a fixed hexagon needle, so the thumb never has to find a small knob */
  .me-ruler{flex:none;position:relative;height:62px;overflow:hidden;touch-action:none}
  .me-ruler .t{position:absolute;top:24px;left:50%;height:30px}
  .me-ruler .t b{position:absolute;bottom:0;width:1px;height:12px;background:var(--ink);opacity:.35}
  .me-ruler .t b.m{height:24px;opacity:1}
  .me-ruler::after{content:'';position:absolute;left:50%;top:20px;bottom:6px;width:2px;margin-left:-1px;background:var(--ink)}
  .me-ruler::before{content:'';position:absolute;left:50%;top:2px;width:14px;height:16px;margin-left:-7px;background:var(--ink);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
  .me-ruler i{position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,var(--paper),transparent 28%,transparent 72%,var(--paper))}
  .me-nav{display:flex;border-top:1px solid var(--ink)}
  .me-nav button{position:relative;flex:1;height:54px;padding:0;border:0;background:none;color:var(--ink);font:inherit;white-space:nowrap}
  .me-nav button::after{content:'';position:absolute;left:50%;bottom:5px;width:8px;height:9px;margin-left:-4px;background:var(--ink);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);transform:scale(0);transition:transform .35s}
  .me-nav button[aria-selected=true]::after{transform:scale(1)}
  .me-read{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:45;padding:6px 14px;background:var(--paper);border:1px solid var(--ink);white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .25s}
  body.tuning .me-read{opacity:1}
  .me-tip{position:fixed;left:50%;bottom:calc(var(--dock,0px) + 6px);transform:translateX(-50%);z-index:42;white-space:nowrap;font-size:11px;color:var(--mute);background:var(--paper);padding:2px 8px;pointer-events:none;opacity:0;transition:opacity .6s}
  body.me .me-tip.show{opacity:1}
  body.tuning .me-nav{opacity:.15}
  @media (prefers-reduced-motion:reduce){body.me .studio,body.me .me-top{transition:none}}`;
  document.head.append(css);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
  const top = el('div', 'me-top'), back = el('button', '', '← ' + name), mid = el('button', 'me-how', 'how it works'), saveBtn = el('button', 'me-save', 'save'); top.append(back, mid, saveBtn);
  const dock = el('div', 'me-dock'), control = el('div', 'me-control'), nav = el('div', 'me-nav'); nav.setAttribute('role', 'tablist'); dock.append(control, nav);
  const read = el('div', 'me-read'), tip = el('div', 'me-tip', 'drag to move · pinch to zoom'); document.body.append(top, dock, read, tip);
  let tipTimer = 0;
  const sayTip = () => { tip.classList.add('show'); clearTimeout(tipTimer); tipTimer = setTimeout(() => tip.classList.remove('show'), 4000); };
  if (!document.getElementById('zoom')) tip.textContent = '';

  // two fingers on the picture zoom it, by moving the page's own zoom slider. mosaic already pinches by itself
  const zoom = document.getElementById('zoom'), pts = new Map(); let pinch = null;
  if (zoom && !document.getElementById('shuffle')) {
    const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
    stage.addEventListener('pointerdown', e => {
      if (!document.body.classList.contains('me') || !view.contains(e.target)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { pinch = { d: gap(), z: +zoom.value }; e.stopPropagation(); }
    }, true);
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) { e.stopPropagation(); zoom.value = pinch.z * gap() / pinch.d; zoom.dispatchEvent(new Event('input', { bubbles: true })); }
    }, true);
    const lift = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    addEventListener('pointerup', lift, true); addEventListener('pointercancel', lift, true);
  }

  // the written guide lives under the tool on a wide screen; here it opens as a sheet over the editor
  const guide = document.querySelector('.about'), sheet = el('div', 'me-sheet'), close = el('button', 'me-close', 'close ×'); sheet.append(close); document.body.append(sheet);
  let home = null;
  const shut = () => { if (!home) return; home.replaceWith(guide); home = null; sheet.classList.remove('open'); };
  close.onclick = shut;
  if (guide) mid.onclick = () => { home = document.createComment(''); guide.before(home); sheet.append(guide); sheet.scrollTop = 0; sheet.classList.add('open'); };
  else mid.hidden = true;

  // ---------- borrowing the page's controls ----------
  // every tool has the same places in the same order: look, colour, frame, adjust, save. a tool only lacks what it has no use for
  let lent = [], tabs = [], current = '', picked = '', tick = null;
  const lend = (node, to) => { const mark = document.createComment(''); node.before(mark); lent.push([node, mark]); to.append(node); };
  const giveBack = () => { lent.forEach(([n, m]) => m.replaceWith(n)); lent = []; };
  const byId = id => document.getElementById(id);
  const usable = b => b && !b.hidden && !b.disabled;
  const label = b => (b.querySelector('span') || b).textContent.trim();
  const row = () => { const r = el('div', 'me-row'); control.append(r); return r; };
  const cap = text => control.append(el('div', 'me-cap', text));
  function press(ids) {                                        // our own copy of the page's buttons
    const list = ids.map(byId).filter(Boolean); if (!list.length) return [];
    const to = row();
    return list.map(b => {
      const p = el('button'); p.onclick = () => b.click(); to.append(p);
      return () => { const t = label(b); if (p.textContent !== t) p.textContent = t; p.disabled = b.disabled; p.hidden = b.hidden; p.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true'); };
    });
  }

  function findTabs() {
    const blocks = [...side.querySelectorAll('.blk')].map(blk => ({ blk, title: (blk.querySelector(':scope > .cap') || { textContent: '' }).textContent.trim(), chips: blk.querySelector('.chips') }));
    const choices = names => blocks.filter(b => b.chips && names.includes(b.title));
    const borrow = list => list.forEach(b => { cap(b.title); const r = row(); lend(b.chips, r); const t = b.blk.querySelector('.txt'); if (t) lend(t, r); });
    const look = choices(['characters', 'look', 'follow', 'creature', 'drag', 'motion']), colour = choices(['colour', 'line colour', 'joining lines', 'paper']), frame = choices(['frame']);
    const actions = ['shuffle', 'undo', 'origBtn', 'power', 'origBtn2'].filter(byId), ratios = byId('ratios');
    const sliders = [...side.querySelectorAll('input[type=range]')].map(input => ({ input, name: (side.querySelector('label[for="' + input.id + '"]') || { textContent: input.id }).textContent.trim() }));
    const list = [];
    if (look.length || actions.length) list.push({ name: 'look', build: () => {
      const refresh = press(actions);
      borrow(look);
      const under = byId('underL');
      if (under) { cap('try it on your own clip'); const r = row(); lend(under.closest('label'), r); lend(byId('unput'), r); }
      return refresh;
    } });
    if (colour.length) list.push({ name: 'colour', build: () => borrow(colour) });
    if (frame.length) list.push({ name: 'frame', build: () => borrow(frame) });
    else if (ratios) list.push({ name: 'frame', build: () => { const r = row(); lend(ratios.parentNode.querySelector('.vbar'), r); lend(ratios, r); } });
    if (sliders.length) list.push({ name: 'adjust', sliders });
    list.push({ name: 'save', build: () => {
      const sizes = byId('sizes'); if (sizes) { cap(sizes.parentNode.querySelector('.cap').textContent); lend(sizes, row()); }
      const refresh = press(['save', 'vid', 'share', 'copy', 'link', 'again']);
      const credit = side.querySelector('a[href*="instagram"]'); if (credit) lend(credit, row());
      return refresh;
    } });
    return list;
  }

  // ---------- one place at a time ----------
  function show(tabName) {
    giveBack(); control.innerHTML = ''; control.scrollTop = 0; tick = null;
    const t = tabs.find(x => x.name === tabName) || tabs[0]; current = t.name;
    [...nav.children].forEach(b => b.setAttribute('aria-selected', b.textContent === current));
    if (t.sliders) return adjust(t.sliders);
    const refresh = t.build() || [];
    tick = () => refresh.forEach(f => f()); tick(); size();
  }
  function adjust(sliders) {
    const s = sliders.find(x => x.name === picked) || sliders[0]; picked = s.name;
    control.innerHTML = '';
    const names = row(); names.classList.add('me-names');
    sliders.forEach(x => { const b = el('button', '', x.name); b.setAttribute('aria-pressed', x === s); b.onclick = () => { picked = x.name; adjust(sliders); }; names.append(b); });
    ruler(s); size();
  }
  function ruler(t) {
    const input = t.input, min = +input.min, max = +input.max, step = +input.step || 1, start = +input.defaultValue;
    const count = Math.min(60, Math.round((max - min) / step)), per = (max - min) / count, GAP = 9;
    const val = el('div', 'me-val'), text = el('span'), reset = el('button', '', 'reset'); val.append(text, reset);
    const box = el('div', 'me-ruler'), ticks = el('div', 't'); box.append(ticks, el('i'));
    for (let i = 0; i <= count; i++) { const m = el('b', i % 5 ? '' : 'm'); m.style.left = i * GAP + 'px'; ticks.append(m); }
    control.append(val, box);
    const out = document.getElementById(input.id + 'O') || input.closest('.blk').querySelector('output');
    const paint = () => {
      const s = t.name + '  ' + (out ? out.textContent : input.value); if (text.textContent !== s) text.textContent = read.textContent = s;
      ticks.style.transform = 'translateX(' + -(input.value - min) / per * GAP + 'px)';
    };
    const set = v => {
      const n = +(Math.round((Math.min(max, Math.max(min, v)) - min) / step) * step + min).toFixed(4);
      if (n === +input.value) return;
      input.value = n; input.dispatchEvent(new Event('input', { bubbles: true })); paint();
      if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(3);
    };
    let from = null;
    const done = () => { if (!from) return; from = null; document.body.classList.remove('tuning'); input.dispatchEvent(new Event('change', { bubbles: true })); };
    box.onpointerdown = e => { from = { x: e.clientX, v: +input.value }; try { box.setPointerCapture(e.pointerId); } catch (_) {} document.body.classList.add('tuning'); read.textContent = text.textContent; };
    box.onpointermove = e => { if (from) set(from.v - (e.clientX - from.x) / GAP * per); };
    box.onpointerup = box.onpointercancel = box.onlostpointercapture = done;
    box.onwheel = e => { e.preventDefault(); set(+input.value + Math.sign(e.deltaY) * step); };
    reset.onclick = () => { set(start); input.dispatchEvent(new Event('change', { bubbles: true })); };
    tick = paint; paint();
  }

  // ---------- in and out ----------
  let docked = 0;
  const size = () => { const h = dock.offsetHeight; if (h && h !== docked) { docked = h; document.body.style.setProperty('--dock', h + 'px'); } };
  const fit = () => {                                          // the picture gets whatever the player and bars leave
    const others = [...stage.children].filter(c => c !== view && !c.contains(view) && c.offsetParent && getComputedStyle(c).position === 'static');
    const room = stage.clientHeight - 20 - others.reduce((n, c) => n + c.offsetHeight + 8, 0);
    [view, document.getElementById('pair')].forEach(n => n && n.style.setProperty('--maxh', Math.max(120, room) + 'px'));
  };
  let loaded = false;
  const hasPicture = () => !view.hidden && view.getClientRects().length > 0;
  function enter() {
    document.body.classList.add('me'); scrollTo(0, 0); tabs = findTabs(); nav.innerHTML = '';
    tabs.forEach(t => { const b = el('button', '', t.name); b.setAttribute('role', 'tab'); b.onclick = () => show(t.name); nav.append(b); });
    loaded = false; docked = 0; show(current || tabs[0].name);
  }
  function leave() {
    shut();
    giveBack(); tick = null; document.body.classList.remove('me', 'me-empty', 'tuning'); document.body.style.removeProperty('--dock');
    [view, document.getElementById('pair')].forEach(n => n && n.style.removeProperty('--maxh'));
  }
  // ← goes back to choosing a picture where there is one to choose, and home from there
  back.onclick = () => { const again = document.getElementById('again'); if (hasPicture() && usable(again)) again.click(); else location.href = '../'; };
  saveBtn.onclick = () => show('save');
  const watch = () => {
    const on = narrow.matches, is = document.body.classList.contains('me');
    if (on && !is) enter(); else if (!on && is) leave();
    if (!on) return;
    const has = hasPicture();
    document.body.classList.toggle('me-empty', !has);
    if (has && !loaded) sayTip();
    loaded = has;
    if (tick) tick(); size(); if (has) fit();
  };
  watch(); setInterval(watch, 150);
})();
