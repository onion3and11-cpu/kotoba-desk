/* Kotoba 對時核心：把「每 0.02 秒聽到什麼音」和歌詞讀音配起來。純函式，可在 Worker、網頁、Node 使用。
   和舊引擎最大的不同：歌詞可以有沒唱到的句子、歌可以把副歌再唱一次，也可以唱歌詞裡沒有的東西。 */
function alignFactory() {
  const V = 'PAD UNK SOS EOS a i u e o I U k g s z t d n h b p m y r w f j v N cl sh ch ts ky gy hy by py my ny ry fy dy kw gw pau sil'.split(' ');
  const ID = Object.fromEntries(V.map((x, i) => [x, i])), W = V.length, VOW = 'aiueo';

  /* ---------- 讀音 → 音素 ---------- */
  const K = {}; const row = (c, s) => [...s].forEach((k, i) => { if (k !== '　') K[k] = [c, VOW[i]]; });
  row('', 'あいうえお'); row('k', 'かきくけこ'); row('g', 'がぎぐげご'); row('s', 'さ　すせそ'); row('z', 'ざ　ずぜぞ'); row('t', 'た　　てと'); row('d', 'だ　　でど'); row('n', 'なにぬねの'); row('h', 'はひ　へほ'); row('b', 'ばびぶべぼ'); row('p', 'ぱぴぷぺぽ'); row('m', 'まみむめも'); row('r', 'らりるれろ'); row('y', 'や　ゆ　よ'); row('w', 'わ　　　　'); row('', 'ゎゐ　ゑを');
  K['し'] = ['sh', 'i']; K['じ'] = K['ぢ'] = ['j', 'i']; K['ち'] = ['ch', 'i']; K['つ'] = ['ts', 'u']; K['づ'] = ['z', 'u']; K['ふ'] = ['f', 'u']; K['ゔ'] = ['v', 'u']; K['ゎ'] = ['w', 'a']; K['ゕ'] = K['ゖ'] = ['k', 'a'];
  const PAL = { k: 'ky', g: 'gy', sh: 'sh', j: 'j', ch: 'ch', n: 'ny', h: 'hy', b: 'by', p: 'py', m: 'my', r: 'ry', f: 'fy', d: 'dy', t: 'ch', v: 'by' };
  const GLIDE = { う: 'w', い: 'y', く: 'kw', ぐ: 'gw' }, LOAN = 'ふてでとどしじちつゔすず';
  const hira = t => t.normalize('NFKC').replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
  function kanaPhones(text) {
    const s = hira(text), out = []; let last = '', prev = '';
    for (const ch of s) {
      const y = 'ゃゅょ'.indexOf(ch), v = 'ぁぃぅぇぉ'.indexOf(ch), vow = v >= 0 ? VOW[v] : '';
      if (ch === 'ん') { out.push('N'); last = ''; }
      else if (ch === 'っ') { last = ''; }                        // 促音沒有聲音，交給空白處理
      else if ('ー〜~－'.includes(ch)) { if (last) out.push(last); }
      else if (y >= 0) { const c = out.length > 1 && last && PAL[out.at(-2)]; if (c) out.splice(-2, 2, c, 'auo'[y]); else out.push('y', 'auo'[y]); last = 'auo'[y]; }
      else if (v >= 0) { if (last && last !== vow && GLIDE[prev]) { out.splice(prev === 'う' || prev === 'い' ? -1 : -2, 2, GLIDE[prev], vow); } else if (last && last !== vow && LOAN.includes(prev)) out[out.length - 1] = vow; else out.push(vow); last = vow; }
      else if (K[ch]) { const [c, w] = K[ch]; if (c) out.push(c); out.push(w); last = w; }
      prev = ch;
    }
    return out;
  }
  const ARPA = { AA: 'a', AE: 'a', AH: 'a', AO: 'o', AW: 'a u', AY: 'a i', EH: 'e', ER: 'a', EY: 'e i', IH: 'i', IY: 'i', OW: 'o', OY: 'o i', UH: 'u', UW: 'u', B: 'b', CH: 'ch', D: 'd', DH: 'z', F: 'f', G: 'g', HH: 'h', JH: 'j', K: 'k', L: 'r', M: 'm', N: 'n', NG: 'N', P: 'p', R: 'r', S: 's', SH: 'sh', T: 't', TH: 's', V: 'b', W: 'w', Y: 'y', Z: 'z', ZH: 'j' };
  function englishPhones(arpa, kanaStyle) {
    const a = arpa.replace(/\d/g, '').split(' ').filter(Boolean).flatMap(p => (ARPA[p] || '').split(' ')).filter(Boolean), out = [];
    a.forEach((p, i) => { const nx = a[i + 1], v = x => x && VOW.includes(x); if (p === 'n' && !v(nx)) out.push('N'); else if (p === 'r' && !v(nx)) { if (kanaStyle && i && !v(a[i - 1])) out.push('r', 'u'); else if (kanaStyle) out.push('a'); } else { out.push(p); if (kanaStyle && !v(p) && p !== 'N' && p !== 'y' && p !== 'w' && !v(nx)) out.push(p === 't' || p === 'd' ? 'o' : p === 'ch' || p === 'j' ? 'i' : 'u'); } });
    return out;
  }
  const KI = 'k k n t t r m p p s s _ ch ch ch k t p h'.split(' '), KV = 'a,e,y a,y e,o,e,y o,y e,o,w a,w e,w e,y o,u,w o,w e,w i,y u,u,u i,i'.split(',');
  const koreanPhones = w => [...w].flatMap(c => { const n = c.charCodeAt(0) - 0xac00; if (n < 0 || n > 11171) return []; const f = n % 28, out = KI[Math.floor(n / 588)]; return [...(out === '_' ? [] : [out]), ...KV[Math.floor(n / 28) % 21].split(' '), ...([4, 16, 21, 5, 6, 10].includes(f) ? ['N'] : f === 8 ? ['r'] : [])]; });

  // 歌詞裡常被唱成別種讀音的字；由聲音決定用哪一個
  const ALT = { 明日: 'あす あした', 私: 'わたし あたし わたくし', 君: 'きみ', 僕: 'ぼく', 夜: 'よる よ', 何: 'なに なん', 永遠: 'えいえん とわ', 宇宙: 'うちゅう そら', 運命: 'うんめい さだめ', 身体: 'からだ しんたい', 理由: 'りゆう わけ', 瞬間: 'しゅんかん とき', 時代: 'じだい とき', 未来: 'みらい あす', 行く: 'いく ゆく', 行こ: 'いこ ゆこ', 行き: 'いき ゆき', 良い: 'いい よい', 他: 'ほか た', 側: 'そば がわ', 傍: 'そば', 後: 'あと のち ご', 一人: 'ひとり', 二人: 'ふたり', 独り: 'ひとり', 今日: 'きょう', 昨日: 'きのう さくじつ', 描い: 'えがい かい', 描く: 'えがく かく', 描き: 'えがき かき', 抱い: 'だい いだい', 抱く: 'だく いだく', 抱き: 'だき いだき', 空: 'そら から', 間: 'あいだ ま', 家: 'いえ うち', 本気: 'ほんき まじ', 言う: 'いう ゆう', 言っ: 'いっ ゆっ', 現実: 'げんじつ いま', 世界: 'せかい', 声: 'こえ', 音: 'おと ね', 色: 'いろ', 中: 'なか じゅう', 日々: 'ひび', 生命: 'いのち せいめい', 故郷: 'ふるさと こきょう', 大人: 'おとな', 貴方: 'あなた', 貴女: 'あなた', 彼方: 'かなた', 何処: 'どこ', 此処: 'ここ', 其処: 'そこ', 如何: 'どう いかが', 何時: 'いつ なんじ', 何故: 'なぜ', 夢中: 'むちゅう', 笑顔: 'えがお', 地球: 'ちきゅう ほし', 都会: 'とかい まち', 石: 'いし せき', 音色: 'ねいろ おんしょく', 今: 'いま', 人: 'ひと にん', 日: 'ひ にち', 時: 'とき じ', 上: 'うえ じょう', 下: 'した もと', 月: 'つき げつ', 風: 'かぜ ふう', 花: 'はな か', 星: 'ほし せい', 心: 'こころ しん', 手: 'て しゅ', 目: 'め もく', 涙: 'なみだ', 歌: 'うた か', 道: 'みち どう', 朝: 'あさ ちょう', 光: 'ひかり こう', 町: 'まち ちょう', 街: 'まち がい', 生: 'せい なま', 誰: 'だれ たれ', 灯: 'あかり ひ', 灯り: 'あかり', 火: 'ひ か', 海: 'うみ かい', 十: 'じゅう' };

  /* words(text) → [{ surface, reading }]，由外面的斷詞器提供；english(word) → [ARPABET…]
     回傳幾種可能的音素串；讀不出來的字會略過並列在 unread，不會讓整句作廢 */
  function lineVariants(text, words, english, max = 4) {
    let t = text.normalize('NFKC').replace(/[※△☆★◎●○■□◆◇♪♬*#]+/g, ' ');
    t = t.replace(/([\u3400-\u9fff々A-Za-z0-9]+)[(（〈《]([\u3040-\u30ffー]+)[)）〉》]/g, ' $2 ');   // 宇宙(そら) → そら
    const parts = [], unread = [];
    for (const seg of t.split(/([A-Za-z]+(?:['’][A-Za-z]+)*|[\uac00-\ud7af]+)/)) {
      if (!seg) continue;
      if (/^[A-Za-z]/.test(seg)) { const e = english?.(seg.toLowerCase().replace('’', "'")) || []; if (e.length) parts.push([englishPhones(e[0], true), englishPhones(e[0], false)]); else { const r = kanaPhones(romaji(seg)); if (r.length) parts.push([r]); else unread.push(seg); } }
      else if (/^[\uac00-\ud7af]/.test(seg)) parts.push([koreanPhones(seg)]);
      else for (const w of words(seg)) {
        const alt = ALT[w.surface]?.split(' ') || [], r = [w.reading, ...alt].filter(x => x && !/[\u3400-\u9fff々]/.test(x)).map(kanaPhones).filter(x => x.length);
        const u = r.filter((x, i) => r.findIndex(y => y.join() === x.join()) === i); if (u.length) parts.push(u); else if (/[^\u3040-\u30ffー\P{L}]|\p{N}/u.test(w.surface)) unread.push(w.surface);
      }
    }
    const pick = f => { const o = parts.flatMap((p, i) => f(p, i)), z = []; for (const x of o) if (!(VOW.includes(x) && z.at(-1) === x)) z.push(x); return z.map(x => ID[x]).filter(x => x > 3); };
    const out = [pick(p => p[0])]; if (parts.some(p => p.length > 1)) { if (/[A-Za-z]/.test(t)) out.push(pick(p => p.at(-1))); parts.forEach((p, i) => p.slice(1).forEach(alt => out.push(pick((q, j) => j === i ? alt : q[0])))); }
    return { variants: out.filter((x, i) => x.length > 1 && out.findIndex(y => y.join() === x.join()) === i).slice(0, max), unread };
  }
  function romaji(w) { const m = { kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ', sha: 'しゃ', shu: 'しゅ', sho: 'しょ', shi: 'し', cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', chi: 'ち', tsu: 'つ', nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ', rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ', hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ', gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ', bya: 'びゃ', byu: 'びゅ', byo: 'びょ', ja: 'じゃ', ju: 'じゅ', jo: 'じょ', ji: 'じ', fu: 'ふ' };
    for (const [c, s] of Object.entries({ '': 'あいうえお', k: 'かきくけこ', g: 'がぎぐげご', s: 'さしすせそ', z: 'ざじずぜぞ', t: 'たちつてと', d: 'だぢづでど', n: 'なにぬねの', h: 'はひふへほ', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', m: 'まみむめも', r: 'らりるれろ', l: 'らりるれろ', y: 'や　ゆ　よ', w: 'わ　　　を', v: '　　ゔ　　', f: '　　ふ　　' })) [...s].forEach((k, i) => { if (k !== '　') m[c + VOW[i]] ??= k; });
    let o = '', s = w.toLowerCase(); while (s) { const k = [3, 2, 1].map(n => s.slice(0, n)).find(x => m[x]); if (k) { o += m[k]; s = s.slice(k.length); } else { if (s[0] === 'n') o += 'ん'; s = s.slice(1); } } return o; }

  /* ---------- 聲音機率整理 ---------- */
  // em: { data: Float32Array(frames×47) 模型原始輸出, frames, step, offset }
  function prepare(em, beta = 2.5, miss = 2) {
    const n = em.frames, lp = new Float32Array(n * W), quiet = new Float32Array(n);
    for (let t = 0; t < n; t++) {
      const o = t * W; let m = -1e9; for (let k = 0; k < W; k++) if (em.data[o + k] > m) m = em.data[o + k];
      let s = 0; for (let k = 0; k < W; k++) s += Math.exp(em.data[o + k] - m); const z = m + Math.log(s);
      for (let k = 0; k < W; k++) lp[o + k] = em.data[o + k] - z;
      lp[o + ID.i] = Math.max(lp[o + ID.i], lp[o + ID.I]); lp[o + ID.u] = Math.max(lp[o + ID.u], lp[o + ID.U]);
      const b = Math.max(lp[o], lp[o + ID.pau], lp[o + ID.sil], lp[o + ID.cl]); let top = -1e9; for (let k = 4; k < ID.pau; k++) if (k !== ID.cl && lp[o + k] > top) top = lp[o + k];
      const f = Math.max(b, top - beta); quiet[t] = b - f; for (let k = 0; k < W; k++) lp[o + k] = Math.max(-miss, lp[o + k] - f);   // 0 = 當成背景；聽漏一個音最多扣 miss
    }
    return { lp, quiet, frames: n, step: em.step, offset: em.offset || 0 };
  }

  /* ---------- 一次看整首 ---------- */
  // lines: [{ variants: [[音素 id…]…] }]；回傳依時間排好的 hits 與沒唱到的句子 missed
  function decode(pr, lines, opt = {}) {
    const { skip = 5, back = 17, hold = .01, from = 0, to = pr.frames } = opt, N = lines.length, T = to - from, NEG = -1e15;
    const chains = []; let S = 0; lines.forEach((l, i) => l.variants.forEach((v, k) => { chains.push({ i, k, v, o: S, n: v.length * 2 - 1 }); S += v.length * 2 - 1; }));
    if (!S || T < 2) return { hits: [], missed: lines.map((_, i) => i), score: 0 };
    if (S * T > 1.4e9) throw Error('歌詞或錄音太長，請先分成幾段。');
    const byLine = lines.map((_, i) => chains.filter(c => c.i === i)), bp = new Uint8Array(Math.ceil(S * T / 4)), fa = new Int16Array(T * (N + 1)), fj = new Int16Array(T * (N + 1)).fill(-1);
    // fa: -1 停在原地、-2 跳過前一句、>=0 第幾條鏈剛唱完　fj: 從別的位置跳過來
    let a = new Float32Array(S).fill(NEG), b = new Float32Array(S), F = new Float32Array(N + 1), G = new Float32Array(N + 1); for (let p = 0; p <= N; p++) F[p] = -skip * p;
    for (let t = 0; t < T; t++) {
      const o = (from + t) * W, q = pr.quiet[from + t] - hold, lp = pr.lp, base = t * S;
      for (const c of chains) {
        const v = c.v, s0 = c.o;
        for (let s = 0; s < c.n; s++) {
          let x = a[s0 + s], d = 0;
          if (s === 0) { if (F[c.i] > x) { x = F[c.i]; d = 3; } } else { if (a[s0 + s - 1] > x) { x = a[s0 + s - 1]; d = 1; } if (!(s & 1) && v[s >> 1] !== v[(s >> 1) - 1] && a[s0 + s - 2] > x) { x = a[s0 + s - 2]; d = 2; } }
          b[s0 + s] = x + (s & 1 ? q : lp[o + v[s >> 1]]); if (d) { const z = base + s0 + s; bp[z >> 2] |= d << ((z & 3) * 2); }
        }
      }
      const r = t * (N + 1);
      for (let p = 0; p <= N; p++) { let x = F[p], w = -1; if (p) { for (const c of byLine[p - 1]) { const e = a[c.o + c.n - 1]; if (e > x) { x = e; w = chains.indexOf(c); } } if (G[p - 1] - skip > x) { x = G[p - 1] - skip; w = -2; } } G[p] = x; fa[r + p] = w; }
      let m = NEG, mi = -1; for (let p = 0; p <= N; p++) if (G[p] > m) { m = G[p]; mi = p; }
      for (let p = 0; p <= N; p++) if (m - back > G[p]) { fj[r + p] = mi; F[p] = m - back; } else F[p] = G[p];   // 跳到任何一句（回到主歌、略過整段）都只扣一次
      [a, b] = [b, a];
    }
    const hits = []; let p = N, t = T - 1, jumped = false;
    while (t >= 0) {
      const r = t * (N + 1); if (!jumped && fj[r + p] >= 0) { p = fj[r + p]; jumped = true; continue; }
      jumped = false; let w = fa[r + p]; while (w === -2) { p--; w = fa[r + p]; } if (w === -1) { t--; continue; }
      const c = chains[w]; let s = c.n - 1; const span = c.v.map(() => ({ a: -1, b: -1, peak: -99 })); t--;
      for (; t >= 0;) { if (!(s & 1)) { const z = span[s >> 1]; z.a = t; if (z.b < 0) z.b = t + 1; z.peak = Math.max(z.peak, pr.lp[(from + t) * W + c.v[s >> 1]]); } const z = t * S + c.o + s, d = bp[z >> 2] >> ((z & 3) * 2) & 3; t--; if (d === 3) break; s -= d; }
      const at = f => pr.offset + (from + f) * pr.step, gain = span.reduce((x, z) => x + z.peak, 0) / span.length, good = span.filter(z => z.peak > 0).length / span.length;
      let gap = 0; for (let k = 1; k < span.length; k++) gap = Math.max(gap, (span[k].a - span[k - 1].b) * pr.step);
      hits.push({ i: c.i, k: c.k, s: at(span[0].a), e: at(span.at(-1).b), gain, good, gap, n: span.length }); p = c.i;
    }
    hits.reverse(); const seen = new Set(hits.map(h => h.i)); return { hits, missed: lines.map((_, i) => i).filter(i => !seen.has(i)), score: F[N] };
  }

  // 使用者確認過的句子當「釘子」，釘子之間各自重算，不會被動到
  // 每一格有多像人聲（0–1），前後 0.3 秒平滑
  function voiceOf(em) { const n = em.frames, r = new Float32Array(n), v = new Float32Array(n); for (let t = 0; t < n; t++) { const o = t * W; let m = -1e9, s = 0; for (let k = 0; k < W; k++) m = Math.max(m, em.data[o + k]); for (let k = 0; k < W; k++) s += Math.exp(em.data[o + k] - m); r[t] = 1 - (Math.exp(em.data[o] - m) + Math.exp(em.data[o + ID.pau] - m) + Math.exp(em.data[o + ID.sil] - m)) / s; } let a = 0; const w = 15; for (let t = -w; t < n; t++) { if (t + w < n) a += r[t + w]; if (t - w - 1 >= 0) a -= r[t - w - 1]; if (t >= 0) v[t] = Math.max(0, a / (2 * w + 1) - .02); } return { v, step: em.step, offset: em.offset || 0 }; }

  function alignAll(em, lines, pins = [], opt = {}) {
    const pr = em.lp ? em : prepare(em), fr = t => Math.max(0, Math.min(pr.frames, Math.round((t - pr.offset) / pr.step)));
    const out = { hits: [], missed: [] }; let i0 = 0, t0 = 0;
    for (const p of [...[...pins].sort((x, y) => x.i - y.i), null]) {
      const i1 = p ? p.i : lines.length, t1 = p ? fr(p.s) : pr.frames;
      if (i1 > i0) { const r = t1 - t0 > 5 ? decode(pr, lines.slice(i0, i1), { ...opt, from: t0, to: t1 }) : { hits: [], missed: lines.slice(i0, i1).map((_, k) => k) }; r.hits.forEach(h => out.hits.push({ ...h, i: h.i + i0 })); r.missed.forEach(m => out.missed.push(m + i0)); }
      if (p) { out.hits.push({ i: p.i, s: p.s, e: p.e, pin: true }); i0 = p.i + 1; t0 = Math.max(t0, fr(p.e)); }
    }
    const hits = relabel(out.hits, lines), seen = new Set(hits.map(h => h.i)); return { hits, missed: lines.map((_, i) => i).filter(i => !seen.has(i)) };
  }
  // 完全相同的句子（副歌）聽起來一樣：挑最順的編號，避免把第二段副歌誤當成第一段又唱一次
  function relabel(hits, lines) {
    const key = lines.map(l => l.variants[0]?.join() || ''), opts = hits.map(h => h.pin || !key[h.i] ? [h.i] : key.map((k, i) => k === key[h.i] ? i : -1).filter(i => i >= 0)); if (!hits.length) return hits;
    const step = (p, c) => c === p + 1 ? 0 : c > p ? 1 + Math.min(4, (c - p) * .2) : 8; let cost = opts[0].map(c => step(-1, c)), from = [];
    for (let k = 1; k < hits.length; k++) { const f = [], n = opts[k].map((c, x) => { let b = 1e9; opts[k - 1].forEach((p, y) => { const v = cost[y] + step(p, c); if (v < b) { b = v; f[x] = y; } }); return b; }); from.push(f); cost = n; }
    let x = cost.indexOf(Math.min(...cost)); const out = []; for (let k = hits.length - 1; k >= 0; k--) { out[k] = { ...hits[k], i: opts[k][x] }; if (k) x = from[k - 1][x]; } return out;
  }

  /* ---------- 第二輪：沒聽清楚的段落 ---------- */
  // 幾次聆聽（原速、放慢、加快）合成一份；ems 都在同一個時間格上
  function fuse(ems) { if (ems.length === 1) return ems[0]; const n = ems[0].frames, d = new Float32Array(n * W); for (const e of ems) for (let t = 0; t < n; t++) { const o = t * W; let m = -1e9, s = 0; for (let k = 0; k < W; k++) m = Math.max(m, e.data[o + k]); for (let k = 0; k < W; k++) s += Math.exp(e.data[o + k] - m); for (let k = 0; k < W; k++) d[o + k] += Math.exp(e.data[o + k] - m) / s / ems.length; } for (let i = 0; i < d.length; i++) d[i] = Math.log(d[i] + 1e-9); return { ...ems[0], data: d }; }
  // 在 from–to 之間，照順序替每一句都找位置；至少兩次聆聽位置一致才算 agree
  function forcer(ems, lines) {
    const all = [...(ems.length > 1 ? [fuse(ems)] : []), ...ems].map(e => prepare(e, 2.5, 5));
    return (list, from, to) => {
      const use = list.filter(i => lines[i].variants.length); if (!use.length) return null;
      const got = all.map(p => { const f = t => Math.max(0, Math.min(p.frames, Math.round((t - p.offset) / p.step))); return decode(p, use.map(i => lines[i]), { skip: 1e4, back: 1e5, from: f(from), to: f(to) }).hits; });
      if (got[0].length !== use.length) return null; const each = got.length > 1 ? got.slice(1) : got;
      return got[0].map((h, k) => ({ i: use[k], s: h.s, e: h.e, gain: h.gain, good: h.good, agree: each.filter(g => g.length === use.length && Math.abs(g[k].s - h.s) < .4).length >= Math.min(2, each.length) && ems.length > 1 }));
    };
  }

  /* ---------- 整理成可以直接用的時間 ----------
     old: 每句原本的時間（沒有就 null）；weight: 每句大約幾個音
     回傳 rows：{ i, s, e, how }，how = sure 很有把握 / soft 請聽一次 / guess 沒聽清楚，先估 / pin 使用者確認過
     absent：前後都對上了、中間卻沒有空間，應該是這個版本沒唱 */
  function settle(res, weight, old, duration, opt = {}) {
    const { sureGain = 1.05, sureGood = .72, softGain = .75, voice = null, force = null, spans = null } = opt, n = weight.length, r3 = x => Math.round(x * 1000) / 1000;
    const strong = h => h.pin || (h.gain >= sureGain && h.good >= sureGood && h.n >= 6 && h.gap < 4), H = res.hits.map(h => ({ ...h, how: h.pin ? 'pin' : strong(h) ? 'sure' : 'soft' }));
    const rates = H.filter(h => h.how === 'sure').map(h => (h.e - h.s) / weight[h.i]).sort((a, b) => a - b), rate = rates[rates.length >> 1] || .13;
    const ref = i => old?.[i]?.s; const pt = H.filter(h => h.how !== 'soft' && old?.[h.i]?.s != null), sl = pt.flatMap((x, k) => pt.slice(k + 1).filter(y => old[y.i].s - old[x.i].s > 20).map(y => (y.s - x.s) / (old[y.i].s - old[x.i].s))).sort((x, y) => x - y), tilt = sl[sl.length >> 1] || 1, slope = tilt > .85 && tilt < 1.18 ? tilt : 1;                                  // 原本時間可以拿來推前後距離，即使整份偏掉
    const expect = (i, a, b) => {                                  // 用前後定位點推測第 i 句大概在哪
      const sum = (x, y) => { let v = 0; for (let k = x; k < y; k++) v += weight[k]; return v; };
      if (a && b && a.i < i && i < b.i) { const oa = ref(a.i), ob = ref(b.i), o = ref(i); const f = o != null && oa != null && ob > oa ? (o - oa) / (ob - oa) : sum(a.i, i) / sum(a.i, b.i); return a.s + Math.max(0, Math.min(1, f)) * (b.s - a.s); }
      const p = a && a.i < i ? a : b && b.i > i ? b : null; if (!p) return null; const o = ref(i), op = ref(p.i); if (o != null && op != null) return p.s + (o - op) * slope;
      return p === a ? a.e + .15 + sum(a.i + 1, i) * rate * 1.1 : b.s - sum(i, b.i) * rate * 1.1;
    };
    const kept = H.filter((h, k) => { if (h.how !== 'soft') return true; if (force || spans) { const a = H.slice(0, k).findLast(x => x.how !== 'soft'), b = H.slice(k + 1).find(x => x.how !== 'soft'); if ((!a || a.i < h.i) && (!b || h.i < b.i)) return false; } if (h.gap >= 6) return false; const a = H.slice(0, k).findLast(x => x.how !== 'soft'), b = H.slice(k + 1).find(x => x.how !== 'soft'), t = expect(h.i, a, b); if (t == null) return h.gain >= softGain; const near = a && a.i < h.i ? a : b, room = near && ref(h.i) != null && ref(near.i) != null ? .8 : a && b && a.i < h.i && h.i < b.i ? Math.max(1.5, (b.s - a.s) * .2) : 3; return Math.abs(h.s - t) <= room * (h.gain >= softGain ? 1.5 : 1); });
    // 哪裡真的有人聲：估時間時跳過間奏
    const cum = voice && (() => { const c = new Float32Array(voice.v.length + 1); for (let k = 0; k < voice.v.length; k++) c[k + 1] = c[k] + voice.v[k]; return c; })(), idx = t => Math.max(0, Math.min(cum.length - 1, Math.round((t - voice.offset) / voice.step)));
    const loud = voice && (() => { const c = new Float32Array(voice.v.length + 1); for (let k = 0; k < voice.v.length; k++) c[k + 1] = c[k] + (voice.v[k] > .02 ? voice.step : 0); return c; })(), voiced = (from, to) => loud[idx(to)] - loud[idx(from)];
    const spread = (from, to, w) => { if (!cum) return null; const a = idx(from), b = idx(to), all = cum[b] - cum[a]; if (all * voice.step < .3) return null; const sum = w.reduce((x, y) => x + y, 0); let k = a, acc = 0; return w.map(x => { const goal = cum[a] + all * acc / sum + 1e-3; while (k < b && cum[k + 1] < goal) k++; acc += x; return voice.offset + k * voice.step; }); };
    const rows = [], absent = [], gone = new Set(), place = (list, from, to, a, b) => {
      if (!list.length) return; const need = list.reduce((x, i) => x + weight[i], 0) * rate, room = to - from, sung = cum ? voiced(from, to) : room;
      if (cum && !(a && b) && sung < need * .8) {                  // 開頭或結尾被剪掉：只留塞得下的那幾句
        let v = 0; const inn = [], seq = a ? list : [...list].reverse(); for (const i of seq) { v += weight[i] * rate; if (v > sung * 1.2) break; inn.push(i); }
        list.forEach(i => { if (!inn.includes(i) && !gone.has(i)) { gone.add(i); absent.push(i); } }); if (!a) inn.reverse(); list = inn; if (!list.length) return;
      } else if (sung < need * .45) { list.forEach(i => { if (!gone.has(i)) { gone.add(i); absent.push(i); } }); return; }
      if (spans) spans.push([from, to]);
      const found = force && sung > list.reduce((x, i) => x + weight[i], 0) * rate * .6 ? new Map((force(list, from, to) || []).map(f => [f.i, f])) : null;
      const byOld = list.map(i => { const t = ref(i) != null && ((a && ref(a.i) != null) || (b && ref(b.i) != null)) ? expect(i, a, b) : null; return t; });
      if (byOld.every(x => x != null) && byOld.every((x, k) => x >= (a ? Math.min(from, a.s + .6) : from) - .01 && x <= to && (!k || x > byOld[k - 1]))) list.forEach((i, k) => { const f = found?.get(i), hit = f && Math.abs(f.s - byOld[k]) < .8, s = hit ? f.s : byOld[k], nx = k + 1 < list.length ? byOld[k + 1] : to; if (hit) return rows.push({ i, s, e: f.e, how: 'soft', gain: f.gain, good: f.good }); rows.push({ i, s, e: Math.min(nx - .03, s + Math.max(.8, weight[i] * rate * 1.25)), how: 'guess' }); });
      else if (found?.size === list.length) list.forEach(i => { const f = found.get(i); rows.push({ i, s: f.s, e: f.e, how: f.agree ? 'soft' : 'guess', gain: f.gain, good: f.good }); });
      else { const w = list.map(i => weight[i]), at = b ? spread(from, to, w) : null; if (at && at.every((x, k) => !k || x > at[k - 1] + .3)) return list.forEach((i, k) => rows.push({ i, s: at[k], e: Math.min((at[k + 1] ?? to) - .02, at[k] + Math.max(.8, w[k] * rate * 1.5)), how: 'guess' }));
        const sum = w.reduce((x, y) => x + y, 0), use = Math.min(room, need * 1.8); let t = b && !a ? Math.max(from, to - use) : from; list.forEach((i, k) => { const d = use * w[k] / sum; if (d > .25) rows.push({ i, s: t + .02, e: t + d - .02, how: 'guess' }); t += d; }); }
    };
    const seen = new Set(kept.map(h => h.i)); let prev = null;
    for (const h of [...kept, null]) {
      const lo = prev ? prev.i + 1 : 0, hi = h ? h.i : n, list = []; for (let i = lo; i < hi; i++) if (!seen.has(i)) list.push(i);
      if (!prev || !h || h.i > prev.i) { const w = list.reduce((x, i) => x + weight[i], 0) * rate; if (h || !prev || cum || duration - prev.e > w * .45) place(list, prev ? prev.e + .05 : 0, h ? h.s : duration, prev, h); else list.forEach(i => absent.push(i)); list.forEach(i => seen.add(i)); }
      if (h) { rows.push(h); prev = h; }
    }
    rows.sort((x, y) => x.s - y.s);
    rows.forEach(x => { if (x.how !== 'pin') x.s = Math.max(0, x.how === 'guess' ? x.s : x.s - .06); });
    rows.forEach((x, k) => { if (x.how === 'pin') return; const nx = rows[k + 1]; let e = x.e + (x.how === 'guess' ? 0 : .35); if (nx) { if (nx.s - x.e < .7 && x.how !== 'guess') e = nx.s - .03; e = Math.min(e, nx.s - .03); } x.s = r3(x.s); x.e = r3(Math.max(x.s + .2, e)); });
    for (let i = 0; i < n; i++) if (!rows.some(x => x.i === i) && !absent.includes(i)) absent.push(i);
    return { rows: rows.map(({ i, s, e, how, gain, good }) => ({ i, s, e, how, gain, good })), absent: absent.sort((a, b) => a - b), rate };
  }
  return { settle, forcer, fuse, relabel, voiceOf, V, ID, W, hira, kanaPhones, englishPhones, koreanPhones, romaji, lineVariants, prepare, decode, alignAll };
}
if (typeof module !== 'undefined') module.exports = alignFactory();
