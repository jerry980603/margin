/* 單字的第二、三部分（2026-12-20，原本的「單字進階」2026-12-16 併進來）：s 一字多義、g 相似字＆同字根。設計見 data/單字進階/設計.md。
   只讀單字（V2）的字庫和進度（vs），不改它；自己的進度 X = { items: {key: 進度}, log: {日期: {a, c, sa, sc, sn, sm, ga, gc, gn, gm}} }，存在 Margin 的 vx/state。
   key：一字多義 "s|press::2"、相似字配對 "p|reserve|reverse"（兩個字照字母排）、字組裡的一個字 "g|tract|attract"。
   進度 st：1 明天、2 隔 3 天、3 隔 7 天、9 會了（不再出）。沒有進度的一字多義拿 V2 的進度當起點（state）。
   瀏覽器：window.VX；Node：require("./vocab-extra.js") */
(function (root) {
  "use strict";
  var DAY = 86400000, ROUND = 10, GAP = { 1: 1, 2: 3, 3: 7 };
  /* 每天幾題由使用者自己設（2026-12-20：「可以自己控制題數」）：到期的先，剩下的名額給新的；沒設過就用 DEF */
  var DEF = { s: 20, g: 10 }, STOP_DAYS = 4;   // 考前 4 天起不出新的，只複習到期的
  var CONF_MIN = 2;   // 單字裡選錯幾次以上才自動變成配對
  var V = null, BANK = [], PAIRS = [], PMAP = {}, GROUPS = {}, GLIST = [], SEC = { a: [], b: [] }, NB = {}, SKIP = [];

  function dayStart(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function inDays(now, n) { var d = new Date(dayStart(now)); d.setDate(d.getDate() + n); return d.getTime(); }
  function dateStr(t) { var d = new Date(t), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  function parseDate(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).getTime(); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  /* 題目和對照上的中文：拿掉含英文的括號（會洩題），其他照字庫 */
  function zhOf(zh) { return String(zh).replace(/[（(][^（()）]*[A-Za-z][^（()）]*[）)]/g, "").trim() || String(zh); }

  /* 一個字的基礎意思（有例句的第一個） */
  function senseOfWord(w) {
    var x = V.lookupWord(w);
    if (!x || x.w.toLowerCase() !== String(w).toLowerCase()) return null;
    for (var i = 0; i < x.senses.length; i++) { var s = V.sense(x.senses[i].id); if (s && s.s.ex.length) return s; }
    return null;
  }
  /* 兩個字能不能放在同一題：同詞性的意思有重疊（continual／continuous 都是「不斷的」）就看中文分不出來，不考 */
  function clash(s, T) { return s.e.s.some(function (x) { return x.p === T.p && V.overlap(V.termsOf(x.zh), T.terms); }); }
  function askable(a, b) { return !clash(a, b) && !clash(b, a); }
  function pairKey(a, b) { return a < b ? "p|" + a + "|" + b : "p|" + b + "|" + a; }

  /* 初始化：V2 已經 init 過字庫。bank：字庫（WORD_BANK）；D：{ pairs, groups, senses } */
  function init(V2, bank, D) {
    V = V2; BANK = bank || []; D = D || {};
    PAIRS = []; PMAP = {}; GROUPS = {}; GLIST = []; NB = {}; SKIP = [];
    function near(a, b) { (NB[a] = NB[a] || []).push(b); }
    (D.pairs || []).forEach(function (p) {
      var a = senseOfWord(p[0]), b = senseOfWord(p[1]);
      if (!a || !b || a.wl === b.wl) { SKIP.push(p[0] + "／" + p[1]); return; }
      var k = pairKey(a.wl, b.wl);
      if (PMAP[k]) return;
      if (!askable(a, b)) { SKIP.push(p[0] + "／" + p[1]); return; }
      PMAP[k] = p[2] || " ";
      PAIRS.push({ key: k, words: [a.wl, b.wl].sort() });
      near(a.wl, b.wl); near(b.wl, a.wl);
    });
    (D.groups || []).forEach(function (g) {
      var ws = g.words.filter(function (x) { return senseOfWord(x[0]); });
      if (ws.length < 2) return;
      var o = GROUPS[g.id] = { id: g.id, kind: g.kind, name: g.name, words: ws.map(function (x) { return x[0]; }), note: {} };
      ws.forEach(function (x) {
        o.note[x[0]] = x[1];
        var s = senseOfWord(x[0]);
        if (ws.some(function (y) { return y !== x && askable(s, senseOfWord(y[0])); })) GLIST.push({ key: "g|" + g.id + "|" + x[0], words: [x[0]], g: g.id }); else SKIP.push(g.id + "：" + x[0]);
      });
    });
    PAIRS.forEach(function (p) { p.cover = Object.keys(GROUPS).some(function (g) { return GROUPS[g].words.indexOf(p.words[0]) > -1 && GROUPS[g].words.indexOf(p.words[1]) > -1; }); });
    var L = D.senses || {};
    SEC = { a: [], b: [] };
    ["a", "b"].forEach(function (t) { (L[t] || []).forEach(function (id) { var s = V.sense(id); if (s && s.si > 0 && s.s.ex.length) SEC[t].push(s.id); }); });
    return { pairs: PAIRS.length, groups: Object.keys(GROUPS).length, gwords: GLIST.length, a: SEC.a.length, b: SEC.b.length };
  }

  /* 單字裡「熟了」：這個字任何一個意思在第 2 階以上，或標成會了／不出現 */
  function knownWord(vs, wl) {
    if (!vs) return false;
    var s = V.sense(wl + "::0"), i, n = s ? s.e.s.length : 0;
    for (i = 0; i < n; i++) { var id = s.e.w + "::" + i, it = vs.items && vs.items[id]; if ((it && !it.hard && it.pos >= 2) || (vs.excl && vs.excl[id])) return true; }
    return false;
  }
  /* 單字不會排到的字（第 6 級又不是考卷重要字）：字組裡有兩個字學過了就可以出，靠字根認 */
  function neverInV2(vs, wl) {
    var s = V.sense(wl + "::0");
    return !!s && s.lv > ((vs && vs.set && vs.set.maxLv) || 5) && V.prioOf(s) == null && !(vs && vs.items && vs.items[s.id]);
  }
  /* 單字裡真的選錯過 CONF_MIN 次以上、長得像的配對（不用等熟），次數多的先 */
  function confPairs(vs) {
    var by = {};
    if (!vs || !vs.items) return [];
    Object.keys(vs.items).forEach(function (id) {
      var it = vs.items[id], s = it.conf && V.sense(id);
      if (!s) return;
      Object.keys(it.conf).forEach(function (pid) {
        var t = V.sense(pid);
        if (!t || t.wl === s.wl) return;
        var k = pairKey(s.wl, t.wl);
        if (!by[k]) { var a = senseOfWord(s.wl), b = senseOfWord(t.wl); if (!V.looksLike(s.wl, t.wl) || V.lev(s.wl, t.wl, 3) > 3 || !a || !b || !askable(a, b)) return; by[k] = { key: k, words: [s.wl, t.wl].sort(), n: 0 }; }
        by[k].n += it.conf[pid];
      });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (p) { return p.n >= CONF_MIN; }).sort(function (a, b) { return b.n - a.n || (a.key < b.key ? -1 : 1); });
  }
  /* 考卷順位：越前面越常考；不是重要字的排最後 */
  function rank(ws) {
    var r = 99999;
    ws.forEach(function (w) { var s = V.sense(w + "::0"), p = s ? V.prioOf(s) : null; if (p != null && p < r) r = p; });
    return r;
  }
  /* 相似字＆同字根的全部題目，排好順序：選錯過的配對 → 其他照考卷順位。open：現在能不能出（單字裡學過了沒）；
     兩個字都在同一個字組裡的配對，字組會一起考，不重複出（已經練過的照樣排） */
  function gList(X, vs) {
    var conf = confPairs(vs), seen = {}, out = [];
    conf.forEach(function (p) { seen[p.key] = 1; out.push({ key: p.key, words: p.words, conf: p.n, open: true, main: true }); });
    var rest = [], kc = {};
    function kn(w) { return kc[w] == null ? (kc[w] = knownWord(vs, w)) : kc[w]; }
    PAIRS.forEach(function (p) {
      if (seen[p.key]) return;
      if (p.cover && !(X && X.items[p.key])) return;
      rest.push({ key: p.key, words: p.words, open: kn(p.words[0]) || kn(p.words[1]), r: rank(p.words) });
    });
    GLIST.forEach(function (p) {
      var g = GROUPS[p.g], n = g.words.filter(function (w) { return w !== p.words[0] && kn(w); }).length;
      rest.push({ key: p.key, words: p.words, g: p.g, open: kn(p.words[0]) ? n >= 1 : n >= 2 && neverInV2(vs, p.words[0]), r: rank(p.words) });
    });
    rest.forEach(function (p) { p.main = p.r < 99999; });
    rest.sort(function (a, b) { return a.r - b.r || (a.key < b.key ? -1 : 1); });
    return out.concat(rest);
  }

  /* 一題現在的狀態：known 會了、near 快熟（等下次考）、weak 不熟、fresh 還沒練。一字多義沒有自己的進度時看 V2 的 */
  function state(X, vs, key) {
    var it = X.items[key];
    if (it) return it.st === 9 ? "known" : it.st >= 2 ? "near" : "weak";
    if (key.indexOf("s|") !== 0) return "fresh";
    return senseState(vs, key.slice(2));
  }
  function senseState(vs, id) {
    var v = vs && vs.items && vs.items[id];
    if (vs && vs.excl && vs.excl[id]) return "known";
    if (!v) return "fresh";
    return v.hard || v.pos <= 1 ? "weak" : v.pos === 2 ? "near" : "known";
  }
  function stopNew(vs, now) { var e = vs && vs.set && vs.set.exam; return !!e && now >= inDays(parseDate(e), -STOP_DAYS); }

  /* 到期的（最早到期的先）和可以上的新題（照順序）。list：{ key, words, g } */
  function split(X, vs, list, now) {
    var end = inDays(now, 1), due = [], a = [], b = [];
    list.forEach(function (p) {
      var it = X.items[p.key];
      if (it) { if (it.st !== 9 && it.due < end) due.push(p); return; }
      var s = state(X, vs, p.key);
      if (s === "near") b.push(p); else if (s !== "known") a.push(p);
    });
    due.sort(function (p, q) { return X.items[p.key].due - X.items[q.key].due; });
    return { due: due, fresh: a.concat(b) };
  }
  function listOf(X, vs, kind) {
    if (kind === "s") return SEC.a.map(function (id) { return { key: "s|" + id, words: [V.sense(id).wl], main: true, open: true }; })
      .concat(SEC.b.map(function (id) { return { key: "s|" + id, words: [V.sense(id).wl], open: true }; }));
    return gList(X, vs);
  }
  /* 一個部分的數字（首頁的進度、今天還有幾題都從這裡來）。
     total、known、near、weak、fresh：只算主要的（一字多義的常考、相似字的考卷重要字和選錯過的）；more：其他、主要的練完才排；locked：要等單字學到 */
  function info(X, vs, kind, now, want) {
    var list = listOf(X, vs, kind), r = { total: 0, known: 0, near: 0, weak: 0, fresh: 0, more: 0, locked: 0 };
    list.forEach(function (p) {
      if (!p.main) { if (!X.items[p.key]) { r.more++; return; } }
      r.total++; r[state(X, vs, p.key)]++;
      if (!p.open && !X.items[p.key]) r.locked++;
    });
    var l = X.log[dateStr(now)] || {}, sp = split(X, vs, list.filter(function (p) { return p.open || X.items[p.key]; }), now);
    r.today = l[kind + "a"] || 0; r.ok = l[kind + "c"] || 0;
    r.main = l[kind + "m"] || 0;       // 今天做了幾題（錯的當場再考不算）
    r.want = want == null ? DEF[kind] : want;
    /* 常考的要在考前（停止出新題那天以前）都出過一次，每天大約要幾個新的：給使用者分配題數參考 */
    var stop = vs && vs.set && vs.set.exam ? inDays(parseDate(vs.set.exam), -STOP_DAYS) : inDays(now, 30), days = Math.max(1, Math.round((stop - dayStart(now)) / DAY));
    r.need = Math.ceil(list.filter(function (p) { return p.main && !X.items[p.key] && state(X, vs, p.key) !== "known"; }).length / days);
    var fresh = stopNew(vs, now) ? 0 : sp.fresh.length;
    r.due = sp.due.length;
    r.extra = r.due + fresh;                                  // 現在最多還能練幾題
    r.left = Math.min(r.extra, Math.max(0, r.want - r.main)); // 今天還有幾題
    r.newLeft = Math.max(0, r.left - r.due);
    return r;
  }
  /* 原本的單字：每個字的基礎意思＋片語。paused：暫不排（快篩暫停的第 1、2 級、沒排的第 6 級） */
  function base(vs) {
    var r = { total: 0, known: 0, near: 0, weak: 0, fresh: 0, paused: 0 }, pool = {};
    if (!vs) return r;
    (vs.pool || []).forEach(function (id) { pool[id] = 1; });
    BANK.forEach(function (e) {
      for (var i = 0; i < (e.ph ? e.s.length : 1); i++) {
        var id = e.w + "::" + i, st = senseState(vs, id);
        if (st === "fresh" && !pool[id]) { r.paused++; continue; }
        r.total++; r[st]++;
      }
    });
    return r;
  }

  /* 一段：今天還沒做的題數（want＝使用者設的每天幾題），到期的先、再來新的。more：今天的做完了還想練，再出 10 題。
     新題裡同一個字、同一個字組在一段裡只出一次：同一個字的三個意思連著考會用刪去法猜到，長得像的生字也不要排在一起。到期的不受限 */
  function startRound(X, vs, kind, now, more, want) {
    var I = info(X, vs, kind, now, want), sp = split(X, vs, listOf(X, vs, kind).filter(function (p) { return p.open || X.items[p.key]; }), now);
    var total = Math.min(I.extra, more ? ROUND : I.left), q = [], used = {};
    function take(list, n, dup) {
      list.forEach(function (p) {
        if (n <= 0 || q.length >= total) return;
        var t = (p.g ? ["@" + p.g] : []).concat(p.words);
        if (!dup && t.some(function (x) { return used[x]; })) return;
        t.forEach(function (x) { used[x] = 1; });
        q.push(p.key); n--;
      });
    }
    take(sp.due, total, true);
    if (!stopNew(vs, now)) take(sp.fresh, total);
    return { kind: kind, queue: q, redo: [], phase: "main", n: 0, ok: 0, first: 0, total: q.length };
  }
  function next(R) {
    if (R.phase === "main" && R.queue.length) return R.queue[0];
    if (R.redo.length) { R.phase = "redo"; return R.redo[0]; }
    return null;
  }

  /* 出題 */
  function optsShuffle(list, ansId) {
    var o = V.shuffle(list.slice()), ans = 0;
    o.forEach(function (x, i) { if (x.id === ansId) ans = i; });
    return { opts: o, ans: ans };
  }
  function question(X, vs, key) {
    var it = X.items[key] || { n: 0 };
    if (key.indexOf("s|") === 0) return qSense(it, key);
    return qWord(it, key, vs);
  }
  function qSense(it, key) {
    var s = V.sense(key.slice(2));
    if (!s) return null;
    var ex = s.s.ex[(it.n || 0) % s.s.ex.length], sp = V.splitEx(ex.en);
    /* 干擾選項：先用同一個字的其他意思（最容易搞混的就是常見意思，一定放），不夠再用 V2 挑的 */
    var picked = [], terms = s.terms.slice(), own = [];
    function ok(c) { return c && c.short !== s.short && !V.overlap(c.terms, terms) && !picked.some(function (p) { return p.short === c.short || V.overlap(p.terms, c.terms); }); }
    s.e.s.forEach(function (_, i) { if (i && i !== s.si) own.push(V.sense(s.e.w + "::" + i)); });
    [V.sense(s.e.w + "::0")].concat(V.shuffle(own)).forEach(function (c) { if (picked.length < 3 && ok(c)) picked.push(c); });
    if (picked.length < 3) V.distractors(s, "A").forEach(function (c) { if (picked.length < 3 && ok(c)) picked.push(c); });
    var o = optsShuffle([s].concat(picked).map(function (c) { return { id: c.id, t: c.short }; }), s.id), c0 = V.sense(s.e.w + "::0");
    return { kind: "s", key: key, id: s.id, w: s.w, p: s.p, pre: sp.pre, form: sp.ans, post: sp.post, exZh: ex.zh,
      zh: s.s.zh, common: c0 ? { p: c0.p, zh: c0.s.zh } : null, opts: o.opts, ans: o.ans };
  }
  /* 相似字＆同字根：看中文選英文，4 個選項，不用例句（2026-12-20 使用者：「相似字＆同字根不需要句子」）。
     其他選項：配對的另一個字（或同一組的字）→ 跟它們也相似的字 → 字庫裡拼法最接近的字（alike）→ 還不夠才用 V2 挑的 */
  function qWord(it, key, vs) {
    var c = key.split("|"), T, must = [], soft = [], G = null, note = {};
    if (c[0] === "g") {
      G = GROUPS[c[1]]; T = G && senseOfWord(c[2]);
      if (!T) return null;
      note = G.note;
      var others = V.shuffle(G.words.filter(function (w) { return w !== T.wl; }));
      must = others.filter(function (w) { return knownWord(vs, w); }).concat(others.filter(function (w) { return !knownWord(vs, w); }));
    } else {
      var first = (it.n || 0) % 2 === 0;
      T = senseOfWord(first ? c[1] : c[2]);
      if (!T) return null;
      must = [first ? c[2] : c[1]];
      soft = (NB[c[1]] || []).concat(NB[c[2]] || []);
    }
    var picked = [], used = {};
    used[T.wl] = 1;
    /* 配對和同組的字：只要同詞性的意思沒有重疊就能放（affect v. 影響／effect n. 影響，題目有標詞性）；補的字要完全沒重疊 */
    function add(s, main) {
      if (!s || picked.length >= 3 || used[s.wl] || (main ? clash(s, T) : V.overlap(s.wt, T.wt))) return;
      used[s.wl] = 1; picked.push(s);
    }
    must.forEach(function (w) { add(senseOfWord(w), true); });
    if (!picked.length) return null;
    V.shuffle(soft.slice()).forEach(function (w) { add(senseOfWord(w)); });
    if (picked.length < 3) alike(T, vs, used).forEach(function (s) { add(s); });
    if (picked.length < 3) V.distractors(T, "B").forEach(function (s) { add(senseOfWord(s.wl)); });
    var o = optsShuffle([T].concat(picked).map(function (s) { return { id: s.id, t: s.w }; }), T.id);
    return { kind: "g", key: key, id: T.id, w: T.w, p: T.p, zh: zhOf(T.s.zh), name: G ? G.name : "", gk: G ? G.kind : "p",
      hint: G ? "" : (PMAP[key] || "").trim(), opts: o.opts, ans: o.ans,
      rows: [T].concat(picked).map(function (s, i) { return { w: s.w, p: s.p, zh: zhOf(s.s.zh), ok: !i, note: note[s.wl] || "", d: i ? diff(s.w, T.w) : diff(s.w, picked[0].w) }; }) };
  }

  /* 拼法最接近的字，補選項用（V2 挑的句子題選項不一定長得像，太容易刪掉）：差 3 個字母以內、開頭或結尾相同；
     詞性一樣的、單字裡學過的先。取前 8 個隨機挑，免得每次都同一組 */
  function alike(T, vs, skip) {
    var w = T.wl, out = [];
    BANK.forEach(function (e) {
      var x = e.w.toLowerCase();
      if (e.ph || skip[x] || x === w || Math.abs(x.length - w.length) > 3 || /[^a-z]/.test(x)) return;
      var head = x.slice(0, 2) === w.slice(0, 2), tail = x.slice(-3) === w.slice(-3);
      if (!head && !tail) return;
      var d = V.lev(x, w, 4);
      if (d > 4 || d > Math.max(2, w.length / 2)) return;
      var s = senseOfWord(x);
      if (!s || V.overlap(s.wt, T.wt)) return;
      out.push({ s: s, d: d + (s.p === T.p ? 0 : .6) + (knownWord(vs, x) ? 0 : .5) + (s.lv > 5 ? 1 : 0) });
    });
    out.sort(function (a, b) { return a.d - b.d || (a.s.wl < b.s.wl ? -1 : 1); });
    return V.shuffle(out.slice(0, 8).map(function (o) { return o.s; }));
  }

  /* 標出不同的字母：a 的每個字母，不在 a、b 最長共同子序列裡的標 d */
  function diff(a, b) {
    var n = a.length, m = b.length, L = [], i, j;
    for (i = 0; i <= n; i++) { L[i] = []; for (j = 0; j <= m; j++) L[i][j] = 0; }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) L[i][j] = a[i].toLowerCase() === b[j].toLowerCase() ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    var out = [], keep = {};
    i = 0; j = 0;
    while (i < n && j < m) {
      if (a[i].toLowerCase() === b[j].toLowerCase()) { keep[i] = 1; i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
    }
    for (i = 0; i < n; i++) out.push({ c: a[i], d: !keep[i] });
    return out;
  }

  /* 作答。ok：答對；vs：看這題以前在單字裡錯過沒。回傳 { out, prev }；prev 給 retract 還原。
     第一次就對＝會了；但以前錯過的（單字裡不熟、選錯過的配對）、只有兩個選項的，3 天後再考一次 */
  function answer(X, R, q, ok, now, vs) {
    var key = q.key, td = dateStr(now), had = X.items[key], it = had ? clone(had) : { st: 0, n: 0, w: 0 }, k = R.kind;
    var prev = { it: had ? clone(had) : null, log: X.log[td] ? clone(X.log[td]) : null, R: clone(R) };
    var weak = !had && (state(X, vs, key) === "weak" || q.opts.length < 3 || (q.kind === "g" && q.gk === "p" && confOf(vs, key) >= CONF_MIN));
    var l = X.log[td] = X.log[td] || { a: 0, c: 0 };
    l.a++; l[k + "a"] = (l[k + "a"] || 0) + 1;
    if (ok) { l.c++; l[k + "c"] = (l[k + "c"] || 0) + 1; }
    if (!had) l[k + "n"] = (l[k + "n"] || 0) + 1;
    if (R.phase !== "redo") l[k + "m"] = (l[k + "m"] || 0) + 1;
    it.n = (it.n || 0) + 1; it.at = now;
    if (!ok) it.w = (it.w || 0) + 1;
    var out;
    if (R.phase === "redo") {
      R.redo.shift();
      if (ok) out = "redoOk"; else { R.redo.push(key); out = "again"; }
    } else {
      R.queue.shift();
      if (ok) R.first++;
      if (ok) {
        if (!had && !weak) { it.st = 9; out = "known"; }
        else {
          var st = had ? it.st : 1;
          it.st = st >= 3 ? 9 : st + 1;
          if (it.st !== 9) it.due = inDays(now, GAP[it.st]);
          out = it.st === 9 ? "graduate" : "in" + GAP[it.st];
        }
      } else {
        it.st = 1; it.due = inDays(now, 1);
        R.redo.push(key); out = "redo";
      }
    }
    if (it.st === 9) delete it.due;
    X.items[key] = it;
    R.n++; if (ok) R.ok++;
    return { out: out, ok: ok, prev: prev };
  }
  function confOf(vs, key) {
    var c = key.split("|"), n = 0;
    if (!vs || !vs.items || c[0] !== "p") return 0;
    [[c[1], c[2]], [c[2], c[1]]].forEach(function (x) {
      var w = V.lookupWord(x[0]);
      if (w) w.senses.forEach(function (o) { var it = vs.items[o.id]; if (it && it.conf) Object.keys(it.conf).forEach(function (pid) { var t = V.sense(pid); if (t && t.wl === x[1]) n += it.conf[pid]; }); });
    });
    return n;
  }
  function restore(X, R, q, p, td) {
    if (p.it) X.items[q.key] = clone(p.it); else delete X.items[q.key];
    if (p.log) X.log[td] = clone(p.log); else delete X.log[td];
    Object.keys(R).forEach(function (k) { delete R[k]; });
    Object.keys(p.R).forEach(function (k) { R[k] = clone(p.R[k]); });
  }
  /* 答對之後按「其實是猜的」：還原，再當答錯記一次 */
  function retract(X, R, q, res, now, vs) {
    if (!res || !res.ok || !res.prev) return null;
    restore(X, R, q, res.prev, dateStr(now));
    var r = answer(X, R, q, false, now, vs);
    r.retracted = true;
    return r;
  }
  /* 「我選的也說得通」（一字多義的選項有時很接近）：還原答題前的狀態，這題從這一段拿掉、不算分；下次出題會換別的選項 */
  function voidQ(X, R, q, res, now) {
    if (!res || res.ok || res.retracted || !res.prev) return null;
    restore(X, R, q, res.prev, dateStr(now));
    if (R.phase === "redo") R.redo.shift(); else { R.queue.shift(); R.total--; }
    return { out: "void", ok: false };
  }
  function normalize(X) {
    X = X || {};
    X.items = X.items || {}; X.log = X.log || {};
    Object.keys(X.items).forEach(function (k) { if (!X.items[k]) delete X.items[k]; });
    return X;
  }

  var VX = { DAY: DAY, ROUND: ROUND, GAP: GAP, DEF: DEF, init: init, knownWord: knownWord, confPairs: confPairs, confOf: confOf,
    listOf: listOf, state: state, info: info, base: base, groups: function () { return GROUPS; }, skipped: function () { return SKIP; },
    startRound: startRound, next: next, question: question, answer: answer, retract: retract, voidQ: voidQ, diff: diff, normalize: normalize, dateStr: dateStr };
  if (typeof module !== "undefined" && module.exports) module.exports = VX;
  else root.VX = VX;
})(this);
