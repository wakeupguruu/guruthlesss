/* saving a video one frame at a time, at any size: nothing is skipped however long a frame takes to draw.
   reads the frames out of the mp4/mov itself, draws each one, encodes it, and writes a new mp4. the sound is copied across untouched. */
(() => {
  // ---------- reading ----------
  const u32 = (d, o) => d.getUint32(o), tag = (d, o) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
  function boxes(d, from, to) {
    const list = [];
    while (from + 8 <= to) {
      let size = u32(d, from), head = 8;
      if (size === 1) { size = Number(d.getBigUint64(from + 8)); head = 16; } else if (!size) size = to - from;
      if (size < head) break;
      list.push({ type: tag(d, from + 4), at: from, body: from + head, end: Math.min(to, from + size) }); from += size;
    }
    return list;
  }
  const kid = (d, b, path) => path.split('/').reduce((n, t) => n && boxes(d, n.body, n.end).find(x => x.type === t), b);
  const hex = v => v.toString(16).padStart(2, '0');
  function codecName(d, entry) {
    const inner = boxes(d, entry.body + 78, entry.end);            // 78 bytes of fixed fields come before a picture entry's boxes
    const avc = inner.find(b => b.type === 'avcC'), hvc = inner.find(b => b.type === 'hvcC');
    if (avc) { const p = avc.body; return { codec: 'avc1.' + hex(d.getUint8(p + 1)) + hex(d.getUint8(p + 2)) + hex(d.getUint8(p + 3)), box: avc }; }
    if (hvc) {
      const p = hvc.body, b = d.getUint8(p + 1); let flags = u32(d, p + 2), rev = 0;
      for (let i = 0; i < 32; i++) { rev = (rev << 1 | (flags & 1)) >>> 0; flags >>>= 1; }
      const cons = []; for (let i = 0; i < 6; i++) cons.push(d.getUint8(p + 6 + i)); while (cons.length && !cons[cons.length - 1]) cons.pop();
      return { codec: ['hvc1', ['', 'A', 'B', 'C'][b >> 6] + (b & 31), rev.toString(16), (b & 32 ? 'H' : 'L') + d.getUint8(p + 12), ...cons.map(c => c.toString(16))].join('.'), box: hvc };
    }
    return null;
  }
  function track(d, trak) {
    const mdia = kid(d, trak, 'mdia'), stbl = kid(d, mdia, 'minf/stbl'); if (!stbl) return null;
    const get = t => kid(d, stbl, t), mdhd = kid(d, mdia, 'mdhd'), v1 = d.getUint8(mdhd.body) === 1;
    const t = { kind: tag(d, kid(d, mdia, 'hdlr').body + 8), scale: u32(d, mdhd.body + (v1 ? 20 : 12)), skip: 0 };
    const elst = kid(d, trak, 'edts/elst');
    if (elst) { const long = d.getUint8(elst.body) === 1; for (let i = 0, o = elst.body + 8; i < u32(d, elst.body + 4); i++, o += long ? 20 : 12) { const at = long ? Number(d.getBigInt64(o + 8)) : d.getInt32(o + 4); if (at >= 0) { t.skip = at; break; } } }
    const stsz = get('stsz'), stco = get('stco') || get('co64'), stsc = get('stsc'), stts = get('stts'), ctts = get('ctts'), stss = get('stss'), stsd = get('stsd');
    if (!stsz || !stco || !stsc || !stts) return null;
    const n = u32(d, stsz.body + 8), fixed = u32(d, stsz.body + 4), wide = stco.type === 'co64';
    const sizes = Array.from({ length: n }, (_, i) => fixed || u32(d, stsz.body + 12 + i * 4));
    const chunks = Array.from({ length: u32(d, stco.body + 4) }, (_, i) => wide ? Number(d.getBigUint64(stco.body + 8 + i * 8)) : u32(d, stco.body + 8 + i * 4));
    const runs = Array.from({ length: u32(d, stsc.body + 4) }, (_, i) => ({ first: u32(d, stsc.body + 8 + i * 12) - 1, per: u32(d, stsc.body + 12 + i * 12) }));
    const offsets = [];
    for (let c = 0, r = 0, s = 0; c < chunks.length && s < n; c++) { if (r + 1 < runs.length && c >= runs[r + 1].first) r++; let at = chunks[c]; for (let k = 0; k < runs[r].per && s < n; k++, s++) { offsets.push(at); at += sizes[s]; } }
    const spread = (box, read) => { const out = []; if (box) for (let i = 0; i < u32(d, box.body + 4); i++) { const count = u32(d, box.body + 8 + i * 8), v = read(box.body + 12 + i * 8); for (let k = 0; k < count; k++) out.push(v); } return out; };
    const durs = spread(stts, o => u32(d, o)), shifts = spread(ctts, o => d.getInt32(o));
    const keys = stss && new Set(Array.from({ length: u32(d, stss.body + 4) }, (_, i) => u32(d, stss.body + 8 + i * 4) - 1));
    let dts = 0;
    t.samples = offsets.map((offset, i) => { const s = { offset, size: sizes[i], dur: durs[i] || 0, cts: shifts[i] || 0, dts, key: !keys || keys.has(i) }; dts += s.dur; return s; });
    t.entry = boxes(d, stsd.body + 8, stsd.end)[0];
    const tk = kid(d, trak, 'tkhd'); t.id = u32(d, tk.body + (d.getUint8(tk.body) === 1 ? 20 : 12));
    return t;
  }
  // many files (stock footage, screen recordings) list their frames in pieces through the file instead of once at the front
  function fragment(d, at, tracks, defaults) {
    let end = at;
    for (const traf of boxes(d, 8, d.byteLength).filter(b => b.type === 'traf')) {
      const tfhd = kid(d, traf, 'tfhd'), flags = u32(d, tfhd.body) & 0xffffff, id = u32(d, tfhd.body + 4), t = tracks.find(x => x.id === id);
      let o = tfhd.body + 8, base = flags & 0x20000 ? at : end; const def = { ...(defaults[id] || { dur: 0, size: 0, flags: 0 }) };
      if (flags & 1) { base = Number(d.getBigUint64(o)); o += 8; } if (flags & 2) o += 4;
      if (flags & 8) { def.dur = u32(d, o); o += 4; } if (flags & 16) { def.size = u32(d, o); o += 4; } if (flags & 32) def.flags = u32(d, o);
      const tfdt = kid(d, traf, 'tfdt'), last = t && t.samples[t.samples.length - 1];
      let dts = tfdt ? (d.getUint8(tfdt.body) === 1 ? Number(d.getBigUint64(tfdt.body + 4)) : u32(d, tfdt.body + 4)) : last ? last.dts + last.dur : 0;
      let data = base;
      for (const trun of boxes(d, traf.body, traf.end).filter(b => b.type === 'trun')) {
        const f = u32(d, trun.body) & 0xffffff, n = u32(d, trun.body + 4); let p = trun.body + 8, first = null;
        if (f & 1) { data = base + d.getInt32(p); p += 4; } if (f & 4) { first = u32(d, p); p += 4; }
        const next = () => { const v = u32(d, p); p += 4; return v; };
        for (let i = 0; i < n; i++) {
          const dur = f & 0x100 ? next() : def.dur, size = f & 0x200 ? next() : def.size, own = f & 0x400 ? next() : i === 0 && first !== null ? first : def.flags, cts = f & 0x800 ? next() | 0 : 0;
          if (t) t.samples.push({ offset: data, size, dur, cts, dts, key: !(own & 0x10000) });
          data += size; dts += dur;
        }
      }
      end = data;
    }
  }
  // returns { video, audio } or null when this is not an mp4/mov we can take apart
  async function read(blob) {
    try {
      let at = 0, moov = null; const moofs = [];
      while (at + 8 <= blob.size) {                        // walk the top boxes without loading the film itself
        const h = new DataView(await blob.slice(at, at + 16).arrayBuffer()); let size = u32(h, 0);
        if (size === 1) size = Number(h.getBigUint64(8)); else if (!size) size = blob.size - at;
        if (size < 8) return null;
        const type = tag(h, 4);
        if (type === 'moov') moov = new DataView(await blob.slice(at, at + size).arrayBuffer());
        else if (type === 'moof') moofs.push({ at, d: new DataView(await blob.slice(at, at + size).arrayBuffer()) });
        at += size;
      }
      if (!moov) return null;
      let video = null, audio = null;
      const top = boxes(moov, 8, moov.byteLength), mvex = top.find(b => b.type === 'mvex');
      const all = top.filter(b => b.type === 'trak').map(trak => ({ trak, t: track(moov, trak) })).filter(x => x.t);
      const defaults = {};
      if (mvex) for (const x of boxes(moov, mvex.body, mvex.end).filter(b => b.type === 'trex')) defaults[u32(moov, x.body + 4)] = { dur: u32(moov, x.body + 12), size: u32(moov, x.body + 16), flags: u32(moov, x.body + 20) };
      for (const m of moofs) fragment(m.d, m.at, all.map(x => x.t), defaults);
      for (const { trak, t } of all) {
        if (!t.samples.length) continue;
        if (t.kind === 'vide' && !video) {
          const c = codecName(moov, t.entry); if (!c) return null;
          t.codec = c.codec; t.description = new Uint8Array(moov.buffer.slice(c.box.body, c.box.end));
          t.width = moov.getUint16(t.entry.body + 24); t.height = moov.getUint16(t.entry.body + 26);
          const tk = kid(moov, trak, 'tkhd'), m = tk.body + (moov.getUint8(tk.body) === 1 ? 52 : 40);   // the picture may be stored sideways
          t.turn = (Math.round(Math.atan2(moov.getInt32(m + 4), moov.getInt32(m)) * 2 / Math.PI) + 4) % 4;
          video = t;
        } else if (t.kind === 'soun' && !audio) { t.stsd = new Uint8Array(moov.buffer.slice(t.entry.at, t.entry.end)); audio = t; }
      }
      return video && { video, audio };
    } catch (_) { return null; }
  }

  // ---------- writing ----------
  const join = parts => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
  const be = (...v) => { const out = new Uint8Array(v.length * 4), d = new DataView(out.buffer); v.forEach((x, i) => d.setUint32(i * 4, x >>> 0)); return out; };
  const two = (...v) => new Uint8Array(v.flatMap(x => [x >> 8 & 255, x & 255]));
  const str = s => new Uint8Array([...s].map(c => c.charCodeAt(0)));
  const box = (type, ...body) => { const b = join(body); return join([be(b.length + 8), str(type), b]); };
  const full = (type, flags, ...body) => box(type, be(flags), ...body);
  const MATRIX = be(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
  const runs = list => { const out = []; for (const v of list) { const last = out[out.length - 1]; if (last && last[1] === v) last[0]++; else out.push([1, v]); } return out; };
  // t: { video, scale, stsd, samples:[{data?|size, dur, cts, key}], skip, offsets, chunkSizes, width, height }
  function trakBox(id, t) {
    const total = t.samples.reduce((n, s) => n + s.dur, 0), ms = Math.round(total / t.scale * 1000);
    const stts = runs(t.samples.map(s => s.dur)), ctts = runs(t.samples.map(s => s.cts)), keys = t.samples.map((s, i) => s.key ? i + 1 : 0).filter(Boolean);
    const stsc = []; t.chunkSizes.forEach((n, i) => { if (!stsc.length || stsc[stsc.length - 1][1] !== n) stsc.push([i + 1, n]); });
    const stbl = box('stbl', full('stsd', 0, be(1), t.stsd),
      full('stts', 0, be(stts.length, ...stts.flat())),
      ...(t.samples.some(s => s.cts) ? [full('ctts', 0x01000000, be(ctts.length, ...ctts.flat()))] : []),
      ...(keys.length < t.samples.length ? [full('stss', 0, be(keys.length, ...keys))] : []),
      full('stsc', 0, be(stsc.length, ...stsc.flatMap(([first, n]) => [first, n, 1]))),
      full('stsz', 0, be(0, t.samples.length, ...t.samples.map(s => s.size))),
      full('stco', 0, be(t.offsets.length, ...t.offsets)));
    const minf = box('minf', t.video ? full('vmhd', 1, be(0, 0)) : full('smhd', 0, be(0)), box('dinf', full('dref', 0, be(1), full('url ', 1))), stbl);
    const mdia = box('mdia', full('mdhd', 0, be(0, 0, t.scale, total), two(0x55c4, 0)), full('hdlr', 0, be(0), str(t.video ? 'vide' : 'soun'), be(0, 0, 0), str('h\0')), minf);
    const tkhd = full('tkhd', 3, be(0, 0, id, 0, ms, 0, 0), two(0, 0, t.video ? 0 : 0x100, 0), MATRIX, be((t.width || 0) * 65536, (t.height || 0) * 65536));
    const edts = t.skip ? [box('edts', full('elst', 0, be(1, ms, t.skip, 0x10000)))] : [];
    return box('trak', tkhd, ...edts, mdia);
  }
  // lays both tracks down in turns, about a second at a time
  function mux(tracks) {
    tracks.forEach(t => { t.offsets = []; t.chunkSizes = []; t.next = 0; t.time = 0; });
    const data = []; let size = 0;
    for (let sec = 1; tracks.some(t => t.next < t.samples.length); sec++) for (const t of tracks) {
      let n = 0; const at = size;
      while (t.next < t.samples.length && t.time < sec * t.scale) { const s = t.samples[t.next++]; data.push(s.data); size += s.size; t.time += s.dur; n++; }
      if (n) { t.offsets.push(at); t.chunkSizes.push(n); }
    }
    const ftyp = box('ftyp', str('isom'), be(512), str('isomiso2avc1mp41'));
    const ms = Math.max(...tracks.map(t => Math.round(t.time / t.scale * 1000)));
    const moov = () => box('moov', full('mvhd', 0, be(0, 0, 1000, ms, 0x10000), two(0x100, 0), be(0, 0), MATRIX, be(0, 0, 0, 0, 0, 0, tracks.length + 1)), ...tracks.map((t, i) => trakBox(i + 1, t)));
    const start = ftyp.length + moov().length + 8;                  // the index goes first, so it plays straight away
    tracks.forEach(t => t.offsets = t.offsets.map(o => o + start));
    return new Blob([ftyp, moov(), be(size + 8), str('mdat'), ...data], { type: 'video/mp4' });
  }

  // ---------- the job ----------
  const nap = () => new Promise(r => setTimeout(r, 4));
  async function encoderConfig(width, height, fps) {
    const bitrate = Math.round(Math.min(6e7, Math.max(6e6, width * height * fps * .16)));
    for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.640028', 'avc1.4d0034', 'avc1.42e034']) {
      const c = { codec, width, height, bitrate, framerate: fps, avc: { format: 'avc' } };
      try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch (_) {}
    }
    return null;
  }
  // o: { width, height, zoom, max (longest side worth reading), paint(ctx, frameCanvas, w, h, seconds), progress(part), job: {stop} }
  // gives an mp4 Blob, null if stopped, or throws when this file or this browser cannot do it
  async function video(blob, o) {
    if (!window.VideoDecoder || !window.VideoEncoder) throw new Error('unsupported');
    const film = await read(blob); if (!film) throw new Error('unsupported');
    const v = film.video, total = v.samples.length;
    const inCfg = { codec: v.codec, codedWidth: v.width, codedHeight: v.height, description: v.description };
    if (!(await VideoDecoder.isConfigSupported(inCfg)).supported) throw new Error('unsupported');
    const seconds = v.samples.reduce((n, s) => n + s.dur, 0) / v.scale, outCfg = await encoderConfig(o.width, o.height, Math.min(60, Math.round(total / seconds) || 30));
    if (!outCfg) throw new Error('too big');

    const sideways = v.turn % 2 === 1, sw0 = sideways ? v.height : v.width, sh0 = sideways ? v.width : v.height;
    const k = Math.min(1, Math.max(o.width / sw0, o.height / sh0) * (o.zoom || 1), (o.max || 1e9) / Math.max(sw0, sh0)), sw = Math.round(sw0 * k), sh = Math.round(sh0 * k);
    const src = document.createElement('canvas'); src.width = sw; src.height = sh; const sx = src.getContext('2d');
    const out = document.createElement('canvas'); out.width = o.width; out.height = o.height; const g = out.getContext('2d');

    let failed = null, config = null;
    const frames = [], made = [];
    const dec = new VideoDecoder({ output: f => frames.push(f), error: e => failed = e });
    const enc = new VideoEncoder({ output: (chunk, meta) => { if (meta && meta.decoderConfig && meta.decoderConfig.description) config = new Uint8Array(meta.decoderConfig.description); const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); made.push({ data, size: data.length, ts: chunk.timestamp, key: chunk.type === 'key' }); }, error: e => failed = e });
    dec.configure(inCfg); enc.configure(outCfg);

    const us = t => Math.round((t - v.skip) / v.scale * 1e6);
    let fed = 0, done = 0, flushing = null, flushed = false, first = null, idle = performance.now(), lastKey = -1e12;
    try {
      while (true) {
        if (failed) throw failed;
        if (o.job && o.job.stop) return null;
        if (frames.length) {
          if (enc.encodeQueueSize > 3) { await nap(); continue; }
          const f = frames.shift(); idle = performance.now();
          if (first === null) first = f.timestamp;
          const time = f.timestamp - first;
          sx.save(); sx.translate(sw / 2, sh / 2); sx.rotate(v.turn * Math.PI / 2); const w = sideways ? sh : sw, h = sideways ? sw : sh; sx.drawImage(f, -w / 2, -h / 2, w, h); sx.restore();
          const length = f.duration || 33333; f.close();
          o.paint(g, src, sw, sh, time / 1e6);
          const frame = new VideoFrame(out, { timestamp: time, duration: length }), key = time - lastKey >= 2e6;
          if (key) lastKey = time;
          enc.encode(frame, { keyFrame: key }); frame.close();
          if (o.progress) o.progress(++done / total);
          await new Promise(r => setTimeout(r));                     // let the page breathe between frames
        } else if (fed < total && dec.decodeQueueSize < 8) {
          const s = v.samples[fed++];
          dec.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: us(s.dts + s.cts), duration: Math.round(s.dur / v.scale * 1e6), data: await blob.slice(s.offset, s.offset + s.size).arrayBuffer() }));
        } else if (fed === total && !flushing) flushing = dec.flush().then(() => flushed = true, e => failed = e);
        else if (flushed) break;
        else { if (performance.now() - idle > 20000) throw new Error('stuck'); await nap(); }
      }
      await enc.flush();
      if (failed) throw failed;
      if (!made.length || !config) throw new Error('unsupported');
    } finally {
      frames.forEach(f => f.close());
      if (dec.state !== 'closed') dec.close();
      if (enc.state !== 'closed') enc.close();
    }

    const SCALE = 90000, tick = t => Math.round(t * SCALE / 1e6), order = made.map(s => s.ts).sort((a, b) => a - b);
    const last = order.length > 1 ? tick(order[order.length - 1]) - tick(order[order.length - 2]) : 3000;
    made.forEach((s, i) => { s.dur = i + 1 < order.length ? tick(order[i + 1]) - tick(order[i]) : last; s.cts = tick(s.ts) - tick(order[i]); });
    const avc1 = box('avc1', be(0), two(0, 1), be(0, 0, 0, 0), two(o.width, o.height), be(0x480000, 0x480000, 0), two(1), new Uint8Array(32), two(24, 0xffff), box('avcC', config));
    const tracks = [{ video: true, scale: SCALE, stsd: avc1, samples: made, width: o.width, height: o.height }];
    if (film.audio) {
      const a = film.audio;
      for (const s of a.samples) s.data = blob.slice(s.offset, s.offset + s.size);
      tracks.push({ video: false, scale: a.scale, stsd: a.stsd, samples: a.samples.map(s => ({ ...s, cts: 0, key: true })), skip: a.skip });
    }
    return mux(tracks);
  }

  // ---------- what the pages use ----------
  const SIZES = [['own', 'original'], ['1080', '1080p'], ['720', '720p']];
  const even = n => Math.round(n / 2) * 2;
  // 'own' keeps every pixel of the source (the biggest crop of it, for another frame shape); a number is the short side
  function size(choice, ar, sw, sh) {
    if (choice !== 'own') return ar >= 1 ? [even(+choice * ar), even(+choice)] : [even(+choice), even(+choice / ar)];
    const wide = ar > sw / sh, W = wide ? sw : sh * ar, H = wide ? sw / ar : sh, k = Math.min(1, 4096 / Math.max(W, H));
    return [even(W * k), even(H * k)];
  }
  // a save that can be cancelled. done gives the mp4, null if cancelled, or false when it cannot be done here
  function job(blob, o) {
    const flag = { stop: false }, me = { cancel: () => flag.stop = true, stop: () => flag.stop = true };
    const show = o.progress || (part => Tool.progress('saving ' + o.width + '×' + o.height + ' · ' + Math.floor(part * 100) + '%', part, me.cancel));
    show(0);
    me.done = video(blob, { ...o, job: flag, progress: show })
      .catch(e => { console.warn('frame by frame save failed', e); return false; })
      .finally(() => { if (!o.progress) Tool.progress(null); });
    return me;
  }
  window.Export = { SIZES, size, job, read, video };
})();
