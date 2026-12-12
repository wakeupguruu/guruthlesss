/* shared helpers: frame sizes, saving, recording */
(() => {
  const FRAMES = { '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9, '1:1': 1 };
  // pixel size of an export: the short side is `short`, both sides even (video encoders need that)
  const size = (ar, short = 1080) => { const w = ar >= 1 ? short * ar : short, h = ar >= 1 ? short : short / ar; return [Math.round(w / 2) * 2, Math.round(h / 2) * 2]; };
  const hit = n => { try { window.goatcounter && goatcounter.count && goatcounter.count({ path: n, title: n, event: true }); } catch (_) {} };
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); }
  const png = c => new Promise(r => c.toBlob(r, 'image/png'));
  const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  // records canvas c in real time. paint(seconds) draws each frame. returns { done: Promise<{blob, ext}|null>, stop(), cancel() }
  function record(c, paint, seconds, audio) {
    const mime = window.MediaRecorder && MIMES.find(m => MediaRecorder.isTypeSupported(m));
    if (!mime || !c.captureStream) return null;
    paint(0);
    const stream = c.captureStream(30); if (audio) audio.getAudioTracks().forEach(t => stream.addTrack(t.clone()));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10e6 }), chunks = [];
    let cancelled = false, raf = 0, t0 = 0;
    const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec.onstop = () => { cancelAnimationFrame(raf); stream.getTracks().forEach(t => t.stop()); res(cancelled ? null : { blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' }); }; });
    const loop = now => { t0 = t0 || now; const t = (now - t0) / 1000; if (seconds && t >= seconds) return stop(); paint(t); raf = requestAnimationFrame(loop); };
    rec.start(250); raf = requestAnimationFrame(loop);
    return { done, stop, cancel: () => { cancelled = true; stop(); } };
  }
  // a row of choice buttons: chips(container, [[value,label]], current, onPick)
  function chips(box, list, cur, on) {
    list.forEach(([v, l]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.dataset.v = v; b.setAttribute('aria-pressed', v === cur);
      b.onclick = () => { box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); on(v); }; box.append(b); });
  }
  window.Tool = { FRAMES, size, hit, download, png, record, chips };
})();
