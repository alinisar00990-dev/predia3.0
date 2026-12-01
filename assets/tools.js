/* The six tools. Files are processed in the browser and are not uploaded. */
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const tool = document.body.dataset.tool;
  const kb = n => n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
  const base = name => name.replace(/\.[^.]+$/, '') || 'file';
  const say = (text, kind = '') => { const s = $('#status'); s.className = 'status ' + kind; s.textContent = text; };
  const progress = v => { const b = $('#bar'); if (!b) return; b.hidden = v === null; b.classList.toggle('indef', v === -1); b.firstElementChild.style.width = v >= 0 ? v + '%' : ''; };
  const urls = {};
  const objectUrl = (key, blob) => { if (urls[key]) URL.revokeObjectURL(urls[key]); return urls[key] = URL.createObjectURL(blob); };
  function offer(blob, name) {
    const a = $('#save'); a.href = objectUrl('save', blob); a.download = name; a.hidden = false;
    a.querySelector('span').textContent = `Download ${name} (${kb(blob.size)})`;
    a.click();
  }
  const reset = () => { const a = $('#save'); if (a) a.hidden = true; say(''); progress(null); };
  function dropzone(onFiles) {
    const zone = $('.drop'), input = $('#file');
    input.addEventListener('change', () => { if (input.files.length) onFiles([...input.files]); input.value = ''; });
    ['dragenter', 'dragover'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.remove('over'); }));
    zone.addEventListener('drop', e => { if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); });
    // a file dropped beside the zone should not navigate away
    ['dragover', 'drop'].forEach(t => addEventListener(t, e => e.preventDefault()));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.click(); });
  }
  const loadScript = src => new Promise((ok, no) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('offline')); }; document.head.append(s);
  });
  const loadImage = file => new Promise((ok, no) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => { URL.revokeObjectURL(u); ok(im); };
    im.onerror = () => { URL.revokeObjectURL(u); no(new Error('decode')); };
    im.src = u;
  });
  const toBlob = (canvas, type, q) => new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error('encode')), type, q));
  const show = (id, blob, label) => { const f = $('#' + id); f.hidden = false; f.querySelector('img').src = objectUrl(id, blob); f.querySelector('figcaption').textContent = label; };

  /* ---------- image compressor + converter ---------- */
  if (tool === 'compress' || tool === 'convert') {
    let file = null;
    const run = $('#run');
    dropzone(async ([f]) => {
      reset(); $('#after').hidden = true;
      try {
        const im = await loadImage(f);
        file = f; run.disabled = false;
        show('before', f, `Original · ${im.naturalWidth}×${im.naturalHeight} · ${kb(f.size)}`);
        say('Ready: ' + f.name);
      } catch { file = null; run.disabled = true; $('#before').hidden = true; say('This file could not be read as an image. Try JPG, PNG or WebP.', 'error'); }
    });
    const q = $('#quality');
    q.addEventListener('input', () => $('#qval').textContent = q.value + '%');
    run.onclick = async () => {
      if (!file) return say('Choose an image first.', 'error');
      run.disabled = true; say('Processing…');
      try {
        const im = await loadImage(file), type = $('#format').value;
        const maxW = Number($('#maxw').value) || 0;
        const scale = maxW && maxW < im.naturalWidth ? maxW / im.naturalWidth : 1;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * scale)); c.height = Math.max(1, Math.round(im.naturalHeight * scale));
        const x = c.getContext('2d');
        if (type === 'image/jpeg') { x.fillStyle = $('#fill').value; x.fillRect(0, 0, c.width, c.height); }
        x.imageSmoothingQuality = 'high';
        x.drawImage(im, 0, 0, c.width, c.height);
        const blob = await toBlob(c, type, Number(q.value) / 100);
        if (blob.type !== type) throw new Error('unsupported');
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type];
        show('after', blob, `Result · ${c.width}×${c.height} · ${kb(blob.size)}`);
        offer(blob, `${base(file.name)}-${tool === 'compress' ? 'compressed' : 'converted'}.${ext}`);
        const diff = Math.round((1 - blob.size / file.size) * 100);
        say(diff > 0 ? `Done. The new file is ${diff}% smaller.` : `Done, but this file is ${-diff}% larger than the original. ${tool === 'compress' ? 'Lower the quality or set a smaller width, or keep the original.' : 'That is normal for some format changes.'}`, diff > 0 || tool === 'convert' ? 'ok' : 'error');
      } catch (e) {
        say(e.message === 'unsupported' ? 'Your browser cannot create this format. Choose JPG or PNG.' : 'Could not process this image. It may be too large for this device.', 'error');
      } finally { run.disabled = false; }
    };
  }

  /* ---------- background remover ---------- */
  if (tool === 'background') {
    let file = null, mode = 'ai';
    const run = $('#run');
    $$('[data-mode]').forEach(b => b.onclick = () => {
      mode = b.dataset.mode;
      $$('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b));
      $('#solidOptions').hidden = mode !== 'solid'; reset();
    });
    const tol = $('#tol'); tol.oninput = () => $('#tolval').textContent = tol.value;
    dropzone(async ([f]) => {
      reset(); $('#after').hidden = true;
      try { await loadImage(f); file = f; run.disabled = false; show('before', f, `Original · ${kb(f.size)}`); say('Ready: ' + f.name); }
      catch { file = null; run.disabled = true; $('#before').hidden = true; say('This file could not be read as an image.', 'error'); }
    });
    const done = (blob, source) => { show('after', blob, `Transparent PNG · ${kb(blob.size)}`); offer(blob, base(source.name) + '-no-bg.png'); say('Background removed. Check the edges before using it.', 'ok'); };

    async function solid(source) {
      const im = await loadImage(source), c = document.createElement('canvas');
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const data = x.getImageData(0, 0, c.width, c.height), p = data.data, W = c.width, H = c.height;
      const corners = [0, W - 1, (H - 1) * W, H * W - 1];
      const ref = [0, 1, 2].map(k => { const v = corners.map(i => p[i * 4 + k]).sort((a, b) => a - b); return (v[1] + v[2]) / 2; });
      const limit = Number(tol.value) * 2.2, seen = new Uint8Array(W * H), stack = new Int32Array(W * H);
      let n = 0;
      const push = i => { if (seen[i]) return; seen[i] = 1; const o = i * 4; if (Math.hypot(p[o] - ref[0], p[o + 1] - ref[1], p[o + 2] - ref[2]) <= limit) stack[n++] = i; };
      for (let i = 0; i < W; i++) { push(i); push((H - 1) * W + i); }
      for (let j = 0; j < H; j++) { push(j * W); push(j * W + W - 1); }
      while (n) {
        const i = stack[--n], col = i % W; p[i * 4 + 3] = 0;
        if (col > 0) push(i - 1); if (col < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < W * (H - 1)) push(i + W);
      }
      x.putImageData(data, 0, 0);
      return toBlob(c, 'image/png');
    }

    async function ai(source) {
      const version = '1.4.5';
      let lib, lastError;
      for (const url of [`https://cdn.jsdelivr.net/npm/@imgly/background-removal@${version}/+esm`, `https://esm.sh/@imgly/background-removal@${version}`]) {
        try { lib = await import(url); break; } catch (e) { lastError = e; }
      }
      if (!lib) throw lastError;
      const remove = lib.removeBackground || lib.default;
      return remove(source, {
        publicPath: `https://staticimgly.com/@imgly/background-removal-data/${version}/dist/`,
        model: 'small',
        progress: (key, current, total) => {
          if (key.startsWith('fetch') && total) { progress(Math.round(current / total * 100)); say('Downloading AI model… first run only takes longer.'); }
          else { progress(-1); say('Removing background…'); }
        }
      });
    }

    run.onclick = async () => {
      if (!file) return say('Choose an image first.', 'error');
      const source = file; run.disabled = true; $('#save').hidden = true; progress(-1);
      say(mode === 'ai' ? 'Loading the AI model. The first run downloads about 40 MB or more.' : 'Removing the plain background…');
      try { done(mode === 'ai' ? await ai(source) : await solid(source), source); }
      catch (e) {
        console.error(e);
        say(`The AI model could not load or run (${e && e.message || 'unknown error'}). Check your internet connection, or switch to “Plain colour” mode, which needs no download.`, 'error');
      } finally { progress(null); run.disabled = false; }
    };
  }

  /* ---------- PDF toolkit ---------- */
  if (tool === 'pdf') {
    let files = [], mode = 'merge';
    const run = $('#run'), input = $('#file');
    const render = () => {
      const ul = $('#files'); ul.textContent = '';
      files.forEach((f, i) => {
        const li = document.createElement('li'), s = document.createElement('span');
        s.textContent = `${i + 1}. ${f.name} · ${kb(f.size)}`; li.append(s);
        [['↑', 'Move up', i === 0, () => files.splice(i - 1, 0, ...files.splice(i, 1))],
         ['↓', 'Move down', i === files.length - 1, () => files.splice(i + 1, 0, ...files.splice(i, 1))],
         ['✕', 'Remove', false, () => files.splice(i, 1)]].forEach(([t, label, off, act]) => {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.disabled = off; b.setAttribute('aria-label', `${label} ${f.name}`);
          b.onclick = () => { act(); reset(); render(); }; li.append(b);
        });
        ul.append(li);
      });
      run.disabled = !files.length;
    };
    const setMode = m => {
      mode = m;
      $$('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === m));
      $('#rangeField').hidden = !(m === 'extract' || m === 'rotate');
      $('#angleField').hidden = m !== 'rotate';
      input.multiple = m === 'merge';
      if (m !== 'merge') files = files.slice(0, 1);
      reset(); render();
    };
    $$('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
    dropzone(list => {
      const pdfs = list.filter(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
      reset();
      files = mode === 'merge' ? files.concat(pdfs) : pdfs.slice(0, 1).length ? pdfs.slice(0, 1) : files;
      render();
      if (pdfs.length < list.length) say('Only PDF files can be added.', 'error');
    });
    const pages = (text, count) => {
      if (!text.trim()) return [...Array(count).keys()];
      const out = [];
      for (const part of text.split(',')) {
        const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
        if (!m) throw new Error('range');
        const a = +m[1], b = +(m[2] || m[1]);
        if (a < 1 || b > count || a > b) throw new Error('range');
        for (let i = a; i <= b; i++) out.push(i - 1);
      }
      return out;
    };
    const pdfBlob = async d => new Blob([await d.save()], { type: 'application/pdf' });
    run.onclick = async () => {
      if (mode === 'merge' && files.length < 2) return say('Add at least two PDF files to merge.', 'error');
      if (!files.length) return say('Choose a PDF file first.', 'error');
      run.disabled = true; $('#save').hidden = true; progress(-1); say('Working…');
      try {
        await loadScript('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js');
        const { PDFDocument, degrees } = window.PDFLib;
        const open = async f => PDFDocument.load(await f.arrayBuffer());
        if (mode === 'merge') {
          const out = await PDFDocument.create();
          for (const f of files) { const d = await open(f); (await out.copyPages(d, d.getPageIndices())).forEach(p => out.addPage(p)); }
          offer(await pdfBlob(out), 'merged.pdf'); say(`Merged ${files.length} files into ${out.getPageCount()} pages.`, 'ok');
        } else {
          const d = await open(files[0]), name = base(files[0].name), count = d.getPageCount();
          if (mode === 'rotate') {
            const sel = [...new Set(pages($('#range').value, count))], angle = Number($('#angle').value);
            sel.forEach(i => { const p = d.getPage(i); p.setRotation(degrees((p.getRotation().angle + angle) % 360)); });
            offer(await pdfBlob(d), name + '-rotated.pdf'); say(`Rotated ${sel.length} page(s) by ${angle}°.`, 'ok');
          } else if (mode === 'extract') {
            if (!$('#range').value.trim()) throw new Error('range');
            const sel = pages($('#range').value, count), out = await PDFDocument.create();
            (await out.copyPages(d, sel)).forEach(p => out.addPage(p));
            offer(await pdfBlob(out), name + '-extract.pdf'); say(`Extracted ${sel.length} page(s).`, 'ok');
          } else {
            await loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js');
            const zip = new window.JSZip(), pad = String(count).length;
            for (let i = 0; i < count; i++) {
              const out = await PDFDocument.create(), [p] = await out.copyPages(d, [i]); out.addPage(p);
              zip.file(`${name}-page-${String(i + 1).padStart(pad, '0')}.pdf`, await out.save());
              say(`Splitting page ${i + 1} of ${count}…`);
            }
            offer(await zip.generateAsync({ type: 'blob' }), name + '-pages.zip'); say(`Split into ${count} separate PDF files (inside one ZIP).`, 'ok');
          }
        }
      } catch (e) {
        console.error(e);
        say(e.message === 'offline' ? 'The PDF library could not load. Check your internet connection and try again.'
          : e.message === 'range' ? 'Enter valid page numbers, for example 1-3, 5. They must exist in this PDF.'
          : /encrypted/i.test(e.message) ? 'This PDF is password protected. Remove the password with software you trust, then try again.'
          : 'Could not process this PDF. The file may be damaged.', 'error');
      } finally { progress(null); run.disabled = false; }
    };
    setMode('merge');
  }

  /* ---------- video to audio ---------- */
  if (tool === 'video') {
    let file = null;
    const run = $('#run'), player = $('#player');
    dropzone(([f]) => { reset(); player.hidden = true; file = f; run.disabled = false; say(`Ready: ${f.name} · ${kb(f.size)}` + (f.size > 300 * 1048576 ? ' — large files may run out of memory on phones.' : '')); });
    const pcm = f32 => { const out = new Int16Array(f32.length); for (let i = 0; i < f32.length; i++) { const s = Math.max(-1, Math.min(1, f32[i])); out[i] = s < 0 ? s * 32768 : s * 32767; } return out; };
    function wav(buf) {
      const ch = Math.min(2, buf.numberOfChannels), n = buf.length, rate = buf.sampleRate, view = new DataView(new ArrayBuffer(44 + n * ch * 2));
      const str = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
      str(0, 'RIFF'); view.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, ch, true);
      view.setUint32(24, rate, true); view.setUint32(28, rate * ch * 2, true); view.setUint16(32, ch * 2, true); view.setUint16(34, 16, true); str(36, 'data'); view.setUint32(40, n * ch * 2, true);
      const data = [...Array(ch).keys()].map(c => pcm(buf.getChannelData(c)));
      let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++, o += 2) view.setInt16(o, data[c][i], true);
      return new Blob([view], { type: 'audio/wav' });
    }
    async function mp3(buf) {
      await loadScript('https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js');
      const ch = Math.min(2, buf.numberOfChannels), enc = new window.lamejs.Mp3Encoder(ch, buf.sampleRate, Number($('#bitrate').value));
      const left = pcm(buf.getChannelData(0)), right = ch > 1 ? pcm(buf.getChannelData(1)) : null, parts = [], step = 1152 * 50;
      for (let i = 0; i < left.length; i += step) {
        const out = right ? enc.encodeBuffer(left.subarray(i, i + step), right.subarray(i, i + step)) : enc.encodeBuffer(left.subarray(i, i + step));
        if (out.length) parts.push(new Uint8Array(out));
        progress(Math.round(i / left.length * 100));
        await new Promise(r => setTimeout(r));
      }
      const end = enc.flush(); if (end.length) parts.push(new Uint8Array(end));
      return new Blob(parts, { type: 'audio/mpeg' });
    }
    const fmt = $('#format'); fmt.onchange = () => $('#bitrateField').hidden = fmt.value !== 'mp3';
    run.onclick = async () => {
      if (!file) return say('Choose a video first.', 'error');
      run.disabled = true; $('#save').hidden = true; player.hidden = true; progress(-1); say('Reading the audio track…');
      let ctx;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        ctx = new Ctx({ sampleRate: 44100 });
        const buf = await ctx.decodeAudioData(await file.arrayBuffer());
        say('Creating the audio file…');
        await new Promise(r => setTimeout(r, 30));
        const type = fmt.value, blob = type === 'mp3' ? await mp3(buf) : wav(buf);
        player.src = objectUrl('player', blob); player.hidden = false;
        offer(blob, `${base(file.name)}.${type}`);
        say(`Done. Extracted ${Math.floor(buf.duration / 60)}:${String(Math.round(buf.duration % 60)).padStart(2, '0')} of audio.`, 'ok');
      } catch (e) {
        console.error(e);
        say(e.message === 'offline' ? 'The MP3 encoder could not load. Check your connection, or choose WAV, which needs no download.' : 'No readable audio was found. The video may be silent, use an unsupported codec, or be too large. Try an MP4 or WebM file.', 'error');
      } finally { if (ctx) ctx.close(); progress(null); run.disabled = false; }
    };
  }

  /* ---------- calculator ---------- */
  if (tool === 'calc') {
    const fmt = n => Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 6 }) : '—';
    const tabs = $$('[role=tab]');
    tabs.forEach(t => t.onclick = () => {
      tabs.forEach(x => x.setAttribute('aria-selected', x === t));
      $$('[role=tabpanel]').forEach(p => p.hidden = p.id !== t.getAttribute('aria-controls'));
    });

    // safe expression parser (no eval)
    function evaluate(src) {
      const t = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').match(/\d*\.?\d+(?:e[+-]?\d+)?|\d+\.|[-+*/()%]|\S/g) || [];
      let i = 0;
      const expr = () => { let v = term().v; while (t[i] === '+' || t[i] === '-') { const op = t[i++], r = term(); const d = r.pct ? v * r.v : r.v; v = op === '+' ? v + d : v - d; } return v; };
      const term = () => { let a = factor(); while (t[i] === '*' || t[i] === '/') { const op = t[i++], b = factor(); a = { v: op === '*' ? a.v * b.v : a.v / b.v, pct: false }; } return a; };
      const factor = () => {
        if (t[i] === '-') { i++; const f = factor(); return { v: -f.v, pct: f.pct }; }
        if (t[i] === '+') { i++; return factor(); }
        let v;
        if (t[i] === '(') { i++; v = expr(); if (t[i++] !== ')') throw 0; }
        else { v = Number(t[i++]); if (Number.isNaN(v)) throw 0; }
        let pct = false; while (t[i] === '%') { i++; v /= 100; pct = true; }
        return { v, pct };
      };
      const v = expr(); if (i !== t.length || !Number.isFinite(v)) throw 0;
      return Number(v.toPrecision(12));
    }
    const screen = $('#screen'), history = $('#history');
    let fresh = false;
    const press = k => {
      if (k === 'C') { screen.value = ''; history.textContent = ''; }
      else if (k === '⌫') screen.value = screen.value.slice(0, -1);
      else if (k === '=') {
        if (!screen.value) return;
        try { const r = evaluate(screen.value); history.textContent = screen.value + ' ='; screen.value = String(r); fresh = true; return; }
        catch { history.textContent = 'Check the expression (you cannot divide by zero)'; }
      } else { if (fresh && /[\d.(]/.test(k)) screen.value = ''; screen.value += k; }
      fresh = false; screen.scrollLeft = screen.scrollWidth;
    };
    $$('.keys button').forEach(b => b.onclick = () => press(b.dataset.k));
    document.addEventListener('keydown', e => {
      if ($('#p-basic').hidden || e.ctrlKey || e.metaKey || e.target.closest('form.search') || e.target.matches('button,a')) return;
      const k = e.key === 'Enter' ? '=' : e.key === 'Backspace' ? '⌫' : e.key === 'Escape' ? 'C' : e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key === '-' ? '−' : e.key;
      if (/^[\d.()+%=×÷−⌫C]$/.test(k)) { e.preventDefault(); press(k); }
    });

    const val = id => { const v = $('#' + id).value; return v === '' ? NaN : Number(v); };
    const form = (id, fn) => $('#' + id).addEventListener('submit', e => {
      e.preventDefault();
      const out = e.target.querySelector('.status');
      try { out.textContent = fn(); out.className = 'status ok'; }
      catch (err) { out.textContent = err.message; out.className = 'status error'; }
    });
    const need = (...v) => { if (v.some(x => Number.isNaN(x))) throw new Error('Fill in all the fields.'); };
    form('pctForm', () => {
      const a = val('pa'), b = val('pb'), m = $('#pm').value; need(a, b);
      if (m === 'of') return `${fmt(a)}% of ${fmt(b)} = ${fmt(a * b / 100)}`;
      if (b === 0) throw new Error('The second number cannot be zero here.');
      if (m === 'is') return `${fmt(a)} is ${fmt(a / b * 100)}% of ${fmt(b)}`;
      if (a === 0) throw new Error('The starting number cannot be zero.');
      return `Change from ${fmt(a)} to ${fmt(b)}: ${fmt((b - a) / Math.abs(a) * 100)}%`;
    });
    form('discForm', () => {
      const p = val('dp'), d = val('dd'), t = val('dt') || 0; need(p, d);
      if (p < 0 || d < 0 || d > 100 || t < 0) throw new Error('Use a positive price and a discount from 0 to 100.');
      const net = p * (1 - d / 100);
      return `You pay ${fmt(net * (1 + t / 100))} · You save ${fmt(p - net)}`;
    });
    form('loanForm', () => {
      const p = val('lp'), rate = val('lr'), n = val('ln'); need(p, rate, n);
      if (p <= 0 || rate < 0 || n < 1 || !Number.isInteger(n)) throw new Error('Enter a positive amount, a rate of 0 or more and whole months.');
      const r = rate / 1200, m = r ? p * r / (1 - (1 + r) ** -n) : p / n;
      return `Monthly payment: ${fmt(+m.toFixed(2))} · Total paid: ${fmt(+(m * n).toFixed(2))} · Interest: ${fmt(+(m * n - p).toFixed(2))}`;
    });
    form('ageForm', () => {
      const a = $('#born').value, b = $('#on').value;
      if (!a || !b) throw new Error('Choose both dates.');
      const s = new Date(a + 'T00:00:00Z'), e = new Date(b + 'T00:00:00Z');
      if (s > e) throw new Error('The first date must be before the second.');
      const addMonths = k => { const y = s.getUTCFullYear(), m = s.getUTCMonth() + k; const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m, Math.min(s.getUTCDate(), last))); };
      let months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + e.getUTCMonth() - s.getUTCMonth();
      if (addMonths(months) > e) months--;
      const days = Math.round((e - addMonths(months)) / 864e5);
      const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
      return `${pl(Math.floor(months / 12), "year")}, ${pl(months % 12, "month")}, ${pl(days, "day")} · ${fmt(Math.round((e - s) / 864e5))} days in total`;
    });
    const today = new Date(); $('#on').value = new Date(today - today.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const UNITS = {
      Length: { Metre: 1, Kilometre: 1000, Centimetre: .01, Millimetre: .001, Mile: 1609.344, Foot: .3048, Inch: .0254 },
      Weight: { Kilogram: 1, Gram: .001, Pound: .45359237, Ounce: .028349523125 },
      'File size': { Byte: 1, 'KB (1024)': 1024, 'MB (1024²)': 1048576, 'GB (1024³)': 1073741824 },
      Temperature: { Celsius: 0, Fahrenheit: 0, Kelvin: 0 }
    };
    const kind = $('#ukind'), from = $('#ufrom'), to = $('#uto');
    Object.keys(UNITS).forEach(k => kind.add(new Option(k)));
    const fill = () => { [from, to].forEach((s, i) => { s.length = 0; Object.keys(UNITS[kind.value]).forEach(u => s.add(new Option(u))); s.selectedIndex = i; }); };
    kind.onchange = fill; fill();
    form('unitForm', () => {
      const v = val('uval'); need(v);
      let r;
      if (kind.value === 'Temperature') {
        const c = from.value === 'Celsius' ? v : from.value === 'Fahrenheit' ? (v - 32) * 5 / 9 : v - 273.15;
        r = to.value === 'Celsius' ? c : to.value === 'Fahrenheit' ? c * 9 / 5 + 32 : c + 273.15;
      } else r = v * UNITS[kind.value][from.value] / UNITS[kind.value][to.value];
      return `${fmt(v)} ${from.value} = ${fmt(r)} ${to.value}`;
    });
  }
})();
