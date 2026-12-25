/* Kotoba 校對核心：純函式，不碰畫面。時間一律是秒；s / e 為 null 代表「還沒有時間」。
   一句 = { id, s, e, src, zh, ok, est, mt }
   ok：使用者確認過　est：時間是估算的　mt：中文是機器草稿 */
const Core = (() => {
  const KANA = /[\u3041-\u3096\u30a1-\u30fa\uff66-\uff9f]/, HANGUL = /[\uac00-\ud7af\u1100-\u11ff]/, HAN = /[\u3400-\u9fff]/;
  // 長句裡只夾一兩個「の」的是中文，不是日文
  const isForeign = t => { if (HANGUL.test(t)) return true; if (!KANA.test(t)) return false; const n = (t.match(/[\u3041-\u3096\u30a1-\u30fa\uff66-\uff9f]/g) || []).length, h = (t.match(/[\u3400-\u9fff]/g) || []).length; return n + h < 9 || n / (n + h) > .12; };
  const isHanOnly = t => HAN.test(t) && !isForeign(t);
  let n = 0;
  const cue = (s, e, src, zh, more) => ({ id: 'c' + Date.now().toString(36) + (n++), s, e, src: src || '', zh: zh || '', ok: false, est: false, mt: false, ...more });
  const r3 = x => Math.round(x * 1000) / 1000;
  const timed = c => c.s != null && c.e != null;

  function parseTime(t) {
    const p = String(t).trim().replace(',', '.').split(':').map(Number);
    if (!p.length || p.some(Number.isNaN)) return null;
    return p.reduce((a, b) => a * 60 + b, 0);
  }
  function fmt(t, sep = '.', digits = 3, hours = true) {
    const k = 10 ** digits; let u = Math.round(Math.max(0, t) * k);
    const f = String(u % k).padStart(digits, '0'); u = Math.floor(u / k);
    const p = x => String(x).padStart(2, '0');
    return hours ? `${p(Math.floor(u / 3600))}:${p(Math.floor(u / 60) % 60)}:${p(u % 60)}${sep}${f}` : `${p(Math.floor(u / 60))}:${p(u % 60)}${sep}${f}`;
  }
  const clean = t => t.replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '').trim();

  // 一句裡有兩行時，判斷哪行是原文、哪行是中文
  function splitPair(lines, zhFile) {
    const l = lines.map(clean).filter(Boolean);
    if (!l.length) return ['', ''];
    if (l.length === 1) return zhFile ? ['', l[0]] : [l[0], ''];
    const f = l.filter(isForeign), h = l.filter(isHanOnly);
    if (f.length && h.length) return [l.filter(x => !isHanOnly(x)).join(' '), h.join(' ')];
    if (!f.length && h.length === 1) return [l.filter(x => x !== h[0]).join(' '), h[0]];
    if (h.length === l.length && l.length === 2) return zhFile ? ['', l.join(' ')] : [l[0], l[1]];
    return zhFile ? ['', l.join(' ')] : [l.join(' '), ''];
  }
  const zhOnly = all => { const t = all.filter(Boolean); return t.length > 0 && !t.some(isForeign) && t.filter(isHanOnly).length / t.length > .6; };

  function parseBlocks(text) {
    const L = text.split('\n'), out = [];
    for (let i = 0; i < L.length; i++) {
      const m = L[i].match(/^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)/); if (!m) continue;
      const body = [];
      while (i + 1 < L.length && L[i + 1].trim() && !L[i + 1].includes('-->')) body.push(L[++i]);
      if (i + 1 < L.length && L[i + 1].includes('-->') && /^\d+$/.test((body.at(-1) || '').trim())) body.pop();
      const s = parseTime(m[1]), e = parseTime(m[2]);
      if (s != null && e != null && body.some(x => clean(x))) out.push({ s, e: Math.max(e, s + .05), body });
    }
    const zf = zhOnly(out.flatMap(b => b.body.map(clean)));
    return out.map(b => cue(r3(b.s), r3(b.e), ...splitPair(b.body, zf)));
  }
  function parseLrc(text) {
    const at = new Map(); let off = 0;
    const o = text.match(/\[offset:\s*([+-]?\d+)\]/i); if (o) off = -o[1] / 1000;
    for (const line of text.split('\n')) {
      const tags = [...line.matchAll(/\[(\d+:\d+(?:[.:]\d+)?)\]/g)]; if (!tags.length) continue;
      const body = clean(line.replace(/\[[^\]]*\]/g, ''));
      for (const t of tags) {
        const s = r3(Math.max(0, parseTime(t[1].replace(/^(\d+:\d+):/, '$1.')) + off));
        if (!at.has(s)) at.set(s, []); if (body) at.get(s).push(body);
      }
    }
    const k = [...at.keys()].sort((a, b) => a - b), zf = zhOnly([...at.values()].flat());
    for (const s of k) at.set(s, tidyLines(at.get(s)));
    return k.map((s, i) => at.get(s).length ? cue(s, r3(Math.min(i + 1 < k.length ? k[i + 1] : s + 5, s + 10)), ...splitPair(at.get(s), zf)) : null).filter(Boolean);
  }
  // 網路歌詞常夾帶不會被唱出來的東西：作詞作曲、段落標籤、網址、羅馬拼音
  const CREDIT = /^[【\[(（]?\s*((?:作詞|作曲|編曲)(?:\s*[・、&/／,，]?\s*(?:作詞|作曲|編曲))*|詞曲|詞|曲|歌|唄|原唱|翻唱|演唱|歌手|專輯|翻譯|翻译|中譯|中文翻譯|中文歌詞|日文歌詞|日文|中文|羅馬拼音|羅馬音|譯者|校對|來源|出處|轉載|轉自|pv|mv|動畫|動画|映像|影像|插畫|插画|繪師|イラスト|illust(?:ration|rator)?|mix|mixing|master(?:ing)?|movie|調教|調聲|伴奏|監督|guitar|bass|drums?|piano|lyrics?|music|vocals?|arrange(?:ment)?|composer|composed by|lyricist|translat(?:ion|or|ed by)|source|singer|artist|title|歌名|曲名)\s*[】\])）]?\s*([:：／/=＝]|by\b|$)/i;
  const SECTION = /^[\[【(（<＜]?\s*(verse|chorus|bridge|intro|outro|hook|pre-?chorus|interlude|refrain|rap|repeat|instrumental|間奏|前奏|尾奏|副歌|主歌|導歌|くりかえし|繰り返し|※?\s*(くりかえし|繰り返し|repeat))\s*\d*\s*(:|：|[x×]\s*\d+)?\s*[\]】)）>＞]?$/i;
  const ROMA = /^(?:(?:[kgsztdnhbpmyrwfjvl]|sh|ch|ts|ky|gy|sy|zy|ty|ny|hy|by|py|my|ry|dz|dj|([kgsztdhbpmrwfj])\1|ssh|tch|cch|kky|ppy)?(?:[aiueoāīūēō]|n(?![aiueoy])|m(?=[bp]))+)+$/i;
  const isRomaji = t => { const w = t.toLowerCase().replace(/[^a-zāīūēō\s'-]/g, ' ').replace(/['-]/g, '').split(/\s+/).filter(Boolean); return w.length > 1 && /^[\x20-\x7eāīūēōĀĪŪĒŌ’‘“”…]+$/.test(t) && w.filter(x => ROMA.test(x)).length / w.length > .85; };
  const isNoise = t => CREDIT.test(t) || SECTION.test(t) || /^(https?:|www\.)/i.test(t) || !/[\p{L}\p{N}]/u.test(t);
  function tidyLines(lines) {
    const L = lines.map(x => x.replace(/[\u200b\ufeff]/g, '').replace(/\u3000+/g, ' ').trim()).filter(x => x && !isNoise(x)), ja = L.some(isForeign);
    return L.filter((x, i) => !(ja && isRomaji(x) && (isForeign(L[i - 1] || '') || isForeign(L[i + 1] || '') || isRomaji(L[i - 1] || '') || (isHanOnly(L[i - 1] || '') && isForeign(L[i - 2] || '')))));
  }
  // 整頁複製時會混進選單、留言：日文行最密集的那一段才是歌詞
  function lyricBlock(lines) {
    const L = lines.map(x => x.trim()).filter(Boolean), at = L.map((x, i) => isForeign(x) && !CREDIT.test(x) ? i : -1).filter(i => i >= 0); if (at.length < 6 || L.length < 60) return lines;
    const G = []; for (const i of at) { const g = G.at(-1); if (g && i - g.at(-1) <= 6) g.push(i); else G.push([i]); }
    // 逐行對照（日／羅馬／中）最像歌詞；清單標題後面不會規律地接中文或羅馬拼音
    const score = g => g.filter(i => isRomaji(L[i + 1] || '') || (isHanOnly(L[i + 1] || '') && L[i + 1].length > 1)).length * 2 + g.length, best = G.reduce((a, b) => score(b) > score(a) ? b : a);
    if (best.length < 6 || score(best) < best.length * 1.6) return lines; let end = best.at(-1); if (isRomaji(L[end + 1] || '')) end++; if (isHanOnly(L[end + 1] || '')) end++;
    return L.slice(best[0], end + 1);
  }
  function parsePlain(text) {
    let L = tidyLines(lyricBlock(text.split('\n'))); if (!L.length) return [];
    { const f = L.findLastIndex(isForeign), rest = L.slice(f + 2); if (f > 3 && rest.some(x => x.length > 12 || /翻譯|翻译|問題|轉載|转载|留言|感謝|謝謝|請告知/.test(x))) L = L.slice(0, f + 2); }   // 譯者後記
    if (L.some(x => x.includes('\t'))) return L.map(x => { const [a, ...b] = x.split('\t'); return cue(null, null, a.trim(), b.join(' ').trim()); });
    if (zhOnly(L)) return L.map(x => cue(null, null, '', x));
    // 整段原文之後接整段中文
    const cut = L.findIndex((x, i) => i && L.slice(i).every(y => !isForeign(y)) && isHanOnly(x) && L.slice(0, i).filter(isHanOnly).length <= i * .15);
    if (cut > 2 && cut === L.length - cut) return L.slice(0, cut).map((x, i) => cue(null, null, x, L[cut + i]));
    const paired = L.filter(isHanOnly).length / L.length >= .3, out = [];
    for (let i = 0; i < L.length; i++) {
      if (paired && i + 1 < L.length && isHanOnly(L[i + 1])) { out.push(cue(null, null, L[i], L[i + 1])); i++; }
      else out.push(cue(null, null, L[i], ''));
    }
    return out;
  }
  function parse(text) {
    text = String(text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/[\u00a0\u2002-\u200a\u202f]/g, ' ');
    if (/-->/.test(text)) return parseBlocks(text);
    if (/\[\d+:\d+/.test(text)) return parseLrc(text);
    return parsePlain(text);
  }

  /* ---------- YouTube 標題 → 歌名、原唱 ---------- */
  const videoId = u => (String(u).match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/) || (/^[\w-]{11}$/.test(String(u).trim()) ? [0, u.trim()] : []))[1] || null;
  const TAG = /歌ってみた|うたってみた|弾いてみた|cover|カバー|翻唱|MV|M\/V|music\s*video|official|公式|lyrics?|歌詞|字幕|オリジナル|original|full|short|ver\.?|version|remaster|live|切り抜き|中文|中字|HD|4K|予告|先行/i;
  function parseTitle(title, channel = '') {
    let t = String(title).normalize('NFKC').replace(/\s+/g, ' ').trim(), orig = [];
    const quoted = [...t.matchAll(/[「『]([^」』]+)[」』]/g)].map(m => m[1].trim()).filter(x => !TAG.test(x));
    const co = t.match(/(?:cover(?:ed)?(?:\s+by)?|原曲|original)\s*[-:：\/]\s*([^\[\](){}【】\/|]+)/i); if (co && !/covered?\s+by/i.test(co[0])) orig.push(co[1].trim());
    t = t.replace(/[【\[({〔][^】\])}〕]*[】\])}〕]/g, ' ').replace(/#\S+/g, ' ').replace(/\b(?:covered\s+by|feat\.?|ft\.?)\s.*$/i, ' ');
    const part = t.split(/\s*[\/|｜]\s*|\s+[-–—~〜]\s+/).map(x => x.replace(/(?:^|\s)(?:cover|カバー|翻唱|MV|M\/V|official|music video|歌ってみた)(?=\s|[-:：]|$).*$/i, '').replace(/[「『」』]/g, '').trim()).filter(x => x && !/^(?:cover|mv|official)$/i.test(x));
    const songs = [...new Set([...quoted, ...part])].filter(x => x.length <= 60).slice(0, 3), people = part.slice(1).flatMap(x => x.split(/\s*[×xX&＆,、]\s*/)).map(x => x.trim()).filter(x => x.length > 1);
    return { songs, original: orig[0] || '', singers: [...new Set([...people, String(channel).replace(/\s*(ch\.?|channel|チャンネル|official).*$/i, '').trim()])].filter(Boolean).slice(0, 4) };
  }
  // 「ブラッディ・グルービー」和「BLOODY GROOVY」的子音骨架都是 brdgrb，用來認出同一首歌的不同寫法
  const ROW = { k: 'カキクケコヶヵ', g: 'ガギグゲゴ', s: 'サシスセソ', z: 'ザジズゼゾヂヅ', t: 'タチツテト', d: 'ダデド', n: 'ナニヌネノン', h: 'ハヒヘホ', f: 'フ', b: 'バビブベボヴ', p: 'パピプペポ', m: 'マミムメモ', r: 'ラリルレロ', w: 'ワヲ' };
  function skeleton(t) {
    const s = t.normalize('NFKC').toLowerCase().replace(/[\u3041-\u3096]/g, x => String.fromCharCode(x.charCodeAt(0) + 96));
    const lat = s.replace(/ph/g, 'f').replace(/[ck]h?|q/g, 'k').replace(/sh/g, 's').replace(/th/g, 's').replace(/x/g, 'ks').replace(/l/g, 'r').replace(/v/g, 'b').replace(/j/g, 'z');
    return [...lat].map(ch => { for (const k in ROW) if (ROW[k].includes(ch)) return k; return /[bdfghkmnprstwz]/.test(ch) ? ch : ''; }).join('').replace(/(.)\1+/g, '$1');
  }
  const plain = t => t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  function sameSong(a, b) { const x = plain(a), y = plain(b); if (!x || !y) return 0; if (x === y) return 3; if (x.length > 2 && y.length > 2 && (x.includes(y) || y.includes(x))) return 2; const p = skeleton(a), q = skeleton(b); return p.length > 3 && p === q && !/[\u3400-\u9fff]/.test(a + b) ? 2 : 0; }

  /* ---------- 錄音對回影片時間 ----------
     samples: 每隔一小段記下 { r: 錄音秒數, v: 影片秒數, on: 正在播 }。緩衝、廣告時影片不動，那段錄音不要 */
  function stitch(samples) {
    const runs = []; let cur = null;
    for (let k = 1; k < samples.length; k++) {
      const a = samples[k - 1], b = samples[k], ok = a.on && b.on && Math.abs((b.v - a.v) - (b.r - a.r)) < .2 && b.v > a.v;
      if (!ok) { cur = null; continue; } if (cur && Math.abs((b.v - b.r) - cur.d[0]) > .35) cur = null; if (!cur) runs.push(cur = { r0: a.r, r1: b.r, d: [a.v - a.r] }); cur.r1 = b.r; cur.d.push(b.v - b.r);
    }
    return runs.filter(x => x.r1 - x.r0 > .4).map(x => { const d = [...x.d].sort((p, q) => p - q); return { from: x.r0, to: x.r1, shift: r3(d[d.length >> 1]) }; });
  }

  /* ---------- 聽寫 ---------- */
  // 只把有人聲的地方切成一段一段（最長 max 秒，切在最安靜處）
  function voiceSpans(voice, { th = .02, join = 1.2, pad = .3, max = 27, min = .6 } = {}) {
    const { v, step } = voice, out = []; let a = -1;
    for (let k = 0; k <= v.length; k++) { const on = k < v.length && v[k] > th; if (on && a < 0) a = k; if (!on && a >= 0) { const s = a * step, e = k * step, p = out.at(-1); if (p && s - p[1] < join) p[1] = e; else out.push([s, e]); a = -1; } }
    const end = v.length * step, cut = ([s, e]) => { if (e - s <= max) return [[s, e]]; let b = 0, lo = 1e9; for (let t = s + max * .55; t < s + max; t += step) { const q = v[Math.round(t / step)]; if (q < lo) { lo = q; b = t; } } return [[s, b], ...cut([b, e])]; };
    return out.filter(([s, e]) => e - s >= min).map(([s, e]) => [Math.max(0, s - pad), Math.min(end, e + pad)]).flatMap(cut).map(x => x.map(r3));
  }
  // 語音模型在沒聲音或聽不懂時常編出來的句子
  const GHOST = /^(ご視聴|ご清聴|チャンネル登録|高評価|字幕|翻訳|次回|お疲れ様でした|おやすみなさい$|thank(s| you) (for|so)|please subscribe|subtitles? by|視聴してくれて|최종|구독|시청해)/i;
  function tidyDictation(segs) {
    const out = [];
    for (const g of segs) {
      let t = g.text.replace(/[♪♫♬～]+|\(.*?\)|（.*?）|\[.*?\]|【.*?】/g, ' ').replace(/\s+/g, ' ').trim(); if (!/[\p{L}]/u.test(t) || GHOST.test(t)) continue;
      t = t.replace(/(.{1,12}?)\1{4,}/gu, '$1$1$1'); const p = out.at(-1); if (p && p.text === t && g.s - p.e < .2 && out.at(-2)?.text === t) continue;
      const parts = []; for (const x of t.split(/(?<=[。！？!?])|\s*[、，,]\s*(?=.{6})/u).map(x => x.trim()).filter(Boolean)) { const w = x.split(' '); let cur = ''; for (const y of w) { if (cur && (cur + y).length > (/[a-z]/i.test(cur + y) ? 42 : 16)) { parts.push(cur); cur = y; } else cur = cur ? cur + ' ' + y : y; } if (cur) parts.push(cur); }
      const n = parts.reduce((a, x) => a + x.length, 0); let s = g.s; for (const x of parts) { const e = s + (g.e - g.s) * x.length / n; out.push({ text: x.replace(/[。、，]$/, ''), s: r3(s), e: r3(Math.max(s + .3, e)) }); s = e; }
    }
    return out;
  }

  const LABEL = { heard: '聽寫的，請核對文字', absent: '這首歌好像沒唱這句', soft: '時間不太確定，請聽一次', lost: '還沒有時間', order: '順序在前一句之前', overlap: '和前一句重疊', short: '顯示不到 0.5 秒', fast: '字太多，來不及讀', est: '時間是估算的', nozh: '缺中文' };
  function issues(cues, i) {
    const c = cues[i], out = [];
    if (!timed(c)) out.push(c.absent ? 'absent' : 'lost');
    else {
      let p = i - 1; while (p >= 0 && !timed(cues[p])) p--;
      if (p >= 0) { if (c.s < cues[p].s - .001) out.push('order'); else if (c.s < cues[p].e - .02) out.push('overlap'); }
      const d = c.e - c.s;
      if (d < .5) out.push('short'); else if (c.zh.replace(/\s/g, '').length / d > 10) out.push('fast');
      if (c.est) out.push('est'); if (c.soft) out.push('soft');
    }
    if (c.dict) out.push('heard'); if (!c.zh.trim()) out.push('nozh');
    return out;
  }

  // 平移：one 只動這句、after 這句和之後、all 全部。時間不會小於 0
  function shift(cues, i, d, scope) {
    const hit = (c, j) => timed(c) && (scope === 'all' || (scope === 'after' ? j >= i : j === i));
    const min = Math.min(...cues.filter(hit).map(c => c.s)); if (!Number.isFinite(min)) return cues;
    d = Math.max(d, -min);
    return cues.map((c, j) => hit(c, j) ? { ...c, s: r3(c.s + d), e: r3(c.e + d), est: scope === 'one' ? false : c.est } : c);
  }

  /* 「現在唱到第 i 句」：把這句釘在 t，前後沒確認過的句子跟著調整。
     兩邊都有確認過的句子時按比例伸縮，只有一邊時整段平移；確認過的句子永遠不動 */
  function pin(cues, i, t) {
    const c = cues[i], out = cues.map(x => ({ ...x })); t = Math.max(0, t);
    if (!timed(c)) { const n = cues.slice(i + 1).find(timed), len = Math.min(5, Math.max(1.2, (c.src || c.zh).length * .25)); Object.assign(out[i], { s: r3(t), e: r3(n && n.s > t + .4 ? Math.min(t + len, n.s - .03) : t + len) }); }
    else {
      let a = i - 1, b = i + 1; while (a >= 0 && !(cues[a].ok && timed(cues[a]))) a--; while (b < cues.length && !(cues[b].ok && timed(cues[b]))) b++;
      const A = cues[a], B = cues[b], d = t - c.s;
      const left = x => A && c.s > A.s && t > A.s ? A.s + (x - A.s) * (t - A.s) / (c.s - A.s) : x + d, right = x => B && B.s > c.s && B.s > t ? B.s - (B.s - x) * (B.s - t) / (B.s - c.s) : x + d;
      for (let k = Math.max(0, a + 1); k < Math.min(cues.length, b); k++) { const x = cues[k]; if (!timed(x)) continue; if (k === i) { out[k].s = r3(t); out[k].e = r3(Math.max(t + .3, right(x.e))); continue; } const f = k < i ? left : right, s = f(x.s), e = f(x.e); if (e <= .05) { out[k].s = out[k].e = null; continue; } out[k].s = r3(Math.max(0, s)); out[k].e = r3(Math.max(Math.max(0, s) + .1, e)); }
      const p = out[i - 1]; if (p && timed(p) && p.e > t && p.s < t - .1) p.e = r3(t - .03);
    }
    Object.assign(out[i], { ok: true, est: false, soft: false, absent: false }); return out;
  }
  // 依時間排好；沒有時間的句子跟著它原本的前一句
  function sortCues(cues) { let last = -1; const k = cues.map((c, i) => { if (timed(c)) last = c.s; return [timed(c) ? c.s : last, timed(c) ? 0 : 1, i]; }); return cues.map((_, i) => i).sort((a, b) => k[a][0] - k[b][0] || k[a][1] - k[b][1] || a - b).map(i => cues[i]); }

  /* 把自動對時間的結果（align.js 的 settle）變成字幕。重複唱的段落會多出一份；沒唱的留著、標出來 */
  function applyAlign(cues, map, res) {
    const used = new Set(), out = []; const flag = h => ({ ok: h === 'pin', est: h === 'guess', soft: h === 'soft', absent: false });
    for (const r of res.rows) { const i = map[r.i], c = cues[i], own = !used.has(i) && c.ok && timed(c), x = own ? { ...c } : { ...c, s: r.s, e: r.e, ...flag(r.how) }; if (used.has(i)) { Object.assign(x, cue(r.s, r.e, c.src, c.zh, { mt: c.mt, dict: c.dict, ...flag(r.how) })); x.again = true; } used.add(i); out.push(x); }
    cues.forEach((c, i) => { if (used.has(i)) return; let at = 0; for (let k = i - 1; k >= 0; k--) { const j = out.findIndex(x => x.id === cues[k].id); if (j >= 0) { at = j + 1; break; } } out.splice(at, 0, { ...c, s: null, e: null, ok: false, est: false, soft: false, absent: map.includes(i) }); });
    return out;
  }

  // 把夾在兩句之間、沒有時間的句子，依字數分配到空檔裡（標成估算，等人確認）
  function fillGaps(cues, duration) {
    const out = cues.map(c => ({ ...c })); let filled = 0, skipped = 0;
    for (let i = 0; i < out.length; i++) {
      if (timed(out[i])) continue;
      let j = i; while (j < out.length && !timed(out[j])) j++;
      const from = i ? out[i - 1].e : 0, to = j < out.length ? out[j].s : duration, run = out.slice(i, j);
      const w = run.map(c => Math.max(2, (c.src || c.zh).replace(/\s/g, '').length)), sum = w.reduce((a, b) => a + b, 0), gap = .08;
      const room = (to ?? 0) - from - gap * (run.length + 1);
      if (room / run.length < .5) skipped += run.length;
      else { let t = from + gap; run.forEach((c, k) => { const d = room * w[k] / sum; c.s = r3(t); c.e = r3(t + Math.min(d, 7)); c.est = true; c.ok = false; t += d + gap; filled++; }); }
      i = j - 1;
    }
    return { cues: out, filled, skipped };
  }

  // 音量包絡（每秒 rate 格）裡，離 t 最近且最明顯的「突然變大聲」
  function onset(env, rate, t, reach = .8) {
    const mean = (a, b) => { a = Math.max(0, Math.round(a)); b = Math.min(env.length, Math.round(b)); let s = 0; for (let i = a; i < b; i++) s += env[i]; return b > a ? s / (b - a) : 0; };
    const c = t * rate, w = reach * rate; let best = null, score = 0;
    for (let i = Math.max(1, Math.round(c - w)); i <= Math.min(env.length - 2, c + w); i++) {
      const rise = mean(i, i + .09 * rate) - mean(i - .14 * rate, i), v = rise * (1 - .5 * Math.abs(i - c) / w);
      if (v > score) { score = v; best = i; }
    }
    return best != null && score > .03 ? r3(best / rate) : null;
  }

  function split(c, at) {
    const f = Math.min(.9, Math.max(.1, timed(c) ? (at - c.s) / (c.e - c.s) : .5));
    const cut = t => { if (!t) return ['', '']; const sp = [...t.matchAll(/[\s、，。]+/g)].map(m => m.index + m[0].length).filter(x => x < t.length); const want = t.length * f;
      const k = sp.length ? sp.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a) : Math.max(1, Math.round(want)); return [t.slice(0, k).trim(), t.slice(k).trim()]; };
    const [a1, a2] = cut(c.src), [b1, b2] = cut(c.zh), m = timed(c) ? r3(c.s + (c.e - c.s) * f) : null;
    return [{ ...c, e: m, src: a1, zh: b1, ok: false }, cue(m, c.e, a2, b2, { mt: c.mt })];
  }
  const merge = (a, b) => ({ ...a, s: timed(a) ? a.s : b.s, e: timed(b) ? b.e : a.e, src: [a.src, b.src].filter(Boolean).join(' '), zh: [a.zh, b.zh].filter(Boolean).join(' '), ok: false, mt: a.mt || b.mt });

  function exportAs(cues, type, content) {
    const body = c => (content === 'zh' ? [c.zh || c.src] : content === 'src' ? [c.src || c.zh] : [c.src, c.zh]).filter(Boolean);
    const l = cues.filter(c => timed(c) && body(c).length).sort((a, b) => a.s - b.s);
    if (type === 'lrc') return l.flatMap((c, i) => { const t = x => `[${fmt(x, '.', 2, false)}]`, end = !l[i + 1] || l[i + 1].s - c.e > 1; return [...body(c).map(x => t(c.s) + x), ...(end ? [t(c.e)] : [])]; }).join('\n') + '\n';
    const sep = type === 'srt' ? ',' : '.';
    const b = l.map((c, i) => `${i + 1}\n${fmt(c.s, sep)} --> ${fmt(c.e, sep)}\n${body(c).join('\n')}\n`).join('\n');
    return type === 'vtt' ? 'WEBVTT\n\n' + b : b;
  }
  return { videoId, parseTitle, skeleton, sameSong, stitch, voiceSpans, tidyDictation, lyricBlock, pin, sortCues, applyAlign, tidyLines, isRomaji, cue, parse, parseTime, fmt, timed, issues, LABEL, shift, fillGaps, onset, split, merge, exportAs, r3 };
})();
if (typeof module !== 'undefined') module.exports = Core;
