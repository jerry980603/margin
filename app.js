
(function () {
  "use strict";
  const M = window.MarginStats;
  const $ = (s) => document.querySelector(s);
  const view = $("#view");
  const MM = window.MarginMistakes;
  if (!M || !MM) { view.innerHTML = '<div class="gut"><p class="err">程式沒有載入完整，請重新整理。</p></div>'; return; }

  /* ---------- 小工具 ---------- */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clone = (o) => (o ? JSON.parse(JSON.stringify(o)) : {});
  function merge(a, b) {
    Object.keys(b).forEach((k) => {
      const v = b[k];
      if (v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" && !Array.isArray(a[k])) merge(a[k], v);
      else a[k] = v;
    });
    return a;
  }
  const uid36 = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const pad = (n) => (n < 10 ? "0" : "") + n;
  const today = () => M.checkinDay(new Date());
  const WEEK = "一二三四五六日";
  function fmtDate(d) { const p = d.split("-"); return (+p[1]) + "/" + (+p[2]) + " 星期" + WEEK[M.weekday(d)]; }
  function mins(n) { n = Math.round(n); return n >= 60 ? Math.floor(n / 60) + " 小時" + (n % 60 ? " " + (n % 60) + " 分" : "") : n + " 分"; }
  function hm(t) { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function addMin(s, n) { const p = s.split(":").map(Number); let m = ((p[0] * 60 + p[1] + n) % 1440 + 1440) % 1440; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
  function clock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ":" + pad(m) : pad(m)) + ":" + pad(x);
  }
  function median(xs) { if (!xs.length) return null; const a = xs.slice().sort(); return a[Math.floor((a.length - 1) / 2)]; }

  /* ---------- 設定與預設清單 ---------- */
  const DEFAULTS = { rewardUntil: "22:30", restMin: 10, exam: { name: "三模", date: "2026-10-28" } };
  const TEMPLATES = [
    { name: "英文閱測＋克漏字", subject: "英文", method: "寫題", est: 50 },
    { name: "英文完整卷（計時）", subject: "英文", method: "寫題", est: 100 },
    { name: "單字 1 段（50 題）", subject: "英文", method: "背單字", est: 6 },
    { name: "單字 2 段（100 題）", subject: "英文", method: "背單字", est: 12 },
    { name: "單字 30 分", subject: "英文", method: "背單字", est: 30 },
    { name: "數A 混合題", subject: "數A", method: "寫題", est: 60 },
    { name: "數A 完整卷（計時）", subject: "數A", method: "寫題", est: 100 },
    { name: "錯題回顧（紙本）", subject: "", method: "訂正", est: 30 },
    { name: "英文作文 1 篇（40 分）", subject: "英文", method: "寫題", est: 40 },
    { name: "自然一份", subject: "", method: "寫題", est: 60 },
    { name: "國文閱測一篇", subject: "國文", method: "寫題", est: 15 }
  ];
  /* 背科的常用項目跟著背科的每天目標（背科設定改了，名字和預估時間跟著變） */
  const BK_TPL = /^背科 \d+ 分$/;
  const bkTpl = () => { const m = BK_OK ? bk().s.set.budget : 20; return { name: "背科 " + m + " 分", subject: "", method: "自我測驗", est: m }; };
  const LOWEST = ["英文一份（閱測或克漏字）", "單字 30 分"];
  const LOWEST_T = { name: "英文一份（閱測或克漏字）", subject: "英文", method: "寫題", est: 30 };
  const CUES = ["早上起床", "到學校早自習", "午休", "放學到家", "吃完晚餐"];
  const SUBJECTS = ["英文", "數A", "自然", "物理", "化學", "生物", "地科", "國文"];
  const PHONES = [["別的房間", "放到別的房間了"], ["收起來", "收起來了"], ["手邊", "在手邊"]];
  const SCORE_METHODS = { "寫題": 1, "自我測驗": 1 };   /* 有題目可算的方法；訂正（錯題回顧）、背單字等不問 */

  /* ---------- 狀態 ---------- */
  const cache = LS.get("margin_cache", null);
  const S = {
    db: null, sample: null, conn: "connecting",
    uid: LS.get("margin_uid", null),
    server: cache && cache.server ? cache.server : {},   /* 相對路徑 → 文件；"@" 是設定，"days/YYYY-MM-DD" 是每天 */
    outbox: LS.get("margin_outbox", []),                 /* 還沒上傳的寫入 */
    tab: "today",                                        /* 打開一律先到今日 */
    screen: null, startId: null, doneMode: "finish",
    active: LS.get("margin_active", null),               /* 正在計時的一段 */
    rest: LS.get("margin_rest", null),                   /* 正在休息 */
    plan: null, draft: {}, ui: {}, fb: null, just: null, flushing: false, outErr: null, wl: null, ac: null,
    assets: null, imgMax: 0, tool: null, rv: null
  };
  if (S.active) S.screen = "focus"; else if (S.rest) S.screen = "rest";

  /* ---------- 資料：先存手機，有網路再寫進資料庫（私人區） ---------- */
  function base() { return "data/users/" + S.uid + "/margin"; }
  function pathOf(rel) { return rel === "@" ? base() : base() + "/" + rel; }
  function viewDoc(rel) {
    let d = clone(S.server[rel]);
    S.outbox.forEach((it) => { if (it.rel === rel) d = it.replace ? clone(it.patch) : merge(d, clone(it.patch)); });
    return d;
  }
  const day = (d) => viewDoc("days/" + d);
  function prof() { const p = viewDoc("@"); return { settings: merge(clone(DEFAULTS), p.settings || {}), memory: p.memory || {} }; }
  function allDays() {
    const out = {}, keys = new Set();
    Object.keys(S.server).forEach((k) => { if (k.indexOf("days/") === 0) keys.add(k); });
    S.outbox.forEach((it) => { if (it.rel.indexOf("days/") === 0) keys.add(it.rel); });
    keys.forEach((k) => { out[k.slice(5)] = viewDoc(k); });
    return out;
  }
  function collect(prefix) {
    const out = {}, keys = new Set();
    Object.keys(S.server).forEach((k) => { if (k.indexOf(prefix) === 0) keys.add(k); });
    S.outbox.forEach((it) => { if (it.rel.indexOf(prefix) === 0) keys.add(it.rel); });
    keys.forEach((k) => { out[k.slice(prefix.length)] = viewDoc(k); });
    return out;
  }
  /* 手機快取（離線時先顯示）：整份約 1 MB，最多 3 秒寫一次，離開畫面時補寫，不要每存一筆就重寫 */
  let cacheT = null;
  function writeCache() { clearTimeout(cacheT); cacheT = null; }   /* 獨立版：資料本來就存在裝置的 IndexedDB，不另外存一份 1.6 MB 的快取 */
  function saveCache() { if (!cacheT) cacheT = setTimeout(writeCache, 3000); }
  window.addEventListener("pagehide", () => { if (cacheT) writeCache(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible" && cacheT) writeCache(); });
  /* 同一份文件還沒開始上傳的寫入併成一筆：背科每答一題就存，不併的話手機的暫存會越塞越多。
     replace：整份換掉（匯入舊進度時用），不跟舊內容合併 */
  function save(rel, patch, opt) {
    const replace = !!(opt && opt.replace);
    let i = S.outbox.length - 1;
    while (i >= 0 && S.outbox[i].rel !== rel) i--;
    const last = i >= 0 ? S.outbox[i] : null;
    if (last && last.k !== S.flushingK) {
      last.patch = replace ? clone(patch) : merge(last.patch, clone(patch));
      if (replace) last.replace = true;
      last.at = new Date().toISOString();
    } else S.outbox.push({ k: uid36(), rel: rel, patch: clone(patch), replace: replace, at: new Date().toISOString() });
    LS.set("margin_outbox", S.outbox);
    flush();
  }
  const queues = {};
  function writeDoc(path, patch, replace) {
    const p = (queues[path] || Promise.resolve()).catch(() => { }).then(() => {
      const ref = S.db.doc(path);
      if (replace) { const cur = clone(patch); return ref.set(cur).then(() => cur); }
      return ref.get().then((snap) => {
        const cur = merge(snap.exists ? clone(snap.data()) : {}, clone(patch));
        return ref.set(cur).then(() => cur);
      });
    });
    queues[path] = p;
    return p;
  }
  function flush() {
    if (S.flushing || S.outErr || !S.db || !S.uid) return;   /* 獨立版：資料庫就在裝置裡，沒網路也照存 */
    const it = S.outbox[0];
    if (!it) return;
    S.flushing = true; S.flushingK = it.k;
    writeDoc(pathOf(it.rel), it.patch, it.replace).then((cur) => {
      S.server[it.rel] = cur; saveCache();
      S.outbox = S.outbox.filter((x) => x.k !== it.k); LS.set("margin_outbox", S.outbox);
      if (!S.outbox.length) requestRender();
    }, (e) => { S.outErr = (e && e.code) || "unknown"; requestRender(); })
      .then(() => { S.flushing = false; S.flushingK = null; flush(); });
  }
  function retry() { S.outErr = null; flush(); }
  window.addEventListener("online", () => { retry(); requestRender(); });
  window.addEventListener("offline", () => requestRender());

  /* ---------- 衍生資料 ---------- */
  const taskMinutes = (dd, id) => (dd.sessions || []).filter((s) => s.taskId === id).reduce((a, s) => a + (s.minutes || 0), 0);
  function history() {
    /* 每個名稱最近一天實際花的分鐘（規劃謬誤：用實際時間估，不用自己猜） */
    const days = allDays(), out = {};
    Object.keys(days).sort().forEach((d) => {
      const dd = days[d], per = {};
      (dd.sessions || []).forEach((s) => { if (s.name) per[s.name] = (per[s.name] || 0) + (s.minutes || 0); });
      (dd.tasks || []).forEach((t) => { if (t.done && per[t.name]) out[t.name] = { last: per[t.name], date: d, subject: t.subject, method: t.method }; });
    });
    return out;
  }
  function templates() {
    const h = history(), mem = prof().memory, seen = {}, list = [];
    const fill = (t) => {
      const m = mem[t.name] || {}, x = h[t.name] || {};
      return { name: t.name, subject: m.subject != null ? m.subject : (x.subject != null ? x.subject : t.subject), method: m.method || x.method || t.method, est: t.est || 30, last: x.last || 0 };
    };
    TEMPLATES.concat([bkTpl()]).forEach((t) => { seen[t.name] = 1; list.push(fill(t)); });
    /* 以前的背科時數（背科 15 分等）不另外列，免得常用項目出現兩個背科 */
    Object.keys(h).sort((a, b) => (h[b].date > h[a].date ? 1 : -1)).slice(0, 6).forEach((n) => {
      if (!seen[n] && n !== LOWEST_T.name && !BK_TPL.test(n)) { seen[n] = 1; list.push(fill({ name: n, subject: h[n].subject, method: h[n].method, est: h[n].last })); }
    });
    return list;
  }
  const estOf = (t) => t.last || t.est || 30;
  /* 同一個項目上次記的「共幾題」，通常每次一樣，只要改對幾題 */
  function lastTotal(name) {
    const days = allDays(), ks = Object.keys(days).sort().reverse();
    for (const k of ks) {
      const ss = (days[k].sessions || []).filter((s) => s.name === name && s.total);
      if (ss.length) return String(ss[ss.length - 1].total);
    }
    return "";
  }
  /* 設定的考試過了，就用這張表的下一個（2026-11-16：設定還停在三模，頁首一直沒有倒數） */
  const EXAMS = [["二段", "2026-11-25"], ["四模", "2026-12-08"], ["英聽", "2026-12-12"], ["期末考", "2026-12-30"]];
  function nextExam() {
    const e = prof().settings.exam, d = today(), list = (e && e.date && e.name ? [[e.name, e.date]] : []).concat(EXAMS);
    for (const x of list) { const n = M.toDays(x[1]) - M.toDays(d); if (n >= 0) return { name: x[0], n: n }; }
    return null;
  }
  function usualWake() {
    const days = allDays(), ws = Object.keys(days).sort().slice(-7).map((d) => days[d].wake).filter(Boolean);
    return median(ws) || "06:30";
  }
  /* 三件事都做完後可以「再加一件」（extra）：排在三件後面，不算進三件事的完成、獎勵和如果…就… */
  const core = (tasks) => tasks.filter((t) => !t.extra);
  function taskCtx(date, id) {
    const dd = day(date), tasks = inOrder(date, dd.tasks || []), i = tasks.findIndex((t) => t.id === id);
    return { dd: dd, tasks: tasks, t: tasks[i] || null, idx: i + 1, n: core(tasks).length };
  }
  /* 時間表（第 28 版）：一天是一格一格的時間塊，要做什麼自己填。平日、假日各一份，存在設定的 blocks */
  const BLOCKS = { wd: ["通勤（去）", "早自習", "第一節", "第一節下課", "第二節", "第二節下課", "第三節", "第三節下課", "第四節", "午休", "第五節", "第五節下課", "第六節", "第六節下課", "第七節", "第七節下課", "第八節", "晚自習", "通勤（回）", "睡前"], we: ["上午", "下午", "晚上", "睡前"] };
  const dayKind = (date) => { const w = new Date(date + "T12:00:00").getDay(); return w === 0 || w === 6 ? "we" : "wd"; };
  function blocksFor(date) { const b = prof().settings.blocks || {}, k = dayKind(date); return Array.isArray(b[k]) && b[k].length ? b[k] : BLOCKS[k]; }
  /* 照時間塊分組；不在時間塊裡的（舊資料、狀態差）放「其他」 */
  function byBlock(date, tasks) {
    const names = blocksFor(date), gs = names.map((n) => ({ name: n, tasks: tasks.filter((t) => t.slot === n) }));
    const rest = tasks.filter((t) => names.indexOf(t.slot) < 0);
    if (rest.length) gs.push({ name: "其他", tasks: rest });
    return gs;
  }
  const inOrder = (date, tasks) => byBlock(date, tasks).reduce((a, g) => a.concat(g.tasks), []);
  const taskPos = (c) => (c.t && c.t.extra ? "加碼" : (c.t && c.t.slot ? c.t.slot + "・" : "") + "第 " + c.idx + " 件／共 " + c.n + " 件");
  function nextUndone(date, afterId) {
    const tasks = inOrder(date, day(date).tasks || []);
    const undone = tasks.filter((t) => !t.done && t.id !== afterId);
    return undone[0] || null;
  }
  const activeMs = (a, now) => ((a.pausedAt || now) - a.start - (a.pausedMs || 0));
  const activeMin = (a) => Math.max(1, Math.round(activeMs(a, Date.now()) / 60000));

  /* ---------- 計時時螢幕不要暗、時間到響一下 ---------- */
  async function keepAwake(on) {
    try {
      if (on && !S.wl && navigator.wakeLock) { S.wl = await navigator.wakeLock.request("screen"); S.wl.addEventListener("release", () => { S.wl = null; }); }
      else if (!on && S.wl) { await S.wl.release(); S.wl = null; }
    } catch (e) { S.wl = null; }
  }
  function unlockAudio() {
    try { S.ac = S.ac || new (window.AudioContext || window.webkitAudioContext)(); if (S.ac.state === "suspended") S.ac.resume(); } catch (e) { S.ac = null; }
  }
  function beep() {
    if (!S.ac) return;
    try {
      [0, 0.35, 0.7].forEach((t) => {
        const o = S.ac.createOscillator(), g = S.ac.createGain(), at = S.ac.currentTime + t;
        o.frequency.value = 880; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.3, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
        o.connect(g); g.connect(S.ac.destination); o.start(at); o.stop(at + 0.3);
      });
    } catch (e) { }
  }
  function setActive(a) { S.active = a; a ? LS.set("margin_active", a) : LS.del("margin_active"); }
  function setRest(r) { S.rest = r; r ? LS.set("margin_rest", r) : LS.del("margin_rest"); }

  /* ---------- 畫面 ---------- */
  const logo = '<svg class="logo-l" aria-hidden="true"><use href="#logo-l"/></svg><svg class="logo-d" aria-hidden="true"><use href="#logo-d"/></svg>';
  /* fit：一排排滿、等寬（選項少、字短的時候，省一排高度） */
  function chips(act, opts, cur, extra, fit) {
    return '<div class="chips' + (fit ? ' fit" style="--n:' + opts.length : "") + '">' + opts.map((o) => {
      const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o;
      return '<button type="button" class="chip num' + (String(cur) === String(v) ? " on" : "") + '" data-act="' + act + '" data-v="' + esc(v) + '"' + (extra || "") + ">" + esc(l) + "</button>";
    }).join("") + "</div>";
  }
  function dots(act, cur) {
    return '<div class="dots num">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" class="dot' + (+cur === n ? " on" : "") + '" data-act="' + act + '" data-v="' + n + '" aria-label="' + n + ' 分">' + n + "</button>").join("") + "</div>";
  }
  function connNote() {
    const msn = window.__MS ? window.__MS.note() : ""; if (msn) return msn;
    if (S.conn === "none") return '<section class="page"><p class="meta">連不上資料庫：先確認已登入 claude.ai，再重新整理。現在記的東西會先存在這支手機。</p></section>';
    if (S.outErr) return '<section class="page"><p class="err">有 ' + S.outbox.length + " 筆沒上傳成功（" + esc(S.outErr) + '）</p><button class="btn s sm" data-act="retry">再上傳一次</button></section>';
    if (S.outbox.length && !navigator.onLine) return '<p class="meta">沒有網路：' + S.outbox.length + " 筆先存在手機，有網路會自動上傳。</p>";
    return "";
  }

  function vHeader() {
    const d = today(), left = M.toDays(M.EXAM) - M.toDays(d), ex = nextExam();
    return '<header class="grid-head gut"><div class="wrap brand"><span class="l">' + logo + '<span><b>Margin</b><span class="d">' + fmtDate(d) + "</span></span></span>" +
      '<div class="count"><span class="k">學測還有</span><span class="big num">' + left + "<small>天</small></span>" +
      (ex ? '<div class="sub">' + esc(ex.name) + (ex.n ? "還有 " + ex.n + " 天" : "就是今天") + "</div>" : "") + "</div></div></header>";
  }

  function vToday() {
    const d = today(), dd = day(d), tasks = dd.tasks || [], hr = new Date().getHours();
    let h = vHeader() + '<main class="main gut"><div class="wrap stack">' + connNote();
    if (!dd.wake && !dd.wakeSkip && hr >= 4 && hr < 15) h += vWake(dd);
    const pn = planNow();
    if (pn && d >= pn.from) h += '<button type="button" class="plnow" data-act="pl-open"><span class="lab">' + esc(pn.name) + "・還有 " + (M.toDays(pn.to) - M.toDays(d) + 1) + ' 天</span><span class="v">' + esc((pn.focus || "").split("\n")[0]) + '</span><span class="small">看計畫 ›</span></button>';
    h += '<section class="page"><div class="row sb"><h3>今天的時間表</h3>' + (tasks.length ? '<button class="link" data-act="plan" data-date="' + d + '">＋ 加一件</button>' : "") + "</div>";
    if (!tasks.length) h += '<p class="meta">還沒排今天要做的事。</p><button class="btn p" data-act="plan" data-date="' + d + '">現在排</button>';
    let firstUndone = true;
    /* 今日只列有排事情的格子（20 格全列要捲很久）；空的格子在排時間表的畫面才看得到 */
    byBlock(d, tasks).filter((g) => g.tasks.length).forEach((g) => {
      h += '<div class="blk"><span class="lab">' + esc(g.name) + "</span></div>";
      g.tasks.forEach((t) => {
        const actual = taskMinutes(dd, t.id), act = S.active && S.active.taskId === t.id;
        const meta = t.done ? (actual ? "實際 " + actual + " 分" : "完成") : (actual ? "做了 " + actual + " 分・預估 " + t.est + " 分" : "預估 " + t.est + " 分");
        h += '<div class="task' + (t.done ? " done" : "") + (S.just === t.id ? " just" : "") + '">' +
          '<button type="button" class="boxbtn" data-act="toggle" data-id="' + t.id + '" aria-label="' + (t.done ? "改回沒完成" : "標成完成") + '"><i class="bx"><svg viewBox="0 0 28 28"><path d="M6 15l5 5L23 6"/></svg></i></button>' +
          '<div class="t"><div class="nm">' + (t.extra ? '<span class="tagc">加碼</span> ' : "") + esc(t.name) + '</div><span class="meta num">' + meta + "</span></div>" +
          (t.done ? "" : '<button type="button" class="btn sm ' + (firstUndone ? "p" : "s") + '" data-act="start" data-id="' + t.id + '">' + (act ? "繼續" : "開始") + "</button>") + "</div>";
        if (!t.done) firstUndone = false;
      });
    });
    h += '<div class="row sb blk"><span class="lab">睡覺</span><span class="meta num">' + addMin(usualWake(), -M.SLEEP_MIN_HOURS * 60) + " 前睡，才睡得滿 8 小時</span></div>";
    h += "</section>";
    if (tasks.length) {
      const n = tasks.filter((t) => t.done).length;
      h += '<p class="meta num">' + (n === tasks.length ? "排的事都完成，獎勵時段開放到 " + esc(prof().settings.rewardUntil) : "完成 " + n + "／" + tasks.length + "・都做完，獎勵時段就開放") + "</p>";
    }
    if (hr >= 20 && !dd.checkedAt) h += '<section class="page"><div class="row sb"><div><h3>睡前打卡</h3><div class="meta">選幾點睡就好</div></div><button class="btn p sm" data-act="tab" data-tab="checkin">打卡</button></div></section>';
    return h + "</div></main>";
  }

  function vWake(dd) {
    const w = usualWake(), bedOpts = ["22:30", "23:00", "23:30", "00:00"];
    let h = '<section class="page"><div class="row sb"><h3>早安</h3><button class="link" data-act="wake-skip">不記得，跳過</button></div><div class="q"><span class="lab">昨晚幾點睡？</span>';
    if (dd.bed && !S.ui.bedEdit) h += '<div class="row"><span class="chip on num">' + esc(dd.bed) + '</span><button class="link" data-act="bed-edit">改</button></div>';
    else h += chips("set-bed", bedOpts.concat([["其他", "其他"]]), dd.bed || "", "", true) + (S.ui.bedOther ? '<input class="inp" type="time" id="bed-time" data-change="set-bed-time" aria-label="昨晚幾點睡">' : "");
    h += '</div><div class="q"><span class="lab">今天幾點起？</span>' + chips("set-wake", [addMin(w, -30), w, addMin(w, 30), ["其他", "其他"]], "", "", true) +
      (S.ui.wakeOther ? '<input class="inp" type="time" id="wake-time" data-change="set-wake-time" aria-label="今天幾點起">' : "") + "</div></section>";
    return h;
  }

  function vStart() {
    const a = S.startDate || today(), c = taskCtx(a, S.startId);
    if (!c.t) { S.screen = null; return vToday(); }
    return '<div class="gut"><div class="wrap fullwrap">' +
      '<div class="top"><span class="num">' + taskPos(c) + '</span><button class="link" data-act="close">返回</button></div>' +
      '<div class="focus"><div class="name">' + esc(c.t.name) + '</div><div class="meta num">預估 ' + c.t.est + " 分</div></div>" +
      '<section class="page"><h3>開始前，手機放哪？</h3><div class="stack" style="gap:8px">' +
      PHONES.map((p) => '<button class="btn s full" data-act="go" data-phone="' + p[0] + '">' + p[1] + "</button>").join("") +
      '</div><p class="small">手機放遠一點，比較不會分心。</p></section></div></div>';
  }

  function vFocus() {
    const a = S.active, c = taskCtx(a.date, a.taskId);
    if (!c.t) { setActive(null); S.screen = null; return vToday(); }
    const paused = !!a.pausedAt;
    return '<div class="gut"><div class="wrap fullwrap">' +
      '<div class="top"><span class="num">' + taskPos(c) + "</span><span>手機：" + esc(a.phone) + "</span></div>" +
      '<div class="focus"><div class="name">' + esc(c.t.name) + '</div><div class="timer num" id="tm">' + clock(activeMs(a, Date.now())) + "</div>" +
      '<div class="meta num">預估 ' + c.t.est + " 分" + (paused ? "・暫停中" : "") + '</div><div class="bar" style="margin-top:8px"><i id="bar"></i></div></div>' +
      (isReviewTask(c.t) ? '<button class="btn s full" data-act="m-review-task">打開今天的錯題</button>' : isEssayTask(c.t) ? '<button class="btn s full" data-act="es-task">打開作文</button>' : isBeikeTask(c.t) ? '<button class="btn s full" data-act="bk-open-task">打開背科</button>' : isVocabTask(c.t) ? '<button class="btn s full" data-act="vc-open-task">打開單字</button>' : '<div class="tip"><b>卡住 5 分鐘了？</b>看解答或問 Claude，然後馬上做一題類似的。</div>') +
      '<div class="bottom"><div class="pair"><button class="btn s" data-act="' + (paused ? "resume" : "pause") + '">' + (paused ? "繼續" : "先停") + '</button><button class="btn p" data-act="finish">完成</button></div>' +
      (paused ? '<button class="link c" data-act="partial">先記到這裡，等一下再做</button>' : "") + "</div></div></div>";
  }

  function vDone() {
    const a = S.active, c = taskCtx(a.date, a.taskId);
    if (!c.t) { setActive(null); S.screen = null; return vToday(); }
    const D = S.draft.done || (S.draft.done = { subject: c.t.subject || "", method: c.t.method || "寫題", focus: null, right: "", total: lastTotal(c.t.name), skip: false });
    const other = D.subject && SUBJECTS.indexOf(D.subject) < 0;
    let score = "";
    if (SCORE_METHODS[D.method] || D.force) {
      score = D.skip
        ? '<section class="page"><div class="row sb"><span class="meta">這次不記題數</span><button class="link" data-act="d-unskip">改回來</button></div></section>'
        : '<section class="page"><h3>這段對幾題？</h3><div class="row num">對<input class="inp n" inputmode="numeric" id="d-right" data-draft="done.right" value="' + esc(D.right) + '" aria-label="對幾題">題，共<input class="inp n" inputmode="numeric" id="d-total" data-draft="done.total" value="' + esc(D.total) + '" aria-label="共幾題">題</div>' +
          '<div class="row sb"><span class="small">' + (D.total ? "共幾題是上次的數字，不一樣再改" : "") + '</span><button class="btn s sm" data-act="d-skip">跳過</button></div></section>';
    }
    return '<div class="gut"><div class="wrap fullwrap">' +
      '<div class="top"><span>' + (S.doneMode === "finish" ? "完成了" : "先記到這裡") + '</span><button class="link" data-act="back-focus">回去計時</button></div>' +
      '<div><h2 class="title">' + esc(c.t.name) + '</h2><div class="meta num">這段 ' + activeMin(a) + " 分鐘</div></div>" + score +
      '<section class="page">' +
      '<div class="q"><span class="lab">科目</span>' + chips("d-subj", SUBJECTS.concat([["其他", "其他"]]), other || S.ui.subjOther ? "其他" : D.subject) +
      (other || S.ui.subjOther ? '<input class="inp" id="subj-other" data-draft="done.subject" value="' + esc(other ? D.subject : "") + '" placeholder="例：歷史" aria-label="科目名稱">' : "") + "</div>" +
      '<div class="q"><span class="lab">方法</span>' + chips("d-method", M.METHODS, D.method) + "</div>" +
      '<div class="q"><span class="lab">專注程度（1 很差・5 很好）</span>' + dots("d-focus", D.focus) + "</div>" +
      (S.ui.doneErr ? '<p class="err">' + esc(S.ui.doneErr) + "</p>" : "") +
      '</section><div class="bottom"><div class="pair"><button class="btn s" data-act="save-session" data-rest="0">記下來，不休息</button><button class="btn p" data-act="save-session" data-rest="1">記下來，去休息</button></div></div></div></div>';
  }

  function vRest() {
    const r = S.rest, left = r.start + r.dur - Date.now(), ended = left <= 0;
    const nx = r.nextId ? taskCtx(r.date, r.nextId).t : null;
    const ways = [["洗把臉", "2 分"], ["走一走、喝水", "5 分"], ["伸展肩膀和背", "3 分"]];
    return '<div class="gut"><div class="wrap fullwrap">' +
      '<div class="rest-time"><h3 style="font-size:24px">' + (ended ? "時間到" : r.kind === "nap" ? "小睡一下" : "休息一下") + '</h3><div class="timer num"><span class="hl" id="rt">' + clock(left) + "</span></div>" +
      '<div class="small">畫面開著，時間到才會響</div></div>' +
      (nx ? '<section class="page next"><div><div class="lab">休息完的第一件事</div><div class="v">' + esc(nx.name) + '</div></div><button class="link" data-act="next-swap">換一件</button></section>'
        : '<section class="page"><div class="v">今天排的事都完成了</div></section>') +
      '<section class="page" style="gap:0">' + ways.map((w) => '<div class="way"><span>' + w[0] + '</span><span class="mn">' + w[1] + "</span></div>").join("") +
      '<div class="way"><span>呼吸法</span><button class="link" data-act="breath">開始 5 分</button></div>' +
      (r.kind === "nap" ? "" : '<div class="way"><span>真的很累：小睡</span><button class="link" data-act="nap">15 分</button></div>') + "</section>" +
      (S.ui.breath ? '<p class="breath">吸一口氣，再短短吸一口，然後長長吐氣。重複 5 分鐘。</p>' : "") +
      '<p class="note">手機和影片不在休息選項裡：用手機休息跟沒休息一樣累</p>' +
      '<div class="bottom">' + (ended ? '<button class="btn p full" data-act="rest-end">' + (nx ? "開始下一件" : "回今日") + "</button>"
        : '<div class="pair">' + (r.kind === "nap" ? '<span></span>' : '<button class="btn s" data-act="nap">我很累</button>') + '<button class="btn p" data-act="rest-end">提早回來</button></div>') +
      "</div></div></div>";
  }

  function vCheckin() {
    const d = today(), dd = day(d);
    if (dd.checkedAt && !S.ui.editCi) return vCheckinDone(d, dd);
    const sess = dd.sessions || [], tasks = core(dd.tasks || []), total = sess.reduce((a, s) => a + (s.minutes || 0), 0);
    const doneT = tasks.filter((t) => t.done), next = day(M.addDays(d, 1));
    const C = S.draft.ci || (S.draft.ci = { bed: next.bed || "", mood: dd.mood || null, exercise: dd.exercise != null ? dd.exercise : null, diary: dd.diary || "" });
    let vs = "";
    const withEst = doneT.filter((t) => taskMinutes(dd, t.id) > 0);
    if (withEst.length) {
      const diff = withEst.reduce((a, t) => a + t.est - taskMinutes(dd, t.id), 0);
      vs = Math.abs(diff) < 3 ? "跟預估差不多" : diff > 0 ? "比預估快 " + diff + " 分" : "比預估多 " + (-diff) + " 分";
    }
    const w = usualWake(), latest = addMin(w, -M.SLEEP_MIN_HOURS * 60);
    const bedOpts = ["22:00", "22:30", "23:00", "23:30"], bedOther = C.bed && bedOpts.indexOf(C.bed) < 0;
    const exOpts = [0, 15, 30, 60], exOther = C.exercise != null && exOpts.indexOf(+C.exercise) < 0;
    return '<main class="main top-pad gut"><div class="wrap stack">' + connNote() +
      '<section class="page sum"><div class="row" style="align-items:baseline"><span class="meta">今天辛苦了，讀了</span><span class="big2 num">' + sess.length + ' 段</span></div><div class="meta num right">' + (total ? mins(total) : "還沒有紀錄") + (vs ? "・" + vs : "") + (tasks.length ? "<br>排的事 " + doneT.length + "／" + tasks.length : "") + "</div></section>" +
      '<section class="page">' +
      '<div class="q"><span class="lab">今晚幾點睡？</span>' + chips("c-bed", bedOpts.concat([["其他", bedOther ? C.bed : "其他"]]), bedOther || S.ui.bedOther2 ? "其他" : C.bed, "", true) +
      (bedOther || S.ui.bedOther2 ? '<input class="inp" type="time" id="c-bed-time" data-change="c-bed-time" value="' + esc(C.bed) + '" aria-label="今晚幾點睡">' : "") +
      '<span class="small num">明天 ' + w + " 起床的話，" + latest + " 前睡才睡得滿 8 小時</span></div>" +
      /* 第 28 版：打卡只要選幾點睡；狀態、運動、一句話收起來，想記再打開 */
      (S.ui.ciMore || dd.checkedAt ? "" : '<button class="link" data-act="ci-more">多記一點：狀態、運動、一句話（可以跳過）</button>') +
      (S.ui.ciMore || dd.checkedAt ? '<div class="q"><span class="lab">今天的狀態（1 很差・5 很好）</span>' + dots("c-mood", C.mood) + "</div>" +
      '<div class="q"><span class="lab">運動幾分鐘？</span>' + chips("c-ex", exOpts.map(String).concat([["其他", exOther ? C.exercise + "" : "其他"]]), exOther || S.ui.exOther ? "其他" : (C.exercise == null ? "" : C.exercise), "", true) +
      (exOther || S.ui.exOther ? '<input class="inp n" inputmode="numeric" id="c-ex-n" data-draft="ci.exercise" value="' + esc(exOther ? C.exercise : "") + '" aria-label="運動分鐘">' : "") + "</div>" +
      '<div class="q"><label class="lab" for="c-diary">一句話（可以跳過）</label><textarea class="inp" id="c-diary" rows="1" data-draft="ci.diary" placeholder="數A 的向量還是卡…">' + esc(C.diary) + "</textarea></div>" : "") +
      "</section>" +
      (tasks.length && doneT.length === tasks.length ? '<div class="banner">排的事都完成，獎勵時段開放到 ' + esc(prof().settings.rewardUntil) + "</div>" : "") +
      (S.ui.ciErr ? '<p class="err">' + esc(S.ui.ciErr) + "</p>" : "") +
      '<button class="btn p full" data-act="submit-ci">送出</button>' +
      (S.ui.editCi ? '<button class="link c" data-act="cancel-ci">取消修改</button>' : "") +
      "</div></main>";
  }

  function vCheckinDone(d, dd) {
    const rows = M.toRows(allDays()), lines = M.printStats(d, rows.study, rows.daily);
    const fb = S.fb && S.fb.d === d ? S.fb : null, text = dd.feedback && dd.feedback.text;
    const wrote = (dd.sessions || []).some((s) => s.method === "寫題");
    const tm = day(M.addDays(d, 1)), planned = (tm.tasks || []).length;
    return '<main class="main top-pad gut"><div class="wrap stack">' + connNote() +
      '<h2 class="title">打卡完成</h2>' +
      '<section class="page"><div class="lines num">' + lines.map((l) => "<div>" + esc(l) + "</div>").join("") + "</div></section>" +
      '<section class="page"><div class="lab">觀察</div><div class="obs">' + (fb && fb.state === "thinking" ? "Claude 在看今天的紀錄…" : esc(text || "")) + "</div>" +
      (wrote ? '<div class="small">卷子分數和錯題要登記的話，先跟 Claude 說「錯題」。</div>' : "") +
      (dd.feedback && dd.feedback.by === "template" && S.sample ? '<button class="link" data-act="refb">請 Claude 再看一次</button>' : "") + "</section>" +
      (dd.plan ? '<p class="meta">明天的如果…就…：' + esc(dd.plan) + "</p>" : "") +
      '<button class="btn p full" data-act="plan" data-date="' + M.addDays(d, 1) + '">' + (planned ? "改明天的時間表" : "排明天的時間表") + "</button>" +
      '<button class="link c" data-act="edit-ci">修改打卡</button></div></main>';
  }

  function vCustom() {
    const F = S.draft.custom || (S.draft.custom = { name: "", subject: "", method: "寫題", est: 30 });
    return '<section class="page"><div class="q"><label class="lab" for="cu-name">要做什麼</label><input class="inp" id="cu-name" data-draft="custom.name" value="' + esc(F.name) + '" placeholder="例：物理講義 3-2"></div>' +
      '<div class="q"><span class="lab">科目</span>' + chips("cu-subj", SUBJECTS.concat(["其他"]), F.subject) + "</div>" +
      '<div class="q"><span class="lab">方法</span>' + chips("cu-method", M.METHODS, F.method) + "</div>" +
      '<div class="q"><span class="lab">預估幾分鐘</span>' + chips("cu-est", ["15", "30", "45", "60", "90"], String(F.est)) + "</div>" +
      (S.ui.planMsg ? '<p class="meta">' + esc(S.ui.planMsg) + "</p>" : "") +
      '<button class="btn s" data-act="custom-add">加入</button></section>';
  }
  function vPlan() {
    const P = S.plan, isToday = P.date === today(), tpl = templates();
    if (P.extra) return '<div class="gut"><div class="wrap fullwrap"><div class="top"><h2 class="title" style="color:var(--ink)">再加一件</h2><button class="link" data-act="close">返回</button></div>' +
      '<p class="meta">三件事都做完了。還有力氣再做一件；累了就休息，不加也沒關係。</p><div class="tpl">' +
      tpl.map((t) => '<button class="tb" data-act="slot-add" data-name="' + esc(t.name) + '">' + esc(t.name) + '<div class="meta num">' + (t.last ? "上次 " + t.last + " 分" : "預估 " + t.est + " 分") + "</div></button>").join("") +
      '<button class="tb more" data-act="custom-open">＋ 自己寫一個</button></div>' + (S.ui.custom ? vCustom() : "") + "</div></div>";
    let h = '<div class="gut"><div class="wrap fullwrap">' +
      '<div class="top"><h2 class="title" style="color:var(--ink)">' + (isToday ? "今天" : "明天") + '的時間表 <span class="meta">' + fmtDate(P.date) + '</span></h2><button class="link" data-act="close">返回</button></div>';
    if (S.ui.blkEdit) {
      /* 改時間塊：改名、往上移、刪掉、加一格；平日和假日各存各的 */
      const B = S.draft.blk;
      h += '<p class="meta">' + (dayKind(P.date) === "we" ? "假日" : "平日") + '的時間塊。名字可以直接改，也可以把時間寫進去（例：午休 12:30）。</p><div class="slots">' +
        B.map((n, i) => '<div class="slot"><input class="inp" style="flex:1;min-width:0" data-draft="blk.' + i + '" value="' + esc(n) + '" aria-label="第 ' + (i + 1) + ' 格的名字">' +
          '<button class="link" data-act="blk-up" data-i="' + i + '"' + (i ? "" : " disabled") + ' aria-label="往上移">↑</button><button class="link" data-act="blk-rm" data-i="' + i + '" aria-label="刪掉這一格">刪</button></div>').join("") + "</div>" +
        '<button class="btn s" data-act="blk-add">＋ 加一格</button>' +
        '<div class="bottom">' + (S.ui.planMsg ? '<p class="meta">' + esc(S.ui.planMsg) + "</p>" : "") + '<div class="pair"><button class="btn s" data-act="blk-cancel">取消</button><button class="btn p" data-act="blk-save">存起來</button></div></div></div></div>';
      return h;
    }
    h += '<div class="slots">';
    byBlock(P.date, P.tasks).forEach((g) => {
      const on = S.ui.pick === g.name;
      h += '<button type="button" class="blkrow' + (on ? " on" : "") + '" data-act="pick" data-v="' + esc(g.name) + '" aria-expanded="' + on + '"><span class="lab">' + esc(g.name) + '</span><span class="plus" aria-hidden="true">' + (on ? "－" : "＋") + "</span></button>";
      g.tasks.forEach((t) => { h += '<div class="slot"><div class="t"><div>' + esc(t.name) + '</div><span class="meta num">預估 ' + t.est + ' 分</span></div><button class="link" data-act="slot-rm" data-id="' + t.id + '">移除</button></div>'; });
      /* 選單直接出現在按的那一格下面，不用捲到最下面找 */
      if (on) {
        h += '<span class="lab" id="pick-here">加到「' + esc(g.name) + '」（時間是你上次實際花的）</span><div class="tpl">' +
          tpl.map((t) => '<button class="tb" data-act="slot-add" data-name="' + esc(t.name) + '">' + esc(t.name) + '<div class="meta num">' + (t.last ? "上次 " + t.last + " 分" : "預估 " + t.est + " 分") + "</div></button>").join("") +
          '<button class="tb more" data-act="custom-open">＋ 自己寫一個</button></div>' + (S.ui.custom ? vCustom() : "");
      }
    });
    h += "</div>";
    if (!S.ui.pick) h += '<p class="meta">點一格加一件事；不排的格子留空就好。</p>';
    const first = inOrder(P.date, P.tasks)[0];
    if (first) h += '<p class="ifthen">' + esc(planText(P, first)) + "</p>";
    h += '<div class="bottom">' + (S.ui.planMsg ? '<p class="meta">' + esc(S.ui.planMsg) + "</p>" : "") +
      '<button class="link c" data-act="blk-edit">改時間塊</button>' +
      '<div class="pair"><button class="btn s" data-act="lowest">狀態差</button><button class="btn p" data-act="plan-save">排好了</button></div></div></div></div>';
    return h;
  }

  /* 工具：做好的才有淡底和到期數；第一階段都還在做 */
  const TOOLS = [
    { id: "vocab", name: "單字", icon: "i-vocab", ready: true, due: () => vcDueCount() },
    { id: "beike", name: "背科", icon: "i-cards", ready: true, due: () => bkDueCount() },
    { id: "mistakes", name: "錯題", icon: "i-pen", ready: true, due: () => MM.review(mRows(), today()).due.length },
    { id: "essay", name: "作文", icon: "i-essay", ready: true, due: () => esDue() },
    { id: "planner", name: "計畫師", icon: "i-plan", ready: true },
    { id: "books", name: "題本", icon: "i-book", ready: true },
    { id: "weak", name: "弱點地圖", icon: "i-weak", ready: true }
  ];
  function vNowBar() {
    const d = today(), dd = day(d), tasks = dd.tasks || [];
    const act = S.active ? taskCtx(S.active.date, S.active.taskId).t : null, nx = inOrder(d, tasks).find((t) => !t.done);
    let lab, v, btn = "";
    if (act) { lab = "正在做"; v = act.name; btn = '<button class="btn p sm" data-act="start" data-id="' + act.id + '">繼續</button>'; }
    else if (!tasks.length) { lab = "現在該做"; v = "排今天的時間表"; btn = '<button class="btn p sm" data-act="plan" data-date="' + d + '">開始</button>'; }
    else if (nx) { lab = "現在該做"; v = nx.name; btn = '<button class="btn p sm" data-act="start" data-id="' + nx.id + '">開始</button>'; }
    else { lab = "今天"; v = "今天排的事都完成了"; }
    return '<div class="nowbar"><div class="t"><div class="lab">' + lab + '</div><div class="v">' + esc(v) + "</div></div>" + btn + "</div>";
  }
  function vTools() {
    if (S.tool === "mistakes") return vMistakesHome();
    if (S.tool === "beike") return vBkHome(false);
    if (S.tool === "vocab") return vVcHome(false);
    if (S.tool === "essay") return vEsHome();
    if (S.tool === "planner") return vPlanner();
    if (S.tool === "books") return vBooks();
    return '<main class="main top-pad gut"><div class="wrap stack">' + vNowBar() +
      '<div class="tgrid">' + TOOLS.map((t) => { const due = t.ready && t.due ? t.due() : 0; return '<button type="button" class="tool' + (t.ready ? " ready" : "") + '" data-act="tool" data-id="' + t.id + '"' + (t.ready ? ' style="background:var(--' + t.id + '-t)"' : "") + (due ? ' aria-label="' + t.name + "，今天 " + due + ' 題"' : "") + ">" +
        (due ? '<span class="due num" aria-hidden="true">' + due + "</span>" : "") +
        '<svg class="ico" aria-hidden="true"><use href="#' + t.icon + '"/></svg><span>' + t.name + "</span>" +
        (S.ui.wip === t.id ? '<span class="wip" role="status">還在做</span>' : "") + "</button>"; }).join("") + "</div></div></main>";
  }

  /* ---------- 錯題（第二階段）：規則全在 mistakes.js，這裡只管畫面和存檔 ---------- */
  const mid = (n) => "m" + String(n).padStart(4, "0");
  function mRows() { return Object.values(collect("mistakes/")).filter((r) => r["編號"]).sort((a, b) => +a["編號"] - +b["編號"]); }
  function mPapers() { return Object.values(collect("papers/")).filter((p) => p["日期"]).sort((a, b) => (a["日期"] < b["日期"] ? -1 : a["日期"] > b["日期"] ? 1 : (a["序"] || 0) - (b["序"] || 0))); }
  function saveRows(list) {
    const seen = {};
    list.forEach((r) => { if (!seen[r["編號"]]) { seen[r["編號"]] = 1; save("mistakes/" + mid(r["編號"]), r); } });
  }
  const isReviewTask = (t) => /錯題回顧/.test(t.name || "");
  /* 錯題只登記理科（2026-11-29 使用者：「錯題只用在理科」）；英文、國文的舊錯題改成只統計，留著看統計 */
  const M_SUBJ = ["數A", "物理", "化學", "生物", "地科"];
  function unitNames() { const s = {}; mRows().forEach((r) => { if (r["單元"]) s[r["單元"]] = 1; }); return Object.keys(s); }
  function compress(file, max, q) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
        const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", q);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("decode")); };
      img.src = url;
    });
  }
  const SAMPLE_ERR = {
    not_granted: "沒有允許這頁使用 Claude：重新整理後再按一次，跳出詢問時按允許。", rate_limited: "用量到上限或按太快了，等一下再試。",
    image_rejected: "有照片 Claude 收不下，換一張試試。", images_unavailable: "這個環境不能傳照片給 Claude，改用手打。",
    invalid_json: "Claude 回的格式不對，再按一次。", session_expired: "登入過期了，重新登入 claude.ai。", refused: "Claude 沒有處理這些照片，改用手打。"
  };
  const sampleMsg = (e) => SAMPLE_ERR[e && e.code] || "Claude 暫時沒回應（" + ((e && e.code) || "錯誤") + "），再按一次。";

  function vMistakesHome() {
    const d = today(), rows = mRows(), papers = mPapers(), rv = MM.review(rows, d), days = S.ui.mDays || 28;
    const lines = MM.stats(rows, papers, M.toRows(allDays()).study, d, days);
    const recentN = rows.filter((r) => r["登記日"] >= M.addDays(d, -(days - 1)) && r["登記日"] <= d).length;
    const fin = MM.finalList(rows), folders = mFolders(rows, papers), open = S.ui.mOpen || {};
    let h = '<main class="main top-pad gut"><div class="wrap stack"><div class="thead"><button class="link" data-act="tool-back" aria-label="回工具">‹</button><h2 class="title">錯題</h2></div>' + connNote() +
      (S.ui.mMsg ? '<p class="meta" role="status">' + esc(S.ui.mMsg) + "</p>" : "") +
      '<section class="page"><h3>今天複習</h3>' + (rv.due.length ? '<p class="meta num">' + rv.due.length + ' 題。蓋住解答，在紙上重寫。</p><button class="btn p" data-act="m-review">開始複習</button>' : '<p class="meta">' + esc(rv.lines[0]) + "</p>" + (MM.more(rows, d).due.length ? '<button class="btn s" data-act="m-more">再做 5 題（提前複習）</button>' : "")) + "</section>" +
      '<section class="page"><h3>登記錯題</h3><div class="pair"><button class="btn p" data-act="m-add" data-mode="photo">拍照登記</button><button class="btn s" data-act="m-add" data-mode="manual">手打</button></div><p class="small">拍照登記：Claude 找出紅筆訂正的題、猜單元和錯因，你只改不對的。</p></section>' +
      '<section class="page"><div class="row sb"><h3>弱點</h3>' + chips("m-days", [["28", "28 天"], ["7", "7 天"]], String(days)) + '</div><div class="lines num">' + lines.map((l) => "<div>" + esc(l) + "</div>").join("") + "</div>" +
      (recentN && recentN < 10 ? '<p class="small">資料還少，先當參考。</p>' : "") +
      (S.ui.mObs ? '<div class="obs"><span class="lab">觀察：</span>' + esc(S.ui.mObs) + "</div>" : recentN && S.sample ? '<button class="link" data-act="m-obs" style="align-self:flex-start;margin-left:-8px"' + (S.ui.mObsBusy ? " disabled" : "") + ">" + (S.ui.mObsBusy ? "Claude 在看…" : "請 Claude 看重點") + "</button>" : "") + "</section>";
    if (fin.list.length) h += '<section class="page"><div class="row sb"><h3>考前清單</h3><span class="meta num">' + fin.list.length + ' 題</span></div><p class="small">複習中超過 30 題時，優先度最低的會移到這裡，01/11 之後一起看。</p>' +
      (S.ui.mFinal ? '<div class="lines">' + fin.list.map((r) => "<div>" + esc(MM.show(r)) + "</div>").join("") + "</div>" : '<button class="link" data-act="m-final" style="align-self:flex-start;margin-left:-8px">展開</button>') + "</section>";
    h += '<section class="page"><div class="row sb"><h3>全部錯題</h3><span class="meta num">' + folders.length + " 份・" + rows.length + " 題</span></div>" +
      (folders.length ? '<div class="mlist">' + folders.map((f) => vMFolder(f, !!open[f.name])).join("") + "</div>" : '<p class="meta">還沒有錯題。</p>') + "</section>";
    return h + "</div></main>";
  }

  /* 全部錯題依考卷分資料夾：出處「#」前面是哪一份（講義頁數也一樣），沒有「#」就整個出處當一份；全對的卷子也列出來 */
  const qOf = (r) => { const s = r["出處"] || "", i = s.lastIndexOf("#"); return i >= 0 ? s.slice(i + 1) : ""; };
  function mFolders(rows, papers) {
    const g = {};
    const get = (key) => g[key] || (g[key] = { name: key, rows: [], papers: [], last: "", subj: {} });
    rows.forEach((r) => {
      const src = r["出處"] || "", i = src.lastIndexOf("#"), f = get(src ? (i > 0 ? src.slice(0, i) : src) : "（只有照片）");
      f.rows.push(r); f.subj[r["科目"]] = 1; if (r["登記日"] > f.last) f.last = r["登記日"];
    });
    papers.forEach((p) => { const f = get(p["出處"]); f.papers.push(p); f.subj[p["科目"]] = 1; if (p["日期"] > f.last) f.last = p["日期"]; });
    const num = (r) => { const n = parseInt(qOf(r), 10); return isNaN(n) ? 1e9 : n; };
    return Object.values(g).map((f) => { f.rows.sort((a, b) => num(a) - num(b) || +a["編號"] - +b["編號"]); return f; })
      .sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : a.name < b.name ? -1 : 1));
  }
  function vMFolder(f, isOpen) {
    const subjs = Object.keys(f.subj), d = f.last ? (+f.last.slice(5, 7)) + "/" + (+f.last.slice(8)) : "";
    const active = f.rows.filter((r) => r["狀態"] === "複習中").length, grad = f.rows.filter((r) => r["狀態"] === "畢業").length;
    const meta = [f.rows.length ? f.rows.length + " 題" : "全對", subjs.join("、"), d]
      .concat(f.papers.map((p) => (subjs.length > 1 ? p["科目"] + " " : "") + p["得分"] + "/" + p["滿分"]))
      .concat(active ? ["複習中 " + active] : []).concat(grad ? ["畢業 " + grad] : []).filter(Boolean).join("・");
    let x = '<button class="o" data-act="m-folder" data-k="' + esc(f.name) + '" aria-expanded="' + isOpen + '"><div><div class="v">' + esc(f.name) + '</div><div class="meta num">' + esc(meta) + "</div></div>" +
      '<span class="add chev' + (isOpen ? " open" : "") + '" aria-hidden="true">›</span></button>';
    if (isOpen) x += '<div class="mfin">' + (f.rows.length ? f.rows.map((r) => {
      const q = qOf(r);
      return '<button class="o" data-act="m-edit" data-id="' + esc(r["編號"]) + '"><div>' + (q ? "第 " + esc(q) + " 題" : "#" + esc(r["編號"])) + "｜" + (subjs.length > 1 ? esc(r["科目"]) + " " : "") + esc(r["單元"] || "（未填單元）") +
        '<div class="meta">' + esc(r["錯因"]) + "（" + esc(MM.CAUSE_NAMES[r["錯因"]] || "") + "）・把握 " + esc(r["把握"]) + "・" + esc(r["狀態"]) + '</div></div><span class="add" aria-hidden="true">›</span></button>';
    }).join("") : '<p class="meta" style="padding-block:8px">這份沒有登記錯題。</p>') + "</div>";
    return x;
  }

  function openReview(fromTask, extra) {
    const d = today(), rv = extra ? MM.more(mRows(), d) : MM.review(mRows(), d);
    S.rv = { date: d, ids: rv.due.map((r) => r["編號"]), i: 0, outs: [], wrong: false, fromTask: !!fromTask, msg: rv.lines[0], zoom: false, extra: !!extra };
    S.screen = "mreview"; window.scrollTo(0, 0);
  }
  function vMReview() {
    const R = S.rv, n = R.ids.length;
    const timer = R.fromTask && S.active ? '<span class="num">計時 <span id="tm2">' + clock(activeMs(S.active, Date.now())) + "</span></span>" : "";
    let h = '<div class="gut"><div class="wrap fullwrap"><div class="top"><span class="num">' + (R.i < n ? "第 " + (R.i + 1) + "／" + n + " 題" : "錯題複習") + "</span>" + timer +
      '<button class="link" data-act="m-rv-exit">' + (R.fromTask && S.active ? "回計時" : "回錯題") + "</button></div>";
    if (R.i >= n) {
      h += '<h2 class="title">' + (n ? (R.extra ? "多做的 " + n + " 題做完了" : "今天的錯題複習完了") : esc(R.msg)) + "</h2>";
      if (R.outs.length) h += '<section class="page"><div class="lines"><div>' + esc(R.outs.join("、")) + "</div>" + (R.wrong ? "<div>答錯的：看解答訂正，今天結束前蓋住解答再寫一次</div>" : "") + "</div></section>";
      return h + '<div class="bottom">' + (MM.more(mRows(), R.date).due.length ? '<button class="btn s full" data-act="m-more">還想做：再 5 題</button>' : "") + (R.fromTask && S.active ? '<button class="btn p full" data-act="m-rv-finish">完成這件事</button>' : '<button class="btn p full" data-act="m-rv-exit">回錯題</button>') + "</div></div></div>";
    }
    const r = mRows().find((x) => x["編號"] === R.ids[R.i]) || {}, ph = r.photoIds || [];
    return h + (ph.length ? '<div class="mphotos">' + ph.map((id) => '<img class="mphoto' + (R.zoom ? " big" : "") + '" src="/_blob/' + esc(id) + '" alt="第 ' + esc(r["編號"]) + ' 題的照片" data-act="m-zoom">').join("") + '</div><p class="small">點照片可以放大</p>'
      : '<section class="page"><p class="meta">這題沒有照片，照出處把題目找出來。</p></section>') +
      '<section class="page"><div class="v">#' + esc(r["編號"]) + " " + esc(r["科目"]) + "｜" + esc(r["單元"] || "（未填單元）") + '</div><div class="meta">' + esc(r["出處"] || "（只有照片）") + "｜" + esc(r["錯因"]) + "（" + esc(MM.CAUSE_NAMES[r["錯因"]] || "") + "）・把握 " + esc(r["把握"]) + "・第 " + (+r["輪數"] + 1) + " 輪</div></section>" +
      '<p class="meta">蓋住解答，在紙上重寫這一題，寫完再按。</p>' +
      '<div class="bottom"><div class="pair"><button class="btn s" data-act="m-ans" data-ok="0">✕ 錯了</button><button class="btn p" data-act="m-ans" data-ok="1">✓ 對了</button></div></div></div></div>';
  }

  const blankItem = () => ({ q: "", "科目": "", "單元": "", "錯因": "", "把握": "2", photo: null, guess: false, unsure: false });
  function openAdd(mode) {
    S.draft.ma = { mode: mode, photos: [], items: mode === "manual" ? [blankItem()] : [], right: [], src: "", score: "", full: "100", minutes: "", subject: "", notPaper: false, stage: mode === "manual" ? "edit" : "pick", err: "", status: "", lines: null };
    S.screen = "madd"; window.scrollTo(0, 0);
  }
  function commonSubject(items) {
    const c = {}; let best = "", n = 0;
    items.forEach((it) => { if (it["科目"]) { c[it["科目"]] = (c[it["科目"]] || 0) + 1; if (c[it["科目"]] > n) { n = c[it["科目"]]; best = it["科目"]; } } });
    return best;
  }
  function findPrompt(n) {
    return [
      "這些是台灣高中生寫完、用紅筆訂正過的考卷或講義照片，共 " + n + " 張，依序是第 1～" + n + " 張。",
      "有紅筆訂正的題目就是錯題；沒有紅筆的題目當作答對。同一頁拍兩次只算一次。",
      "每一題錯題回傳：",
      "- photo：在第幾張（從 1 開始）",
      "- q：題號，只寫數字或題號本身，例如 \"10\"",
      "- subject：數A／物理／化學／生物／地科 之一（錯題只登記理科；英文、國文的題目不要回傳）",
      "- unit：單元。盡量沿用這些已經用過的名稱：" + (MM.units(mRows()).join("；") || "（還沒有）") + "。數學、自然用課本章名；英文用 字彙／文法／綜合測驗／文意選填／篇章結構／閱讀／混合題／翻譯／作文；國文用 字音字形／詞語／文意判讀／文言文／修辭／語法／國學常識／混合題",
      "- cause：從題型和訂正痕跡猜錯因，只能是 觀（觀念不會、誤解）／法（會觀念但不知道怎麼下手）／忘（公式、單字、事實忘了）／讀（看錯題目、漏條件）／算（計算、抄寫失誤）／時（時間不夠、用猜的）。字義、常識類 → 忘；理解、判斷錯 → 觀；題目問「不」（不符合／不適當）卻選了符合的 → 讀",
      "- unsure：錯因不太確定就 true",
      "另外回傳 right：看得到題號、沒有紅筆的題號（看不出來就空陣列）；source：照片上看得到的卷子名稱（例如「3800第一回」），看不到就空字串。",
      "只回 JSON，例如：{\"items\":[{\"photo\":1,\"q\":\"10\",\"subject\":\"數A\",\"unit\":\"多項式函數\",\"cause\":\"法\",\"unsure\":false}],\"right\":[\"1\",\"2\"],\"source\":\"\"}"
    ].join("\n");
  }
  function normItem(it, offset, count) {
    const p = Math.round(+it.photo) - 1 + offset, out = blankItem();
    out.photo = p >= 0 && p < count ? p : (count ? offset : null);
    out.q = String(it.q == null ? "" : it.q).replace(/^#/, "").trim();
    try { out["科目"] = it.subject ? MM.subject(String(it.subject)) : ""; } catch (e) { out["科目"] = ""; }
    if (M_SUBJ.indexOf(out["科目"]) < 0) out["科目"] = "";
    try { out["錯因"] = MM.cause(String(it.cause || "")); } catch (e) { out["錯因"] = ""; }
    out["單元"] = String(it.unit || "").trim(); out.guess = true; out.unsure = !!it.unsure || !out["錯因"];
    return out;
  }
  async function findMistakes() {
    const A = S.draft.ma;
    if (!S.sample || !S.imgMax) { A.err = "這個環境不能請 Claude 看照片，改用手打。"; render(); return; }
    if (!S.assets) { A.err = "這個環境不能上傳照片，改用手打。"; render(); return; }
    A.stage = "thinking"; A.err = ""; A.status = "上傳照片…"; render();
    try { for (const p of A.photos) if (!p.id) p.id = (await S.assets.upload(p.blob, { type: "image/jpeg" })).id; }
    catch (e) { A.stage = "pick"; A.err = "照片上傳失敗（" + ((e && e.code) || "錯誤") + "），再按一次。"; render(); return; }
    A.status = "Claude 在看照片…（通常 20–60 秒）"; render();
    const items = [], right = []; let src = "";
    try {
      for (let s = 0; s < A.photos.length; s += S.imgMax) {
        const chunk = A.photos.slice(s, s + S.imgMax);
        const res = await S.sample.json(findPrompt(chunk.length), { images: chunk.map((p) => p.blob) });
        ((res && res.items) || []).forEach((it) => items.push(normItem(it, s, A.photos.length)));
        ((res && res.right) || []).forEach((q) => right.push(String(q)));
        if (!src && res && res.source) src = String(res.source).trim();
      }
    } catch (e) { A.stage = "pick"; A.err = sampleMsg(e); render(); return; }
    A.items = items.length ? items : [blankItem()]; A.right = right; A.src = A.src || src; A.stage = "edit";
    A.subject = commonSubject(A.items);
    A.err = items.length ? "" : "Claude 沒找到紅筆訂正的題，可以自己加。";
    render();
  }
  function vMAdd() {
    const A = S.draft.ma;
    let h = '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>' + (A.mode === "photo" ? "拍照登記" : "手打登記") + "</span>" + (A.stage === "done" ? "" : '<button class="link" data-act="close">取消</button>') + "</div>";
    if (A.stage === "done") {
      return h + '<h2 class="title">存好了</h2><section class="page"><div class="lines num">' + A.lines.map((l) => "<div>" + esc(l) + "</div>").join("") + "</div></section>" +
        '<div class="bottom"><button class="btn p full" data-act="close">完成</button></div></div></div>';
    }
    if (A.stage !== "edit") {
      return h + '<section class="page"><h3>拍下有紅筆訂正的頁面</h3><p class="meta">一次可以選好幾張。Claude 會找出訂正過的題，猜單元和錯因，你只改不對的。</p>' +
        (A.photos.length ? '<div class="thumbs">' + A.photos.map((p, i) => '<img src="' + p.url + '" alt="第 ' + (i + 1) + ' 張">').join("") + "</div>" : "") +
        (A.stage === "thinking" ? '<p class="meta" role="status">' + esc(A.status) + "</p>"
          : '<label class="btn s" for="ma-file">' + (A.photos.length ? "再加照片" : "拍照或選照片") + '</label><input class="sr" id="ma-file" type="file" accept="image/*" multiple data-change="ma-file">' + (A.status ? '<p class="small" role="status">' + esc(A.status) + "</p>" : "")) +
        "</section>" + (A.err ? '<p class="err">' + esc(A.err) + "</p>" : "") +
        '<div class="bottom">' + (A.stage === "thinking" ? "" : '<button class="btn p full" data-act="ma-find"' + (A.photos.length ? "" : " disabled") + ">請 Claude 找錯題</button>" + '<button class="link c" data-act="ma-manual">改用手打</button>') + "</div></div></div>";
    }
    const subjOpts = [""].concat(M_SUBJ), paperSubj = A.subject || commonSubject(A.items);
    const sel = (key, cur, label) => '<select class="inp" style="flex:1;min-width:104px" data-draft="' + key + '" aria-label="' + label + '">' + subjOpts.map((s) => '<option value="' + s + '"' + (s === cur ? " selected" : "") + ">" + (s || label) + "</option>").join("") + "</select>";
    h += '<datalist id="unit-list">' + unitNames().map((u) => '<option value="' + esc(u) + '">').join("") + "</datalist>";
    h += A.items.map((it, i) => '<section class="page">' +
      '<div class="row sb"><div class="row">' + (it.photo != null && A.photos[it.photo] ? '<img class="mthumb" src="' + A.photos[it.photo].url + '" alt="第 ' + (it.photo + 1) + ' 張">' : "") +
      '<label class="lab" for="mq' + i + '">題號</label><input class="inp n" id="mq' + i + '" data-draft="ma.items.' + i + '.q" value="' + esc(it.q) + '"></div>' +
      '<button class="link" data-act="ma-rm" data-i="' + i + '">移除</button></div>' +
      '<div class="row">' + sel("ma.items." + i + ".科目", it["科目"], "科目") + '<input class="inp" style="flex:2;min-width:150px" list="unit-list" placeholder="單元，例：指數對數" data-draft="ma.items.' + i + '.單元" value="' + esc(it["單元"]) + '" aria-label="單元"></div>' +
      '<div class="q"><span class="lab">錯因' + (it.guess ? (it.unsure ? "（Claude 猜的，不太確定）" : "（Claude 猜的）") : "") + "</span>" + chips("ma-cause", MM.CAUSE_ORDER, it["錯因"], ' data-i="' + i + '"') +
      '<span class="small">' + (it["錯因"] ? esc(MM.CAUSE_NAMES[it["錯因"]]) : "觀 觀念不會｜法 不知道怎麼下手｜忘 忘了｜讀 看錯題目｜算 算錯、抄錯｜時 時間不夠") + "</span></div>" +
      '<div class="q"><span class="lab">把握</span>' + chips("ma-conf", [["1", "1 用猜的"], ["2", "2 有點把握"], ["3", "3 很有把握"]], it["把握"], ' data-i="' + i + '"') + "</div></section>").join("");
    h += '<button class="btn s" data-act="ma-more">＋ 再加一題</button>';
    h += '<section class="page"><h3>出處</h3>' + chips("ma-kind", [["paper", "整份卷子"], ["other", "講義、習作"]], A.notPaper ? "other" : "paper") +
      '<input class="inp" data-draft="ma.src" value="' + esc(A.src) + '" placeholder="' + (A.notPaper ? "例：龍騰講義 p.45" : "例：3800第二回") + '" aria-label="出處">' +
      (A.notPaper ? '<p class="small">每題的出處會記成「出處#題號」。</p>'
        : '<div class="row num"><span class="lab">分數</span><input class="inp n" inputmode="decimal" data-draft="ma.score" value="' + esc(A.score) + '" aria-label="得分">／<input class="inp n" inputmode="decimal" data-draft="ma.full" value="' + esc(A.full) + '" aria-label="滿分"></div>' +
        '<div class="row num"><span class="lab">計時</span><input class="inp n" inputmode="numeric" data-draft="ma.minutes" value="' + esc(A.minutes) + '" aria-label="計時分鐘">分<span class="small">沒計時就留空</span></div>' +
        '<div class="row"><span class="lab">卷子科目</span>' + sel("ma.subject", paperSubj, "科目") + "</div>") +
      (A.right.length ? '<p class="small">沒有紅筆、當作答對：' + A.right.map((q) => "#" + esc(q)).join("、") + "</p>" : "") + "</section>";
    return h + (A.err ? '<p class="err">' + esc(A.err) + "</p>" : "") + '<div class="bottom"><button class="btn p full" data-act="ma-save">存起來</button></div></div></div>';
  }
  function saveAdd() {
    const A = S.draft.ma, d = today(), src = (A.src || "").trim();
    const items = A.items.filter((it) => it.q || it["單元"] || it["錯因"] || it["科目"]);
    for (let i = 0; i < items.length; i++) {
      if (!items[i]["科目"]) { A.err = "第 " + (i + 1) + " 題：選科目"; return; }
      if (!items[i]["錯因"]) { A.err = "第 " + (i + 1) + " 題：選錯因"; return; }
    }
    if (!src) { A.err = A.notPaper ? "寫出處，例如講義名稱和頁數" : "寫卷子名稱"; return; }
    let spec = null;
    if (!A.notPaper) {
      if (!String(A.score).trim()) { A.err = "填分數，或改選「講義、習作」"; return; }
      spec = { subject: A.subject || commonSubject(items), source: src, score: String(A.score).trim() + "/" + String(A.full).trim(), minutes: String(A.minutes || "").trim() };
      spec.raw = [spec.subject, spec.source, spec.score, spec.minutes].join("|");
    } else if (!items.length) { A.err = "至少加一題"; return; }
    const mi = items.map((it) => ({ "科目": it["科目"], "單元": it["單元"], "出處": src + (String(it.q).trim() ? "#" + String(it.q).trim() : ""), "錯因": it["錯因"], "把握": it["把握"],
      "照片": it.photo != null && A.photos[it.photo] && A.photos[it.photo].id ? A.photos[it.photo].id : "" }));
    let res;
    try { res = MM.add(mRows(), mPapers(), d, spec, mi); } catch (e) { A.err = e.message; return; }
    const byId = {};
    res.added.forEach((id, j) => { byId[id] = mi[j]["照片"] ? [mi[j]["照片"]] : []; });
    saveRows(res.changed.map((r) => (r["編號"] in byId ? Object.assign({}, r, { photoIds: byId[r["編號"]] }) : r)));
    if (res.paper) save("papers/p" + uid36(), Object.assign({}, res.paper, { "序": Date.now() }));
    const advice = [];
    if (mi.some((x) => MM.cause(x["錯因"]) === "觀")) advice.push("觀念不會的題：回課本看那一節的範例，再做一題平行題");
    if (mi.some((x) => MM.cause(x["錯因"]) === "法")) advice.push("不知道怎麼下手的題：先講出第一步再寫");
    A.lines = res.lines.concat(advice); A.stage = "done"; A.err = "";
    window.scrollTo(0, 0);
  }
  function openEdit(id) {
    const r = mRows().find((x) => x["編號"] === id);
    if (!r) return;
    S.draft.me = { id: id, "科目": r["科目"], "單元": r["單元"], "出處": r["出處"], "錯因": r["錯因"], "把握": r["把握"], err: "" };
    S.screen = "medit"; window.scrollTo(0, 0);
  }
  function vMEdit() {
    const E = S.draft.me, r = mRows().find((x) => x["編號"] === E.id) || {}, ph = r.photoIds || [];
    return '<div class="gut"><div class="wrap fullwrap"><div class="top"><span class="num">#' + esc(E.id) + "｜" + esc(r["狀態"] || "") + '</span><button class="link" data-act="close">取消</button></div>' +
      (ph.length ? '<div class="thumbs">' + ph.map((id) => '<img src="/_blob/' + esc(id) + '" alt="照片">').join("") + "</div>" : "") +
      '<section class="page">' +
      '<div class="q"><span class="lab">科目</span>' + chips("me-subj", M_SUBJ.indexOf(E["科目"]) < 0 && E["科目"] ? M_SUBJ.concat([E["科目"]]) : M_SUBJ, E["科目"]) + "</div>" +
      '<div class="q"><label class="lab" for="me-unit">單元</label><input class="inp" id="me-unit" list="unit-list2" data-draft="me.單元" value="' + esc(E["單元"]) + '"><datalist id="unit-list2">' + unitNames().map((u) => '<option value="' + esc(u) + '">').join("") + "</datalist></div>" +
      '<div class="q"><label class="lab" for="me-src">出處</label><input class="inp" id="me-src" data-draft="me.出處" value="' + esc(E["出處"]) + '"></div>' +
      '<div class="q"><span class="lab">錯因</span>' + chips("me-cause", MM.CAUSE_ORDER, E["錯因"]) + '<span class="small">' + esc(MM.CAUSE_NAMES[E["錯因"]] || "") + "</span></div>" +
      '<div class="q"><span class="lab">把握</span>' + chips("me-conf", [["1", "1 用猜的"], ["2", "2 有點把握"], ["3", "3 很有把握"]], E["把握"]) + "</div>" +
      (r["複習紀錄"] ? '<p class="small num">複習紀錄：' + esc(r["複習紀錄"]) + "</p>" : "") +
      "</section>" + (E.err ? '<p class="err">' + esc(E.err) + "</p>" : "") +
      '<div class="bottom"><button class="btn p full" data-act="me-save">存起來</button></div></div></div>';
  }
  function saveEdit() {
    const E = S.draft.me, r = mRows().find((x) => x["編號"] === E.id);
    const ch = {};
    ["科目", "單元", "出處", "錯因", "把握"].forEach((k) => { if (String(E[k]).trim() !== r[k]) ch[k] = E[k]; });
    if (!Object.keys(ch).length) { S.screen = null; return; }
    let res;
    try { res = MM.fix(mRows(), E.id, ch); } catch (e) { E.err = e.message; return; }
    saveRows(res.changed); S.ui.mMsg = "改好了：" + res.lines[0]; S.screen = null; S.draft.me = null;
  }
  async function mObserve() {
    const d = today(), days = S.ui.mDays || 28, rows = mRows();
    const lines = MM.stats(rows, mPapers(), M.toRows(allDays()).study, d, days);
    S.ui.mObsBusy = true; render();
    const prompt = [
      "你是一位台灣高中生的學測教練。下面是他的錯題統計，請只挑最重要的一個重點，用一句話說（40 字以內，繁體中文、台灣用語，不說加油、不說教）。",
      "依序判斷，第一個成立的就是重點：",
      "1. 「把握 3 卻錯」有好幾題：代表觀念有誤解，說出是哪個單元",
      "2. 「最常錯」第一名的錯因是觀或法：建議下週在那個單元做「範例 → 平行題」",
      "3. 有 ⚠ 的行（讀、算、時占太多）：照那一行寫的處理方法說",
      "4. 練習正確率某一科特別低：指出來",
      "統計：", lines.join("\n"),
      "只輸出那一句，不要加引號或前綴。"
    ].join("\n");
    try { const r = await S.sample(prompt); S.ui.mObs = r.text.trim().split("\n")[0].replace(/^觀察[:：]\s*/, ""); }
    catch (e) { S.ui.mObs = sampleMsg(e); }
    S.ui.mObsBusy = false; requestRender();
  }

  /* ---------- 題本（2026-11-30）：寫完一回、一份就記一筆：科目、名稱（自己打），分數可填可不填。
     存 books/b-<編號>；刪除是標 gone（資料庫只合併不刪）
     2026-12-25：國文、英文的作文分開記；各科可以填細項得分（parts），全部填完自動加成總分 */
  const TB_SUBJ = [["國文", "國文題目"], "國寫", ["英文", "英文題目"], "英文作文", "數A", "自然", "物理", "化學", "生物", "地科"];
  const TB_NAME = {}; TB_SUBJ.forEach((x) => { TB_NAME[Array.isArray(x) ? x[0] : x] = Array.isArray(x) ? x[1] : x; });
  /* 沒填滿分時當多少：國綜 100、國寫 50、英文扣掉作文 80、作文 20、自然 128；其他 100 */
  const TB_FULL = { "國寫": 50, "英文": 80, "英文作文": 20, "自然": 128 };
  const tbFull = (k) => String(TB_FULL[k] || 100);
  /* 細項：[名稱, 滿分]；滿分每回不同的不寫 */
  function tbParts(k) {
    if (k === "國文") return [["單選"], ["多選"], ["手寫"]];
    if (k === "國寫") return [["知性題", 25], ["情意題", 25]];
    if (k === "英文") return [["單字"], ["克漏字與篇章"], ["閱測"], ["混合"], ["翻譯"]];
    if (k === "英文作文") return ES_RUBRIC;
    if (k === "數A") return [["單選"], ["多選"], ["填空"], ["手寫"]];
    if (k === "自然") return ["物理", "化學", "生物", "地科"].reduce((a, x) => a.concat([[x + " 選擇"], [x + " 混合題"]]), []);
    return k ? [["選擇"], ["混合題"]] : [];
  }
  const tbNum = (x) => { const t = String(x == null ? "" : x).trim(); return t === "" ? null : /^\d+(\.\d+)?$/.test(t) ? +t : NaN; };
  /* 填了幾格、加起來多少（填錯的格子不算） */
  function tbSum(T) {
    const P = tbParts(T.subj), v = P.map((x, i) => tbNum(T.p[i])).filter((x) => x != null && !isNaN(x));
    return { n: v.length, all: P.length, sum: Math.round(v.reduce((a, x) => a + x, 0) * 100) / 100 };
  }
  function tbHint(T) {
    const m = tbSum(T);
    return !m.n ? "全部填完會自動加成總分；沒得分的填 0。" : m.n < m.all ? "填了 " + m.n + " / " + m.all + " 格，加起來 " + m.sum + "。" : "加起來 " + m.sum + "。";
  }
  /* 細項全部填完、總分不是自己打的：總分用加的 */
  function tbAuto(T) { if (T.man) return; const m = tbSum(T); T.score = m.n && m.n === m.all ? String(m.sum) : ""; }
  /* 打字時不重畫整頁，只換總分和提示 */
  function tbTyped(k) {
    const T = S.draft.tb; if (!T) return;
    if (k === "tb.score") { T.man = String(T.score).trim() !== ""; return; }
    if (k.indexOf("tb.p.") !== 0) return;
    tbAuto(T);
    const a = $("#tb-score"), b = $("#tb-hint"); if (a) a.value = T.score; if (b) b.textContent = tbHint(T);
  }
  function tbRows() { return Object.entries(collect("books/")).filter(([k, v]) => v && v.name && !v.gone).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)); }
  function vBooks() {
    const T = S.draft.tb || (S.draft.tb = { subj: "", name: "", score: "", full: "", p: [], man: false, open: false }), rows = tbRows(), wk = esMonday(today());
    const recent = []; rows.forEach((r) => { if (recent.length < 6 && recent.indexOf(r.name) < 0) recent.push(r.name); });
    const cnt = {}; rows.forEach((r) => { cnt[r.subj] = (cnt[r.subj] || 0) + 1; });
    let h = '<main class="main top-pad gut"><div class="wrap stack"><div class="thead"><button class="link" data-act="tool-back" aria-label="回工具">‹</button><h2 class="title">題本</h2></div>' + connNote() +
      (S.ui.tbMsg ? '<p class="meta" role="status">' + esc(S.ui.tbMsg) + "</p>" : "") +
      '<section class="page"><h3>寫完一份就記</h3><div class="q"><span class="lab">科目</span>' + chips("tb-subj", TB_SUBJ, T.subj) + "</div>" +
      '<div class="q"><span class="lab">名稱</span><input class="inp" data-draft="tb.name" value="' + esc(T.name) + '" placeholder="例：3800 第五回、講義 p.30～45" aria-label="名稱">' +
      (recent.length ? '<div class="chips">' + recent.map((n) => '<button type="button" class="chip" data-act="tb-name" data-v="' + esc(n) + '">' + esc(n) + "</button>").join("") + "</div>" : "") + "</div>" +
      '<div class="q"><span class="lab">分數（可以不填）</span><div class="row"><input class="inp n num" id="tb-score" inputmode="decimal" data-draft="tb.score" value="' + esc(T.score) + '" aria-label="得分"><span>/</span><input class="inp n num" inputmode="decimal" data-draft="tb.full" value="' + esc(T.full) + '" placeholder="' + tbFull(T.subj) + '" aria-label="滿分">' +
      (T.subj ? '<button type="button" class="link" data-act="tb-open" aria-expanded="' + !!T.open + '">' + (T.open ? "收起細項" : "填細項") + "</button>" : "") + "</div></div>" +
      (T.subj && T.open ? '<div class="q"><span class="lab">細項得分</span><div class="tbg">' + tbParts(T.subj).map(([n, mx], i) => "<label><span>" + n + (mx ? " / " + mx : "") + '</span><input class="inp n num" inputmode="decimal" data-draft="tb.p.' + i + '" value="' + esc(T.p[i] || "") + '" aria-label="' + n + ' 得分"></label>').join("") + '</div><p class="small num" id="tb-hint">' + tbHint(T) + "</p></div>" : "") +
      (S.ui.tbErr ? '<p class="err">' + esc(S.ui.tbErr) + "</p>" : "") +
      '<button class="btn p" data-act="tb-save">記下來</button></section>';
    h += '<section class="page"><div class="row sb"><h3>寫過的</h3><span class="meta num">這週 ' + rows.filter((r) => r.date >= wk).length + " 份・共 " + rows.length + " 份</span></div>" +
      (rows.length ? '<p class="small num">' + Object.keys(TB_NAME).filter((k) => cnt[k]).map((k) => TB_NAME[k] + " " + cnt[k]).join("・") + "</p>" +
        rows.slice(0, 40).map((r) => '<div class="fold"><div class="t"><div>' + esc(r.name) + '</div><span class="meta num">' + (+r.date.slice(5, 7)) + "/" + (+r.date.slice(8)) + "・" + esc(TB_NAME[r.subj] || r.subj) + (r.score !== "" && r.score != null ? "・" + esc(r.score) + " / " + esc(r.full || "100") : "") + "</span>" +
          (r.parts ? '<div class="small num">' + tbParts(r.subj).filter(([n]) => r.parts[n] != null).map(([n]) => n + " " + esc(r.parts[n])).join("・") + "</div>" : "") + "</div>" +
          '<button class="link" data-act="tb-del" data-id="' + esc(r.id) + '" aria-label="刪除 ' + esc(r.name) + '">刪除</button></div>').join("")
        : '<p class="meta">還沒有紀錄。</p>') + "</section></div></main>";
    return h;
  }

  /* ---------- 計畫師（2026-11-29）：11/29 → 學測的分段計畫，一段一張卡；現在這段放最上面、標剩幾天。
     存在設定的 plan（整份換）；沒存過用 PLAN0（總教練的建議草稿，自己改） */
  const PLAN0 = [
    { name: "四模前", from: "2026-11-29", to: "2026-12-07", focus: "英文作文 2 篇（Margin 作文）\n錯題：英文、數A 各複習一輪\n數A 排列組合、機率；生物遺傳", papers: "11/30 英文整份計時\n12/05 自然整份計時", check: "四模 12/08～09：英文目標 11 級分以上" },
    { name: "期末前", from: "2026-12-10", to: "2026-12-29", focus: "每天單字；每週作文 2 篇\n國文每週 1 份選擇（15 級分只多 0.6 分）\n每週留一天空白補進度", papers: "每週：英文 1 份、數A 1 份、自然 1 份（歷屆學測，計時）", check: "12/12 英聽；12/27 看作文平均有沒有到 13 分" },
    { name: "期末考", from: "2026-12-30", to: "2026-12-31", focus: "期末考，照段考範圍讀", papers: "", check: "" },
    { name: "自習", from: "2027-01-01", to: "2027-01-18", focus: "每天用同一套時間表，不重排\n上午整份卷、下午訂正和錯題、晚上單字和背科\n每週留一天空白", papers: "歷屆學測 105～115：每科每週 2 份，計時寫", check: "1/11 停止上新字（單字設定 1/10）；1/18 錯題全部複習完一輪" },
    { name: "考前三天", from: "2027-01-19", to: "2027-01-21", focus: "只看錯題和考前清單，不碰新題\n23:00 前睡，作息調成考試時間", papers: "", check: "1/22～24 學測" }
  ];
  const PL_F = [["focus", "重點"], ["papers", "整份卷"], ["check", "檢查點"]];
  function bigPlan() { const p = prof().settings.plan; return Array.isArray(p) && p.length ? p : PLAN0; }
  function planNow() { const d = today(), P = bigPlan(); return P.find((x) => d >= x.from && d <= x.to) || P.find((x) => d < x.from) || null; }
  const mdOf = (d) => +d.slice(5, 7) + "/" + +d.slice(8);
  function vPlanner() {
    const d = today(), P = bigPlan(), cur = planNow(), E = S.draft.pl;
    let h = '<main class="main top-pad gut"><div class="wrap stack"><div class="thead"><button class="link" data-act="tool-back" aria-label="回工具">‹</button><h2 class="title">計畫師</h2></div>' + connNote();
    h += '<p class="meta">到學測的每一段要做什麼。按「改」可以直接改內容，每天要排的事還是在今日的時間表排。</p>';
    P.forEach((x, i) => {
      const past = d > x.to, now = x === cur, left = M.toDays(x.to) - M.toDays(d) + 1, len = M.toDays(x.to) - M.toDays(x.from) + 1;
      h += '<section class="page plcard' + (now ? " now" : "") + (past ? " past" : "") + '"><div class="row sb"><div><h3>' + esc(x.name) + '</h3><span class="meta num">' + mdOf(x.from) + "～" + mdOf(x.to) + "・" + len + " 天</span></div>" +
        (now && d >= x.from ? '<span class="pltag num">還有 ' + left + " 天</span>" : past ? '<span class="small">過了</span>' : "") + "</div>";
      if (now && d >= x.from) h += '<div class="plbar"><i style="width:' + Math.round((len - left) / len * 100) + '%"></i></div>';
      if (E && E.i === i) {
        h += PL_F.map(([k, l]) => '<div class="q"><span class="lab">' + l + '</span><textarea class="inp" rows="3" data-draft="pl.' + k + '" aria-label="' + l + '">' + esc(E[k] || "") + "</textarea></div>").join("") +
          '<div class="pair"><button class="btn s" data-act="pl-cancel">取消</button><button class="btn p" data-act="pl-save">存起來</button></div>';
      } else {
        h += PL_F.filter(([k]) => x[k]).map(([k, l]) => '<div class="plrow"><span class="lab">' + l + '</span><div>' + esc(x[k]).split("\n").map((s) => "<div>" + s + "</div>").join("") + "</div></div>").join("") +
          (past ? "" : '<button class="link" data-act="pl-edit" data-i="' + i + '" style="align-self:flex-start;margin-left:-8px">改</button>');
      }
      h += "</section>";
    });
    h += (prof().settings.plan ? '<button class="link c" data-act="pl-reset">改回總教練的草稿</button>' : "") + "</div></main>";
    return h;
  }

  /* ---------- 作文（2026-11-29）：整篇實戰（計時寫、請 Claude 照大考中心五項批改）＋組句器（essay.html，iframe 打開，存檔接到這裡）
     每篇存 essay/e-<日期>-<編號>；組句器的練習答案存 essay/builder（字串，整份換） */
  const ES_RUBRIC = [["內容", 5], ["組織", 5], ["文法句構", 4], ["字彙拼字", 4], ["體例", 2]];
  /* 老錯誤：名稱照組句器（essay.html 的 WNAME，整理自 10 篇作文）；固定寫法的幾種自己用正規式抓 */
  const ES_HABITS = ["There 句型", "There / Their", "Although…but", "一句兩個動詞", "主謂一致", "you can see", "In sum", "On the other hand", "Furthermore", "bored / boring", "詞性", "人稱一致", "a / an", "不可數名詞", "however 連接句子", "拼字"];
  const ES_HABIT_RE = [[/\bin sum\b/i, "In sum"], [/\byou can see\b/i, "you can see"], [/\bfurther more\b/i, "Furthermore"], [/\balthough\b[^.!?]*\bbut\b/i, "Although…but"], [/\b(i am|i'm|i was|we are|i feel) boring\b/i, "bored / boring"]];
  const ES_GOAL = 2, ES_MIN = 40;   /* 每週幾篇；一篇建議幾分鐘（學測英文約 80 分鐘考完全部，作文約 35～40 分） */
  const isEssayTask = (t) => /作文/.test(t.name || "");
  const esWords = (s) => (String(s || "").match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || []).length;
  function esRows() {
    return Object.entries(collect("essay/")).filter(([k, v]) => k.indexOf("e-") === 0 && v && v.date).map(([k, v]) => Object.assign({ id: k }, v))
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  }
  function esMonday(d) { const x = new Date(d + "T00:00:00"); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); }
  const esWeekN = () => { const m = esMonday(today()); return esRows().filter((r) => r.date >= m).length; };
  const esDue = () => Math.max(0, ES_GOAL - esWeekN());
  /* 組句器（iframe 裡的 essay.html）用這兩個函式讀寫存檔；不在 Margin 裡打開時它用自己的 localStorage */
  window.__marginEssay = {
    load(k) { const b = viewDoc("essay/builder") || {}; try { return b[k] ? JSON.parse(b[k]) : null; } catch (e) { return null; } },
    save(k, v) { save("essay/builder", { [k]: JSON.stringify(v) }); }
  };

  function vEsHome() {
    const rows = esRows(), wk = esWeekN(), last = rows.slice(0, 5).filter((r) => r.scores);
    let h = '<main class="main top-pad gut"><div class="wrap stack"><div class="thead"><button class="link" data-act="tool-back" aria-label="回工具">‹</button><h2 class="title">作文</h2></div>' + connNote() +
      '<section class="page"><div class="row sb"><h3>這週</h3><span class="meta num">' + wk + " / " + ES_GOAL + " 篇" + (wk >= ES_GOAL ? " ✓" : "") + "</span></div>" +
      '<p class="small">一篇計時 ' + ES_MIN + " 分鐘、不開組句器，寫完請 Claude 照大考中心五項改（不是官方閱卷）。</p>" +
      '<button class="btn p full" data-act="es-write">寫一篇（計時 ' + ES_MIN + " 分）</button>" +
      '<button class="btn s full" data-act="es-build">打開組句器（練句型）</button></section>';
    if (last.length) {
      const avg = ES_RUBRIC.map(([k, mx]) => [k, mx, last.reduce((a, r) => a + (+r.scores[k] || 0), 0) / last.length]);
      const weak = avg.slice().sort((a, b) => a[2] / a[1] - b[2] / b[1])[0];
      h += '<section class="page"><div class="row sb"><h3>最近 ' + last.length + " 篇平均</h3><span class=\"meta num\">" + (last.reduce((a, r) => a + (+r.total || 0), 0) / last.length).toFixed(1) + " / 20</span></div>" +
        '<div class="lines num">' + avg.map(([k, mx, v]) => "<div>" + k + "　" + v.toFixed(1) + " / " + mx + (k === weak[0] ? "　← 最該補" : "") + "</div>").join("") + "</div></section>";
    }
    h += '<section class="page"><h3>寫過的</h3>' + (rows.length ? '<div class="lines">' + rows.slice(0, 12).map((r) =>
      '<div class="row sb"><button class="link" data-act="es-open" data-id="' + esc(r.id) + '" style="text-align:left">' + esc(r.date.slice(5)) + "　" + esc(r.topic || "（沒寫題目）") + '</button><span class="meta num">' + (r.scores ? r.total + " / 20" : "沒批改") + "・" + r.words + " 字</span></div>").join("") + "</div>"
      : '<p class="meta">還沒寫過。</p>') + "</section></div></main>";
    return h;
  }
  function esStart(fromTask) {
    const old = LS.get("margin_essay", null);
    S.draft.es = old && old.text ? old : { topic: "", text: "", start: Date.now() };
    S.esFromTask = !!fromTask; S.screen = "eswrite"; window.scrollTo(0, 0);
  }
  const esKeep = () => { const E = S.draft.es; if (E) LS.set("margin_essay", { topic: E.topic, text: E.text, start: E.start }); };
  function vEsWrite() {
    const E = S.draft.es, n = esWords(E.text), mins = Math.floor((Date.now() - E.start) / 60000);
    return '<div class="gut"><div class="wrap fullwrap"><div class="top"><span class="num">寫了 <span id="tm4">' + mins + "</span> / " + ES_MIN + " 分</span>" +
      '<button class="link" data-act="es-exit">' + (S.esFromTask && S.active ? "回計時" : "回作文") + "</button></div>" +
      '<input class="inp" data-draft="es.topic" value="' + esc(E.topic) + '" placeholder="題目（例：115 寵物角色），可以貼題目說明" aria-label="題目">' +
      '<textarea class="inp" id="es-text" data-draft="es.text" rows="14" placeholder="兩段，目標 250 字左右（至少 120 字）" aria-label="作文">' + esc(E.text) + "</textarea>" +
      '<p class="meta num"><span id="es-wc">' + n + "</span> 字</p>" + (E.err ? '<p class="meta" role="alert">' + esc(E.err) + "</p>" : "") +
      '<div class="bottom">' + (S.sample ? '<button class="btn p full" data-act="es-grade"' + (E.busy ? " disabled" : "") + ">" + (E.busy ? "Claude 在改…（約 30 秒）" : "寫完了，請 Claude 批改") + "</button>" : '<p class="small">這個環境不能請 Claude 批改，先存起來，之後在電腦跟 Claude 說「改作文」。</p>') +
      '<button class="link c" data-act="es-save">先存起來，不批改</button></div></div></div>';
  }
  function esPrompt(E) {
    return [
      "你是台灣大學入學學科能力測驗（學測）英文作文的閱卷老師。照大考中心的評分項目替下面這篇作文打分：內容 5、組織 5、文法句構 4、字彙拼字 4、體例 2，共 20 分。",
      "標準：內容看切題、論點、細節是否具體；組織看段落、連接、前後呼應；文法句構看錯誤多寡和句型變化；字彙拼字看用字恰當和拼字；體例看格式、標點、大小寫、字數（少於 120 字要扣）。分數可以用 0.5 分。寧可嚴一點，不要灌水。",
      "這個學生三模作文 10/20。他的老錯誤（組句器整理自他 10 篇作文）：" + ES_HABITS.join("、") + "。",
      "題目：" + (E.topic || "（學生沒寫題目，從內容判斷）"),
      "作文：", E.text,
      "只回 JSON：{\"scores\":{\"內容\":數字,\"組織\":數字,\"文法句構\":數字,\"字彙拼字\":數字,\"體例\":數字},",
      "\"fixes\":[{\"orig\":\"原句（照抄）\",\"better\":\"改好的句子\",\"why\":\"為什麼（20 字內，繁體中文）\"}]（挑最該改的 2～3 句，先挑文法錯）,",
      "\"reasons\":{\"內容\":\"為什麼是這個分數（25 字內，繁體中文，說扣在哪）\",\"組織\":\"…\",\"文法句構\":\"…\",\"字彙拼字\":\"…\",\"體例\":\"…\"},",
      "\"errors\":[{\"type\":\"文法、拼字、用字、標點 其中之一\",\"orig\":\"錯的字或片語（照抄，越短越好）\",\"fix\":\"改成\"}]（全文所有錯誤都列，同一個錯重複出現只列一次並在 orig 後加「×次數」，最多 25 個）,",
      "\"habits\":[\"這篇犯到的老錯誤名稱，照上面的名稱寫\"],",
      "\"habit\":\"下一篇最該改的一個習慣（30 字內，繁體中文、台灣用語，具體可做）\",",
      "\"good\":\"這篇做得好的一點（20 字內）\"}"
    ].join("\n");
  }
  async function esGrade() {
    const E = S.draft.es; if (!E || E.busy) return;
    if (esWords(E.text) < 30) { E.err = "至少寫 30 個字再批改。"; render(); return; }
    E.busy = true; E.err = ""; render();
    let r;
    try { r = await S.sample.json(esPrompt(E)); } catch (e) { E.busy = false; E.err = sampleMsg(e); requestRender(); return; }
    E.busy = false;
    const sc = {}; let tot = 0;
    ES_RUBRIC.forEach(([k, mx]) => { const v = Math.max(0, Math.min(mx, Math.round((+((r && r.scores) || {})[k] || 0) * 2) / 2)); sc[k] = v; tot += v; });
    const fixes = ((r && r.fixes) || []).slice(0, 3).map((f) => ({ orig: String(f.orig || ""), better: String(f.better || ""), why: String(f.why || "") }));
    const reasons = {}; ES_RUBRIC.forEach(([k]) => { reasons[k] = String(((r && r.reasons) || {})[k] || ""); });
    const ET = ["文法", "拼字", "用字", "標點"];
    const errors = ((r && r.errors) || []).slice(0, 25).map((x) => ({ type: ET.indexOf(String(x.type)) > -1 ? String(x.type) : "文法", orig: String(x.orig || ""), fix: String(x.fix || "") })).filter((x) => x.orig);
    /* 老錯誤：Claude 說的＋固定寫法自己抓（Claude 漏掉的也補上） */
    const hb = ((r && r.habits) || []).map(String).filter((x) => ES_HABITS.indexOf(x) > -1);
    ES_HABIT_RE.forEach(([re, n]) => { if (re.test(E.text) && hb.indexOf(n) < 0) hb.push(n); });
    esStore(E, { scores: sc, total: tot, reasons: reasons, errors: errors, habits: hb, fixes: fixes, habit: String((r && r.habit) || ""), good: String((r && r.good) || "") });
  }
  function esStore(E, g) {
    const d = today(), id = "e-" + d + "-" + uid36();
    const rec = Object.assign({ date: d, at: new Date().toISOString(), topic: (E.topic || "").trim(), text: E.text, words: esWords(E.text), mins: Math.round((Date.now() - E.start) / 60000) }, g || {});
    save("essay/" + id, rec); LS.set("margin_essay", null); S.draft.es = null;
    S.esView = id; S.screen = "esres"; window.scrollTo(0, 0); requestRender();
  }
  function vEsRes() {
    const r = esRows().find((x) => x.id === S.esView);
    if (!r) { S.screen = null; return vTools(); }
    let h = '<div class="gut"><div class="wrap fullwrap"><div class="top"><span class="num">' + esc(r.date) + "・" + r.words + " 字・" + r.mins + " 分</span>" +
      '<button class="link" data-act="es-back">回作文</button></div><h2 class="title">' + esc(r.topic || "作文") + "</h2>";
    if (r.scores) {
      h += '<section class="page"><div class="row sb"><h3>' + r.total + " / 20</h3><span class=\"small\">Claude 批改，不是官方閱卷</span></div><div class=\"lines num\">" +
        ES_RUBRIC.map(([k, mx]) => '<div class="esr"><b>' + k + "　" + r.scores[k] + " / " + mx + "</b>" + (r.reasons && r.reasons[k] ? '<span class="small">' + esc(r.reasons[k]) + "</span>" : "") + "</div>").join("") + "</div>" +
        (r.good ? '<p class="small">做得好：' + esc(r.good) + "</p>" : "") + "</section>";
      if (r.fixes && r.fixes.length) h += '<section class="page"><h3>最該改的句子</h3>' + r.fixes.map((f) =>
        '<div class="stack" style="gap:2px"><p class="meta" style="text-decoration:line-through">' + esc(f.orig) + "</p><p>" + esc(f.better) + '</p><p class="small">' + esc(f.why) + "</p></div>").join("") + "</section>";
      if (r.habits && r.habits.length) h += '<section class="page"><h3>犯到的老錯誤</h3><div class="chips">' + r.habits.map((x) => '<span class="pltag">' + esc(x) + "</span>").join("") + "</div></section>";
      if (r.errors && r.errors.length) {
        const g = {}; r.errors.forEach((x) => { (g[x.type] = g[x.type] || []).push(x); });
        h += '<section class="page"><div class="row sb"><h3>全部錯誤</h3><span class="meta num">' + Object.keys(g).map((k) => k + " " + g[k].length).join("・") + "</span></div>" +
          Object.keys(g).map((k) => '<div class="plrow"><span class="lab">' + esc(k) + "</span><div>" + g[k].map((x) => '<div><s class="meta">' + esc(x.orig) + "</s> → " + esc(x.fix) + "</div>").join("") + "</div></div>").join("") + "</section>";
      }
      if (r.habit) h += '<section class="page"><h3>下一篇只改這件事</h3><p>' + esc(r.habit) + "</p></section>";
    } else h += '<p class="meta">這篇沒有批改。</p>';
    h += '<details class="page"><summary>看全文</summary><p style="white-space:pre-wrap">' + esc(r.text) + "</p></details>";
    return h + '<div class="bottom">' + (S.esFromTask && S.active ? '<button class="btn p full" data-act="es-task-finish">完成這件事</button>' : '<button class="btn p full" data-act="es-back">回作文</button>') + "</div></div></div>";
  }
  /* ---------- 弱點地圖（2026-12-13）：reports/弱點地圖 做的頁面（線上叫 weak.html），iframe 打開；
     它從這裡讀錯題和卷子，照章節表和學測常考程度排出每科「立刻補」前 3 章。不存任何東西 */
  window.__marginWeak = { data() { return { mistakes: mRows(), papers: mPapers() }; } };
  function vWeak() {
    return '<div class="esbuild"><div class="top gut"><span>弱點地圖</span><button class="link" data-act="weak-back">回工具</button></div>' +
      '<iframe src="weak.html" title="弱點地圖"></iframe></div>';
  }
  function vEsBuild() {
    return '<div class="esbuild"><div class="top gut"><span>組句器</span><button class="link" data-act="es-back">回作文</button></div>' +
      '<iframe src="essay.html" title="英文作文組句器"></iframe></div>';
  }

  /* ---------- 背科（第三階段）：引擎是背科 App 的 core.js（window.BK），卡片是它的 cards.js；這裡只管畫面和存檔 ----------
     存檔拆成三種文件（都在私人區）：bk/state（設定、每天時間、回報、作廢、段考紀錄）、
     bkitems/<分片>（每張卡的進度，照抄本分片）、bkev/<日期-編號>（一次練習的作答紀錄，只寫不讀） */
  const BKE = window.BK;
  const BK_OK = !!(BKE && window.BK_CARDS);
  if (BK_OK) BKE.init(window.BK_CARDS);
  const BK_KEYS = ["v", "born", "set", "excl", "bad", "fd", "finalAt"];
  const BK_KIND = { P: "新卡", L: "新卡", M: "複習", F: "複習", H: "頑固", R: "再考", V: "複習", D: "段考" };
  function shardOf(id) {
    const p = String(id).split("#")[0]; let h = 2166136261;
    for (let i = 0; i < p.length; i++) { h ^= p.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return "s" + h.toString(16);
  }
  function bkBuild() {
    const old = S.bk, raw = viewDoc("bk/state"), st = clone(raw), items = {};
    Object.values(collect("bkitems/")).forEach((d) => Object.assign(items, d.items || {}));
    st.items = items; st.ev = [];
    if (!st.born) st.born = Date.now();
    const s = BKE.normalize(st), saved = { items: {}, state: {}, log: {} };
    Object.keys(s.items).forEach((id) => { saved.items[id] = JSON.stringify(s.items[id]); });
    /* 跟存檔裡原本的比（不是跟補上預設值之後的比）：第一次存的時候，開始日期和預設設定也會寫進去 */
    BK_KEYS.forEach((k) => { saved.state[k] = JSON.stringify(raw[k] === undefined ? null : raw[k]); });
    Object.keys((raw.log) || {}).forEach((d) => { saved.log[d] = JSON.stringify(raw.log[d]); });
    S.bk = { s: s, saved: saved, sess: null, cur: null, dirty: false, tab: old ? old.tab : "學測", fromTask: old ? old.fromTask : false, task: old ? old.task : null, ui: old ? old.ui : {}, result: old ? old.result : null };
  }
  function bk() { if (!S.bk || (S.bk.dirty && !S.bk.sess)) bkBuild(); return S.bk; }
  /* 跟上次存的比，有變的才存 */
  function bkPersist() {
    const B = S.bk, s = B.s, by = {};
    Object.keys(s.items).forEach((id) => {
      const j = JSON.stringify(s.items[id]);
      if (B.saved.items[id] !== j) { B.saved.items[id] = j; (by[shardOf(id)] = by[shardOf(id)] || {})[id] = s.items[id]; }
    });
    Object.keys(by).forEach((sh) => save("bkitems/" + sh, { items: clone(by[sh]) }));
    const p = {};
    BK_KEYS.forEach((k) => { const v = s[k] === undefined ? null : s[k], j = JSON.stringify(v); if (B.saved.state[k] !== j) { B.saved.state[k] = j; p[k] = clone(v); } });
    Object.keys(s.log).forEach((d) => { const j = JSON.stringify(s.log[d]); if (B.saved.log[d] !== j) { B.saved.log[d] = j; (p.log = p.log || {})[d] = clone(s.log[d]); } });
    if (Object.keys(p).length) save("bk/state", p);
    if (s.ev.length) {
      if (!B.evKey) { B.evKey = BKE.dateStr(Date.now()) + "-" + uid36(); B.evArr = []; }
      s.ev.forEach((e) => B.evArr.push(e)); s.ev.length = 0;
      save("bkev/" + B.evKey, { ev: B.evArr.slice() });
    }
  }
  const bkHome = () => BKE.home(bk().s, Date.now());
  function bkDueCount() { if (!BK_OK) return 0; const h = bkHome(); return h.hard + h.due + h.newToday; }
  const isBeikeTask = (t) => /背科/.test(t.name || "");
  function bkTick() { const B = S.bk, now = Date.now(), ms = now - B.lastTick; B.lastTick = now; if (B.sess && ms < 90000) BKE.addTime(B.s, ms, now); }
  function bkBegin(sess) {
    const B = bk(); B.sess = sess; B.stats = { n: 0, ok: 0 }; B.lastTick = Date.now(); B.evKey = null; B.result = null;
    bkPersist(); bkNext(); if (S.screen !== "bkend") S.screen = "bkq"; window.scrollTo(0, 0);
  }
  function bkNext() {
    const B = S.bk; bkTick(); bkPersist();
    B.cur = BKE.next(B.s, B.sess, Date.now());
    if (!B.cur) { bkFinish(); return; }
    /* 選擇題先想再選：think（只有題目）→ 按「想到了」才 ask（看選項）；saw＝看過選項了 */
    B.phase = B.cur.fmt === "M" ? "think" : "ask"; B.saw = false; B.pick = null; B.typed = ""; B.fb = null; B.shownAt = Date.now(); B.firstKey = 0; B.ui = {};
    S.draft.bkType = "";
    if (B.cur.fmt !== "M" && B.cur.mode === "type") S.focusId = "bk-inp";
  }
  const bkRt = () => (S.bk.firstKey || Date.now()) - S.bk.shownAt;
  /* grade：2＝「其實算對」這種勉強對（記憶模型記成勉強），其他不給 */
  function bkDone(good, pick, r, grade) {
    const B = S.bk, q = B.cur;
    const res = BKE.submit(B.s, B.sess, q, { ok: good, rt: r == null ? bkRt() : r, pick: pick, grade: grade }, Date.now());
    B.stats.n++; if (good) B.stats.ok++;
    if (B.task) { B.task.n++; if (good) B.task.ok++; B.task.subj[q.card.subj] = (B.task.subj[q.card.subj] || 0) + 1; }
    B.fbEv = B.evKey ? B.evArr.length : 0;   /* 這題的作答紀錄從哪裡開始（「其實是刪去的」要拿掉它） */
    bkPersist();
    B.phase = "fb"; B.fb = { good: good, again: res.again, pick: pick };
    window.scrollTo(0, 0);
  }
  function bkFinish() {
    const B = S.bk;
    if (!B.sess) return;
    bkTick();
    const left = BKE.left(B.sess), x = B.sess, st = B.stats || { n: 0, ok: 0 };
    let msg = "";
    if (x.folder) {
      const r = BKE.endFolder(B.s, x, Date.now());
      if (r) msg = folderShort(x.folder) + (r.done ? "：練完了 ✓" : "：中途結束") + "｜第一次就答對 " + r.ok + " / " + r.seen + " 張" + (r.done ? "；答錯的都再考到答對了" : "；還有 " + left + " 張沒答對");
    } else if (st.n) msg = "這次 " + st.n + " 題，答對 " + st.ok + (left ? "｜還有 " + left + " 張沒考到或要隔開再考，明天會排到" : "");
    B.sess = null; B.cur = null; bkPersist();
    B.result = msg || "這次沒有練到題目"; S.screen = "bkend";
  }
  /* 段考資料夾去掉「｜」前面；學測補充（補充｜科目）在練習畫面和結果只寫「學測補充」，科目已經在標籤上 */
  const folderShort = (f) => (f.indexOf("補充｜") === 0 ? "學測補充" : f.indexOf("｜") >= 0 ? f.slice(f.indexOf("｜") + 1) : f);
  function bkQ(text, fill) { const p = esc(text).split("＿＿"); return p[0] + (p.length > 1 ? '<span class="blank">' + (fill ? esc(fill) : "&nbsp;") + "</span>" + p.slice(1).join("＿＿") : ""); }
  function bkTimer() { return S.bk && S.bk.fromTask && S.active ? '<span class="num">計時 <span id="tm3">' + clock(activeMs(S.active, Date.now())) + "</span></span>" : ""; }

  /* 進度與熟度：照背科 App 的 progressHtml()；不顯示積欠 */
  function bkProgress(s) {
    const p = BKE.progress(s, Date.now());
    if (!p.subs.length) return "";
    const pct = (n, t) => (n / t * 100).toFixed(1) + "%", e = s.set.learnEnd;
    let x = '<section class="page"><div class="row sb"><h3>進度</h3><span class="meta num">' +
      (p.left ? (p.done ? "新卡預計 " + p.done.slice(5).replace("-", "/") + " 全部上完" : "新卡在 " + Number(e.slice(5, 7)) + "/" + Number(e.slice(8)) + " 前上不完") : "新卡都上完了 ✓") + "</span></div>";
    p.subs.forEach((r) => {
      x += '<div class="prow"><div class="row sb"><span>' + esc(r.subj) + '</span><span class="meta num">' + r.started + " / " + r.total + (r.hard ? "　頑固 " + r.hard : "") + "</span></div>" +
        '<div class="pbar"><i class="k" style="width:' + pct(r.know, r.total) + '"></i><i class="r" style="width:' + pct(r.recall, r.total) + '"></i>' +
        '<i class="l" style="width:' + pct(r.learn, r.total) + '"></i><i class="h" style="width:' + pct(r.hard, r.total) + '"></i></div>' +
        '<div class="small num">熟 ' + r.know + "・記得 " + r.recall + "・剛學 " + r.learn + (r.extra ? "　另有補充 " + r.extra : "") + "</div></div>";
    });
    return x + '<p class="small">熟＝隔 14 天以上還答對；記得＝填空答對過；剛學＝還在考選擇題。</p></section>';
  }
  /* 學測補充：重要度 1 的卡，不排進每天的複習，有空進去練到全對（照背科 App 的 extraHtml()） */
  function bkExtra(s) {
    const fs = BKE.folders(s, "補充");
    if (!fs.length) return "";
    return '<section class="page"><h3>學測補充</h3><p class="small">比較冷僻的卡，不排進每天的複習；有空進去練到全對。覺得其實很重要，按「回報」跟 Claude 說。</p>' +
      fs.map((f) => bkFold(f, f.subj)).join("") + "</section>";
  }
  /* 一個資料夾一行：名稱、張數、上次練的結果，選擇／填空（段考和學測補充共用） */
  function bkFold(f, name) {
    const L = f.last, info = L ? "上次 " + L.t.slice(5).replace("-", "/") + "：第一次就答對 " + L.ok + " / " + L.seen + (L.done ? "" : "（沒練完）") : "還沒練過";
    return '<div class="fold"><div class="t"><div>' + esc(name) + ' <span class="small num">' + f.n + ' 張</span></div><div class="small num">' + esc(info) + "</div></div>" +
      '<div class="row"><button class="btn s sm" data-act="bk-folder" data-f="' + esc(f.name) + '" data-m="M">選擇</button><button class="btn p sm" data-act="bk-folder" data-f="' + esc(f.name) + '" data-m="F">填空</button></div></div>';
  }

  function vBkHome(full) {
    if (!BK_OK) return '<main class="main top-pad gut"><div class="wrap stack"><p class="err">背科的卡片沒有載入，請重新整理。</p></div></main>';
    const B = bk(), s = B.s, h = bkHome(), fs = BKE.folders(s), nExam = fs.reduce((a, f) => a + f.n, 0), U = B.ui;
    let x = full
      ? '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>背科</span>' + bkTimer() + '<button class="link" data-act="bk-back-focus">回計時</button></div>'
      : '<main class="main top-pad gut"><div class="wrap stack"><div class="thead"><button class="link" data-act="tool-back" aria-label="回工具">‹</button><h2 class="title">背科</h2></div>' + connNote();
    if (B.result && !full) x += '<p class="meta" role="status">' + esc(B.result) + "</p>";
    x += chips("bk-tab", ["學測", "段考"], B.tab);
    if (B.tab === "學測") {
      const todo = h.hard + h.due + h.newToday;
      x += '<section class="page"><div class="row sb"><h3>今天</h3><span class="meta num">' + h.min + " / " + h.budget + ' 分鐘</span></div><div class="bar"><i style="width:' + Math.min(100, h.min / h.budget * 100) + '%"></i></div><p class="small">保底 ' + h.floor + " 分鐘；做到就算有守住</p>";
      if (!h.total) x += '<p class="meta">還沒有學測卡片。把要背的筆記拍照，放進電腦的 data/背科/待匯入/，跟 Claude 說「匯入背科」。</p>';
      else {
        /* 分科（照背科 App 的 xueceHtml()）：每科一行各自開始；那科的新卡上完還有排隊就「再來 10 張」（只加那科，明天照常；
           過了學新卡的期限不出現，按了也不會有新卡）；最下面「全部混著練」 */
        const learn = BKE.dateStr(Date.now()) <= s.set.learnEnd;
        x += "<div>" + BKE.subjects(s, Date.now()).map((r) => {
          const n = r.hard + r.due + r.newToday;
          return '<div class="fold"><div class="t"><div>' + esc(r.subj) + '</div><div class="small num">到期 ' + (r.hard + r.due) + "・新卡 " + r.newToday + (r.newWaiting > r.newToday ? "（排隊 " + (r.newWaiting - r.newToday) + "）" : "") + "</div></div>" +
            (n ? '<button class="btn s sm" data-act="bk-start" data-subj="' + esc(r.subj) + '">開始</button>'
              : r.newWaiting && learn ? '<button class="link" data-act="bk-more" data-subj="' + esc(r.subj) + '">再來 10 張</button>'
              : '<span class="small">完成 ✓</span>') + "</div>";
        }).join("") + "</div>";
        if (todo) x += '<button class="btn p" data-act="bk-start">全部混著練（' + todo + " 張）</button>";
        else if (h.soon) x += '<p class="meta">剛答錯的 ' + h.soon + " 張，隔 10 分鐘以上再考比較有效；晚一點再回來，或明天會排到。</p>";
        else x += '<p class="meta">今天的都練完了 ✓</p>';
        if (h.min >= h.budget && todo) x += '<p class="small">今天已經練滿 ' + h.budget + " 分鐘，可以繼續，但不用勉強。</p>";
      }
      x += "</section>" + bkProgress(s) + bkExtra(s);
    } else {
      if (!fs.length) x += '<section class="page"><p class="meta">還沒有段考資料夾。匯入筆記時跟 Claude 說「放段考」，並說是哪一科、哪個主題。</p></section>';
      let subj = null;
      fs.forEach((f) => {
        if (f.subj !== subj) { if (subj !== null) x += "</section>"; subj = f.subj; x += '<section class="page"><h3>' + esc(subj) + "</h3>"; }
        x += bkFold(f, folderShort(f.name));
      });
      if (fs.length) x += '</section><p class="small">資料夾裡會練到每張都答對一次；答錯的隔幾題再考。這裡練的不影響學測的排程。</p>';
    }
    if (!full && !(S.ui.bkSet || U.imp || U.allAsk || U.impMsg)) return x + '<section class="page"><div class="row sb"><h3>設定與紀錄</h3><button class="link" data-act="bk-set">展開</button></div></section></div></main>';
    if (!full) {
      x += '<section class="page"><div class="row sb"><h3>設定與紀錄</h3><button class="link" data-act="bk-set">收起</button></div><div class="q"><span class="lab">學測每天目標（分鐘）</span>' + chips("bk-budget", ["10", "15", "20", "30"], String(s.set.budget)) + "</div>" +
        '<p class="meta num">學測 ' + h.total + " 張、段考 " + nExam + " 張；回報 " + s.bad.length + " 題（Claude 在電腦上讀得到，不用複製）</p>";
      if (h.newWaiting > h.newToday) x += U.allAsk
        ? '<div class="tip">今天把學測排隊的 ' + h.newWaiting + " 張新卡全部上？明天恢復每天 " + s.set.newMax + ' 張。張數多會練比較久，記得留時間睡覺。<div class="pair" style="margin-top:8px"><button class="btn s" data-act="bk-all-no">取消</button><button class="btn p" data-act="bk-all-yes">全部上</button></div></div>'
        : '<button class="btn s" data-act="bk-all-ask">學測：今天 ' + h.newWaiting + " 張新卡全部上</button>";
      x += U.imp
        ? '<div class="q"><label class="lab" for="bk-imp">貼上舊背科 App 的備份（設定與紀錄 → 複製備份）</label><textarea class="inp" id="bk-imp" rows="3" data-draft="bkImp"></textarea>' +
          (U.impErr ? '<p class="err">' + esc(U.impErr) + "</p>" : "") +
          (U.impAsk ? '<div class="tip">Margin 裡已經有背科進度，匯入會整份換掉。確定嗎？<div class="pair" style="margin-top:8px"><button class="btn s" data-act="bk-imp-no">取消</button><button class="btn p" data-act="bk-imp-yes">換掉</button></div></div>'
            : '<button class="btn p" data-act="bk-imp-go">匯入</button>') + "</div>"
        : '<button class="btn s" data-act="bk-imp-open">匯入舊進度</button>';
      if (U.impMsg) x += '<p class="meta" role="status">' + esc(U.impMsg) + "</p>";
      x += '<p class="small">題目由 Claude 依你的筆記產生，不是大考中心的題目；有問題請按「回報」。</p></section></div></main>';
      return x;
    }
    return x + '<div class="bottom"><button class="btn p full" data-act="bk-task-finish">完成這件事</button></div></div></div>';
  }

  function vBkQ() {
    const B = S.bk, q = B.cur, c = q.card, h = bkHome();
    let x = '<div class="gut"><div class="wrap fullwrap"><div class="top"><span class="row"><span class="tagc">' + esc(c.subj) + '</span><span class="small">' + esc(B.sess.folder ? folderShort(B.sess.folder) : BK_KIND[q.kind]) + "</span></span>" + bkTimer() +
      '<button class="link" data-act="bk-end">結束</button></div>' +
      (B.sess.folder ? "" : '<p class="small num">今天 ' + h.min + " / " + h.budget + " 分</p>") +
      '<section class="page"><div class="bq">' + bkQ(c.q, B.phase === "fb" && B.fb.good && q.fmt !== "M" ? c.a : "") + "</div></section>";
    const ctx = c.ctx ? '<div class="small">筆記：' + esc(c.ctx) + "</div>" : "";
    if (q.fmt === "M" && B.phase === "think") {
      /* 先想再選（照背科 App）：先只出題目，想到了才看選項；想不出來＝不會，直接看答案 */
      x += '<p class="meta">先在心裡想出答案，想到了再看選項。</p><div class="pair"><button class="btn s" data-act="bk-noidea">想不出來</button><button class="btn p" data-act="bk-think">想到了，看選項</button></div>';
    } else if (q.fmt === "M" && B.saw) {
      x += '<div class="stack" style="gap:8px">' + q.opts.map((o, i) => {
        let cls = "opt", mark = "";
        if (B.phase === "fb") { if (o === c.a) { cls += " right"; mark = "✓ "; } else if (o === B.pick) { cls += " wrong"; mark = "✕ "; } }
        return '<button class="' + cls + '" data-act="bk-pick" data-i="' + i + '"' + (B.phase === "fb" ? " disabled" : "") + ">" + mark + esc(o) + "</button>";
      }).join("") + (B.phase === "fb" ? "" : '<button class="opt idk" data-act="bk-pick" data-i="-1">其實不知道</button>') + "</div>";
    } else if (B.phase === "ask" && q.mode === "type") {
      x += (q.hint ? '<p class="small">' + esc(q.hint) + "</p>" : "") + '<input class="inp" id="bk-inp" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="填入空格的答案" data-draft="bkType" value="' + esc(S.draft.bkType || "") + '">' +
        '<div class="pair"><button class="btn s" data-act="bk-idk">不知道</button><button class="btn p" data-act="bk-send">送出</button></div>';
    } else if (B.phase === "ask") {
      x += '<p class="meta">先在心裡（或紙上）想好答案，再看答案。</p><button class="btn p" data-act="bk-show">看答案</button>';
    } else if (B.phase === "judge") {
      x += '<section class="page"><div>你寫：<b>' + esc(B.typed) + '</b></div><div>答案：<b class="ans">' + esc(c.a) + "</b></div>" + ctx + '</section><div class="pair"><button class="btn s" data-act="bk-judge" data-ok="1">其實算對</button><button class="btn p" data-act="bk-judge" data-ok="0">算錯</button></div>';
    } else if (B.phase === "self") {
      x += '<section class="page"><div>答案：<b class="ans">' + esc(c.a) + "</b></div>" + ctx + '</section><div class="pair"><button class="btn s" data-act="bk-self" data-ok="0">沒想出來／想錯</button><button class="btn p" data-act="bk-self" data-ok="1">想對了</button></div><p class="small">完全想對才算對；差一點也算錯，隔幾題會再考。</p>';
    }
    if (B.phase === "fb") {
      const f = B.fb, lag = B.sess.folder ? B.sess.lag : BKE.LAG;
      x += f.elim ? '<section class="page"><div class="badline">改成不會：答案是 <b class="ans">' + esc(c.a) + "</b></div>" + ctx + (f.again ? '<div class="small">隔 ' + lag + " 題再考一次。</div>" : "") + "</section>"
        : f.good ? '<p class="okline">✓ 答對' + (q.fmt === "M" ? "" : "：" + esc(c.a)) + "</p>" +
          (q.fmt === "M" ? '<button class="link" data-act="bk-elim" style="align-self:flex-start;margin-left:-8px">其實是刪去的／猜的</button>' : "")
        : '<section class="page">' + (f.pick && f.pick !== "?" && f.pick !== "自評" ? "<div>你答：" + esc(f.pick) + "</div>" : "") + '<div class="badline">✕ 答案：<b class="ans">' + esc(c.a) + "</b></div>" + ctx + (f.again ? '<div class="small">隔 ' + lag + " 題再考一次。</div>" : "") + "</section>";
      x += '<div class="bottom"><button class="btn p full" data-act="bk-next">下一題</button>';
      if (B.ui.rep) x += '<div class="q"><label class="lab" for="bk-rep">哪裡有問題？</label><input class="inp" id="bk-rep" data-draft="bkRep" placeholder="例：答案錯、選項也說得通、看不懂"><button class="btn s" data-act="bk-rep-send">送出回報</button></div>';
      else if (B.ui.skip) x += '<div class="tip">這張以後不再出現？<div class="pair" style="margin-top:8px"><button class="btn s" data-act="bk-skip-no">取消</button><button class="btn p" data-act="bk-skip-yes">不用背了</button></div></div>';
      else x += '<div class="row sb"><button class="link" data-act="bk-rep-open">回報這題有問題</button><button class="link" data-act="bk-skip-ask">這張不用背了</button></div>';
      if (B.ui.repDone) x += '<p class="small" role="status">已記下，Claude 在電腦上讀得到。</p>';
      x += "</div>";
    }
    return x + "</div></div>";
  }
  function vBkEnd() {
    const B = S.bk;
    return '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>背科</span>' + bkTimer() + "<span></span></div>" +
      '<h2 class="title">' + esc(B.result) + "</h2>" +
      '<div class="bottom">' + (B.fromTask && S.active ? '<button class="btn s full" data-act="bk-again">回背科</button><button class="btn p full" data-act="bk-task-finish">完成這件事</button>' : '<button class="btn p full" data-act="bk-again">回背科</button>') + "</div></div></div>";
  }
  function bkImport() {
    const B = bk(), U = B.ui, t = (S.draft.bkImp || "").trim();
    let o;
    try { o = JSON.parse(t); if (!o || !o.items) throw 0; } catch (e) { U.impErr = "這不是背科的備份：在舊背科 App 的「設定與紀錄」按「複製備份」，再貼過來。"; return; }
    const s2 = BKE.normalize(o), ev = s2.ev || [];
    /* 整份換掉：狀態、每個分片；舊分片沒有的也清空 */
    const st = {}; BK_KEYS.forEach((k) => { st[k] = s2[k] === undefined ? null : s2[k]; }); st.log = s2.log;
    save("bk/state", st, { replace: true });
    const by = {};
    Object.keys(s2.items).forEach((id) => { (by[shardOf(id)] = by[shardOf(id)] || {})[id] = s2.items[id]; });
    Object.keys(collect("bkitems/")).forEach((sh) => { if (!by[sh]) by[sh] = {}; });
    Object.keys(by).forEach((sh) => save("bkitems/" + sh, { items: by[sh] }, { replace: true }));
    const g = {};
    ev.forEach((e) => { const d = BKE.dateStr(e[0] * 1000); (g[d] = g[d] || []).push(e); });
    Object.keys(g).forEach((d) => save("bkev/" + d + "-import", { ev: g[d] }, { replace: true }));
    S.draft.bkImp = ""; S.bk = null; bkBuild();
    S.bk.ui = { impMsg: "匯入了：學測 " + Object.keys(s2.items).length + " 張的進度、段考 " + Object.keys(s2.fd || {}).length + " 個資料夾的紀錄、" + ev.length + " 筆作答紀錄。舊 App 先留著，確認沒問題再停用。" };
  }
  function bkTaskFinish() {
    /* 錯題回顧那樣：背科這段記成一段讀書，題數用這次練習的答對／總題數 */
    const B = S.bk, T = B.task || { n: 0, ok: 0, subj: {} };
    let top = "", n = 0; Object.keys(T.subj).forEach((k) => { if (T.subj[k] > n) { n = T.subj[k]; top = k; } });
    const c = S.active ? taskCtx(S.active.date, S.active.taskId).t : null;
    S.draft.done = { subject: top || (c && c.subject) || "", method: "自我測驗", focus: null, right: T.n ? String(T.ok) : "", total: T.n ? String(T.n) : "", skip: !T.n };
    B.fromTask = false; B.task = null;
    ACT.finish();
  }
  function openBeikeFromTask() { const B = bk(); B.fromTask = true; B.task = B.task || { n: 0, ok: 0, subj: {} }; B.result = null; S.screen = "bkhome"; window.scrollTo(0, 0); }

  /* ---------- 單字（第四階段）：引擎是單字 v2 的 core.js（window.V2），字庫是它的 data/*.js；這裡只管畫面、計時和存檔 ----------
     字庫約 1.9 MB，打開「工具」或今天的單字任務時才載入。存檔怎麼拆見 vocab-store.js */
  const MV = window.MarginVocab;
  const VC_FILES = ["vocab/bank.js"].concat(Array.from({ length: 48 }, (_, i) => "vocab/w" + (i + 1) + ".js"), ["vocab/p1.js", "vocab/prio.js", "vocab/dist.js", "vocab/core.js",
    "vocab-pairs.js", "vocab-groups.js", "vocab-senses.js", "vocab-extra.js"]);   /* 最後四個：一字多義、相似字＆同字根（vocab-pairs.js 2026-12-26 起不出題，配對都併進字組） */
  const VC_IDLE = 90000, VC_AUTO = 1200, VC_AUTO_MC = 2500;   /* 選擇題答對留 2.5 秒才自動下一題：來得及按「其實是刪去的／猜的」 */
  /* 每題倒數：看英選中 3 秒、句子題 10 秒（2026-11-04 從 5／15 秒縮短；拼字不倒數）。
     2026-11-10 先想再選：倒數算在「想」這一步，時間到＝想不出來；出了選項就不倒數 */
  const VC_CD = { A: 3000, B: 10000 };
  const VC_GAP = 350;   /* 剛出選項 0.35 秒內點的不算（連點「想到了」會點到選項） */
  /* 這台裝置的代號：答題速度（rt）照裝置分開比 */
  const VDEV = (() => { let d = LS.get("margin_vdev", null); if (!d) { d = "m" + Math.random().toString(36).slice(2, 7); LS.set("margin_vdev", d); } return d; })();
  const VC_STATE = ["v", "born", "poolV", "finalAt", "oldAt", "oldDaily", "oldExp", "scrAt", "setV", "bad"];
  const VC_OBJ = ["set", "rt", "gone", "excl"];   /* 物件：只送變了的鍵，刪掉的鍵送 null */
  const VC_OUT = {
    known: "已經會了，14 天後再考", known4: "答對了，4 天後再考", known30: "會了，30 天後再考一次", learn: "看一下學習卡，隔幾題再考", learned: "明天再考",
    relearn: "隔幾題再考一次", hold: "明天再考", mistap: "答得太快，可能是誤觸，明天再考", "void": "答得太快，這題不算，隔幾題再考",
    down: "隔幾題再考一次", again: "隔幾題再考一次", hard: "隔幾題再考一次；這個字錯了好幾次，之後會用頑固字的方式練",
    hardMiss: "先看一次卡片，隔幾題再考", hardHold: "明天再考", hardOk: "不同天再答對一次就畢業", graduate: "畢業了，回到一般複習",
    know: "標成會了，30 天後再考一次", bgrace: "句子題第一次錯，先不降階，明天再考一次"
  };
  const isVocabTask = (t) => /單字/.test(t.name || "");
  function vcReady() {
    if (S.vcReady) return true;
    if (window.V2 && window.WORD_BANK && window.WORD_BANK.length) { window.V2.init(window.WORD_BANK, window.EXAM_PRIO || [], window.VOCAB_DIST || {}); if (window.VX) window.VX.init(window.V2, window.WORD_BANK, { pairs: window.VX_PAIRS, groups: window.VX_GROUPS, senses: window.VX_SENSES }); S.vcReady = true; return true; }
    vcLoad(); return false;
  }
  function vcLoad() {
    if (S.vcLoading || S.vcErr) return;
    S.vcLoading = true;
    try {
      VC_FILES.forEach((src, i) => {
        const el = document.createElement("script"); el.src = src; el.async = false;
        el.onerror = () => { S.vcErr = "字庫有一部分沒載入（" + src + "），請重新整理。"; requestRender(); };
        if (i === VC_FILES.length - 1) el.onload = () => { S.vcLoading = false; if (!S.vcErr) { vcReady(); requestRender(); } };
        document.body.appendChild(el);
      });
    } catch (e) { S.vcErr = "字庫載入失敗，請重新整理。"; }
  }
  /* 練一字多義、相似字時也不重建：練習時間先記在記憶體，每 30 秒才存一次 */
  function vc() { if (!vcReady()) return null; if (!S.vc || (S.vc.dirty && !S.vc.sess && S.screen !== "vxq")) vcBuild(); return S.vc; }
  function vcBuild() {
    const old = S.vc, raw = viewDoc("vc/state"), pd = viewDoc("vc/pool"), sh = collect("vcitems/");
    let s = MV.fromDocs(raw, pd, sh);
    /* 跟資料庫裡原本的比（不是跟補上預設值之後的比）：第一次存的時候，補上的欄位也會寫進去 */
    const saved = { st: {}, obj: {}, log: {}, items: {}, pool: (pd.pool || []).slice(), scr: (pd.scr || []).slice() };
    VC_STATE.forEach((k) => { saved.st[k] = JSON.stringify(raw[k] == null ? null : raw[k]); });
    VC_OBJ.forEach((k) => { saved.obj[k] = MV.strip(raw[k] || {}); });
    Object.keys(raw.log || {}).forEach((d) => { if (raw.log[d]) saved.log[d] = MV.strip(raw.log[d]); });
    Object.keys(sh).forEach((k) => { const it = sh[k].items || {}; Object.keys(it).forEach((id) => { if (it[id]) saved.items[id] = JSON.stringify(it[id]); }); });
    if (s) {
      const now = Date.now();
      s = window.V2.normalize(s);
      if (window.VX) window.V2.markSplit(s, now);   /* 分成三個部分（2026-12-20）：第二個以後的意思交給一字多義，只做一次 */
      window.V2.refreshPool(s); window.V2.markScreen(s, now); window.V2.markOld(s, now);
      /* Claude 從雲端搬 v2 進度時留 rtAdopt：第一台打開的裝置接手 v2 的答題速度紀錄（同匯入時的 vcMapDev），只做一次 */
      if (raw.rtAdopt) { vcMapDev(s); save("vc/state", { rtAdopt: null }); }
    }
    S.vc = { s: s, saved: saved, sess: null, st: null, dirty: false, ui: old ? old.ui : {}, result: old ? old.result : null, pend: 0, lastTick: 0, lastAct: 0 };
    if (s) vcPersist();
  }
  /* 新字池、快篩清單只會「從中間拿掉」（學了、快篩完）：拿掉的不必重寫整份清單，順序真的變了才寫 */
  function vcSameList(savedL, cur, gone) {
    let j = 0;
    for (const id of savedL) { if (j < cur.length && cur[j] === id) { j++; continue; } if (!gone(id)) return false; }
    return j === cur.length;
  }
  /* 跟上次存的比，有變的才存。ids：只看這幾個字義的進度（答一題時）；不給就全部比 */
  function vcPersist(ids) {
    const V = S.vc, s = V && V.s;
    if (!s) return;
    const by = {};
    (ids || Object.keys(s.items)).forEach((id) => {
      const it = s.items[id]; if (!it) return;
      const j = JSON.stringify(it);
      if (V.saved.items[id] !== j) { V.saved.items[id] = j; (by[MV.shardOf(id)] = by[MV.shardOf(id)] || {})[id] = clone(it); }
    });
    Object.keys(by).forEach((k) => save("vcitems/" + k, { items: by[k] }));
    const p = {};
    VC_STATE.forEach((k) => { const v = s[k] === undefined ? null : s[k], j = JSON.stringify(v); if (V.saved.st[k] !== j) { V.saved.st[k] = j; p[k] = JSON.parse(j); } });
    VC_OBJ.forEach((k) => { const q = MV.objPatch(V.saved.obj[k], s[k]); if (q) { p[k] = q; V.saved.obj[k] = clone(s[k]); } });
    Object.keys(s.log).forEach((d) => { const q = MV.objPatch(V.saved.log[d], s.log[d]); if (q) { (p.log = p.log || {})[d] = q; V.saved.log[d] = clone(s.log[d]); } });
    const inScr = {}; s.scr.forEach((id) => { inScr[id] = 1; });
    const sense = window.V2.sense;
    const poolOk = vcSameList(V.saved.pool, s.pool, (id) => !sense(id) || s.items[id] || s.excl[id] || s.gone[id] || inScr[id]);
    const scrOk = vcSameList(V.saved.scr, s.scr, (id) => !sense(id) || s.items[id] || s.gone[id]);
    if (!poolOk || !scrOk) { V.saved.pool = s.pool.slice(); V.saved.scr = s.scr.slice(); save("vc/pool", { pool: s.pool.slice(), scr: s.scr.slice() }); }
    /* 同 v2：有存東西就更新 mtime（搬回 v2 合併時用）；沒變就不寫，免得資料庫回傳後又寫一次 */
    if (Object.keys(p).length || Object.keys(by).length || !poolOk || !scrOk) { s.mtime = p.mtime = Date.now(); save("vc/state", p); }
    if (V.sess && V.sess.events.length) {
      if (!V.evKey) { V.evKey = window.V2.dateStr(Date.now()) + "-" + uid36(); V.evArr = []; }
      V.sess.events.splice(0).forEach((e) => V.evArr.push(e));
      save("vcev/" + V.evKey, { ev: V.evArr.slice() });
    }
  }
  const vcMs = (s) => ((s.log[window.V2.dateStr(Date.now())] || {}).ms || 0);
  function vcDueCount() { const V = vc(); if (!V || !V.s) return 0; const h = window.V2.homeInfo(V.s, Date.now()); return Math.min(h.today, vcLeftB(V.s)) + vxLeft("s") + vxLeft("g"); }   /* 舊字不算：今天的都做完才做 */
  function vcTimer() { return S.vcTask && S.active ? '<span class="num">計時 <span id="tm4">' + clock(activeMs(S.active, Date.now())) + "</span></span>" : ""; }
  function vcTags(o) { return '<span class="vtag">' + esc(o.p) + '</span><span class="vlv num">' + (o.ph ? "片語" : o.rawLv === 0 ? "表外" : o.lv + " 級") + "</span>"; }
  function vcOut(r) { return r.out === "up1" || r.out === "up2" ? (window.V2.INT[r.pos] <= 1 ? "明天再考" : "下次：" + window.V2.INT[r.pos] + " 天後") + (r.out === "up2" ? "（又快又對，跳兩階）" : "") : VC_OUT[r.out] || ""; }
  function vcHas(s) { return Object.keys(s.items).length || Object.keys(s.log).some((d) => s.log[d].a); }
  /* 每 50 題一段：今天答了幾題（「我會」也算一題） */
  function vcDone(s) { return vcDayN(s, window.V2.dateStr(Date.now())); }
  /* 某一天做了幾題：原本的單字＋一字多義、相似字（後兩個的紀錄在 vx/state） */
  function vcDayN(s, d) { const l = s.log[d] || {}; return (l.a || 0) + (l.kn || 0) + (vxLog()[d] || { a: 0 }).a; }
  function vxLog() { return (S.vx ? S.vx.X : viewDoc("vx/state")).log || {}; }
  /* 每天目標題數（2026-11-11 使用者：「我還希望可以有一個每日目標的題數」）：設定裡選，取代每天目標分鐘；時段照舊自己排，時段頁和首頁對照目標。
     沒選過就用排的時段加起來（沒排時段 300 題）。依據：「做幾題」的任務目標讓練習量和成績都上升（Clark 等，2020） */
  const VC_TGT = [100, 150, 200, 250, 300, 400, 500, 600];
  function vcTarget(s) { const t = +s.set.target; if (t > 0) return t; const n = vcSlots(s).reduce((a, x) => a + (x.n || 1), 0); return n ? n * window.V2.STAGE : 300; }
  /* 三個部分每天各做幾題（2026-12-20 使用者：「把三個部分暫時獨立，並且可以自己控制題數，明天分配完再一起」）。
     加起來＝每天目標題數；沒設過：一字多義 20、相似字 10、其他給原本的單字。
     set.apart：沒設或 1＝分開做（各自開始）、0＝一起做（按一次開始，照順序帶完）；設定裡可以切換，兩種都照這裡的題數 */
  const VC_NMAX = 600;
  const vcApart = (s) => s.set.apart !== 0;
  function vcNs(s) {
    const d = window.VX ? window.VX.DEF : { s: 0, g: 0 }, v = (x, y) => (x == null ? y : +x), a = v(s.set.nS, d.s), g = v(s.set.nG, d.g);
    return { s: a, g: g, b: v(s.set.nB, Math.max(0, vcTarget(s) - a - g)) };
  }
  function vcSetN(k, n) {
    const s = vc().s, N = vcNs(s);
    if (!(k in N) || !isFinite(n)) return;
    N[k] = Math.min(VC_NMAX, Math.max(0, Math.round(n)));
    s.set.nS = N.s; s.set.nG = N.g; s.set.nB = N.b; s.set.target = N.s + N.g + N.b;
    vcPersist([]);
  }
  /* 原本的單字今天做了幾題、照設的題數還有幾題 */
  function vcBaseN(s) { const l = s.log[window.V2.dateStr(Date.now())] || {}; return (l.a || 0) + (l.kn || 0); }
  function vcLeftB(s) { return Math.max(0, vcNs(s).b - vcBaseN(s)); }
  /* 這週（週一起）做了幾題、還能休幾天：每週目標＝每天目標題數 × 5，允許 2 天沒做到低標（docs/學習科學.md 第七節 B：緊急額度、新起點）。
     低標＝前兩個時段的題數，沒排時段就是目標的一半 */
  function vcWeek(s) {
    const now = Date.now(), dow = (new Date(now).getDay() + 6) % 7, T = vcTarget(s), P = vcPart(s, 0);
    const lowQ = P.lowAt ? P.ends[P.lowAt - 1] * window.V2.STAGE : Math.round(T / 2);
    let q = 0, miss = 0;
    for (let i = 0; i <= dow; i++) {
      const n = vcDayN(s, window.V2.dateStr(now - i * 86400000));
      q += n;
      if (i > 0 && n < lowQ) miss++;
    }
    return { q: q, goal: T * 5, rest: Math.max(0, 2 - miss) };
  }
  /* 一天的時段自己一個一個加（2026-11-10，原本固定 A～D 四段）：預設空白，「＋ 加一段」選時間和 1 或 2 段（一段＝50 題，約 6 分），可上下移、刪除，最多 10 段。
     做完前兩段就是低標（範圍目標：Scott & Nowlis 2013）；只排 1 段的話那段就是低標。
     時段存在單字設定 set.slots；用今天做了幾段（vcDone ÷ 50）判斷做到哪個時段，不看時鐘 */
  const VC_MAX = 10;   /* 2026-11-16 使用者要放寬（原本 6） */
  const VC_SLOT_OPTS = [["上學前・通勤只在坐車時做", ["通勤（去）", "早自習"]], ["在學校・午休建議睡 10～20 分", ["第一節下課", "第二節下課", "第三節下課", "第四節下課", "午餐後", "午休前", "下午下課"]], ["放學後", ["放學", "通勤（回）", "晚餐後"]]];
  const VC_LOW = 2;   /* 前兩個時段＝低標 */
  const vcSlots = (s) => (Array.isArray(s.set.slots) ? s.set.slots.slice(0, VC_MAX) : []);
  /* 今天做到哪：seg＝做完幾段、i＝現在該做的時段（＝時段數：排的都做完了，之後是加碼）、ends＝每個時段做完時的累計段數、low＝低標做到了沒 */
  function vcPart(s, n) {
    const sl = vcSlots(s), seg = Math.floor((n == null ? vcDone(s) : n) / window.V2.STAGE), ends = [];
    sl.reduce((a, x) => { ends.push(a + (x.n || 1)); return a + (x.n || 1); }, 0);
    let i = 0; while (i < sl.length && seg >= ends[i]) i++;
    const lowAt = Math.min(VC_LOW, sl.length);
    return { sl: sl, seg: seg, ends: ends, i: i, lowAt: lowAt, low: lowAt > 0 && seg >= ends[lowAt - 1] };
  }
  const VC_ABCD = "ABCDEFGHIJ";
  /* 練習時頂端寫的「現在是哪一段」 */
  const vcSegLab = (P) => (P.i < P.sl.length ? VC_ABCD[P.i] : P.sl.length ? "加碼" : "第 " + (P.seg + 1) + " 段");
  function vcSaveSlots(sl) { const V = vc(); V.s.set.slots = sl.slice(0, VC_MAX).map((x) => ({ t: x.t, n: x.n || 1 })); vcPersist([]); }
  /* 按過「我會」的字，之後第一次作答的答對率（core.js 記在 it.knr）；20 個以上、低於 85% 就提醒 */
  const VC_KN_MIN = 20, VC_KN_OK = 85;
  function vcKnowRate(s) {
    let n = 0, ok = 0;
    Object.keys(s.items).forEach((id) => { const r = s.items[id].knr; if (r != null) { n++; ok += r; } });
    return { n: n, pct: n ? Math.round(100 * ok / n) : 0, low: n >= VC_KN_MIN && 100 * ok / n < VC_KN_OK };
  }
  /* 倒數：開一題就開始；切走（看不到畫面）就停，回來重新倒數 */
  function vcCdClear() { const V = S.vc; if (V && V.cdT) { clearTimeout(V.cdT); V.cdT = null; } }
  function vcCdStart() {
    const V = S.vc, st = V && V.st;
    vcCdClear();
    if (!st || st.done || !st.q || !VC_CD[st.q.fmt] || V.thinkMs != null) { if (V) V.cdMs = 0; return; }
    V.cdMs = VC_CD[st.q.fmt]; V.cdAt = Date.now();
    V.cdT = setTimeout(() => {
      V.cdT = null;
      if (S.vc !== V || V.st !== st || st.done || S.screen !== "vcq") return;
      V.timedOut = true; vcPick(-1); render();
    }, V.cdMs);
  }
  /* 例句裡的英文字都可以點（看意思）；文字先跳脫再包 */
  function vcLink(text) {
    return String(text || "").split(/([A-Za-z][A-Za-z'\-]*)/).map((p, i) => (i % 2 ? '<span class="vw" data-act="vc-look" data-w="' + esc(p) + '">' + esc(p) + "</span>" : esc(p))).join("");
  }
  function vcLookHTML() {
    const L = S.ui.vlook;
    if (!L) return "";
    const r = L.r, V = S.vc;
    let x = '<div class="vpop" role="dialog" aria-label="' + esc(L.w) + ' 的意思"><div class="row sb"><b>' + esc(r ? r.w : L.w) + "</b>" + '<button class="link" data-act="vc-look-close">關閉</button></div>';
    if (!r) return x + '<p class="meta">字庫裡沒有這個字。</p></div>';
    x += '<div class="row">' + '<span class="vlv num">' + (r.ph ? "片語" : r.rawLv === 0 ? "表外" : r.lv + " 級") + "</span></div>";
    x += r.senses.slice(0, 4).map((o) => '<div class="small"><span class="vtag">' + esc(o.p) + "</span> " + esc(o.zh) + (V && V.s ? "・" + esc(vcStat(o.id)) : "") + "</div>").join("");
    return x + "</div>";
  }
  /* 這個意思練到哪：第二個以後的意思看一字多義的進度 */
  const VX_ST = { known: "會了", near: "快熟", weak: "不熟", fresh: "還沒練" };
  function vcStat(id) {
    const V = S.vc, W = window.V2.mine(V.s, id) ? null : vx();
    return W ? "一字多義・" + VX_ST[window.VX.state(W.X, V.s, "s|" + id)] : window.V2.senseStatus(V.s, id);
  }
  /* 查單字：英文開頭或中文。最多 4 個；結果只有 1、2 個才附例句（一個畫面放得下） */
  function vcFindHTML(q) {
    const V = S.vc, rs = window.V2.searchWords(q, 4);
    if (!String(q || "").trim()) return "";
    if (!rs.length) return '<p class="meta">找不到。</p>';
    return rs.map((r) => {
      const c = rs.length <= 2 && window.V2.card(V.s, r.senses[0].id, false), ex = c && c.ex[0];
      return '<div class="vex"><div><b>' + esc(r.w) + '</b> <span class="vlv num">' + (r.ph ? "片語" : r.rawLv === 0 ? "表外" : r.lv + " 級") + "</span></div>" +
        r.senses.map((o) => '<div class="small"><span class="vtag">' + esc(o.p) + "</span> " + esc(o.zh) + "・" + esc(vcStat(o.id)) + "</div>").join("") +
        (ex ? '<div class="small">' + vcLink(ex.en) + "</div>" : "") + "</div>";
    }).join("");
  }
  /* 進度與紀錄 */
  function vcStatsHTML(s) {
    const lv = {}; s.pool.forEach((id) => { const x = window.V2.sense(id); if (x) lv[x.lv] = (lv[x.lv] || 0) + 1; });
    let fresh = 0, mid = 0, solid = 0, hard = 0, old = 0;
    Object.keys(s.items).forEach((id) => { if (!window.V2.mine(s, id)) return; const it = s.items[id]; if (it.hard) hard++; else if (it.pos >= 4) solid++; else if (it.pos >= 2) mid++; else fresh++; if (it.old) old++; });
    const P = window.EXAM_PRIO || [], got = P.filter((w) => s.items[w + "::0"] || s.excl[w + "::0"]).length, kn = vcKnowRate(s);
    let x = '<div class="lines num"><div>新字池還有：' + [3, 4, 5, 6].filter((k) => lv[k]).map((k) => k + " 級 " + lv[k]).join("・") + "（共 " + s.pool.length + "）</div>" +
      "<div>快篩還有 " + s.scr.length + "・舊字（搬家積欠）還有 " + old + "</div>" +
      "<div>在練：剛學 " + fresh + "・記得 " + mid + "・熟 " + solid + "・頑固 " + hard + "</div>" +
      "<div>歷屆學測重要字：學了 " + got + " / " + P.length + "</div>" +
      "<div>按「我會」的字，30 天後再考：" + (kn.n ? "答對 " + kn.pct + "%（" + kn.n + " 個）" + (kn.low ? "，偏低" : "") : "還沒考到") + "</div></div>";
    /* 每天的表三個部分一起算 */
    const xl = vxLog(), days = Object.keys(Object.assign({}, xl, s.log)).sort().reverse().filter((d) => vcDayN(s, d) || (s.log[d] || {}).ms).slice(0, 7);
    if (days.length) {
      x += '<div class="vtbl num"><span class="h">日期</span><span class="h">分鐘</span><span class="h">題數</span><span class="h">答對</span><span class="h">新字</span>' +
        days.map((d) => { const l = s.log[d] || {}, e = xl[d] || {}, a = (l.a || 0) + (e.a || 0); return "<span>" + (+d.slice(5, 7)) + "/" + (+d.slice(8)) + "</span><span>" + Math.round((l.ms || 0) / 60000) + "</span><span>" + vcDayN(s, d) + "</span><span>" + (a ? Math.round(100 * ((l.c || 0) + (e.c || 0)) / a) + "%" : "—") + "</span><span>" + (l.n || 0) + "</span>"; }).join("") + "</div>";
    }
    return x + '<p class="small">熟＝第 4 階以上（30 天後才再考，包含按「我會」的）；歷屆學測重要字＝101～115 年考卷常出現的字（第一個意思）。</p>';
  }

  /* 搬進度：貼上 v2 的存檔（vocab2_state），或舊版「複製進度」的內容（照 v2 的搬家規則換算） */
  function vcParse(t) {
    let o = null;
    try { o = JSON.parse(String(t || "").trim()); } catch (e) { }
    if (!o || typeof o !== "object" || !o.items || typeof o.items !== "object") return { err: "這不是單字的進度：舊版在「設定」按「複製進度」，再貼過來。" };
    if (o.v === 2) {
      const s = window.V2.normalize(clone(o)), n = vcMapDev(s);
      return { s: s, lines: ["v2 的進度：" + Object.keys(s.items).length + " 個字義在練、" + s.pool.length + " 個新字待學、快篩 " + s.scr.length + " 個", "練過 " + Object.keys(s.log).filter((d) => s.log[d].a).length + " 天" + (n ? "；答題速度的紀錄（" + n + " 筆）改成這台的" : "")] };
    }
    const m = window.V2.migrate(o, Date.now()), x = m.sum;
    return { s: m.S, lines: ["舊版的進度，照 v2 的規則換算：", "退回新字 " + x.back + "・頑固字 " + x.hard + "・錯題本其他 " + x.wb, "熟 " + x.box5 + "・中 " + x.box24 + "・生 " + x.box01 + (x.missing ? "・字庫已刪除 " + x.missing : ""), "不再出現 " + x.excl + " 個字義・待學新字 " + x.pool + (x.scr ? "・第 1、2 級快篩 " + x.scr : "")] };
  }
  /* 答題速度照裝置分開比：貼過來的那份裡紀錄最多的裝置，改成這台的代號（這台還沒有自己的紀錄時） */
  function vcMapDev(s) {
    const rt = s.rt || {}, tot = {};
    Object.keys(rt).forEach((k) => { const d = k.split("|")[0]; tot[d] = (tot[d] || 0) + rt[k].length; });
    const top = Object.keys(tot).sort((a, b) => tot[b] - tot[a])[0];
    if (!top || top === VDEV || Object.keys(rt).some((k) => k.indexOf(VDEV + "|") === 0)) return 0;
    Object.keys(rt).forEach((k) => { if (k.indexOf(top + "|") === 0) { rt[VDEV + k.slice(top.length)] = rt[k]; delete rt[k]; } });
    return tot[top];
  }
  /* 整份換掉：狀態、新字池、每個分片；舊分片沒有的也清空 */
  function vcAdopt(s2, msg) {
    const D = MV.toDocs(window.V2.normalize(s2));
    save("vc/state", D.state, { replace: true });
    save("vc/pool", D.pool, { replace: true });
    Object.keys(collect("vcitems/")).forEach((k) => { if (!D.shards[k]) D.shards[k] = { items: {} }; });
    Object.keys(D.shards).forEach((k) => save("vcitems/" + k, D.shards[k], { replace: true }));
    S.draft.vcImp = ""; S.ui.vcPane = null; S.vc = null; vcBuild(); S.vc.ui = { msg: msg };
  }

  function vcImportHTML(U) {
    if (!U.imp) return '<button class="btn s" data-act="vc-imp-open">匯入舊進度</button>';
    let x = '<div class="q"><label class="lab" for="vc-imp">貼上進度</label><textarea class="inp" id="vc-imp" rows="3" data-draft="vcImp"></textarea>' +
      '<p class="small">舊版：設定 →「複製進度」。v2 沒有複製按鈕：在 v2 首頁的「其他」開雲端同步，再跟 Claude 說「搬單字」，Claude 會從雲端搬過來。</p>';
    if (U.impErr) x += '<p class="err">' + esc(U.impErr) + "</p>";
    if (U.impLines) x += '<div class="tip"><div class="lines">' + U.impLines.map((l) => "<div>" + esc(l) + "</div>").join("") + "</div>" + (U.impAsk ? '<p style="margin-top:8px">Margin 裡已經有單字進度，匯入會整份換掉。</p>' : "") +
      '<div class="pair" style="margin-top:8px"><button class="btn s" data-act="vc-imp-no">取消</button><button class="btn p" data-act="vc-imp-yes">' + (U.impAsk ? "換掉" : "匯入") + "</button></div></div>";
    else x += '<button class="btn p" data-act="vc-imp-go">看一下內容</button>';
    return x + "</div>";
  }
  /* 首頁一個畫面只放「今天」；查單字、進度與紀錄、設定各開自己的畫面（S.ui.vcPane），‹ 回單字首頁 */
  const VC_PANES = { find: "查單字", stat: "進度與紀錄", slots: "時段", set: "設定", ps: "一字多義", pg: "相似字＆同字根", pb: "原本的單字" }, VC_PANE_BTN = { find: "查單字", stat: "進度", slots: "時段", set: "設定" };
  function vVcHome(full) {
    const pane = full ? "" : VC_PANES[S.ui.vcPane] ? S.ui.vcPane : "";
    let x = full
      ? '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>單字</span>' + vcTimer() + '<button class="link" data-act="vc-back-focus">回計時</button></div>'
      : '<main class="main top-pad gut"><div class="wrap stack"><div class="thead">' + (pane ? '<button class="link" data-act="vc-pane" data-v="" aria-label="回單字">‹</button><h2 class="title">' + VC_PANES[pane] + "</h2>"
        : '<button class="link" data-act="tool-back" aria-label="回工具">‹</button><h2 class="title">單字</h2>') + "</div>" + connNote();
    const end = full ? '<div class="bottom"><button class="btn p full" data-act="vc-task-finish">完成這件事</button></div></div></div>' : "</div></main>";
    if (S.vcErr) return x + '<p class="err">' + esc(S.vcErr) + "</p>" + end;
    const V = vc();
    if (!V) return x + '<section class="page"><p class="meta" role="status">載入字庫中…（第一次比較久）</p></section>' + end;
    const U = V.ui, s = V.s;
    if (s && pane) return x + vcPaneHTML(pane, s, U) + end;
    if (U.msg) x += '<p class="meta" role="status">' + esc(U.msg) + "</p>";
    else if (V.result && !full) x += '<p class="meta" role="status">' + esc(V.result) + "</p>";
    if (!s) {
      x += '<section class="page"><h3>第一次用</h3><p class="meta">有在用舊的單字 App，就先把進度搬過來，不要按「從零開始」。</p>' + vcImportHTML(U) +
        (U.freshAsk ? '<div class="tip">確定從零開始？有舊進度的話，之後要用「匯入舊進度」整份換掉才接得回來。<div class="pair" style="margin-top:8px"><button class="btn s" data-act="vc-fresh-no">取消</button><button class="btn p" data-act="vc-fresh-yes">從零開始</button></div></div>'
          : '<button class="link c" data-act="vc-fresh-ask">我沒有舊進度，從零開始</button>') + "</section>";
      return x + end;
    }
    const h = window.V2.homeInfo(s, Date.now()), m = Math.floor(h.ms / 60000), left = h.today + vxLeft("s") + vxLeft("g"), kr = vcKnowRate(s);
    const P = vcPart(s), tl = s.log[window.V2.dateStr(Date.now())] || {}, notes = [];
    const SL = P.sl.length, T = vcTarget(s), dn = vcDone(s), tgtSeg = Math.ceil(T / window.V2.STAGE);
    if (dn >= T) notes.push("今天的目標 " + T + " 題達成 ✓ 想再做就加碼，也可以休息。");
    else if (SL && P.i >= SL) notes.push("排的時段都做完了 ✓ 離目標還差 " + (T - dn) + " 題。");
    else if (P.low) notes.push("低標達成 ✓ 今天學了 " + (tl.n || 0) + " 個新字、做了 " + dn + " 題。");
    if (kr.low) notes.push("按「我會」的字，30 天後只答對 " + kr.pct + "%：不確定的字先作答，不要按「我會」。");
    if (h.calib) notes.push("前 7 天在量你的答題速度，先不判斷「又快又對」，答對一律升一階。");
    if (h.final) notes.push("考前總複習：考試前不會再出現的字都排進來了，最容易忘的排在前面。練到 " + h.budget + " 分鐘就好，做不完是正常的，不用熬夜。");
    else if (h.noNew) notes.push("已經過了學新字的期限（" + s.set.learnEnd + "），只複習。");
    /* 首頁兩張卡：今天（做了幾題 / 目標、時段排成一列點）和三個部分的進度；最大的按鈕是下一段，放在最下面 */
    const tot = SL ? P.ends[SL - 1] : 0, nx = P.i < SL ? P.sl[P.i] : null;
    x += '<section class="page" style="gap:8px"><div class="row sb"><h3>今天</h3><span class="meta num">' + dn + ' / <span id="vc-tot">' + T + "</span> 題・" + m + " 分</span></div>" +
      (SL ? '<div class="vdots">' + P.sl.map((sl, i) => '<span class="vdot' + (i < P.i ? " done" : i === P.i ? " now" : "") + '" aria-label="' + VC_ABCD[i] + " " + esc(sl.t) + (i < P.i ? " 做完了" : i === P.i ? " 現在" : "") + '">' + (i < P.i ? "✓" : VC_ABCD[i]) + "</span>").join("") + "</div>" : "") +
      (SL && !P.low ? '<p class="small">做完 ' + VC_ABCD[P.lowAt - 1] + "＝低標</p>" : "") +
      (!SL ? '<div class="row sb"><span class="meta">還沒排時段</span><button class="link" data-act="vc-pane" data-v="slots">＋ 加一段</button></div>'
        : tot < tgtSeg ? '<div class="row sb"><span class="meta num">時段還差 ' + (tgtSeg - tot) + " 段才到目標</span>" + (SL < VC_MAX ? '<button class="link" data-act="vc-pane" data-v="slots">＋ 加一段</button>' : "") + "</div>" : "") + "</section>" + vcPartsHTML(s, h, full);
    if (!full) x += '<div class="vtools">' + Object.keys(VC_PANE_BTN).map((k) => '<button class="btn s sm" data-act="vc-pane" data-v="' + k + '">' + VC_PANE_BTN[k] + "</button>").join("") + "</div>";
    if (notes.length) x += '<p class="small">' + notes.map(esc).join("<br>") + "</p>";
    if (vcApart(s) && vx()) return x + end;   /* 分開做：每個部分自己有「開始」 */
    x += left ? '<button class="btn p full" data-act="vc-start">' + esc(nx ? "開始 " + VC_ABCD[P.i] + "・" + nx.t : dn < T ? (SL ? "再做一段" : "開始一段") + "（還差 " + (T - dn) + " 題到目標）" : "再做一段（加碼）") + "</button>"
      : h.old ? '<p class="meta">今天的都做完了 ✓ 舊字（搬家積欠）想做再做。</p><button class="btn s full" data-act="vc-start">加碼：舊字（' + h.old + " 個）</button>"
      : '<p class="meta">今天能練的都練完了 ✓</p>';
    return x + end;
  }
  /* 三個部分（2026-12-20 使用者：「分成三個部分…分別給我進度」）：名稱、會了 / 總數、進度條、今天還有幾題 */
  const VC_PART = { s: "一字多義", g: "相似字＆同字根", b: "原本的單字" };
  const vcBar = (I) => '<div class="vprog" aria-hidden="true"><i class="k" style="width:' + 100 * I.known / Math.max(1, I.total) + '%"></i><i class="near" style="width:' + 100 * I.near / Math.max(1, I.total) + '%"></i></div>';
  function vcPartsHTML(s, h, full) {
    const W = vx();
    if (!W) return "";
    const row = (k, I, sub) => {
      const b = '<div class="row sb"><b>' + VC_PART[k] + '</b><span class="small num">' + sub + '</span><span class="meta num">' + I.known.toLocaleString() + " / " + I.total.toLocaleString() + (full ? "" : " ›") + "</span></div>" + vcBar(I);
      return full ? '<div class="vsec">' + b + "</div>" : '<button type="button" class="vsec" data-act="vc-pane" data-v="p' + k + '">' + b + "</button>";
    };
    /* 分開做：進度下面一排，左邊設今天幾題（− 數字 ＋，也可以直接打），右邊開始 */
    const ap = (k, I, n, left, can) => '<div class="vsec ap">' + row(k, I, "今天 " + n + " 題" + (left ? "" : n ? " ✓" : "")) + '<div class="row sb">' + vcStepHTML(k, s) +
      (can ? '<button class="btn sm ' + (left ? "p" : "s go") + '" ' + (k === "b" ? 'data-act="vc-only"' : 'data-act="vx-start" data-k="' + k + '"') + (left ? "" : ' data-more="1"') + ' aria-label="' + VC_PART[k] + (left ? " 開始" : " 再做") + '">' + (left ? "開始" : "再做") + "</button>" : '<span class="small">今天沒有了</span>') + "</div></div>";
    if (vcApart(s)) {
      const a = vxInfo("s"), g = vxInfo("g");
      return '<section class="page" style="gap:0;padding-block:12px 4px"><div class="row sb" style="padding-bottom:8px"><h3>三個部分</h3><span class="small"><span class="vkey"><i></i>會了</span><span class="vkey"><i class="near"></i>快熟</span></span></div>' +
        ap("s", a, a.main, a.left, a.extra) + ap("g", g, g.main, g.left, g.extra) + ap("b", window.VX.base(s), vcBaseN(s), h.today ? vcLeftB(s) : 0, h.today || h.old) + "</section>";
    }
    const today = (I) => (I.left ? "今天還有 " + I.left + " 題" : I.main ? "今天 " + I.main + " 題 ✓" : "今天沒有");
    return '<section class="page" style="gap:0;padding-block:12px 4px"><div class="row sb" style="padding-bottom:8px"><h3>進度</h3><span class="small"><span class="vkey"><i></i>會了</span><span class="vkey"><i class="near"></i>快熟</span></span></div>' +
      row("s", vxInfo("s"), today(vxInfo("s"))) + row("g", vxInfo("g"), today(vxInfo("g"))) +
      row("b", window.VX.base(s), h.newLeft ? "新字還有 " + h.newLeft + " 個" : h.today ? "複習" : "今天做完了 ✓") + "</section>";
  }
  /* 今天幾題：一字多義、相似字一次 5 題，原本的單字一次 10 題 */
  const vcStepHTML = (k, s) => {
    const b = (d) => '<button type="button" class="btn s sm" data-act="vc-n" data-k="' + k + '" data-d="' + d + '" aria-label="' + VC_PART[k] + (d < 0 ? " 少" : " 多") + Math.abs(d) + '題">' + (d < 0 ? "−" : "＋") + "</button>", u = k === "b" ? 10 : 5;
    return '<div class="vstep">' + b(-u) + '<input class="inp num" type="number" inputmode="numeric" min="0" max="' + VC_NMAX + '" id="vc-n-' + k + '" data-change="vc-n" data-k="' + k + '" value="' + vcNs(s)[k] + '" aria-label="' + VC_PART[k] + ' 每天幾題">' + b(u) + '<span class="small">題</span></div>';
  };
  /* 一個部分的明細＋只練這個 */
  const VC_PART_NOTE = {
    s: "簡單字的其他意思：看句子，選這裡的意思。先排歷屆考卷常出現的（101～115 年至少 3 年），第一次就對＝會了。",
    g: "長得像的字、同字根的字，一組 5～6 個：第一次先看比較表，再把英文和中文配對；之後複習先配對、配完才看表。同組一半以上的字在單字裡學過才會出。題數照字數算。",
    b: "每個字的基礎意思和片語，第 3～5 級為主，第 6 級只放考卷常考的。新字、複習照原本的方式排。"
  };
  function vcPartHTML(k, s) {
    const W = vx();
    if (!W) return "";
    const I = k === "b" ? window.VX.base(s) : vxInfo(k), h = window.V2.homeInfo(s, Date.now());
    const rows = [["會了", I.known], ["快熟（過幾天再考）", I.near], ["不熟", I.weak], ["還沒練", I.fresh]];
    let x = '<section class="page"><div class="row sb"><span class="meta">會了</span><span class="num"><b>' + I.known.toLocaleString() + "</b> / " + I.total.toLocaleString() + "（" + Math.round(100 * I.known / Math.max(1, I.total)) + "%）</span></div>" + vcBar(I) +
      '<div class="lines num">' + rows.map((r) => '<div class="row sb"><span>' + r[0] + "</span><span>" + r[1].toLocaleString() + "</span></div>").join("") + "</div>" +
      (k === "s" && I.more ? '<p class="small num">另外還有 ' + I.more.toLocaleString() + " 個較少考的意思，常考的練完才排。</p>" : "") +
      (k === "g" ? '<p class="small num">' + (I.locked ? "其中 " + I.locked + " 個字的組要等單字學到才出。" : "") + (I.more ? "另外還有 " + I.more + " 個字的組不是考卷重要字，排在後面。" : "") + "</p>" : "") +
      (k === "b" && I.paused ? '<p class="small num">另外 ' + I.paused.toLocaleString() + " 個暫時不排：簡單的第 1、2 級（快篩暫停中）、考卷少見的第 6 級。</p>" : "") +
      '<p class="small">' + VC_PART_NOTE[k] + "</p></section>";
    x += '<section class="page"><div class="row sb"><span class="lab">每天幾題</span>' + vcStepHTML(k, s) + "</div>" +
      '<p class="small num">' + (k === "b" ? "引擎今天排了約 " + h.qs + " 題（新字 " + h.newLeft + " 個）；設得比較少，做不完的留到之後。"
        : I.need ? "常考的要在考前都出過一次，每天約要 " + I.need + " 個新的（我的估計）；現在到期要複習的 " + I.due + " 題，先排。" : "現在到期要複習的 " + I.due + " 題，先排。") + "</p></section>";
    if (k === "b") {
      const lb = vcLeftB(s);
      return x + '<p class="meta num">今天做了 ' + vcBaseN(s) + " 題</p>" + (h.today || h.old ? '<button class="btn ' + (lb && h.today ? "p" : "s") + ' full" data-act="vc-only">' + (lb && h.today ? "只練這個（" + lb + " 題）" : "今天的做完了 ✓ 再練一段") + "</button>" : '<p class="meta">今天沒有了 ✓</p>');
    }
    x += '<p class="meta num">今天做了 ' + I.main + " 題" + (I.left ? "，還有 " + I.left + " 題（到期 " + I.due + "・新的 " + I.newLeft + "）" : "") + "</p>";
    return x + (I.left ? '<button class="btn p full" data-act="vx-start" data-k="' + k + '">只練這個（' + I.left + " 題）</button>"
      : I.extra ? '<button class="btn s full" data-act="vx-start" data-k="' + k + '" data-more="1">今天的做完了 ✓ 再練 ' + Math.min(window.VX.ROUND, I.extra) + " 題</button>" : '<p class="meta">都練完了 ✓</p>');
  }
  function vcPaneHTML(pane, s, U) {
    if (/^p[sgb]$/.test(pane)) return vcPartHTML(pane[1], s);
    if (pane === "find") return '<section class="page"><input class="inp" id="vc-find" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="英文或中文，例：abs、吸收" aria-label="查單字" value="' + esc(S.draft.vcFind || "") + '">' +
      '<div id="vc-find-res" class="stack" style="gap:8px">' + vcFindHTML(S.draft.vcFind || "") + "</div></section>" + vcLookHTML();
    if (pane === "stat") {
      /* 大數字（今天要做的量、本週分鐘）放在這裡，不放首頁 */
      const h = window.V2.homeInfo(s, Date.now()), wk = vcWeek(s);
      /* 2026-11-10 用字數排：新字 → 頑固字 → 不熟 → 快篩 → 其他複習 → 舊字；新字照「剩下要學的 ÷ 剩下的練習日」。
         複習每天有上限（今天剛到期的＋逾期的 1/7），超過的留到之後；舊字其他都做完才做；快篩暫停中 */
      const parts = ["新字 " + h.newLeft, h.hard ? "頑固字 " + h.hard : "", "不熟 " + h.weak, h.scrAll && !h.scrOff ? "快篩 " + h.scr : "", "其他複習 " + h.other].filter(Boolean);
      return '<section class="page"><div class="lines num"><div>今天還有：' + parts.join("・") + "（約 " + h.qs + " 題・" + h.segs + " 段）</div>" +
        (h.revCap || h.revLater ? "<div>複習：今天最多 " + h.revCap + " 個（今天剛到期的＋逾期的 1/7，不熟的先）" + (h.revLater ? "，其他 " + h.revLater + " 個留到之後幾天" : "") + "</div>" : "") +
        (h.oldAll ? "<div>舊字（搬家積欠）" + h.oldAll + " 個：今天的都做完才做</div>" : "") +
        (h.scrOff && h.scrAll ? "<div>第 1、2 級快篩暫停（" + h.scrAll + " 個）：設定裡可以恢復</div>" : "") +
        (h.noNew ? "" : "<div>新字：還要學約 " + h.newPool + " 個，到 " + esc(s.set.learnEnd) + " 有 " + h.studyDays + " 個練習日（每週休 2 天）→ 每天 " + h.need + " 個" + (h.need > window.V2.NEW_MAX ? "（一天最多排 " + window.V2.NEW_MAX + " 個）" : "") + "</div>") +
        "<div>最近 7 天平均每天 " + h.avg7 + " 題</div><div>本週 " + wk.q + " / " + wk.goal + " 題" + (wk.rest ? "・還能休 " + wk.rest + " 天" : "") + "</div></div>" + vcStatsHTML(s) + "</section>";
    }
    if (pane === "slots") {
      /* 對照每天目標題數（2026-11-11）：目標幾段・排了幾段・還差／多排幾段；目標在設定裡改 */
      const sl = vcSlots(s), A = S.ui.vcAdd, T = vcTarget(s), tg = Math.ceil(T / window.V2.STAGE), tot = sl.reduce((a, x) => a + (x.n || 1), 0);
      let x = '<section class="page"><p class="meta num">目標 ' + tg + " 段（" + T + " 題）・排了 " + tot + " 段" + (tot < tg ? "・還差 " + (tg - tot) + " 段" : tot > tg ? "・多排 " + (tot - tg) + " 段" : " ✓") + "</p>";
      x += sl.length ? '<div class="slots">' + sl.map((t, i) => '<div class="slot"><i class="n num">' + VC_ABCD[i] + '</i><div class="t"><div>' + esc(t.t) + '</div><span class="meta num">' + (t.n || 1) + " 段・約 " + 6 * (t.n || 1) + " 分</span></div>" +
        '<button class="link" data-act="vc-slot-mv" data-i="' + i + '" data-d="-1"' + (i ? "" : " disabled") + ' aria-label="' + VC_ABCD[i] + ' 往上移">↑</button>' +
        '<button class="link" data-act="vc-slot-mv" data-i="' + i + '" data-d="1"' + (i < sl.length - 1 ? "" : " disabled") + ' aria-label="' + VC_ABCD[i] + ' 往下移">↓</button>' +
        '<button class="link" data-act="vc-slot-rm" data-i="' + i + '" aria-label="刪除 ' + VC_ABCD[i] + '">刪除</button></div>').join("") + "</div>"
        : '<p class="meta">還沒有時段：按「＋ 加一段」，選時間和做幾段。也可以在今日的時間表把「單字 1 段」排進格子，會自動變成這裡的時段。</p>';
      if (A) x += '<div class="lab">加一段：什麼時候做？</div><div class="vopts">' + VC_SLOT_OPTS.map((g) => '<span class="small">' + g[0] + "</span>" + g[1].map((t) => '<button class="chip' + (t === A.t ? " on" : "") + '" data-act="vc-add-t" data-v="' + esc(t) + '">' + esc(t) + "</button>").join("")).join("") + "</div>" +
        '<div class="q"><span class="small">做幾段</span>' + chips("vc-add-n", [["1", "1 段・約 6 分"], ["2", "2 段・約 12 分"]], String(A.n || 1), "", true) + "</div>" +
        '<div class="pair"><button class="btn s" data-act="vc-add-no">取消</button><button class="btn p" data-act="vc-add-yes"' + (A.t ? "" : " disabled") + ">加入</button></div>";
      else if (sl.length < VC_MAX) x += '<button class="btn s full" data-act="vc-add-open">＋ 加一段</button>';
      return x + "</section>";
    }
    return '<section class="page"><div class="q"><span class="lab">每天目標（題）</span>' + chips("vc-target", VC_TGT.map(String), String(vcTarget(s))) + '<span class="small">三個部分加起來；在這裡改，多的少的都算在原本的單字。一段 50 題；時段自己排，時段頁會對照目標。新字照剩下的字數排，不看這個</span></div>' +
      '<div class="q"><span class="lab">三個部分</span>' + chips("vc-apart", [["1", "分開做"], ["0", "一起做"]], vcApart(s) ? "1" : "0") + '<span class="small">分開做：各自按開始。一起做：按一次開始，一字多義 → 相似字＆同字根 → 原本的單字。兩種都照你設的題數</span></div>' +
      vcNewHTML(s) +
      '<div class="q"><span class="lab">第 1、2 級快篩</span>' + chips("vc-scr", [["1", "暫停"], ["0", "照排"]], s.set.scrOff ? "1" : "0") + '<span class="small">基準測驗第 1、2 級全對，先暫停（還有 ' + s.scr.length + " 個）</span></div>" +
      '<p class="meta num">在練 ' + Object.keys(s.items).filter((id) => window.V2.mine(s, id)).length + " 個字・新字池 " + s.pool.length + " 個；回報 " + s.bad.length + " 題（Claude 在電腦上讀得到，不用複製）</p>" +
      vcImportHTML(U) + '<p class="small">題目由程式產生，不是大考中心的題目。</p></section>';
  }

  /* 新字的量（2026-11-29）：每天幾個、總共學幾個。存在 set.newDaily／set.newTotal，0＝自動／全部；規則在 core.js */
  /* 改了設定，今天的新字額度跟著重算（core 把額度記在 log.q，一天只算一次）；已經學了的不扣回去 */
  function vcNewToday(s) {
    const V2 = window.V2, l = s.log[V2.dateStr(Date.now())];
    if (l && l.q != null) { delete l.q; V2.dayPlan(s, Date.now()); if (l.q < (l.n || 0)) l.q = l.n || 0; }
  }
  function vcNewHTML(s) {
    const V2 = window.V2, learned = V2.learnedNew(s), all = learned + s.pool.length, h = V2.homeInfo(s, Date.now());
    const totals = [0].concat([2000, 2500, 3000, 3500, 4000, 4500].filter((t) => t > learned + 100 && t < all));
    const daily = +s.set.newDaily || 0, total = +s.set.newTotal || 0;
    const left = V2.poolLeft(s), reach = daily ? Math.min(left, daily * h.studyDays) : left;
    return '<div class="q"><span class="lab">每天新字</span>' + chips("vc-newdaily", [["0", "自動"]].concat([20, 30, 40, 50, 60, 80, 100].map((n) => [String(n), String(n)])), String(daily)) +
      '<span class="small">自動＝剩下的字 ÷ 剩下的練習日（現在每天 ' + h.need + " 個）。只管新字，複習照排</span></div>" +
      '<div class="q"><span class="lab">總共要學的新字</span>' + chips("vc-newtotal", totals.map((t) => [String(t), t ? t.toLocaleString() : "全部 " + all.toLocaleString()]), String(totals.indexOf(total) > -1 ? total : 0)) +
      '<span class="small">已經學了 ' + learned.toLocaleString() + " 個。少學的是最不常考的字（新字照重要程度排）</span></div>" +
      '<p class="meta num">照現在的設定：到 ' + esc(s.set.learnEnd) + "（" + h.studyDays + " 個練習日）還要學 " + left.toLocaleString() + " 個" +
      (daily ? "，每天 " + daily + " 個約學到 " + reach.toLocaleString() + " 個" + (reach < left ? "，學不完 " + (left - reach).toLocaleString() + " 個" : " ✓") : "") + "</p>";
  }

  /* 練習：每一題先作答、後看答案；答錯或還不會的，看完卡片隔 10 題再考（規則全在 core.js） */
  /* 開始：照順序帶完三個部分（一字多義 → 相似字＆同字根 → 原本的單字）；前兩個今天的量做完就直接接下一個。
     S.vcRun：這次練習的題數（三個部分合計，結束時說）；chain＝自動接下一個部分 */
  function vcStartAll() {
    const V = vc(); S.vcRun = { n: 0, ok: 0, chain: true, n0: vcDone(V.s) }; S.ui.vcPane = null;
    if (vxBegin("s") || vxBegin("g")) return;
    vcBegin();
  }
  /* lim：只做幾題就停（分開做時用）；不給就一直做，照時段停 */
  function vcBegin(lim) {
    const V = vc(), now = Date.now();
    V.b0 = vcBaseN(V.s); V.lim = lim ? V.b0 + lim : null;
    V.sess = window.V2.startSession(V.s, now, VDEV);
    V.stats = S.vcRun ? { n: S.vcRun.n, ok: S.vcRun.ok } : { n: 0, ok: 0 }; S.vcRun = null; V.lastTick = now; V.lastAct = now; V.pend = 0; V.evKey = null; V.evArr = null; V.result = null; V.ui = {};
    vcPersist();   /* 考前總複習、舊字放回一般複習都是在開始練習時改的 */
    vcStep(); window.scrollTo(0, 0);
  }
  function vcStep() {
    const V = S.vc;
    clearTimeout(V.auto); V.auto = null;
    V.st = window.V2.next(V.s, V.sess, Date.now());
    V.res = null; V.shownAt = Date.now(); V.firstKey = 0; V.hints = 0; V.answeredAt = 0; V.typed = ""; V.pick = null; V.giveUp = false; V.undone = false; V.reported = "";
    V.timedOut = false; V.known = false; V.thinkMs = null; V.revealAt = 0; V.retracted = false; V.exI = 0; S.ui.vlook = null;
    const n = vcDone(V.s), k = window.V2.STAGE, pa = V.lastN != null ? vcPart(V.s, V.lastN) : null, pb = vcPart(V.s, n);
    V.stageMsg = V.lim == null && V.lastN != null && Math.floor(n / k) > Math.floor(V.lastN / k) ? "第 " + Math.floor(n / k) + " 段完成 ✓" : "";
    V.lastN = n;
    if (V.st.kind === "done") { vcCdClear(); vcFinish(true); return; }
    /* 分開做：做滿設的題數就停（學習卡先看完）；中間不照時段停 */
    if (V.lim != null && V.st.q && vcBaseN(V.s) >= V.lim) { vcFinish(false, true); return; }
    /* 一個時段（A～D）做完：先停一下，讓自己決定留到下一個時段，或接著做；題目先不計時 */
    if (V.lim == null && pa && pb.i > pa.i && pa.i < pa.sl.length) {
      V.brk = { done: pa.i, next: pb.i, low: !pa.low && pb.low };
      vcTick(); V.lastAct = Date.now() - VC_IDLE;   /* 停之前的時間先算進去，停下來的時間不算練習時間 */
      S.screen = "vcbreak"; return;
    }
    S.screen = "vcq";
    vcCdStart();
    if (V.st.q && V.st.q.fmt === "S") S.focusId = "vc-inp";
  }
  /* 停下來之後接著做：從現在開始算答題時間和倒數 */
  function vcResume() {
    const V = S.vc;
    if (!V || !V.sess || !V.st) return;
    V.brk = null; V.shownAt = Date.now(); V.lastAct = Date.now(); V.lastTick = Date.now(); V.stageMsg = "";
    S.screen = "vcq"; vcCdStart();
    if (V.st.q && V.st.q.fmt === "S") S.focusId = "vc-inp";
  }
  function vcCount(ok) { const V = S.vc; V.stats.n++; if (ok) V.stats.ok++; if (S.vcTask) { S.vcTask.n++; if (ok) S.vcTask.ok++; } }
  function vcAuto(ms) {
    const V = S.vc, st = V.st;
    clearTimeout(V.auto);
    V.auto = setTimeout(() => {
      V.auto = null;
      if (S.vc !== V || V.st !== st || !st.done || S.screen !== "vcq") return;
      vcGoNext(); render();
      if (S.focusId) { const f = $("#" + S.focusId); S.focusId = null; if (f && !matchMedia("(pointer:coarse)").matches) f.focus(); }
    }, ms || VC_AUTO);
  }
  function vcPick(i) {
    const V = S.vc, st = V && V.st;
    if (!st || st.done || st.kind === "C" || st.kind === "H") return;
    const q = st.q, now = Date.now(), rt = now - V.shownAt, th = window.V2.canThink(st);
    /* 先想再選：還沒按「想到了」不能選；剛出選項就點到的（連點）不算 */
    if ((i >= 0 && th && V.thinkMs == null) || (V.revealAt && now - V.revealAt < VC_GAP)) return;
    vcCdClear();
    const think = th ? (V.thinkMs != null ? V.thinkMs : rt) : undefined;   /* 想不出來：想的時間就是到按下去 */
    const r = window.V2.submit(V.s, V.sess, st, { pick: i < 0 ? "?" : q.opts[i].id, rt: rt, dur: rt, think: think }, now);
    V.res = r; V.answeredAt = now; V.pick = i; V.giveUp = i < 0;
    vcCount(r.ok); vcPersist([st.id]);
    if (r.ok) vcAuto(VC_AUTO_MC);
  }
  /* 「想到了，看選項」：記下想了多久（判斷快慢用），停倒數、出選項 */
  function vcThink() {
    const V = S.vc, st = V && V.st;
    if (!st || st.done || V.thinkMs != null || !window.V2.canThink(st)) return;
    vcCdClear(); V.cdMs = 0;
    V.thinkMs = Date.now() - V.shownAt; V.revealAt = Date.now();
  }
  /* 「其實是刪去的／猜的」：答對改成答錯（core.js 的 retract 還原答題前的狀態，再照答錯的規則記一次） */
  function vcRetract() {
    const V = S.vc, st = V && V.st;
    if (!st || !window.V2.canRetract(V.s, V.sess, st)) return;
    clearTimeout(V.auto); V.auto = null;
    const r = window.V2.retract(V.s, V.sess, st, Date.now());
    if (!r) return;
    V.res = r; V.retracted = true;
    V.stats.ok--; if (S.vcTask) S.vcTask.ok--;
    vcPersist([st.id]);
  }
  function vcSend(giveUp) {
    const V = S.vc, st = V && V.st;
    if (!st || st.done || !st.q || st.q.fmt !== "S") return;
    const v = V.typed || "", now = Date.now();
    if (!giveUp && !window.V2.norm(v)) { S.focusId = "vc-inp"; return; }
    const rt = (V.firstKey || now) - V.shownAt;
    vcCdClear();
    const r = window.V2.submit(V.s, V.sess, st, giveUp ? { pick: "?", rt: rt, dur: now - V.shownAt } : { input: v, rt: rt, dur: now - V.shownAt, hint: V.hints }, now);
    V.res = r; V.answeredAt = now; V.giveUp = giveUp;
    vcCount(r.ok); vcPersist([st.id]);
    if (r.ok) vcAuto();
  }
  /* 「我會」：不作答，直接當成會了（30 天後再考一次；規則在 core.js 的 knowIt） */
  function vcKnow() {
    const V = S.vc, st = V && V.st;
    if (!st || !window.V2.canKnow(st)) return;
    vcCdClear();
    const r = window.V2.knowIt(V.s, V.sess, st, Date.now());
    if (!r) return;
    V.res = r; V.answeredAt = Date.now(); V.known = true;
    vcPersist([st.id]); vcAuto();
  }
  /* 回饋畫面看了多久，算進這個題型的平均時間（估每天能上幾個新字用） */
  function vcFeedbackTime() {
    const V = S.vc, st = V.st, kt = st.kind === "P" ? "P" : st.q.fmt, now = Date.now();
    const isNew = st.ph === "pre" || st.ph === "learn" || st.sub === "learn" || (st.ph === "screen" && st.result && st.result.out === "learn");
    window.V2.addTime(V.s, kt, Math.min(now - V.answeredAt, 60000), now, isNew);
  }
  function vcGoNext() {
    const V = S.vc, st = V && V.st;
    if (!st) return;
    clearTimeout(V.auto); V.auto = null;
    if (st.kind === "C" || st.kind === "H") { vcSeen(); return; }
    if (!st.done) return;
    if (!V.known) vcFeedbackTime();
    vcPersist([]);
    vcStep();
  }
  function vcSeen() {
    const V = S.vc, st = V.st;
    if (!st || st.done) return;
    window.V2.cardDone(V.s, V.sess, st, Math.min(Date.now() - V.shownAt, 120000), Date.now());
    vcPersist([st.id]); vcStep();
  }
  function vcFinish(allDone, hit) {
    const V = S.vc;
    if (!V || !V.sess) return;
    clearTimeout(V.auto); V.auto = null;
    vcCdClear();
    const left = allDone || V.lim != null ? 0 : vcLeft(V.sess);
    if (!allDone) {
      if (V.st && V.st.q && V.st.done && V.answeredAt && !V.known) vcFeedbackTime();
      window.V2.endSession(V.s, V.sess, Date.now());   /* 還隔不開的留到明天 */
    }
    vcPersist();
    const st = V.stats, mn = Math.floor(vcMs(V.s) / 60000);
    /* 「還有幾題」只在結束時說（練習中一直看到幾百題的剩餘量反而沒動力） */
    V.result = (allDone ? "今天能練的都練完了 ✓" : hit ? VC_PART.b + "做完 ✓ 這次 " + st.n + " 題，答對 " + st.ok : st.n ? "這次 " + st.n + " 題，答對 " + st.ok : "這次沒有練到題目") + "｜今天 " + mn + " 分鐘" + (left ? "｜今天還有 " + left + " 題可以練" : "");
    V.sess = null; V.st = null; S.screen = "vcend";
  }
  function vcTick() {
    const V = S.vc;
    if (!V || !V.s || (!V.sess && S.screen !== "vxq")) return;   /* 一字多義、相似字的時間也算進今天 */
    const now = Date.now(), ms = now - V.lastTick;
    V.lastTick = now;
    if (document.visibilityState !== "visible" || now - V.lastAct >= VC_IDLE || ms <= 0 || ms > 5000) return;
    window.V2.tick(V.s, ms, now);
    const el = $("#vc-min"); if (el) el.textContent = Math.floor(vcMs(V.s) / 60000);
    V.pend += ms; if (V.pend >= 30000) { V.pend = 0; vcPersist([]); }
  }
  function openVocabFromTask() { S.vcTask = S.vcTask || { n: 0, ok: 0 }; if (S.vc) S.vc.result = null; S.screen = "vchome"; window.scrollTo(0, 0); }
  function vcTaskFinish() {
    const T = S.vcTask || { n: 0, ok: 0 };
    S.draft.done = { subject: "英文", method: "背單字", focus: null, right: T.n ? String(T.ok) : "", total: T.n ? String(T.n) : "", skip: !T.n, force: true };
    S.vcTask = null;
    ACT.finish();
  }

  /* 畫面 */
  function vcStage() {
    const V = S.vc, st = V.st, x = V.sess;
    const lab = st.ph === "retry" ? (st.sub === "learn" ? "新字・隔一段時間再考" : "隔一段時間再考") :
      st.ph === "pre" ? "新字・先測（會的話直接跳過學習）" : st.ph === "screen" ? "快篩・第 1、2 級（會的話 30 天後再考一次）" :
      st.ph === "learn" ? "新字・學習卡（看完會隔幾題再考）" : st.ph === "hard" ? (st.kind === "Q" ? "頑固字" : "頑固字・看一次（隔幾題再考）") : st.old ? "舊字（搬家積欠）" : "複習";
    return { lab: lab, left: vcLeft(x) };
  }
  function vcLeft(x) { return x.newLeft + x.scrQ.length + x.hardQ.length + x.revQ.length + x.later.length; }   /* 舊字不算（今天的都做完才做） */
  function vcBlank(q, hints, typed) {
    const phrase = q.form.indexOf(" ") > -1, root = q.suffix ? q.form.slice(0, q.form.length - q.suffix.length) : q.form;
    const m = hints ? window.V2.hintMask(phrase ? q : { form: root }, hints) : (phrase ? q.form.split(" ").map((w) => "_".repeat(w.length)).join(" ") : "_".repeat(root.length));
    const t = String(typed || "").replace(/\s+/g, "");
    let out = "", k = 0;
    for (let i = 0; i < m.length; i++) {
      const c = m.charAt(i);
      if (c === " ") out += '<span class="gap"></span>';
      else if (k < t.length) out += '<span class="sl typed">' + esc(t.charAt(k++)) + "</span>";
      else out += '<span class="sl">' + (c === "_" ? "" : esc(c)) + "</span>";
    }
    if (k < t.length) out += '<span class="over">' + esc(t.slice(k)) + "</span>";
    return out;
  }
  const vcExHTML = (e) => '<div class="vex"><div class="bq">' + vcLink(e.pre) + '<b class="ans">' + esc(e.form) + "</b>" + vcLink(e.post) + '</div><div class="meta">' + esc(e.zh) + "</div></div>";
  /* 卡片一次放一句例句（先用一個情境記住意思；之後的句子題會輪流換句），按「換一句」看下一句。mini：並排卡用，不放其他意思 */
  function vcCardHTML(c, i, mini) {
    const n = c.ex.length;
    return '<section class="page"><div class="vword">' + esc(c.w) + '</div><div class="row">' + vcTags(c) + '</div><div class="v">' + esc(c.zh) + "</div>" +
      (n ? vcExHTML(c.ex[(i || 0) % n]) : "") + (!mini && n > 1 ? vcExBtn(i, n) : "") +
      (!mini && c.others && c.others.length ? '<p class="small">其他意思：' + c.others.map((o) => esc(o.p) + " " + esc(o.zh)).join("；") + "</p>" : "") + "</section>";
  }
  const vcExBtn = (i, n) => '<button class="link vknow" data-act="vc-ex">換一句（' + ((i || 0) % n + 1) + " / " + n + "）</button>";
  const VC_SEEN = '<div class="bottom stick"><button class="btn p full" data-act="vc-next">看完了</button></div>';
  const VC_NEXT = '<div class="bottom stick"><button class="btn p full" data-act="vc-next">下一題</button></div>';
  /* 答完：題目卡原地補上答案（看英選中補意思和一句例句、句子題補意思和中譯），不另外開一張卡 */
  /* 2026-11-10：答完列出這個字的其他重要字義（字庫收的都是學測重要的），這題考的標詞性、正常大小，其他用小字（快篩答錯多半錯在副意思）。
     2026-11-11 使用者：全部列出（原本最多 4 個；字庫最多 6 個意思，只有 light、right） */
  const vcOthers = (q) => (q.others && q.others.length ? '<div class="small">其他意思：' + q.others.map((o) => esc(o.p) + " " + esc(o.zh)).join("；") + "</div>" : "");
  function vcAnsInfo(q) {
    if (q.fmt === "A") { const ce = window.V2.card(S.vc.s, q.id, false); return '<div class="v">' + esc(q.zh) + "</div>" + vcOthers(q) + (ce && ce.ex[0] ? vcExHTML(ce.ex[0]) : ""); }
    return '<div class="row"><b>' + esc(q.w) + "</b>" + (q.fmt === "B" ? "" : '<span class="vtag">' + esc(q.p) + "</span>") + "<span>" + esc(q.zh) + "</span>" + (q.fmt === "B" ? vcTags(q) : "") + "</div>" + vcOthers(q) + (q.fmt === "B" ? '<div class="meta">' + esc(q.exZh) + "</div>" : "");
  }
  /* 答完的一行：對錯＋什麼時候再考，回報放在同一行右邊 */
  function vcFeedback() {
    const V = S.vc, st = V.st, q = st.q, r = V.res;
    let x;
    if (V.known) x = '<p class="okline">✓ ' + esc(VC_OUT.know) + "</p>";
    else if (r.ok) x = '<p class="okline">✓ 答對了' + (q.fmt === "S" && V.hints ? "（用了提示）" : "") + "。" + esc(vcOut(r)) + "</p>";
    else {
      /* 選擇題的選項已經標了 ✓／✕ 和意思，不再重講；拼字題沒有選項，要寫出你寫的和正確的 */
      x = '<p class="badline">✕ ' + (V.retracted ? "改成答錯" : V.timedOut ? "時間到" : V.giveUp ? "沒關係" : q.fmt === "S" ? "你寫的是 " + esc(V.typed) : "答錯了") +
        (q.fmt === "S" ? "，正確是 <b>" + esc(q.form) + "</b>" : "") + "・" + esc(V.undone ? "這題作廢，不扣分" : vcOut(r)) + "</p>";
    }
    const also = q.fmt === "B" && r.picked;
    /* 選擇題答對：下面一行「其實是刪去的／猜的」，按了改成答錯（2026-11-10） */
    const re = r.ok && !V.known && window.V2.canRetract(V.s, V.sess, st) ? '<button class="link vre" data-act="vc-retract" aria-label="其實是刪去的或猜的：改成答錯">其實是刪去的／猜的</button>' : "";
    return '<div class="vfb">' + x + (V.known ? "" : V.reported ? '<span class="small" role="status">' + esc(V.reported) + "</span>"
      : '<button class="link" data-act="vc-report"' + (also ? ' aria-label="我選的 ' + esc(r.picked.w) + ' 也說得通，回報這題">我選的也說得通' : ' aria-label="這題有問題，回報">回報') + "</button>") + "</div>" + re;
  }
  function vVcQ() {
    const V = S.vc, st = V.st, s = V.s, g = vcStage(), n = vcDone(s), k = window.V2.STAGE, inSeg = n % k, P = vcPart(s, n);
    /* 頂端只有一行：現在是哪個時段（A～D）＋這一段 50 題做了多少（前半段寫做了幾題、後半段寫剩幾題：Koo & Fishbach 2012）＋今天幾分鐘；
       不寫目標分鐘、不畫進度條（免得跟倒數條疊在一起）。「複習」以外的階段（新字、快篩、頑固字…）才在題目上面標出來 */
    const lab = g.lab === "複習" ? "" : '<p class="small">' + esc(g.lab) + "</p>";
    let x = '<div class="gut"><div class="wrap fullwrap"><div class="top"><span class="num">' + esc(V.lim != null ? VC_PART.b + "・" + Math.min(V.lim - V.b0, vcBaseN(s) - V.b0 + (st.done ? 0 : 1)) + " / " + (V.lim - V.b0) : V.stageMsg || vcSegLab(P) + "・" + (inSeg < k / 2 ? "已做 " + inSeg : "剩 " + (k - inSeg))) + '</span><span class="num">今天 <span id="vc-min">' + Math.floor(vcMs(s) / 60000) + '</span> 分</span><button class="link" data-act="vc-end">結束</button></div>';
    if (st.kind === "C") return x + lab + vcCardHTML(st.card, V.exI) + VC_SEEN + vcLookHTML() + "</div></div>";
    if (st.kind === "H") {
      const hn = Math.max(st.card.ex.length, st.card2.ex.length);
      return x + '<p class="meta">你把 <b>' + esc(st.card.w) + "</b> 選成過 <b>" + esc(st.card2.w) + "</b>" + (st.times > 1 ? "（" + st.times + " 次）" : "") + "。兩個並排看一次，隔幾題再考 " + esc(st.card.w) + "。</p>" +
        '<div class="vpair">' + vcCardHTML(st.card, V.exI, true) + vcCardHTML(st.card2, V.exI, true) + "</div>" + (hn > 1 ? vcExBtn(V.exI, hn) : "") + VC_SEEN + vcLookHTML() + "</div></div>";
    }
    const q = st.q, done = !!st.done;
    /* 「我會」放在題目卡右邊，不跟「不知道」排在一起（意思相反，又有倒數，容易按錯） */
    const know = !done && window.V2.canKnow(st) ? '<button class="link vknow" data-act="vc-know" aria-label="我會，跳過（30 天後再考）">我會，跳過</button>' : "";
    if (q.fmt === "S") {
      const phrase = q.form.indexOf(" ") > -1, root = q.suffix ? q.form.slice(0, q.form.length - q.suffix.length) : q.form;
      x += '<section class="page">' + lab + '<div class="meta">' + esc(q.exZh) + '</div><div class="bq">' + (done ? vcLink(q.pre) : esc(q.pre)) +
        (done ? '<b class="ans">' + esc(q.form) + "</b>" : '<span class="vslots" id="vc-blank" aria-hidden="true">' + vcBlank(q, V.hints, V.typed) + "</span>" + (phrase ? "" : '<span class="bn num">' + root.length + "</span>")) +
        (done ? vcLink(q.post) : esc(q.post)) + '</div><div class="row">' + vcTags(q) + know + "</div>" + (done ? vcAnsInfo(q) : "") + "</section>";
      if (done) return x + vcFeedback() + VC_NEXT + vcLookHTML() + "</div></div>";
      /* 拼字：按鈕緊接在輸入框下面，鍵盤打開時也看得到（不貼在畫面底部） */
      return x + '<div class="row" style="flex-wrap:nowrap"><input class="inp" id="vc-inp" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="拼出空格裡的字" aria-label="拼出空格裡的字" value="' + esc(V.typed) + '">' +
        (q.suffix ? '<span class="vsuf">+' + esc(q.suffix) + "</span>" : "") + "</div>" + (q.tip ? '<p class="small">' + esc(q.tip) + "</p>" : "") +
        '<div class="vtrio"><button class="btn s" data-act="vc-hint"' + (V.hints >= q.maxHint ? " disabled" : "") + '>提示</button><button class="btn s" data-act="vc-giveup">不會</button><button class="btn p" data-act="vc-send">送出</button></div></div></div>';
    }
    const think = !done && window.V2.canThink(st) && V.thinkMs == null;   /* 先想再選：還沒看選項 */
    if (!done && V.cdMs) x += '<div class="vcd" aria-hidden="true"><i style="animation-duration:' + V.cdMs + "ms;animation-delay:-" + Math.min(V.cdMs, Date.now() - V.cdAt) + 'ms"></i></div>';
    x += '<section class="page">' + lab + (q.fmt === "A" ? '<div class="vword">' + esc(q.w) + '</div><div class="row">' + vcTags(q) + know + "</div>"
      : '<div class="bq">' + (done ? vcLink(q.pre) : esc(q.pre)) + '<span class="blank">' + (done ? esc(q.form) : "&nbsp;") + "</span>" + (done ? vcLink(q.post) : esc(q.post)) + "</div>" + (done ? "" : '<div class="row sb"><p class="small">' + (think ? "先想空格的字，想到再看選項" : "選出填進空格的字（選項是原形）") + "</p>" + know + "</div>")) +
      (done ? vcAnsInfo(q) : "") + "</section>";
    if (think) return x + '<div class="vans"><div class="vtwo"><button class="opt idk" data-act="vc-pick" data-i="-1">想不出來</button><button class="btn p" data-act="vc-think">想到了，看選項</button></div></div>' + vcLookHTML() + "</div></div>";
    x += '<div class="vans"><div class="' + (done ? "vgrid" : "stack") + '" style="gap:8px">' + q.opts.map((o, i) => {
      let cls = "opt vo", mark = "";
      if (done) { if (i === q.ans) { cls += " right"; mark = "✓ "; } else if (i === V.pick) { cls += " wrong"; mark = "✕ "; } }
      /* 答完：每個選項後面小字標意思（句子題的英文選項標中文、看英選中的中文選項標英文） */
      const os = done ? window.V2.sense(o.id) : null, gl = os ? (q.fmt === "B" ? os.short : os.w) : "";
      return '<button class="' + cls + '" data-act="vc-pick" data-i="' + i + '"' + (done ? " disabled" : "") + '><span class="vk num">' + (i + 1) + "</span>" + mark + esc(o.t) + (gl ? '<span class="vgl">' + esc(gl) + "</span>" : "") + "</button>";
    }).join("") + (done ? "" : '<button class="opt idk" data-act="vc-pick" data-i="-1">不知道</button>') + "</div>" + (done ? vcFeedback() : "") + "</div>";
    return x + (done ? VC_NEXT + vcLookHTML() : "") + "</div></div>";
  }
  /* 一個時段做完：建議留到下一個時段再做（隔幾小時再考記得比較牢），也可以接著做 */
  function vVcBreak() {
    const V = S.vc, b = V.brk, sl = vcSlots(V.s), nx = b.next < sl.length ? sl[b.next] : null;
    return '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>單字</span>' + vcTimer() + "<span></span></div>" +
      '<div class="focus"><div class="name">' + VC_ABCD[b.done] + " " + esc(sl[b.done].t) + " 完成 ✓</div>" +
      (b.low ? '<p class="meta">低標達成 ✓ 今天可以就到這裡</p>' : "") + "</div>" +
      '<section class="page"><div class="lab">下一段</div><div class="v">' + (nx ? VC_ABCD[b.next] + " " + esc(nx.t) + "・約 " + 6 * (nx.n || 1) + " 分" : "加碼：想做再做") + "</div></section>" +
      '<div class="bottom"><button class="btn s full" data-act="vc-go">現在接著做</button><button class="btn p full" data-act="vc-end">' + (nx ? "先停，" + esc(nx.t) + "再做" : "今天到這裡") + "</button></div></div></div>";
  }
  function vVcEnd() {
    const V = S.vc;
    return '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>單字</span>' + vcTimer() + "<span></span></div>" +
      '<h2 class="title">' + esc(V.result || "") + "</h2>" +
      '<div class="bottom">' + (S.vcTask && S.active ? '<button class="btn s full" data-act="vc-again">回單字</button><button class="btn p full" data-act="vc-task-finish">完成這件事</button>' : '<button class="btn p full" data-act="vc-again">回單字</button>') + "</div></div></div>";
  }
  /* ---------- 一字多義、相似字＆同字根（2026-12-20 併進單字，原本是「單字進階」）。引擎 vocab-extra.js（window.VX），設計見 data/單字進階/設計.md。
     只讀單字的字庫和進度（S.vc.s），不改它；自己的進度存在 vx/state：{ items: {key: 進度}, log: {日期: {a, c, sa, sc, sn, sm, ga, gc, gn, gm}} } ---------- */
  function vx() {
    const V = vc();
    if (!window.VX || !V || !V.s) return null;
    if (!S.vx || (S.vx.dirty && !S.vx.R)) { const old = S.vx; S.vx = { X: window.VX.normalize(viewDoc("vx/state")), R: null, q: null, res: null, pick: null, dirty: false, last: old ? old.last : null, info: {} }; }
    return S.vx;
  }
  /* 一個部分的數字；算一次約 0.1 秒，進度沒變就用上次的 */
  function vxInfo(k) {
    const W = vx(), s = S.vc.s, key = window.VX.dateStr(Date.now()) + "|" + (s.mtime || 0) + "|" + vcNs(s)[k], c = W.info[k];
    if (c && c.key === key && c.s === s) return c.v;
    const v = window.VX.info(W.X, s, k, Date.now(), vcNs(s)[k]);
    W.info[k] = { key: key, s: s, v: v };
    return v;
  }
  function vxLeft(k) { return vx() ? vxInfo(k).left : 0; }
  function vxSave(key) {
    const X = S.vx.X, td = window.VX.dateStr(Date.now()), p = { items: {}, log: {} };
    p.items[key] = X.items[key] ? clone(X.items[key]) : null;
    p.log[td] = clone(X.log[td] || { a: 0, c: 0 });
    S.vx.info = {};
    save("vx/state", p);
  }
  const VX_OUT = { known: "會了，不再出", in3: "3 天後再考", in7: "7 天後再考", graduate: "畢業了，不再出", redo: "這段最後再考一次", redoOk: "過關，明天再考", again: "等一下再考一次" };
  /* 相似字＆同字根：一組一題（2026-12-26 使用者：「列表顯示比較 然後再用個小測驗」「測驗換成對照意思」）。
     第一次出現先看比較表（m.study），再配對：點左邊的英文、再點右邊的中文；對了兩邊標 ✓ 鎖住、自動選下一個，
     錯了那個中文標 ✕、記一次。配完照有沒有配錯排程，再出比較表（標出配錯的）。中文多 1 個不是這組的，免得最後用刪去法 */
  const vxMInit = (q) => ({ study: !!q.fresh, sel: q.left[0], done: {}, miss: {}, bad: {}, flash: null });
  function vxML(i) { const W = S.vx, m = W && W.m; if (!m || m.study || W.res || m.done[i] != null) return; m.sel = i; m.flash = null; }
  function vxMR(j) {
    const W = S.vx, m = W && W.m, q = W && W.q;
    if (!m || m.study || W.res || m.sel == null || !q.right[j] || Object.values(m.done).indexOf(j) > -1) return;
    const r = q.rows[m.sel];
    if (q.right[j].i === m.sel) {
      m.done[m.sel] = j; m.flash = null;
      m.sel = q.left.find((i) => m.done[i] == null);
      if (m.sel == null) vxMFinish();
    } else { m.miss[r.wl] = (m.miss[r.wl] || 0) + 1; (m.bad[m.sel] = m.bad[m.sel] || []).push(q.right[j].t); m.flash = j; }
  }
  /* 不知道：還沒配的都算配錯，直接看答案 */
  function vxMGive() {
    const W = S.vx, m = W && W.m, q = W && W.q;
    if (!m || m.study || W.res) return;
    q.left.forEach((i) => { if (m.done[i] != null) return; const w = q.rows[i].wl; m.miss[w] = (m.miss[w] || 0) + 1; m.done[i] = q.right.findIndex((o) => o.i === i); });
    m.sel = null; m.flash = null; m.gave = true;
    vxMFinish();
  }
  function vxMFinish() {
    const W = S.vx, q = W.q, m = W.m, n = q.rows.length, c = q.rows.filter((r) => !m.miss[r.wl]).length;
    W.res = window.VX.answer(W.X, W.R, q, c === n, Date.now(), S.vc.s, { n: n, c: c, miss: m.miss });
    vxCount(n, c); vxSave(q.key);
  }
  /* 比較表：一個字一列；長得像的組標出跟最像的字不一樣的字母；配錯的寫你配成什麼 */
  function vxTable(q, m) {
    const mk = q.gk !== "r";
    return '<div class="vx-rows">' + q.rows.map((r, i) => {
      const bad = m && m.miss[r.wl];
      return '<div class="vx-wd" aria-label="' + esc(r.w) + '">' + (bad ? '<span class="badline">✕ </span>' : "") + (mk && r.d ? vxDiff(r.d) : esc(r.w)) + "</div>" +
        '<div><span class="vtag">' + esc(r.p) + "</span> " + esc(r.zh) + (r.note ? '<span class="vnote">' + esc(r.note) + "</span>" : "") +
        (bad && m.bad[i] ? '<span class="vmiss">' + (m.bad[i].filter((t) => t !== "不知道").length ? "你配成：" + esc(m.bad[i].filter((t) => t !== "不知道").join("、")) : "不知道") + "</span>" : "") + "</div>";
    }).join("") + "</div>";
  }
  function vVxMatch() {
    const W = S.vx, q = W.q, R = W.R, res = W.res, m = W.m;
    const pos = R.phase === "redo" ? "錯的再考・剩 " + R.redo.length + " 組" : "第 " + (R.total - R.queue.length + (res ? 0 : 1)) + " / " + R.total + " 組";
    const pct = R.phase === "redo" ? 100 : Math.round((R.total - R.queue.length) / Math.max(1, R.total) * 100);
    let x = '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>' + VC_PART.g + '</span><span class="num">' + esc(pos) + '</span><button class="link" data-act="vx-end">結束</button></div>' +
      '<div class="vxbar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>';
    const head = '<div class="row sb"><b>' + esc(q.name) + '</b><span class="small num">' + q.rows.length + " 個字</span></div>";
    if (m.study) {
      return x + '<section class="page">' + head + '<p class="small">先比一比差在哪，看完就配對。</p>' + vxTable(q, null) + "</section>" +
        '<div class="bottom stick"><button class="btn p full" data-act="vx-mstart">看完了，開始配對</button></div></div></div>';
    }
    if (!res) {
      const used = Object.values(m.done);
      x += '<section class="page">' + head + '<p class="small">點英文，再點它的中文（中文多一個不是這組的）</p><div class="vm">' +
        '<div class="stack">' + q.left.map((i) => {
          const d = m.done[i] != null;
          return '<button class="opt vxp' + (d ? " right" : i === m.sel ? " on" : "") + '" data-act="vx-ml" data-i="' + i + '"' + (d ? " disabled" : "") + ' aria-pressed="' + (i === m.sel) + '">' + (d ? "✓ " : "") + esc(q.rows[i].w) + "</button>";
        }).join("") + "</div>" +
        '<div class="stack">' + q.right.map((o, j) => {
          const d = used.indexOf(j) > -1, f = m.flash === j;
          return '<button class="opt' + (d ? " right" : f ? " wrong" : "") + '" data-act="vx-mr" data-i="' + j + '"' + (d ? " disabled" : "") + ">" + (d ? "✓ " : f ? "✕ " : "") + esc(o.t) + "</button>";
        }).join("") + "</div></div>" +
        '<button class="link vre" data-act="vx-mgive">不知道，看答案</button></section>';
      return x + "</div></div>";
    }
    const nb = q.rows.filter((r) => m.miss[r.wl]).length;
    x += '<section class="page">' + head + '<div class="vfb">' + (res.ok ? '<p class="okline">✓ 全部配對・' + esc(VX_OUT[res.out] || "") + "</p>"
      : '<p class="badline">✕ ' + (res.retracted ? "改成答錯" : m.gave && !Object.keys(m.bad).some((i) => m.bad[i].some((t) => t !== "不知道")) ? "沒關係" : "配錯 " + nb + " 個") + "・" + esc(VX_OUT[res.out] || "") + "</p>") + "</div>" +
      vxTable(q, m) +
      (res.ok ? '<button class="link vre" data-act="vx-retract" aria-label="其實有猜的：改成答錯">其實有猜的</button>'
        : !res.retracted && !m.gave ? '<button class="link vre" data-act="vx-void" aria-label="我配的也說得通：這組不算">我配的也說得通</button>' : "") + "</section>";
    return x + '<div class="bottom stick"><button class="btn p full" data-act="vx-next">下一組</button></div></div></div>';
  }
  /* 開始一個部分：今天沒有要練的就回傳 false。more：今天的做完了，再練 10 題 */
  function vxBegin(k, more) {
    const W = vx();
    if (!W) return false;
    const V = S.vc, now = Date.now(), R = window.VX.startRound(W.X, V.s, k, now, more, vcNs(V.s)[k]);
    if (!R.queue.length) return false;
    clearTimeout(W.auto);
    if (!S.vcRun) S.vcRun = { n: 0, ok: 0 };
    W.R = R; V.lastN = vcDone(V.s); V.lastTick = now; V.lastAct = now; V.pend = 0; V.result = null; V.ui = {};
    vxGo(); window.scrollTo(0, 0);
    return true;
  }
  function vxGo() {
    const W = S.vx, key = window.VX.next(W.R);
    W.res = null; W.pick = null;
    if (!key) { vxFinish(); return; }
    W.q = window.VX.question(W.X, S.vc.s, key);
    W.m = W.q && W.q.kind === "g" ? vxMInit(W.q) : null;
    if (!W.q) { /* 出不了題（字庫改過）：跳過這題 */ if (W.R.phase === "redo") W.R.redo.shift(); else { W.R.queue.shift(); W.R.total--; } vxGo(); return; }
    S.screen = "vxq";
  }
  /* 一個部分做完：從「開始」進來的直接接下一個，否則停在這一段的結果 */
  function vxFinish() {
    const W = S.vx, R = W.R, k = R.kind, run = S.vcRun || {};
    W.last = { kind: k, n: R.total, first: R.first, all: R.n, words: R.words }; W.R = null; W.q = null; W.m = null;
    vcPersist([]);
    if (!run.chain) { S.screen = "vxend"; S.vcRun = null; S.vc.lastN = vcDone(S.vc.s); return; }
    if (k === "s" && vxBegin("g")) return;
    if (window.V2.homeInfo(vc().s, Date.now()).today) { S.vc.lastN = run.n0; /* 前兩個部分跨過一個時段：接到單字的第一題前會停一下 */ vcBegin(); if (S.vc.sess && !S.vc.stageMsg) S.vc.stageMsg = "接下來：" + VC_PART.b; return; }
    vxStop("今天能練的都練完了 ✓");
  }
  /* 停下來：跟單字一樣用同一個結束畫面，說這次三個部分合計幾題 */
  function vxStop(msg) {
    const W = S.vx, V = S.vc, run = S.vcRun || { n: 0, ok: 0 };
    clearTimeout(W.auto); W.R = null; W.q = null; W.res = null; S.vcRun = null; V.lastN = vcDone(V.s);   /* 停下來就不用再跳「時段做完」 */
    vcPersist([]);
    V.result = (msg || (run.n ? "這次 " + run.n + " 題，答對 " + run.ok : "這次沒有練到題目")) + "｜今天 " + Math.floor(vcMs(V.s) / 60000) + " 分鐘";
    S.screen = "vcend";
  }
  function vxPick(i) {
    const W = S.vx;
    if (!W || !W.q || W.q.kind === "g" || W.res || i >= W.q.opts.length) return;
    const ok = i === W.q.ans;
    W.pick = i; W.res = window.VX.answer(W.X, W.R, W.q, ok, Date.now(), S.vc.s);
    vxCount(1, ok ? 1 : 0); vxSave(W.q.key);
    if (ok) vxAuto();
  }
  function vxCount(n, ok) { [S.vcRun, S.vcTask].forEach((o) => { if (o) { o.n += n; o.ok += ok; } }); }
  function vxAuto() {
    const W = S.vx, q = W.q;
    clearTimeout(W.auto);
    W.auto = setTimeout(() => { W.auto = null; if (S.vx === W && W.q === q && W.res && W.res.ok && S.screen === "vxq") { vxGo(); render(); } }, VC_AUTO_MC);
  }
  const vxDiff = (d) => d.map((c) => (c.d ? '<mark class="vx-mk">' + esc(c.c) + "</mark>" : esc(c.c))).join("");
  /* 頂端一行：哪一種＋第幾題（錯的再考時寫還剩幾個）＋結束；下面一條細進度線 */
  function vVxQ() {
    if (S.vx.q.kind === "g") return vVxMatch();
    const W = S.vx, q = W.q, R = W.R, res = W.res, done = !!res, sK = q.kind === "s";
    const pos = R.phase === "redo" ? "錯的再考・剩 " + R.redo.length : (R.total - R.queue.length + (done ? 0 : 1)) + " / " + R.total;
    const pct = R.phase === "redo" ? 100 : Math.round((R.total - R.queue.length) / Math.max(1, R.total) * 100);
    let x = '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>' + VC_PART[q.kind] + '</span><span class="num">' + esc(pos) + '</span><button class="link" data-act="vx-end">結束</button></div>' +
      '<div class="vxbar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>';
    if (sK) {
      /* 一字多義：句子裡要問的字標起來；答完列這裡的意思和常見的意思 */
      x += '<section class="page"><div class="bq">' + esc(q.pre) + '<mark class="vx-mk">' + esc(q.form) + "</mark>" + esc(q.post) + "</div>";
      if (done) x += '<div class="meta">' + esc(q.exZh) + '</div><div class="vx-rows"><div><b>' + esc(q.w) + '</b> <span class="vtag">' + esc(q.p) + "</span></div><div>這裡：" + esc(q.zh) + "</div>" +
        (q.common ? '<div class="small">常見</div><div class="small">' + esc(q.common.p) + " " + esc(q.common.zh) + "</div>" : "") + "</div>";
    } else {
      /* 相似字＆同字根：看中文選英文，不用例句；答完標出差的字母（配對）或拆解（字組），各選項的中文寫在選項上 */
      x += '<section class="page"><div class="bq"><span class="vtag">' + esc(q.p) + "</span> " + esc(q.zh) + "</div>";
      if (done) {
        const rs = q.gk === "p" ? q.rows.slice(0, 2) : q.rows.filter((o) => o.note);
        x += (q.name ? '<div class="meta">' + esc(q.name) + "</div>" : "") + '<div class="vx-rows">' + rs.map((o) => '<div class="' + (q.gk === "p" ? "vx-wd" : "") + '" aria-label="' + esc(o.w) + '">' + (o.ok ? "<b>" : "") + (q.gk === "p" ? vxDiff(o.d) : esc(o.w)) + (o.ok ? "</b>" : "") + "</div>" +
          '<div class="' + (q.gk === "p" ? "meta" : "small") + '">' + esc(q.gk === "p" ? o.p + " " + o.zh : o.note) + "</div>").join("") + "</div>" + (q.hint ? '<p class="small">' + esc(q.hint) + "</p>" : "");
      }
    }
    x += "</section>";
    /* 選項：下半部；答完標 ✓／✕，不能再按。相似字答完縮成 2×2，每個選項寫中文（跟單字一樣） */
    const gl = {}; if (!sK) q.rows.forEach((o) => { gl[o.w] = o.zh; });
    x += '<div class="vans"><div class="' + (done && !sK ? "vgrid" : "stack") + '" style="gap:8px">' + q.opts.map((o, i) => {
      let cls = "opt vo" + (sK ? "" : " vxp"), mark = "";
      if (done) { if (i === q.ans) { cls += " right"; mark = "✓ "; } else if (i === W.pick) { cls += " wrong"; mark = "✕ "; } }
      return '<button class="' + cls + '" data-act="vx-pick" data-i="' + i + '"' + (done ? " disabled" : "") + '><span class="vk num">' + (i + 1) + "</span>" + mark + esc(o.t) + (done && gl[o.t] ? '<span class="vgl">' + esc(gl[o.t]) + "</span>" : "") + "</button>";
    }).join("") + (done ? "" : '<button class="opt idk" data-act="vx-pick" data-i="-1">不知道</button>') + "</div>";
    if (done) {
      x += '<div class="vfb">' + (res.ok ? '<p class="okline">✓ 答對了・' + esc(VX_OUT[res.out] || "") + "</p>"
        : '<p class="badline">✕ ' + (res.retracted ? "改成答錯" : W.pick < 0 ? "沒關係" : "答錯了") + "・" + esc(VX_OUT[res.out] || "") + "</p>") + "</div>" +
        (res.ok ? '<button class="link vre" data-act="vx-retract" aria-label="其實是猜的：改成答錯">其實是猜的</button>'
          : W.pick >= 0 && !res.retracted ? '<button class="link vre" data-act="vx-void" aria-label="我選的也說得通：這題不算">我選的也說得通</button>' : "");
    }
    x += "</div>";
    return x + (done && !res.ok ? '<div class="bottom stick"><button class="btn p full" data-act="vx-next">下一題</button></div>' : "") + "</div></div>";
  }
  function vVxEnd() {
    const L = S.vx.last || { n: 0, first: 0, all: 0, kind: "s" }, I = vx() ? vxInfo(L.kind) : { extra: 0 };
    return '<div class="gut"><div class="wrap fullwrap"><div class="top"><span>' + VC_PART[L.kind] + "</span>" + vcTimer() + "<span></span></div>" +
      '<h2 class="title">這段做完了</h2><section class="page"><div class="lines num"><div>' + (L.kind === "g" ? L.n + " 組（" + (L.words || 0) + " 個字），整組全對 " + L.first + " 組" : L.n + " 題，第一次就對 " + L.first + " 題") + "</div>" +
      (L.all > L.n ? "<div>錯的都再考到對了</div>" : "") + (I.total ? "<div>會了 " + I.known + " / " + I.total + "</div>" : "") + "</div></section>" +
      '<div class="bottom">' + (I.extra ? '<button class="btn s full" data-act="vx-start" data-k="' + L.kind + '" data-more="1">再練 ' + Math.min(window.VX.ROUND, I.extra) + " 題</button>" : "") + '<button class="btn p full" data-act="vc-again">回單字</button></div></div></div>';
  }
  function vMe() {
    const st = prof().settings, days = allDays(), keys = Object.keys(days);
    const checked = keys.filter((k) => days[k].checkedAt).length, sessions = keys.reduce((a, k) => a + (days[k].sessions || []).length, 0);
    return '<main class="main top-pad gut"><div class="wrap stack"><h2 class="title">我的</h2>' + connNote() +
      '<section class="page"><div class="row sb"><h3>設定</h3><button class="link" data-act="s-open" aria-expanded="' + !!S.ui.setOpen + '">' + (S.ui.setOpen ? "收起" : "修改") + "</button></div>" +
      (S.ui.setOpen ? '<div class="q"><label class="lab" for="s-reward">獎勵時段開放到</label><input class="inp" type="time" id="s-reward" data-change="s-reward" value="' + esc(st.rewardUntil) + '"></div>' +
      '<div class="q"><span class="lab">下一場考試</span><div class="row"><input class="inp" style="flex:1;min-width:120px" id="s-exam-name" data-change="s-exam" value="' + esc(st.exam && st.exam.name) + '" aria-label="考試名稱"><input class="inp" style="flex:1;min-width:150px" type="date" id="s-exam-date" data-change="s-exam" value="' + esc(st.exam && st.exam.date) + '" aria-label="考試日期"></div></div>' +
      '<div class="q"><span class="lab">每次休息幾分鐘</span>' + chips("s-rest", ["5", "10", "15"], String(st.restMin)) + "</div>" : '<p class="meta num">獎勵到 ' + esc(st.rewardUntil) + "・" + esc(st.exam && st.exam.name || "") + " " + esc(st.exam && st.exam.date || "") + "・休息 " + st.restMin + " 分</p>") + "</section>" +
      '<section class="page"><h3>資料</h3><p class="meta num">打卡 ' + checked + " 天・讀書 " + sessions + " 段・錯題 " + mRows().length + " 題。紀錄存在這台裝置；設定同步後，也存在你自己的私人 GitHub repo。以前的錯題照片留在 claude.ai 的 Margin，這裡看不到。</p>" +
      (window.__MS ? window.__MS.meLink() : "") +
      '<button class="btn s" data-act="copy">複製全部資料（備份）</button>' + (S.ui.copyMsg ? '<p class="meta">' + esc(S.ui.copyMsg) + "</p>" : "") +
      (S.ui.copyText ? '<textarea class="inp" rows="4" readonly id="copy-box">' + esc(S.ui.copyText) + "</textarea>" : "") + "</section>" +
      '<p class="small">回饋由 Claude 產生，僅供參考。</p></div></main>';
  }

  /* ---------- 繪製 ---------- */
  function render() {
    let html;
    /* 組句器、弱點地圖開著時不重畫：重畫會換掉 iframe，整頁重新載入、跳回頂端（2026-11-29 使用者：畫面會一直跳） */
    const framed = S.screen === "esbuild" || S.screen === "weak";
    if (framed && S.esFrame && view.contains && view.contains(S.esFrame)) { S.dirty = false; return; }
    S.esFrame = null;
    if (S.screen === "start") html = vStart();
    else if (S.screen === "focus" && S.active) html = vFocus();
    else if (S.screen === "done" && S.active) html = vDone();
    else if (S.screen === "rest" && S.rest) html = vRest();
    else if (S.screen === "plan" && S.plan) html = vPlan();
    else if (S.screen === "mreview" && S.rv) html = vMReview();
    else if (S.screen === "madd" && S.draft.ma) html = vMAdd();
    else if (S.screen === "medit" && S.draft.me) html = vMEdit();
    else if (S.screen === "bkhome") html = vBkHome(true);
    else if (S.screen === "bkq" && S.bk && S.bk.cur) html = vBkQ();
    else if (S.screen === "bkend" && S.bk) html = vBkEnd();
    else if (S.screen === "vchome") html = vVcHome(true);
    else if (S.screen === "vcq" && S.vc && S.vc.st) html = vVcQ();
    else if (S.screen === "vcbreak" && S.vc && S.vc.sess && S.vc.brk) html = vVcBreak();
    else if (S.screen === "vcend" && S.vc) html = vVcEnd();
    else if (S.screen === "vxq" && S.vx && S.vx.q) html = vVxQ();
    else if (S.screen === "vxend" && S.vx) html = vVxEnd();
    else if (S.screen === "eswrite" && S.draft.es) html = vEsWrite();
    else if (S.screen === "esres" && S.esView) html = vEsRes();
    else if (S.screen === "esbuild") html = vEsBuild();
    else if (S.screen === "weak") html = vWeak();
    else {
      S.screen = null;
      html = ({ today: vToday, tools: vTools, checkin: vCheckin, me: vMe }[S.tab] || vToday)();
    }
    view.innerHTML = html;
    if ((S.screen === "esbuild" || S.screen === "weak") && view.querySelector) S.esFrame = view.querySelector(".esbuild iframe");
    $("#tabbar").hidden = !!S.screen;
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
    const ta = $("#c-diary"); if (ta) grow(ta);
    S.dirty = false;
    tick();
  }
  function typing() { const a = document.activeElement; return a && view.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName); }
  function requestRender() { if (typing()) S.dirty = true; else render(); }
  document.addEventListener("focusout", () => setTimeout(() => { if (S.dirty && !typing()) render(); }, 0));
  function grow(el) { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; }

  function tick() {
    const now = Date.now();
    if (S.screen === "focus" && S.active) {
      const ms = activeMs(S.active, now), tm = $("#tm"), bar = $("#bar"), c = taskCtx(S.active.date, S.active.taskId);
      if (tm) tm.textContent = clock(ms);
      if (bar && c.t) bar.style.width = Math.min(100, ms / 600 / c.t.est) + "%";
    }
    if (S.screen === "eswrite" && S.draft.es) { const t4 = $("#tm4"); if (t4) t4.textContent = Math.floor((now - S.draft.es.start) / 60000); }
    if (S.screen === "mreview" && S.active) { const t2 = $("#tm2"); if (t2) t2.textContent = clock(activeMs(S.active, now)); }
    if (/^bk/.test(S.screen || "") && S.active) { const t3 = $("#tm3"); if (t3) t3.textContent = clock(activeMs(S.active, now)); }
    if (/^vc/.test(S.screen || "") && S.active) { const t4 = $("#tm4"); if (t4) t4.textContent = clock(activeMs(S.active, now)); }
    vcTick();
    if (S.screen === "rest" && S.rest) {
      const left = S.rest.start + S.rest.dur - now, rt = $("#rt");
      if (left <= 0 && !S.rest.ended) { S.rest.ended = true; setRest(S.rest); beep(); render(); return; }
      if (rt) rt.textContent = clock(left);
    }
    const d = today();
    if (S.lastDay && d !== S.lastDay && !S.screen && !typing()) { S.lastDay = d; render(); }
    S.lastDay = d;
  }
  setInterval(tick, 1000);

  /* ---------- 動作 ---------- */
  /* 如果…就…：第一件排在哪一格，那一格就是開始的時機 */
  const planText = (P, first) => "如果" + (first.slot && first.slot !== "其他" ? "到了" + first.slot : P.cue) + "，我就先做" + first.name;
  function savePlan() {
    const P = S.plan, first = inOrder(P.date, P.tasks)[0];
    save("days/" + P.date, { tasks: P.tasks, cue: first && first.slot && first.slot !== "其他" ? first.slot : P.cue });
    if (first) save("days/" + M.addDays(P.date, -1), { plan: planText(P, first) });
    /* 連動單字（2026-11-16 使用者要求）：時間表裡排在格子裡的「單字 N 段」就是單字的時段，順序照時間表 */
    const vs = inOrder(P.date, P.tasks).filter((t) => isVocabTask(t) && t.slot && t.slot !== "其他")
      .map((t) => ({ t: t.slot, n: /2 段|100 題/.test(t.name) ? 2 : 1 }));
    if (vs.length && vcReady()) vcSaveSlots(vs);
    S.screen = null; S.plan = null; S.ui = {};
  }
  function openPlan(date, pick) {
    const dd = day(date), tpl = templates();
    const prevCue = (() => { const days = allDays(); const k = Object.keys(days).sort().reverse().find((x) => days[x].cue); return k ? days[k].cue : "放學到家"; })();
    S.plan = { date: date, tasks: (dd.tasks || []).map((t) => clone(t)), cue: dd.cue || prevCue, quick: !!pick };
    S.plan.tasks.forEach((t) => { const x = tpl.find((o) => o.name === t.name); if (x && !t.done) t.est = estOf(x); });
    S.ui = pick ? { pick: pick } : {}; S.draft.custom = null; S.screen = "plan"; window.scrollTo(0, 0);
  }
  function openExtra() { S.plan = { date: today(), extra: true, tasks: [] }; S.ui = {}; S.draft.custom = null; S.screen = "plan"; window.scrollTo(0, 0); }
  function addSlot(t) {
    if (S.plan.extra) {
      const d = S.plan.date, tasks = (day(d).tasks || []).concat([{ id: uid36(), name: t.name, subject: t.subject || "", method: t.method || "寫題", est: estOf(t), done: false, extra: true }]);
      save("days/" + d, { tasks: tasks });
      S.screen = null; S.plan = null; S.ui = {}; S.tab = "today"; return;
    }
    S.ui.planMsg = "";
    S.plan.tasks.push({ id: uid36(), name: t.name, subject: t.subject || "", method: t.method || "寫題", est: estOf(t), done: false, slot: S.ui.pick || "其他" });
    /* 從今日的「＋」進來：加一件就存好回今日；在時間表畫面裡就留著繼續排 */
    if (S.plan.quick) savePlan(); else { S.ui.pick = null; S.ui.custom = false; }
  }
  function startFocus(phone) {
    const date = S.startDate || today();
    unlockAudio();
    setActive({ taskId: S.startId, date: date, start: Date.now(), pausedMs: 0, pausedAt: null, phone: phone });
    S.screen = "focus"; keepAwake(true);
  }
  function endRest(go) {
    const r = S.rest;
    if (!r) return;
    const end = Math.min(Date.now(), r.start + r.dur), m = Math.max(1, Math.round((end - r.start) / 60000));
    const dd = day(r.date);
    save("days/" + r.date, { rests: (dd.rests || []).concat([{ start: new Date(r.start).toISOString(), end: new Date(end).toISOString(), minutes: m, kind: r.kind }]) });
    setRest(null); S.ui = {};
    const nx = r.nextId ? taskCtx(r.date, r.nextId).t : null;
    if (go && nx && !nx.done) { S.startId = nx.id; S.startDate = r.date; S.screen = "start"; }
    else { S.screen = null; S.tab = "today"; keepAwake(false); }
  }
  function saveSession(rest) {
    const a = S.active, c = taskCtx(a.date, a.taskId), D = S.draft.done;
    if (!c.t || !D) return;
    const subj = (D.subject || "").trim(), r = String(D.right || "").trim(), t = String(D.total || "").trim();
    if (!subj) { S.ui.doneErr = "選一個科目"; return; }
    const ask = (SCORE_METHODS[D.method] || D.force) && !D.skip;   /* force：從單字練習完成的，題數是程式數的 */
    if (ask) {
      if (!r) { S.ui.doneErr = "填對幾題，或按「跳過」"; S.focusId = "d-right"; return; }
      if (!/^\d+$/.test(r) || !/^\d+$/.test(t) || +t === 0 || +r > +t) { S.ui.doneErr = "題數要是數字，對的不能比共幾題多"; return; }
    }
    const end = a.pausedAt || Date.now(), m = activeMin(a);
    const ses = { id: uid36(), taskId: c.t.id, name: c.t.name, subject: subj, method: D.method, focus: D.focus || null, right: ask ? +r : null, total: ask ? +t : null, phone: a.phone, start: new Date(a.start).toISOString(), end: new Date(end).toISOString(), minutes: m };
    const finish = S.doneMode === "finish";
    const tasks = c.tasks.map((x) => x.id === c.t.id ? Object.assign({}, x, { subject: subj, method: D.method }, finish ? { done: true, doneAt: new Date().toISOString() } : {}) : x);
    save("days/" + a.date, { sessions: (c.dd.sessions || []).concat([ses]), tasks: tasks });
    const mem = {}; mem[c.t.name] = { subject: subj, method: D.method };
    save("@", { memory: mem });
    setActive(null); S.draft.done = null; S.ui = {};
    /* 這段結束了：從單字、背科帶過來的題數不能留給下一件（「先記到這裡」也一樣） */
    S.vcTask = null; if (S.bk) { S.bk.fromTask = false; S.bk.task = null; }
    if (finish) S.just = c.t.id;
    if (rest) {
      const nx = nextUndone(a.date, finish ? c.t.id : null);
      setRest({ start: Date.now(), dur: prof().settings.restMin * 60000, kind: "rest", date: a.date, nextId: nx ? nx.id : (finish ? null : c.t.id) });
      S.screen = "rest"; unlockAudio(); keepAwake(true);
    } else { S.screen = null; S.tab = "today"; keepAwake(false); }
  }
  function submitCheckin() {
    const d = today(), dd = day(d), C = S.draft.ci || {};
    const ex = C.exercise === "" || C.exercise == null ? null : String(C.exercise).trim();
    if (ex !== null && !/^\d+$/.test(ex)) { S.ui.ciErr = "運動分鐘要是整數"; return; }
    save("days/" + d, { checkedAt: dd.checkedAt || new Date().toISOString(), mood: C.mood || null, exercise: ex === null ? null : +ex, diary: (C.diary || "").trim() });
    if (C.bed) save("days/" + M.addDays(d, 1), { bed: C.bed });
    /* 昨天排的如果…就…：今天的三件事全做完＝做到、做了一部分＝部分、都沒做＝沒做到 */
    const y = M.addDays(d, -1), yd = day(y), tasks = core(dd.tasks || []);
    if (yd.plan && tasks.length) {
      const n = tasks.filter((t) => t.done).length;
      save("days/" + y, { planDone: n === tasks.length ? "做到" : n ? "部分" : "沒做到" });
    }
    S.ui = {}; S.draft.ci = null;
    feedback(d);
  }

  const RULES = {
    1: "睡眠低於 8 小時：直接指出。睡眠是硬限制，不建議少睡換讀書時間",
    2: "用了低效方法（重讀、摘要）：給一個主動提取的替代做法，具體到明天怎麼做（例：蓋住講義先寫出重點再對答案）",
    3: "本週英文的時間不是最多（優先順序：英文 > 數A > 自然 > 國文）：指出來，具體說明天怎麼補",
    4: "狀態連續兩天偏低：用一句話問發生什麼事，語氣友善，不說教、不給建議",
    5: "都沒問題：具體說一件今天做得好的事"
  };
  function fallback(ob, lines) {
    if (ob.rule === 1) return ob.fact + "，今晚早點睡，比多讀半小時有用。";
    if (ob.rule === 2) return "明天把重讀、摘要換成：先蓋住講義寫出重點，再對答案。";
    if (ob.rule === 3) return "這週英文的時間還不是最多，明天第一件排英文。";
    if (ob.rule === 4) return "連兩天狀態都不太好，發生什麼事了嗎？";
    return lines[1] && lines[1].indexOf("無紀錄") < 0 ? lines[1].replace("今日", "今天") + "，有照計畫完成。" : "今天有打卡，明天照三件事走就好。";
  }
  function feedback(d) {
    const rows = M.toRows(allDays()), lines = M.printStats(d, rows.study, rows.daily), ob = M.observe(d, rows.study, rows.daily);
    const dd = day(d);
    if (!S.sample) { save("days/" + d, { feedback: { text: fallback(ob, lines), rule: ob.rule, by: "template", at: new Date().toISOString() } }); return; }
    S.fb = { d: d, state: "thinking" };
    const sess = (dd.sessions || []).map((s) => s.subject + " " + s.name + " " + s.minutes + " 分（" + s.method + (s.focus ? "，專注 " + s.focus : "") + "）").join("；") || "沒有";
    const prompt = [
      "你是一位台灣高中生的學測教練。他剛在睡前打卡，請給他「一句」觀察。",
      "寫法：只寫一句，40 字以內；繁體中文、台灣用語；不說「加油」、不灌雞湯、不說教；語氣友善；要具體，講到今天的實際數字或明天具體怎麼做。",
      "這次只講這個重點（已經選好）：" + RULES[ob.rule] + (ob.fact ? "。相關數字：" + ob.fact : ""),
      "今天的統計：", lines.join("\n"),
      "今天各段：" + sess,
      dd.diary ? "他今天寫的一句話（只當參考，不要引用原文）：" + String(dd.diary).slice(0, 300) : "",
      "只輸出那一句，不要加引號、標題或前綴。"
    ].filter(Boolean).join("\n");
    S.sample(prompt, { cache: false }).then((r) => {
      const text = r.text.trim().split("\n")[0].replace(/^觀察[:：]\s*/, "");
      save("days/" + d, { feedback: { text: text, rule: ob.rule, by: "claude", at: new Date().toISOString() } });
    }, () => {
      save("days/" + d, { feedback: { text: fallback(ob, lines), rule: ob.rule, by: "template", at: new Date().toISOString() } });
    }).then(() => { S.fb = null; requestRender(); });
  }
  function copyAll() {
    const text = JSON.stringify({ exportedAt: new Date().toISOString(), profile: viewDoc("@"), days: allDays(), mistakes: collect("mistakes/"), papers: collect("papers/") }, null, 1);
    const done = (ok) => { S.ui.copyMsg = ok ? "已複製，可以貼到備忘錄或傳給 Claude。" : "沒辦法自動複製：下面的文字長按全選、複製。"; S.ui.copyText = ok ? "" : text; render(); if (!ok) { const b = $("#copy-box"); if (b) b.select(); } };
    try { navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); } catch (e) { done(false); }
  }

  const ACT = {
    tab(ds) { S.tab = ds.tab; S.tool = null; S.ui = {}; S.draft.ci = null; window.scrollTo(0, 0); },
    "tool-back"() { S.tool = null; S.ui = {}; window.scrollTo(0, 0); },
    "m-review"() { openReview(false); },
    "bk-tab"(ds) { const B = bk(); B.tab = ds.v; B.result = null; },
    "bk-start"(ds) { bkBegin(BKE.startSession(bk().s, Date.now(), ds.subj)); },   /* 有 data-subj 就只練那科 */
    "bk-folder"(ds) { bkBegin(BKE.startFolder(bk().s, ds.f, ds.m, Date.now())); },
    "bk-pick"(ds) {
      const B = S.bk; if (!B || B.phase !== "ask") return;
      const i = +ds.i, pick = i < 0 ? null : B.cur.opts[i], good = pick != null && BKE.checkPick(B.cur.card, pick);
      B.pick = pick; bkDone(good, pick == null ? "?" : pick);
    },
    "bk-idk"() { bkDone(false, "?"); },
    "bk-think"() { const B = S.bk; if (!B || B.phase !== "think") return; B.firstKey = Date.now(); B.saw = true; B.phase = "ask"; },   /* 答題時間算到「想到了」為止 */
    "bk-noidea"() { const B = S.bk; if (!B || B.phase !== "think") return; bkDone(false, "?"); },
    /* 答對了但其實是刪去法或猜的：改成答錯（BK.relabel 退回這題再當答錯送出）；只能按一次。
       這題原本那筆作答紀錄已經放進要上傳的 evArr，要一起拿掉 */
    "bk-elim"() {
      const B = S.bk; if (!B || !B.fb || !B.fb.good || B.fb.elim) return;
      const r = BKE.relabel(B.s, B.sess, B.cur, Date.now());
      if (!r) return;
      B.stats.ok--; if (B.task) B.task.ok--;
      if (B.evArr) B.evArr.length = Math.min(B.evArr.length, B.fbEv);
      bkPersist();
      B.fb = { good: false, again: r.again, pick: B.fb.pick, elim: true };
    },
    "bk-send"() {
      const B = S.bk, v = (S.draft.bkType || "").trim();
      if (!B || B.phase !== "ask") return;
      if (!v) { S.focusId = "bk-inp"; return; }
      const r = bkRt();
      if (BKE.checkFill(B.cur.card, v)) { bkDone(true, v, r); return; }
      B.typed = v; B.typedRt = r; B.phase = "judge";   /* 打的跟答案不一樣：給自己判，錯字、同義詞程式判不出來 */
    },
    "bk-judge"(ds) { const B = S.bk, ok = ds.ok === "1"; bkDone(ok, B.typed, B.typedRt, ok ? 2 : undefined); },
    "bk-show"() { const B = S.bk; B.selfRt = Date.now() - B.shownAt; B.phase = "self"; },
    "bk-self"(ds) { bkDone(ds.ok === "1", "自評", S.bk.selfRt); },
    "bk-next"() { bkNext(); window.scrollTo(0, 0); },
    "bk-end"() { bkFinish(); },
    "bk-again"() { const B = S.bk; if (B.fromTask && S.active) S.screen = "bkhome"; else { S.screen = null; S.tab = "tools"; S.tool = "beike"; } },
    "bk-back-focus"() { S.screen = "focus"; },
    "bk-open-task"() { openBeikeFromTask(); },
    "bk-task-finish"() { if (S.active) bkTaskFinish(); else S.screen = null; },
    "bk-rep-open"() { S.bk.ui.rep = true; S.draft.bkRep = ""; S.focusId = "bk-rep"; },
    "bk-rep-send"() { const B = S.bk; BKE.report(B.s, B.cur, B.fb.pick === "?" ? "" : B.fb.pick, (S.draft.bkRep || "").trim(), Date.now()); bkPersist(); B.ui = { repDone: true }; },
    "bk-skip-ask"() { S.bk.ui.skip = true; },
    "bk-skip-no"() { S.bk.ui.skip = false; },
    "bk-skip-yes"() { const B = S.bk; BKE.exclude(B.s, B.cur.id, Date.now(), B.sess); bkPersist(); bkNext(); },
    "bk-budget"(ds) { const B = bk(); B.s.set.budget = +ds.v; bkPersist(); },
    "bk-more"(ds) { const B = bk(); BKE.moreNew(B.s, Date.now(), 10, ds.subj); bkPersist(); },
    "bk-all-ask"() { bk().ui.allAsk = true; },
    "bk-all-no"() { bk().ui.allAsk = false; },
    "bk-all-yes"() { const B = bk(); BKE.allToday(B.s, Date.now()); bkPersist(); B.ui = {}; },
    "bk-imp-open"() { bk().ui = { imp: true }; S.draft.bkImp = ""; },
    "bk-imp-go"() {
      const B = bk();
      try { const o = JSON.parse((S.draft.bkImp || "").trim()); if (!o || !o.items) throw 0; } catch (e) { B.ui.impErr = "這不是背科的備份：在舊背科 App 的「設定與紀錄」按「複製備份」，再貼過來。"; return; }
      B.ui.impErr = "";
      const s = B.s, has = Object.keys(s.items).length || Object.keys(s.fd || {}).length || s.bad.length || Object.keys(s.log).some((d) => s.log[d].a || s.log[d].ms);
      if (has) { B.ui.impAsk = true; return; }
      bkImport();
    },
    "bk-imp-yes"() { bkImport(); },
    "bk-imp-no"() { bk().ui.impAsk = false; },
    "vc-start"() { vcStartAll(); },
    "vc-only"() { S.ui.vcPane = null; S.vcRun = null; const s = vc().s; vcBegin((window.V2.homeInfo(s, Date.now()).today && vcLeftB(s)) || window.V2.STAGE); },   /* 只練原本的單字：做滿設的題數；做完了再按＝再一段 */
    "vc-n"(ds) { vcSetN(ds.k, vcNs(vc().s)[ds.k] + (+ds.d)); },
    "vc-apart"(ds) { vc().s.set.apart = +ds.v; vcPersist([]); },
    "vc-know"() { vcKnow(); },
    "vc-look"(ds) { S.ui.vlook = { w: ds.w, r: window.V2.lookupWord(ds.w) }; },
    "vc-look-close"() { S.ui.vlook = null; },
    "vc-pane"(ds) { S.ui.vcPane = ds.v || null; S.ui.vlook = null; S.ui.vcAdd = null; if (S.vc) S.vc.ui = {}; window.scrollTo(0, 0); },
    "vc-ex"() { if (S.vc) S.vc.exI = (S.vc.exI || 0) + 1; },
    "vc-add-open"() { S.ui.vcAdd = { t: null, n: 1 }; },
    "vc-add-t"(ds) { if (S.ui.vcAdd) S.ui.vcAdd.t = ds.v; },
    "vc-add-n"(ds) { if (S.ui.vcAdd) S.ui.vcAdd.n = +ds.v; },
    "vc-add-no"() { S.ui.vcAdd = null; },
    "vc-add-yes"() { const A = S.ui.vcAdd; if (!A || !A.t) return; vcSaveSlots(vcSlots(vc().s).concat([{ t: A.t, n: A.n || 1 }])); S.ui.vcAdd = null; },
    "vc-slot-mv"(ds) { const sl = vcSlots(vc().s), i = +ds.i, j = i + (+ds.d); if (j < 0 || j >= sl.length) return; const t = sl[i]; sl[i] = sl[j]; sl[j] = t; vcSaveSlots(sl); },
    "vc-slot-rm"(ds) { const sl = vcSlots(vc().s); sl.splice(+ds.i, 1); vcSaveSlots(sl); },
    "vc-think"() { vcThink(); },
    "vc-retract"() { vcRetract(); },
    "vc-scr"(ds) { const V = vc(); V.s.set.scrOff = +ds.v; vcPersist([]); },
    "vc-go"() { vcResume(); },
    "vc-pick"(ds) { vcPick(+ds.i); },
    "vc-hint"() { const V = S.vc; if (V.st && V.st.q && V.hints < V.st.q.maxHint) V.hints++; S.focusId = "vc-inp"; },
    "vc-giveup"() { vcSend(true); },
    "vc-send"() { vcSend(false); },
    "vc-next"() { S.ui.vlook = null; vcGoNext(); window.scrollTo(0, 0); },
    "vc-report"() {
      const V = S.vc, st = V.st, q = st.q, r = V.res, also = q.fmt === "B" && r.picked;
      window.V2.report(V.s, q, Date.now(), also ? r.picked.w : "");
      if (also && !r.ok && window.V2.undo(V.s, V.sess, st, Date.now())) V.undone = true;   /* 選的也說得通：這題不算錯 */
      V.reported = V.undone ? "已回報，這題不扣分，明天再考。" : "已回報，Claude 會看。";
      vcPersist([st.id]);
    },
    "vc-end"() { vcFinish(false); },
    "vx-start"(ds) { S.ui.vcPane = null; S.vcRun = null; vxBegin(ds.k, ds.more === "1"); },
    "vx-pick"(ds) { vxPick(+ds.i); },
    "vx-mstart"() { if (S.vx && S.vx.m) { S.vx.m.study = false; window.scrollTo(0, 0); } },
    "vx-ml"(ds) { vxML(+ds.i); },
    "vx-mr"(ds) { vxMR(+ds.i); },
    "vx-mgive"() { vxMGive(); },
    "vx-next"() { if (S.vx && S.vx.R) { clearTimeout(S.vx.auto); vxGo(); window.scrollTo(0, 0); } },
    "vx-retract"() { const W = S.vx; if (!W || !W.res || !W.res.ok) return; clearTimeout(W.auto); W.res = window.VX.retract(W.X, W.R, W.q, W.res, Date.now(), S.vc.s); W.pick = -2; if (W.q.kind !== "g") vxCount(0, -1); vxSave(W.q.key); },
    "vx-void"() { const W = S.vx; if (!W || !W.res || W.res.ok) return; const key = W.q.key; const o = W.res.opt; if (window.VX.voidQ(W.X, W.R, W.q, W.res, Date.now())) { if (o) vxCount(-o.n, -o.c); else vxCount(-1, 0); vxSave(key); vxGo(); window.scrollTo(0, 0); } },
    "vx-end"() { if (S.vx) vxStop(); window.scrollTo(0, 0); },
    "vc-again"() { if (S.vcTask && S.active) S.screen = "vchome"; else { S.screen = null; S.tab = "tools"; S.tool = "vocab"; } if (S.vc) S.vc.result = S.vcTask ? null : S.vc.result; },
    "vc-back-focus"() { S.screen = "focus"; },
    "vc-open-task"() { openVocabFromTask(); },
    "vc-task-finish"() { if (S.active) vcTaskFinish(); else { S.screen = null; S.vcTask = null; } },
    "vc-budget"(ds) { const V = vc(); V.s.set.budget = +ds.v; vcPersist([]); },
    "vc-newdaily"(ds) { const V = vc(); V.s.set.newDaily = +ds.v; vcNewToday(V.s); vcPersist([]); },
    "vc-newtotal"(ds) { const V = vc(); V.s.set.newTotal = +ds.v; vcNewToday(V.s); vcPersist([]); },
    "vc-target"(ds) { const V = vc(), st = V.s.set; st.target = +ds.v; delete st.nB; vcPersist([]); },   /* 一字多義、相似字不動，其他都給原本的單字 */
    "vc-imp-open"() { vc().ui = { imp: true }; S.draft.vcImp = ""; S.focusId = "vc-imp"; },
    "vc-imp-go"() {
      const V = vc(), r = vcParse(S.draft.vcImp);
      V.ui.impErr = r.err || ""; V.ui.impLines = r.lines || null; V.parsed = r.s || null;
      V.ui.impAsk = !!(r.s && V.s && vcHas(V.s));
    },
    "vc-imp-yes"() { const V = vc(); if (V.parsed) vcAdopt(V.parsed, "匯入好了。"); },
    "vc-imp-no"() { const V = vc(); V.ui = { imp: true }; V.parsed = null; },
    "vc-fresh-ask"() { vc().ui = { freshAsk: true }; },
    "vc-fresh-no"() { vc().ui = {}; },
    "vc-fresh-yes"() { vcAdopt(window.V2.migrate(null, Date.now()).S, "開始了：今天先學新字。"); },   /* 跟 v2 的「從零開始」一樣：新字依級數排好 */
    "m-review-task"() { openReview(true); },
    "m-more"() { openReview(!!(S.rv && S.rv.fromTask), true); },
    /* 換科目：細項、滿分是上一科的，清掉；自己打的總分留著 */
    "tb-subj"(ds) { const T = S.draft.tb; if (T.subj !== ds.v) { if (T.subj) T.full = ""; T.p = []; if (!T.man) T.score = ""; } T.subj = ds.v; S.ui.tbErr = ""; },
    "tb-open"() { S.draft.tb.open = !S.draft.tb.open; },
    "tb-name"(ds) { S.draft.tb.name = ds.v; },
    "tb-save"() {
      const T = S.draft.tb; if (!T) return;
      if (!T.subj) { S.ui.tbErr = "選科目"; return; }
      if (!String(T.name).trim()) { S.ui.tbErr = "打名稱"; S.focusId = null; return; }
      const sc = String(T.score).trim(), fu = String(T.full).trim();
      if (sc && !(+sc >= 0)) { S.ui.tbErr = "分數要是數字"; return; }
      if (fu && !(+fu > 0)) { S.ui.tbErr = "滿分要是數字"; return; }
      if (sc && +sc > +(fu || tbFull(T.subj))) { S.ui.tbErr = "得分 " + sc + " 比滿分 " + (fu || tbFull(T.subj)) + " 高，改一下得分或滿分"; return; }
      const parts = {}, P = tbParts(T.subj);
      for (let i = 0; i < P.length; i++) {
        const v = tbNum(T.p[i]); if (v == null) continue;
        if (isNaN(v)) { S.ui.tbErr = P[i][0] + "要是數字"; return; }
        if (P[i][1] && v > P[i][1]) { S.ui.tbErr = P[i][0] + "最多 " + P[i][1] + " 分"; return; }
        parts[P[i][0]] = String(v);
      }
      const m = tbSum(T), diff = sc && m.n === m.all && m.sum !== +sc;
      const doc = { subj: T.subj, name: String(T.name).trim(), score: sc, full: sc ? (fu || tbFull(T.subj)) : "", date: today(), at: new Date().toISOString() };
      if (m.n) doc.parts = parts;
      save("books/b-" + uid36(), doc);
      S.ui.tbMsg = "記下了：" + TB_NAME[T.subj] + " " + doc.name + (diff ? "（細項加起來 " + m.sum + "，跟總分 " + sc + " 不一樣）" : "");
      S.ui.tbErr = ""; S.draft.tb = { subj: T.subj, name: "", score: "", full: fu, p: [], man: false, open: T.open };
    },
    "tb-del"(ds) { save("books/" + ds.id, { gone: true }); S.ui.tbMsg = "刪掉了"; },
    "pl-edit"(ds) { const x = bigPlan()[+ds.i]; S.draft.pl = { i: +ds.i, focus: x.focus || "", papers: x.papers || "", check: x.check || "" }; },
    "pl-open"() { S.tab = "tools"; S.tool = "planner"; S.ui = {}; window.scrollTo(0, 0); },
    "pl-cancel"() { S.draft.pl = null; },
    "pl-save"() { const E = S.draft.pl; if (!E) return; const P = clone({ a: bigPlan() }).a; Object.assign(P[E.i], { focus: E.focus.trim(), papers: E.papers.trim(), check: E.check.trim() }); save("@", { settings: { plan: P } }); S.draft.pl = null; },
    "pl-reset"() { save("@", { settings: { plan: null } }); S.draft.pl = null; },
    "es-write"() { esStart(false); },
    "es-task"() { esStart(true); },
    "weak-back"() { S.screen = null; window.scrollTo(0, 0); },
    "es-build"() { S.screen = "esbuild"; window.scrollTo(0, 0); },
    "es-grade"() { esKeep(); esGrade(); },
    "es-save"() { const E = S.draft.es; if (!E || !E.text.trim()) { S.screen = null; return; } esStore(E, null); },
    "es-exit"() { esKeep(); S.screen = S.esFromTask && S.active ? "focus" : null; if (!S.screen) S.tool = "essay"; },
    "es-open"(ds) { S.esView = ds.id; S.esFromTask = false; S.screen = "esres"; window.scrollTo(0, 0); },
    "es-back"() { S.screen = null; S.tool = "essay"; S.esView = null; window.scrollTo(0, 0); },
    "es-task-finish"() { S.esFromTask = false; S.draft.done = { subject: "英文", method: "寫題", focus: null, right: "", total: "", skip: true, force: true }; S.screen = "focus"; ACT.finish(); },
    "m-ans"(ds) {
      const R = S.rv, id = R.ids[R.i], ok = ds.ok === "1";
      try { const res = MM.result(mRows(), R.date, ok ? [id] : [], ok ? [] : [id]); saveRows(res.changed); R.outs.push(res.lines[0]); if (!ok) R.wrong = true; }
      catch (e) { R.outs.push("#" + id + " 沒記到：" + e.message); }
      R.i++; R.zoom = false; window.scrollTo(0, 0);
    },
    "m-zoom"() { S.rv.zoom = !S.rv.zoom; },
    "m-rv-exit"() {
      const fromTask = S.rv && S.rv.fromTask && S.active;
      S.rv = null; S.screen = fromTask ? "focus" : null;
      if (!fromTask) { S.tab = "tools"; S.tool = "mistakes"; }
    },
    "m-rv-finish"() { S.rv = null; ACT.finish(); },
    "m-add"(ds) { openAdd(ds.mode); },
    "ma-manual"() { const A = S.draft.ma; A.mode = "manual"; A.stage = "edit"; A.err = ""; if (!A.items.length) A.items.push(blankItem()); },
    "ma-find"() { findMistakes(); },
    "ma-rm"(ds) { S.draft.ma.items.splice(+ds.i, 1); },
    "ma-more"() { S.draft.ma.items.push(Object.assign(blankItem(), { "科目": commonSubject(S.draft.ma.items) })); },
    "ma-cause"(ds) { const it = S.draft.ma.items[+ds.i]; it["錯因"] = ds.v; it.guess = false; },
    "ma-conf"(ds) { S.draft.ma.items[+ds.i]["把握"] = ds.v; },
    "ma-kind"(ds) { S.draft.ma.notPaper = ds.v === "other"; },
    "ma-save"() { saveAdd(); },
    "m-edit"(ds) { openEdit(ds.id); },
    "me-subj"(ds) { S.draft.me["科目"] = ds.v; },
    "me-cause"(ds) { S.draft.me["錯因"] = ds.v; },
    "me-conf"(ds) { S.draft.me["把握"] = ds.v; },
    "me-save"() { saveEdit(); },
    "m-days"(ds) { S.ui.mDays = +ds.v; S.ui.mObs = ""; },
    "m-obs"() { mObserve(); },
    "m-final"() { S.ui.mFinal = true; },
    "m-folder"(ds) { S.ui.mOpen = S.ui.mOpen || {}; S.ui.mOpen[ds.k] = !S.ui.mOpen[ds.k]; },
    tool(ds) {
      const t = TOOLS.find((x) => x.id === ds.id);
      if (!t) return;
      if (t.id === "weak") { S.screen = "weak"; window.scrollTo(0, 0); return; }
      if (t.ready) { S.tool = t.id; S.ui = {}; window.scrollTo(0, 0); return; }
      S.ui.wip = t.id; clearTimeout(S.wipTimer);
      S.wipTimer = setTimeout(() => { if (S.ui.wip === t.id) { S.ui.wip = null; requestRender(); } }, 1800);
    },
    retry() { retry(); },
    "set-bed"(ds) { if (ds.v === "其他") { S.ui.bedOther = true; S.focusId = "bed-time"; return; } save("days/" + today(), { bed: ds.v }); S.ui.bedEdit = false; S.ui.bedOther = false; },
    "bed-edit"() { S.ui.bedEdit = true; },
    "set-wake"(ds) { if (ds.v === "其他") { S.ui.wakeOther = true; S.focusId = "wake-time"; return; } save("days/" + today(), { wake: ds.v }); S.ui = {}; },
    "wake-skip"() { save("days/" + today(), { wakeSkip: true }); },
    toggle(ds) {
      const d = today(), dd = day(d), tasks = (dd.tasks || []).map((t) => t.id === ds.id ? Object.assign({}, t, { done: !t.done, doneAt: t.done ? null : new Date().toISOString() }) : t);
      const t = tasks.find((x) => x.id === ds.id); S.just = t && t.done ? t.id : null;
      save("days/" + d, { tasks: tasks });
    },
    start(ds) {
      if (S.active && S.active.taskId === ds.id) { S.screen = "focus"; keepAwake(true); return; }
      if (S.active) { S.screen = "focus"; return; }
      S.startId = ds.id; S.startDate = today(); S.screen = "start";
    },
    go(ds) {
      startFocus(ds.phone);
      const c = taskCtx(S.active.date, S.active.taskId);
      if (c.t && isReviewTask(c.t)) openReview(true);   /* 錯題回顧：計時照樣跑，直接進複習 */
      else if (c.t && isBeikeTask(c.t)) openBeikeFromTask();   /* 背科：一樣直接進背科 */
      else if (c.t && isVocabTask(c.t)) openVocabFromTask();   /* 單字：一樣直接進單字 */
    },
    close() {
      const was = S.screen;
      S.screen = null; S.plan = null; S.draft.ma = null; S.draft.me = null;
      if (was === "madd" || was === "medit") { S.tab = "tools"; S.tool = "mistakes"; } else S.ui = {};
    },
    pause() { const a = S.active; a.pausedAt = Date.now(); setActive(a); },
    resume() { const a = S.active; a.pausedMs += Date.now() - a.pausedAt; a.pausedAt = null; setActive(a); keepAwake(true); },
    finish() {
      const ct = S.active ? taskCtx(S.active.date, S.active.taskId).t : null;
      if (S.vcTask && ct && isVocabTask(ct)) { vcTaskFinish(); return; }   /* 單字任務從計時畫面按完成：一樣帶入這次的題數 */
      const a = S.active; if (!a.pausedAt) { a.pausedAt = Date.now(); a.autoPaused = true; setActive(a); } S.doneMode = "finish"; S.screen = "done"; S.ui = {}; S.focusId = "d-right"; },
    partial() { S.doneMode = "partial"; S.screen = "done"; S.ui = {}; S.focusId = "d-right"; },
    "d-skip"() { S.draft.done.skip = true; S.ui.doneErr = ""; },
    "d-unskip"() { S.draft.done.skip = false; S.focusId = "d-right"; },
    "back-focus"() { const a = S.active; if (a.autoPaused) { a.pausedMs += Date.now() - a.pausedAt; a.pausedAt = null; a.autoPaused = false; setActive(a); } S.screen = "focus"; S.draft.done = null; },
    "d-subj"(ds) { const D = S.draft.done; if (ds.v === "其他") { S.ui.subjOther = true; D.subject = ""; } else { S.ui.subjOther = false; D.subject = ds.v; } S.ui.doneErr = ""; },
    "d-method"(ds) { S.draft.done.method = ds.v; },
    "d-focus"(ds) { S.draft.done.focus = +ds.v; },
    "save-session"(ds) { saveSession(ds.rest === "1"); },
    "next-swap"() {
      const r = S.rest, tasks = (day(r.date).tasks || []).filter((t) => !t.done);
      if (tasks.length < 2) return;
      const i = tasks.findIndex((t) => t.id === r.nextId); r.nextId = tasks[(i + 1) % tasks.length].id; setRest(r);
    },
    breath() { S.ui.breath = !S.ui.breath; },
    nap() { const r = S.rest; r.kind = "nap"; r.start = Date.now(); r.dur = 15 * 60000; r.ended = false; setRest(r); unlockAudio(); },
    "rest-end"() { endRest(true); },
    "c-bed"(ds) { if (ds.v === "其他") { S.ui.bedOther2 = true; S.focusId = "c-bed-time"; return; } S.ui.bedOther2 = false; S.draft.ci.bed = ds.v; },
    "c-mood"(ds) { S.draft.ci.mood = +ds.v; },
    "c-ex"(ds) { if (ds.v === "其他") { S.ui.exOther = true; S.draft.ci.exercise = null; return; } S.ui.exOther = false; S.draft.ci.exercise = +ds.v; },
    "submit-ci"() { submitCheckin(); },
    "ci-more"() { S.ui.ciMore = true; },
    "edit-ci"() { S.ui = { editCi: true }; S.draft.ci = null; },
    "cancel-ci"() { S.ui = {}; S.draft.ci = null; },
    refb() { feedback(today()); },
    plan(ds) { openPlan(ds.date, ds.pick); },
    pick(ds) { S.ui.pick = S.ui.pick === ds.v ? null : ds.v; S.ui.custom = false; S.ui.planMsg = ""; },
    "blk-edit"() { S.draft.blk = blocksFor(S.plan.date).slice(); S.ui.blkEdit = true; S.ui.planMsg = ""; },
    "blk-cancel"() { S.ui.blkEdit = false; S.draft.blk = null; S.ui.planMsg = ""; },
    "blk-up"(ds) { const B = S.draft.blk, i = +ds.i; if (i > 0) B.splice(i - 1, 2, B[i], B[i - 1]); },
    "blk-rm"(ds) { S.draft.blk.splice(+ds.i, 1); },
    "blk-add"() { S.draft.blk.push(""); },
    "blk-save"() {
      const B = S.draft.blk.map((n) => String(n || "").trim()).filter(Boolean), uniq = B.filter((n, i) => B.indexOf(n) === i);
      if (!uniq.length) { S.ui.planMsg = "至少留一格。"; return; }
      const b = clone(prof().settings.blocks || {}); b[dayKind(S.plan.date)] = uniq;
      save("@", { settings: { blocks: b } });
      S.ui.blkEdit = false; S.draft.blk = null; S.ui.planMsg = "";
    },
    extra() { openExtra(); },
    "slot-add"(ds) { const t = templates().find((x) => x.name === ds.name); if (t) addSlot(t); },
    "slot-rm"(ds) { if (ds.id) S.plan.tasks = S.plan.tasks.filter((t) => t.id !== ds.id); else S.plan.tasks.splice(+ds.i, 1); S.ui.planMsg = ""; },
    cue(ds) { if (ds.v === "其他") { S.ui.cueOther = true; S.plan.cue = ""; return; } S.ui.cueOther = false; S.plan.cue = ds.v; },
    "custom-open"() { S.ui.custom = true; },
    "cu-subj"(ds) { S.draft.custom.subject = ds.v === "其他" ? "其他" : ds.v; },
    "cu-method"(ds) { S.draft.custom.method = ds.v; },
    "cu-est"(ds) { S.draft.custom.est = +ds.v; },
    "custom-add"() {
      const F = S.draft.custom, name = (F.name || "").trim();
      if (!name) { S.ui.planMsg = "先寫要做什麼。"; return; }
      addSlot({ name: name, subject: F.subject === "其他" ? "" : F.subject, method: F.method, est: F.est });
      S.ui.custom = false; S.draft.custom = null;
    },
    lowest() {
      const tpl = templates();
      S.plan.tasks = LOWEST.map((n) => { const t = tpl.find((x) => x.name === n) || LOWEST_T; return { id: uid36(), name: t.name, subject: t.subject, method: t.method, est: estOf(t), done: false }; });
      S.ui.planMsg = "換成最低版本：英文一份＋單字 30 分。做完還有力氣再加。"; S.ui.pick = null;
    },
    "plan-save"() {
      const P = S.plan;
      if (!P.tasks.length) { S.ui.planMsg = "至少排一件。"; return; }
      savePlan();
    },
    "s-open"() { S.ui.setOpen = !S.ui.setOpen; },
    "bk-set"() { S.ui.bkSet = !S.ui.bkSet; if (S.bk) S.bk.ui = {}; },
    "s-rest"(ds) { save("@", { settings: { restMin: +ds.v } }); },
    copy() { copyAll(); }
  };
  const CHANGE = {
    "vc-n"(v, el) {
      const k = el.dataset.k; if (String(v).trim() !== "") vcSetN(k, +v);
      const s = vc().s, t = $("#vc-tot"); el.value = vcNs(s)[k]; if (t) t.textContent = vcTarget(s);
    },
    "set-bed-time"(v) { if (v) { save("days/" + today(), { bed: v }); S.ui.bedOther = false; S.ui.bedEdit = false; } },
    "set-wake-time"(v) { if (v) { save("days/" + today(), { wake: v }); S.ui = {}; } },
    "c-bed-time"(v) { S.draft.ci.bed = v; },
    "s-reward"(v) { if (v) save("@", { settings: { rewardUntil: v } }); },
    "s-exam"() { const n = $("#s-exam-name").value.trim(), d = $("#s-exam-date").value; save("@", { settings: { exam: { name: n, date: d } } }); },
    "ma-file"(v, el) {
      const A = S.draft.ma, files = Array.from((el && el.files) || []);
      if (!A || !files.length) return;
      A.status = "照片壓縮中…"; A.err = "";
      Promise.all(files.map((f) => compress(f, 1600, 0.7).catch(() => null))).then((bs) => {
        bs.forEach((b) => { if (b) A.photos.push({ blob: b, url: URL.createObjectURL(b), id: null }); });
        A.status = ""; if (bs.some((b) => !b)) A.err = "有照片讀不出來，換一張試試。";
        requestRender();
      });
      el.value = "";
    }
  };
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || !ACT[el.dataset.act]) return;
    ACT[el.dataset.act](el.dataset, el);
    render();
    /* 在同一次點擊裡把游標放進「對幾題」，iPhone 才會直接跳出數字鍵盤 */
    if (S.focusId) { const f = $("#" + S.focusId); S.focusId = null; if (f && (!f.value || f.id === "vc-inp")) f.focus(); }
    if (S.just) setTimeout(() => { S.just = null; }, 400);
  });
  document.addEventListener("input", (e) => {
    const el = e.target, k = el.dataset && el.dataset.draft;
    if (k) { const p = k.split("."); let o = S.draft; for (let i = 0; i < p.length - 1 && o; i++) o = o[p[i]]; if (o) o[p[p.length - 1]] = el.value; }
    if (el.tagName === "TEXTAREA") grow(el);
    if (k && k.indexOf("tb.") === 0) tbTyped(k);
    if (k && k.indexOf("es.") === 0) { const w = $("#es-wc"); if (w && k === "es.text") w.textContent = esWords(el.value); esKeep(); }
    if (el.id === "bk-inp" && S.bk && !S.bk.firstKey) S.bk.firstKey = Date.now();
    if (el.id === "vc-find" && S.vc && S.vc.s) { S.draft.vcFind = el.value; const r = $("#vc-find-res"); if (r) r.innerHTML = vcFindHTML(el.value); }
    if (el.id === "vc-inp" && S.vc && S.vc.st) {
      const V = S.vc; V.typed = el.value; if (!V.firstKey) V.firstKey = Date.now();
      const b = $("#vc-blank"); if (b) b.innerHTML = vcBlank(V.st.q, V.hints, V.typed);
    }
  });
  /* 單字：有在動才算練習時間（90 秒沒動作不算）；答對後 1.2 秒自動下一題，中間有任何動作就取消（Enter 除外） */
  ["pointerdown", "keydown", "touchstart", "input"].forEach((ev) => document.addEventListener(ev, (e) => {
    const V = S.vc; if (!V) return;
    V.lastAct = Date.now();
    if (V.auto && !(e.type === "keydown" && e.key === "Enter")) { clearTimeout(V.auto); V.auto = null; }
  }, true));
  document.addEventListener("keydown", (e) => {
    if (S.screen !== "vcq" || !S.vc || !S.vc.st || e.isComposing) return;
    const V = S.vc, st = V.st;
    if (e.target && e.target.id === "vc-inp") {
      if (e.key === "Enter") { e.preventDefault(); ACT["vc-send"](); render(); if (S.focusId) { const f = $("#" + S.focusId); S.focusId = null; if (f) f.focus(); } }
      return;
    }
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === "Enter") { e.preventDefault(); vcGoNext(); render(); if (S.focusId) { const f = $("#" + S.focusId); S.focusId = null; if (f) f.focus(); } return; }
    if (st.q && st.q.fmt !== "S" && !st.done) {
      if (e.key === " " && V.thinkMs == null && window.V2.canThink(st)) { e.preventDefault(); vcThink(); render(); return; }   /* 空白鍵＝想到了 */
      if (e.key >= "1" && e.key <= "4") { vcPick(+e.key - 1); render(); }
      else if (e.key === "0" || e.key === "?") { vcPick(-1); render(); }
    }
  });
  /* 一字多義、相似字：1～4 選、0 不知道、Enter 下一題（跟單字一樣） */
  document.addEventListener("keydown", (e) => {
    const W = S.vx;
    if (S.screen !== "vxq" || !W || !W.q || e.isComposing) return;
    if (e.key === "Enter" && W.m && W.m.study) { e.preventDefault(); ACT["vx-mstart"](); render(); }
    else if (e.key === "Enter" && W.res) { e.preventDefault(); ACT["vx-next"](); render(); }
    else if (!W.res && e.key >= "1" && e.key <= "4") { vxPick(+e.key - 1); render(); }
    else if (!W.res && (e.key === "0" || e.key === "?")) { vxPick(-1); render(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.target && e.target.id === "bk-inp" && e.key === "Enter" && !e.isComposing) {
      e.preventDefault(); ACT["bk-send"](); render();
      if (S.focusId) { const f = $("#" + S.focusId); S.focusId = null; if (f) f.focus(); }
    }
  });
  document.addEventListener("change", (e) => {
    const el = e.target, k = el.dataset && el.dataset.change;
    if (!k || !CHANGE[k]) return;
    /* 時間、日期：iPhone 的滾輪每停一下就發一次 change，這時候關掉或重畫，選擇器就會跳掉。
       先記下來，等選完（離開欄位）再重畫 */
    if (k === "vc-n") { CHANGE[k](el.value, el); return; }   /* 題數：馬上重畫的話，打完直接按「開始」會點不到 */
    if (el.type === "time" || el.type === "date") { CHANGE[k](el.value, el); S.dirty = true; return; }
    CHANGE[k](el.value, el); el.blur(); render();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") { if (S.vc && (S.vc.sess || S.screen === "vxq")) { vcCdClear(); vcPersist([]); } return; }
    if (S.vc && S.vc.st && S.screen === "vcq" && !S.vc.st.done && !S.vc.cdT) vcCdStart();
    retry();
    if (S.screen === "focus" || S.screen === "rest") keepAwake(true);
    requestRender();
  });

  /* ---------- 啟動 ---------- */
  window.__margin = { app: () => S, bkState: () => (S.bk ? S.bk.s : null), bkCur: () => (S.bk ? S.bk.cur : null), vcState: () => (S.vc ? S.vc.s : null), vcCur: () => (S.vc ? S.vc.st : null), vc: () => S.vc || null };   /* 測試用：讀背科、單字的記憶體狀態 */
  window.__vxTest = () => S.vx;   /* 測試用：一字多義、相似字 */
  render();
  const claude = window.claude;
  if (!claude || !claude.use) { S.conn = "none"; render(); return; }
  Promise.all(["db", "user", "sample", "assets"].map((n) => claude.use(n).catch(() => null))).then(async (r) => {
    S.db = r[0]; S.sample = r[2]; S.assets = r[3];
    if (S.sample) { const lim = await S.sample.limits().catch(() => null); S.imgMax = lim && lim.images ? lim.images.maxCount : 0; }
    const uid = r[1] ? await r[1].id().catch(() => null) : null;
    if (!S.db || !uid) { S.conn = "none"; render(); return; }
    if (S.uid && S.uid !== uid) { S.server = {}; S.outbox = []; LS.set("margin_outbox", []); }
    S.uid = uid; LS.set("margin_uid", uid); S.conn = "ok";
    const ref = S.db.doc(base());
    ref.onSnapshot((snap) => { S.server["@"] = snap.exists ? clone(snap.data()) : {}; saveCache(); requestRender(); }, () => { });
    /* 每天、錯題、卷子各一個集合，都在私人區 */
    ["days", "mistakes", "papers", "bk", "bkitems", "vc", "vcitems", "vx", "essay", "books"].forEach((col) => {
      ref.collection(col).onSnapshot((qs) => {
        Object.keys(S.server).forEach((k) => { if (k.indexOf(col + "/") === 0) delete S.server[k]; });
        qs.docs.forEach((doc) => { S.server[col + "/" + doc.id] = clone(doc.data()); });
        if ((col === "bk" || col === "bkitems") && S.bk) S.bk.dirty = true;
        if ((col === "vc" || col === "vcitems") && S.vc) S.vc.dirty = true;
        if (col === "vx" && S.vx) S.vx.dirty = true;
        saveCache(); requestRender();
      }, () => { });
    });
    flush(); render();
  });
})();
