/* shared helpers: frame sizes, saving, recording */
(() => {
  const FRAMES = { '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9, '1:1': 1 };
  // pixel size of an export: the short side is `short`, both sides even (video encoders need that)
  const size = (ar, short = 1080) => { const w = ar >= 1 ? short * ar : short, h = ar >= 1 ? short : short / ar; return [Math.round(w / 2) * 2, Math.round(h / 2) * 2]; };
  const hit = n => { try { window.goatcounter && goatcounter.count && goatcounter.count({ path: n, title: n, event: true }); } catch (_) {} };
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); }
  const png = c => new Promise(r => c.toBlob(r, 'image/png'));
  const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  // ---- one progress strip for every long job, with a cancel button ----
  let strip = null;
  function progress(label, part, onCancel) {
    if (label == null) { if (strip) strip.hidden = true; api.busy = false; return; }
    if (!strip) {
      strip = document.createElement('div'); strip.className = 'job'; strip.setAttribute('role', 'status');
      strip.innerHTML = '<i></i><span></span><button type="button" data-cur="pick">cancel</button>'; document.body.append(strip);
    }
    strip.hidden = false; api.busy = true;                        // pages draw their preview less often while this is true
    strip.querySelector('span').textContent = label; strip.style.setProperty('--p', part == null ? 0 : Math.min(1, part));
    if (onCancel) strip.querySelector('button').onclick = onCancel;
  }
  const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  // a second copy of a playing video for exporting, so the one on screen stays yours to pause, scrub and restyle
  async function clone(v) {
    const c = document.createElement('video'); c.playsInline = true; c.preload = 'auto';
    if (v.srcObject) { c.srcObject = v.srcObject; c.muted = true; await c.play(); return { video: c, audio: null, stop: () => { c.pause(); c.srcObject = null; } }; }
    let ac = null, audio = null;
    try { ac = new AudioContext(); ac.resume(); } catch (_) {}
    await new Promise((res, rej) => { c.onloadeddata = res; c.onerror = rej; c.src = v.currentSrc || v.src; });
    try { const out = ac.createMediaStreamDestination(); ac.createMediaElementSource(c).connect(out); audio = out.stream; } catch (_) { c.muted = true; }   // sound goes to the file, not the speakers
    return { video: c, audio, stop: () => { c.pause(); c.removeAttribute('src'); c.load(); if (ac) ac.close(); } };
  }

  // records canvas c in real time. paint(seconds) draws each frame. returns { done: Promise<{blob, ext}|null>, stop(), cancel() }
  // total (seconds) is only for the progress strip when the length is not fixed
  function record(c, paint, seconds, audio, total = seconds) {
    const mime = window.MediaRecorder && MIMES.find(m => MediaRecorder.isTypeSupported(m));
    if (!mime || !c.captureStream) return null;
    paint(0);
    const stream = c.captureStream(30); if (audio) audio.getAudioTracks().forEach(t => stream.addTrack(t.clone()));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10e6 }), chunks = [];
    let cancelled = false, raf = 0, t0 = 0;
    const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec.onstop = () => { progress(null); cancelAnimationFrame(raf); stream.getTracks().forEach(t => t.stop()); res(cancelled ? null : { blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' }); }; });
    const cancel = () => { cancelled = true; stop(); };
    const note = t => progress('saving ' + clock(t) + (total ? ' / ' + clock(total) : ''), total ? t / total : null, cancel);
    const loop = now => { t0 = t0 || now; const t = (now - t0) / 1000; if (seconds && t >= seconds) return stop(); paint(t); note(t); raf = requestAnimationFrame(loop); };
    note(0);
    rec.start(250); raf = requestAnimationFrame(loop);
    return { done, stop, cancel };
  }
  // a row of choice buttons: chips(container, [[value,label]], current, onPick)
  function chips(box, list, cur, on) {
    list.forEach(([v, l]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.dataset.v = v; b.setAttribute('aria-pressed', v === cur);
      b.onclick = () => { box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); on(v); }; box.append(b); });
  }
  // ---- every slider on the page: scroll over it (or its name) to change it. nothing to add per page ----
  let carry = 0, over = null;
  addEventListener('wheel', e => {
    if (e.defaultPrevented || e.ctrlKey) return;                  // a page that already handles this one wins
    const t = e.target, row = t.closest && t.closest('.row');
    const r = t.matches && t.matches('input[type=range]') ? t : row && row.nextElementSibling && row.nextElementSibling.matches('input[type=range]') ? row.nextElementSibling : null;
    if (!r || r.disabled) return;
    e.preventDefault();
    if (r !== over) { over = r; carry = 0; }
    carry += (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    const notches = Math.trunc(carry / 40); if (!notches) return; carry -= notches * 40;
    const min = +r.min || 0, max = r.max === '' ? 100 : +r.max, step = +r.step || 1, inc = Math.max(step, Math.round((max - min) / 60 / step) * step), before = r.value;
    r.value = Math.max(min, Math.min(max, +r.value + notches * inc));
    if (r.value !== before) r.dispatchEvent(new Event('input', { bubbles: true }));
  }, { passive: false });
  const api = window.Tool = { FRAMES, size, hit, download, png, record, chips, progress, clone, busy: false };
})();
