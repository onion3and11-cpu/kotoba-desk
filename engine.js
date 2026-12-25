/* 聽聲音的部分：下載音素模型與讀音字典（只有第一次），在這台電腦上運算，聲音不會上傳。
   Engine.run({ pcm(16 kHz 單聲道), lines, old, pins, duration, onProgress, signal }) → { rows, absent, unread, em } */
const Engine = (() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/', ORT = CDN + 'onnxruntime-web@1.20.1/dist/', KURO = CDN + 'kuromoji@0.1.2/', CMU = CDN + 'cmu-pronouncing-dictionary@3.0.0/index.js';
  const MODEL = { url: 'https://huggingface.co/mnaoizyyy/charsiu-js-models/resolve/d22b7e9b99d5fb2bed3e10fa8014917c2a4403dd/japanese-hubert-base-phoneme-ctc/model_quantized.onnx', size: 122970180, hash: 'ad29e980cb0f50044854bf25324506ace4ff0c48b98b4d194953028236c3ab6f' };

  /* 耳朵：一段聲音 → 每 0.02 秒的音素機率。可以同時開好幾個 */
  function earMain(ortBase) {
    importScripts(ortBase + 'ort.wasm.min.js'); ort.env.wasm.wasmPaths = ortBase; ort.env.wasm.numThreads = 1; let ses;
    onmessage = async ({ data: d }) => { try {
      if (d.model) { ses = await ort.InferenceSession.create(new Uint8Array(d.model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); return postMessage({ ready: true }); }
      const r = await ses.run({ input_values: new ort.Tensor('float32', d.pcm, [1, d.pcm.length]) }), l = r.logits, x = Float32Array.from(l.data); postMessage({ id: d.id, data: x, frames: l.dims[1], width: l.dims[2] }, [x.buffer]);
    } catch (e) { postMessage({ id: d.id, error: String(e?.message || e) }); } };
  }
  /* 腦：查讀音、配對整首 */
  function brainMain(A, KURO, CMU) {
    let tok, cmu;
    const dict = () => tok ??= new Promise((ok, no) => {
      const open = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u, ...r) { return open.call(this, m, String(u).replace(/^(https?:)\/+/, '$1//'), ...r); };   // 字典套件會把 https:// 改壞
      self.window = self; importScripts(KURO + 'build/kuromoji.js'); self.kuromoji.builder({ dicPath: KURO + 'dict/' }).build((e, t) => e ? no(e) : ok(t)); });
    const eng = () => cmu ??= fetch(CMU).then(r => { if (!r.ok) throw 0; return r.text(); }).then(t => { const m = new Map(); for (const x of t.matchAll(/^\s*["']?([a-z'.]+?)["']?\s*:\s*["']([A-Z0-9 ]+)["']/gm)) m.set(x[1], [x[2]]); return m; });
    onmessage = async ({ data: d }) => { try {
      const all = d.lines.join('\n'), t = /[\u3040-\u30ff\u3400-\u9fff]/.test(all) ? await dict() : null, e = /[a-z]{2}/i.test(all) ? await eng().catch(() => null) : null;
      const words = s => (t ? t.tokenize(s) : [...s].map(c => ({ surface_form: c }))).map(w => ({ surface: w.surface_form, reading: w.pronunciation && w.pronunciation !== '*' ? w.pronunciation : w.reading && w.reading !== '*' ? w.reading : w.surface_form }));
      const L = d.lines.map(s => A.lineVariants(s, words, w => e?.get(w))); postMessage({ step: 'read' });
      const weight = L.map((x, i) => x.variants[0]?.length || Math.max(2, d.lines[i].length)), hits = A.alignAll(d.em, L, d.pins), voice = A.voiceOf(d.em);
      if (d.probe) { const spans = []; A.settle(hits, weight, d.old, d.duration, { voice, spans }); return postMessage({ done: { spans } }); }   // 只問哪幾段沒聽清楚
      postMessage({ done: { ...A.settle(hits, weight, d.old, d.duration, { voice, force: A.forcer([d.em, ...d.more || []], L) }), unread: L.map(x => x.unread) } });
    } catch (x) { postMessage({ error: String(x?.message || x) }); } };
  }
  const spawn = (fn, ...args) => { const src = `(${fn})(${args.map(a => typeof a === 'function' ? `(${a})()` : JSON.stringify(a)).join(',')})`, u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), w = new Worker(u); setTimeout(() => URL.revokeObjectURL(u), 5000); return w; };

  const db = () => new Promise((ok, no) => { const q = indexedDB.open('kotoba-model', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const idb = async (mode, fn) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
  let model = null;
  async function getModel(say, signal) {
    if (model) return model; let b = await idb('readonly', s => s.get(MODEL.hash)).catch(() => null);
    if (b?.byteLength === MODEL.size) return model = b;
    let r; try { r = await fetch(MODEL.url, { signal }); if (!r.ok) throw 0; } catch (e) { if (signal?.aborted) throw e; throw Error('聲音模型下載不了，字幕沒有變。請確認網路後再試一次。'); }
    const buf = new Uint8Array(MODEL.size), rd = r.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length > MODEL.size) throw Error('聲音模型的大小不對，已停止。'); buf.set(value, n); n += value.length; say(n / MODEL.size, `第一次使用，正在下載聲音模型 ${Math.round(n / 1e6)} / 123 MB`); }
    if (n !== MODEL.size) throw Error('聲音模型沒有下載完整，請再試一次。');
    if (globalThis.crypto?.subtle) { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(x => x.toString(16).padStart(2, '0')).join(''); if (h !== MODEL.hash) throw Error('聲音模型內容驗證失敗，已停止。'); }
    model = buf.buffer; idb('readwrite', s => s.put(model, MODEL.hash)).catch(() => {}); return model;
  }
  const call = (w, msg, tr, signal, on) => new Promise((ok, no) => { const stop = () => { w.terminate(); no(signal.reason); }; signal?.addEventListener('abort', stop, { once: true }); w.onerror = e => no(Error(e.message || '聲音模型啟動失敗')); w.onmessage = ({ data }) => { if (data.step) return on?.(data); signal?.removeEventListener('abort', stop); data.error ? no(Error(data.error)) : ok(data); }; w.postMessage(msg, tr || []); });

  /* 整段聲音切成 12 秒一塊、前後各多聽 1 秒，分給幾個耳朵同時做 */
  // speed：1.2 = 放慢、0.88 = 加快；only：只聽這幾段
  async function listen(pcm, say, signal, workers, speed = 1, only = null) {
    const m = await getModel(say, signal), sr = 16000, L = pcm.length / sr, step = .02, frames = Math.ceil(L / step), data = new Float32Array(frames * 47).fill(-20), have = new Uint8Array(frames), span = 12 / speed, todo = Array.from({ length: Math.ceil(L / span) }, (_, c) => c).filter(c => !only || only.some(([x, y]) => y > c * span - .5 && x < (c + 1) * span + .5)), n = todo.length;
    const k = Math.max(1, Math.min(n, workers || Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2)))), ears = Array.from({ length: k }, () => spawn(earMain, ORT)); let next = 0, done = 0; say(0, '正在準備聲音模型');
    try { await Promise.all(ears.map(async w => { await call(w, { model: m }, null, signal);
      while (next < n) { const c = todo[next++], a = c * span, b = Math.min(L, a + span), u = Math.max(0, a - 1), v = Math.min(L, b + 1), x = stretch(pcm.subarray(Math.round(u * sr), Math.round(v * sr)), speed); if (x.length < 1600) { done++; continue; }
        const r = await call(w, { id: c, pcm: x }, [x.buffer], signal); if (r.width !== 47) throw Error('聲音模型的格式不符。');
        for (let g = Math.ceil(a / step - 1e-6); g * step < b - 1e-6 && g < frames; g++) { const f = Math.min(r.frames - 1, Math.round((g * step - u) * speed / step)); if (f < 0) continue; data.set(r.data.subarray(f * 47, f * 47 + 47), g * 47); have[g] = 1; }
        say(++done / n, `正在聽 ${Math.round(done / n * 100)}%`); } })); } finally { ears.forEach(w => w.terminate()); }
    for (let i = 0; i < frames; i++) if (!have[i]) data[i * 47] = 0; return { data, frames, step, offset: .0125, have };
  }
  const stretch = (x, f) => { if (f === 1) return x.slice(); const n = Math.floor(x.length * f), o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i / f, a = Math.floor(p); o[i] = x[a] * (1 - (p - a)) + (x[a + 1] || 0) * (p - a); } return o; };
  async function match(msg, signal) { const w = spawn(brainMain, alignFactory, KURO, CMU); try { return (await call(w, msg, null, signal)).done; } finally { w.terminate(); } }
  async function run({ pcm, em, lines, old, pins = [], duration, onProgress = () => {}, signal, workers }) {
    em ||= await listen(pcm, (p, t) => onProgress(p * .6, t), signal, workers); onProgress(.6, '正在把歌詞配上聲音');
    const { spans } = await match({ em, lines, old, pins, duration, probe: true }, signal), more = [];
    if (spans.length) for (const [k, speed] of [1.2, .88].entries()) {         // 沒聽清楚的段落，換兩種速度再聽
      const x = await listen(pcm, (p, t) => onProgress(.6 + (k + p) * .19, `沒聽清楚的段落再聽一次 ${Math.round((k + p) * 50)}%`), signal, workers, speed, spans);
      for (let g = 0; g < x.frames; g++) if (!x.have[g]) x.data.set(em.data.subarray(g * 47, g * 47 + 47), g * 47); more.push(x);
    }
    onProgress(1, '正在整理結果'); return { ...await match({ em, more, lines, old, pins, duration }, signal), em };
  }
  /* 沒有歌詞時：用 Whisper 聽寫。先用音素模型找出哪裡有人聲，只聽那些地方 */
  const TF = CDN + '@huggingface/transformers@3.7.5';
  const SCRIBE = { small: { id: 'onnx-community/whisper-small', device: 'wasm', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, mb: 250 }, large: { id: 'onnx-community/whisper-large-v3-turbo', device: 'webgpu', dtype: { encoder_model: 'q4f16', decoder_model_merged: 'q4f16' }, mb: 565 } };
  function scribeMain(TF) {
    let pipe; onmessage = async ({ data: d }) => { try {
      if (d.conf) { const { pipeline, env } = await import(TF); env.allowLocalModels = false; const got = {}; pipe = await pipeline('automatic-speech-recognition', d.conf.id, { device: d.conf.device, dtype: d.conf.dtype, progress_callback: p => { if (p.total && p.status === 'progress') { got[p.file] = p.loaded; postMessage({ step: 'load', n: Object.values(got).reduce((x, y) => x + y, 0) }); } } }); return postMessage({ ready: true }); }
      const r = await pipe(d.pcm, { language: d.lang, task: 'transcribe', return_timestamps: true, no_repeat_ngram_size: 0, max_new_tokens: 200 }); postMessage({ chunks: (r.chunks || [{ text: r.text, timestamp: [0, null] }]).map(c => ({ text: c.text, s: c.timestamp[0], e: c.timestamp[1] })) });
    } catch (x) { postMessage({ error: String(x?.message || x) }); } };
  }
  async function dictate({ pcm, em, lang = 'japanese', size = 'small', onProgress = () => {}, signal, cut }) {
    em ||= await listen(pcm, (p, t) => onProgress(p * .35, t), signal); const conf = SCRIBE[size], spans = cut(alignFactory().voiceOf(em)), w = spawn(scribeMain, TF), out = [];
    try {
      await call(w, { conf }, null, signal, m => onProgress(.35 + Math.min(.99, m.n / 1e6 / conf.mb) * .25, `第一次使用，正在下載聽寫模型 ${Math.round(m.n / 1e6)} / 約 ${conf.mb} MB`));
      for (const [k, [s, e]] of spans.entries()) {
        onProgress(.6 + k / spans.length * .4, `正在聽寫 ${k + 1} / ${spans.length} 段`); const x = pcm.slice(Math.round(s * 16000), Math.round(e * 16000)), r = await call(w, { pcm: x, lang }, [x.buffer], signal), L = e - s;
        for (const [i, c] of r.chunks.entries()) { const a = Math.min(L - .2, Math.max(0, c.s ?? 0)), nx = r.chunks[i + 1]?.s, b = Math.min(L, c.e ?? nx ?? L); out.push({ text: c.text, s: s + a, e: s + Math.max(a + .3, b) }); }
      }
    } finally { w.terminate(); } return { segs: out, em, spans };
  }
  return { run, listen, match, dictate, MODEL, SCRIBE };
})();
