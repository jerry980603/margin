/* Margin 獨立版的資料層（2026-12-25）
   讓 Margin 在 claude.ai 以外也能跑：提供 window.claude.use("db" / "user")，介面跟 claude.ai 的資料庫一樣
   （doc(path).get / set / onSnapshot、doc(path).collection(col).onSnapshot），Margin 本身的程式不用改。
   - 資料存在這台裝置的 IndexedDB：沒有網路也能打開、作答、存檔
   - 有設定同步時，跟自己的「私人」GitHub repo 同步（Git Data API：一次同步只做一個 commit，不管改了幾個檔）
     同一份文件兩邊都改過，留時間比較新的那份
   - 不提供 sample（請 Claude）和 assets（上傳照片）：Margin 會自動改用手打、範本回饋
   設定頁是 setup.html；token 只存在這台裝置（localStorage），不會寫進程式或 repo */
(function () {
  "use strict";
  var Q = new URLSearchParams(location.search), DEV = (Q.get("dev") || "").replace(/[^a-z0-9]/gi, "");
  var DBNAME = "margin-standalone" + (DEV ? "-" + DEV : ""), CFG_KEY = "ms_sync" + (DEV ? "-" + DEV : "");
  var UID = "me", BASE = "data/users/" + UID + "/margin", DIR = "m/";
  var docs = {}, meta = { head: null, tree: null, fileSha: {}, last: 0 };
  var docL = {}, colL = {}, idb = null;
  var status = { state: "off", err: "", last: 0 };

  /* ---------- IndexedDB ---------- */
  function openDb() {
    return new Promise(function (ok, bad) {
      if (!window.indexedDB) { bad(new Error("這個瀏覽器不能存資料（沒有 IndexedDB）")); return; }
      var r = indexedDB.open(DBNAME, 1);
      r.onupgradeneeded = function () { var d = r.result; d.createObjectStore("docs"); d.createObjectStore("meta"); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { bad(r.error); };
    });
  }
  function tx(store, mode, fn) {
    return new Promise(function (ok, bad) {
      var t = idb.transaction(store, mode), s = t.objectStore(store), out = fn(s);
      t.oncomplete = function () { ok(out && out.result !== undefined ? out.result : undefined); };
      t.onerror = t.onabort = function () { bad(t.error); };
    });
  }
  function loadAll() {
    return new Promise(function (ok, bad) {
      var t = idb.transaction(["docs", "meta"], "readonly"), c = t.objectStore("docs").openCursor();
      c.onsuccess = function () { var cur = c.result; if (cur) { docs[cur.key] = cur.value; cur.continue(); } };
      var m = t.objectStore("meta").get("m");
      m.onsuccess = function () { if (m.result) meta = m.result; meta.fileSha = meta.fileSha || {}; };
      t.oncomplete = function () { ok(); };
      t.onerror = function () { bad(t.error); };
    });
  }
  function saveDoc(rel) { var v = docs[rel]; return tx("docs", "readwrite", function (s) { return v ? s.put(v, rel) : s.delete(rel); }).catch(fail); }
  function saveMeta() { return tx("meta", "readwrite", function (s) { return s.put(meta, "m"); }).catch(fail); }
  function fail(e) { status.state = "error"; status.err = "這台裝置存檔失敗：" + (e && e.message || e); console.error(e); }

  var ready = openDb().then(function (d) { idb = d; return loadAll(); }).then(function () {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { });
    if (cfg().token) status.state = "idle";
  });

  /* ---------- 給 Margin 的資料庫介面 ---------- */
  function relOf(path) {
    if (path === BASE) return "@";
    if (path.indexOf(BASE + "/") === 0) return path.slice(BASE.length + 1);
    throw new Error("獨立版只存 " + BASE + " 底下的資料：" + path);
  }
  function snap(rel) {
    var v = docs[rel];
    return { exists: !!v, id: rel.split("/").pop(), data: function () { return v ? v.d : undefined; } };
  }
  function qsnap(col) {
    var pre = col + "/", out = [];
    Object.keys(docs).forEach(function (k) { if (k.indexOf(pre) === 0 && k.indexOf("/", pre.length) < 0) out.push(snap(k)); });
    return { docs: out, size: out.length, empty: !out.length };
  }
  var pend = {}, pendT = null;
  function notify(rel) {
    pend[rel === "@" ? "@" : "c:" + rel.split("/")[0]] = 1;
    if (!pendT) pendT = setTimeout(function () {
      var p = pend; pend = {}; pendT = null;
      Object.keys(p).forEach(function (k) {
        if (k === "@") (docL["@"] || []).forEach(function (cb) { cb(snap("@")); });
        else (colL[k.slice(2)] || []).forEach(function (cb) { cb(qsnap(k.slice(2))); });
      });
    }, 0);
  }
  function put(rel, d, t, dirty) {
    docs[rel] = { d: d, t: t, dirty: !!dirty };
    notify(rel);
    return saveDoc(rel);
  }
  function docRef(path) {
    var rel = relOf(path);
    return {
      get: function () { return ready.then(function () { return snap(rel); }); },
      set: function (v) {
        return ready.then(function () {
          var t = Math.max(Date.now(), docs[rel] ? docs[rel].t + 1 : 0);
          return put(rel, JSON.parse(JSON.stringify(v)), t, true);
        }).then(function () { later(); });
      },
      onSnapshot: function (cb) {
        ready.then(function () { (docL[rel] = docL[rel] || []).push(cb); cb(snap(rel)); });
        return function () { docL[rel] = (docL[rel] || []).filter(function (f) { return f !== cb; }); };
      },
      collection: function (col) {
        if (rel !== "@") throw new Error("獨立版只支援第一層集合");
        return {
          onSnapshot: function (cb) {
            ready.then(function () { (colL[col] = colL[col] || []).push(cb); cb(qsnap(col)); });
            return function () { colL[col] = (colL[col] || []).filter(function (f) { return f !== cb; }); };
          }
        };
      }
    };
  }
  var dbApi = { doc: docRef };
  var userApi = { id: function () { return Promise.resolve(UID); } };
  if (!window.claude || !window.claude.use) {
    window.claude = { use: function (name) { return Promise.resolve(name === "db" ? dbApi : name === "user" ? userApi : null); } };
  }

  /* ---------- 同步：自己的私人 GitHub repo ---------- */
  function cfg() { try { return JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch (e) { return {}; } }
  function setCfg(c) { localStorage.setItem(CFG_KEY, JSON.stringify(c)); }
  /* 一份文件放在哪個檔：大的集合拆開，免得每答一題就上傳整包 */
  function fileOf(rel) {
    if (rel === "@") return "root.json";
    var i = rel.indexOf("/"), col = rel.slice(0, i), id = rel.slice(i + 1);
    if (col === "vcitems" || col === "bkitems") return col + "/" + id + ".json";
    if (col === "vcev" || col === "bkev") return col + "/" + id.slice(0, 10) + ".json";
    if (col === "days") return "days/" + id.slice(0, 7) + ".json";
    return col + ".json";
  }
  function groupOf(file) {
    var o = {};
    Object.keys(docs).forEach(function (r) { if (fileOf(r) === file) o[r] = { d: docs[r].d, t: docs[r].t }; });
    return o;
  }
  function gh(method, path, body) {
    var c = cfg(), api = c.api || "https://api.github.com";
    return fetch(api + "/repos/" + c.owner + "/" + c.repo + path, {
      method: method, cache: "no-store",
      headers: { "Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (r.ok) return r.json();
      var e = new Error(r.status === 401 ? "token 無效或過期" : r.status === 403 ? "token 沒有這個 repo 的寫入權限" : r.status === 404 ? "找不到 repo（帳號、名稱或 token 權限不對）" : "GitHub 回 " + r.status);
      e.status = r.status; throw e;
    });
  }
  function b64utf8(s) {
    var bin = atob(String(s).replace(/\s/g, "")), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(u);
  }
  /* git 的 blob sha：sha1("blob " + 位元組數 + "\0" + 內容)；推上去之後自己算，下次拉的時候就知道哪些檔沒變 */
  function blobSha(text) {
    var body = new TextEncoder().encode(text), head = new TextEncoder().encode("blob " + body.length + "\0");
    var all = new Uint8Array(head.length + body.length); all.set(head); all.set(body, head.length);
    return crypto.subtle.digest("SHA-1", all).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }
  function pool(list, n, fn) {
    var i = 0, out = [];
    function next() { if (i >= list.length) return Promise.resolve(); var k = i++; return fn(list[k]).then(function (r) { out[k] = r; return next(); }); }
    var ws = []; for (var j = 0; j < Math.min(n, list.length); j++) ws.push(next());
    return Promise.all(ws).then(function () { return out; });
  }
  function mergeFile(obj) {
    var n = 0;
    Object.keys(obj || {}).forEach(function (rel) {
      var r = obj[rel], l = docs[rel];
      if (!r || typeof r.t !== "number") return;
      if (!l || r.t > l.t) { docs[rel] = { d: r.d, t: r.t, dirty: false }; notify(rel); saveDoc(rel); n++; }
    });
    return n;
  }
  function pull() {
    var br = cfg().branch || "main";
    return gh("GET", "/git/ref/heads/" + br).then(function (ref) {
      var head = ref.object.sha;
      if (head === meta.head && meta.tree) return 0;
      return gh("GET", "/git/commits/" + head).then(function (c) {
        return gh("GET", "/git/trees/" + c.tree.sha + "?recursive=1").then(function (tr) {
          var files = tr.tree.filter(function (e) { return e.type === "blob" && e.path.indexOf(DIR) === 0 && /\.json$/.test(e.path); });
          var changed = files.filter(function (e) { return meta.fileSha[e.path] !== e.sha; }), got = 0;
          return pool(changed, 6, function (e) {
            return gh("GET", "/git/blobs/" + e.sha).then(function (b) { got += mergeFile(JSON.parse(b64utf8(b.content))); meta.fileSha[e.path] = e.sha; });
          }).then(function () { meta.head = head; meta.tree = c.tree.sha; return saveMeta().then(function () { return got; }); });
        });
      });
    });
  }
  function push(tries) {
    var dirty = Object.keys(docs).filter(function (r) { return docs[r].dirty; });
    if (!dirty.length) return Promise.resolve(0);
    if (!meta.tree || !meta.head) return Promise.reject(new Error("還沒跟 repo 對過（先拉一次再推）"));   // 沒有 base_tree 的話新 commit 會把別的檔都刪掉
    var stamp = {}; dirty.forEach(function (r) { stamp[r] = docs[r].t; });
    var files = Array.from(new Set(dirty.map(fileOf))), texts = files.map(function (f) { return JSON.stringify(groupOf(f)); });
    var br = cfg().branch || "main", newTree;
    return gh("POST", "/git/trees", { base_tree: meta.tree, tree: files.map(function (f, i) { return { path: DIR + f, mode: "100644", type: "blob", content: texts[i] }; }) })
      .then(function (t) { newTree = t.sha; return gh("POST", "/git/commits", { message: "同步 " + (cfg().name || "裝置") + " " + new Date().toISOString(), tree: t.sha, parents: [meta.head] }); })
      .then(function (c) {
        return gh("PATCH", "/git/refs/heads/" + br, { sha: c.sha }).then(function () {
          return Promise.all(texts.map(blobSha)).then(function (shas) {
            files.forEach(function (f, i) { meta.fileSha[DIR + f] = shas[i]; });
            meta.head = c.sha; meta.tree = newTree;
            dirty.forEach(function (r) { if (docs[r] && docs[r].t === stamp[r]) { docs[r].dirty = false; saveDoc(r); } });
            return saveMeta().then(function () { return dirty.length; });
          });
        }, function (e) {
          /* 別台先同步了（不是快轉）：先拉下來合併，再推一次 */
          if ((e.status === 422 || e.status === 409) && (tries || 0) < 3) return pull().then(function () { return push((tries || 0) + 1); });
          throw e;
        });
      });
  }
  var running = null, again = false, laterT = null;
  function sync() {
    if (!cfg().token) { status.state = "off"; return Promise.resolve(); }
    if (running) { again = true; return running; }
    if (!navigator.onLine) { status.state = "offline"; return Promise.resolve(); }
    status.state = "syncing"; tick();
    running = ready.then(pull).then(function () { return push(0); }).then(function () {
      status.state = "idle"; status.err = ""; status.last = meta.last = Date.now(); saveMeta();
    }, function (e) {
      status.state = navigator.onLine ? "error" : "offline"; status.err = e && e.message || String(e); console.error(e);
    }).then(function () {
      running = null; tick();
      if (again) { again = false; return sync(); }
    });
    return running;
  }
  function later() { clearTimeout(laterT); if (cfg().token) laterT = setTimeout(sync, 8000); }
  window.addEventListener("online", function () { sync(); });
  window.addEventListener("offline", function () { if (cfg().token) status.state = "offline"; tick(); });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") sync();
    else if (Object.keys(docs).some(function (r) { return docs[r].dirty; })) sync();   // 切走前先推
  });
  setInterval(function () { if (document.visibilityState === "visible") sync(); }, 120000);
  ready.then(function () { if (cfg().token) sync(); });
  var subs = [];
  function tick() { subs.forEach(function (f) { try { f(); } catch (e) { } }); }

  /* ---------- 狀態文字（Margin 的「我的」和設定頁用） ---------- */
  function dirtyN() { return Object.keys(docs).filter(function (r) { return docs[r].dirty; }).length; }
  function ago(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? "剛剛" : m < 60 ? m + " 分鐘前" : m < 1440 ? Math.round(m / 60) + " 小時前" : Math.round(m / 1440) + " 天前"; }
  function label() {
    var n = dirtyN();
    if (status.state === "off") return "沒有設定同步：資料只在這台裝置";
    if (status.state === "syncing") return "同步中…";
    if (status.state === "offline") return "沒有網路" + (n ? "：" + n + " 份先存在這台，有網路會自動同步" : "");
    if (status.state === "error") return "同步失敗：" + status.err;
    return (meta.last ? "已同步（" + ago(meta.last) + "）" : "已設定同步") + (n ? "・" + n + " 份等著上傳" : "");
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /* 今日、我的頁上面的提醒：第一次打開（這台還沒有資料、也沒設定同步）時帶去設定；同步失敗時說原因 */
  function note() {
    if (status.state === "off" && !Object.keys(docs).length) {
      return '<section class="page"><h3>第一次用這台裝置</h3><p class="meta">把你的進度從雲端拿過來：按兩下、貼一次，大約 1 分鐘。</p>' +
        '<a class="btn p" href="setup.html" style="text-decoration:none">開始設定</a></section>';
    }
    if (status.state !== "error") return "";
    return '<section class="page"><p class="err">' + esc(label()) + '</p><a class="btn s sm" href="setup.html" style="text-decoration:none;align-self:flex-start">打開同步設定</a></section>';
  }
  function meLink() {
    return '<p class="meta">' + esc(label()) + '</p><a class="btn s" href="setup.html" style="text-decoration:none">同步、匯入、匯出</a>';
  }

  /* ---------- 匯入、匯出 ---------- */
  /* 匯入 Margin 的備份（data/Margin/備份/完整.json，或這裡匯出的檔）：每份文件比時間，新的留下 */
  function importBackup(obj) {
    var data = obj && (obj["資料"] || obj.data);
    if (!data) return Promise.reject(new Error("看不懂這個檔：要 Margin 的完整備份（完整.json）"));
    return ready.then(function () {
      var n = 0, ps = [];
      Object.keys(data).forEach(function (col) {
        var group = data[col];
        Object.keys(group || {}).forEach(function (id) {
          var x = group[id], rel = col === "@" ? "@" : col + "/" + id;
          if (!x || typeof x !== "object") return;
          var d = x.data !== undefined && (x.updatedAt !== undefined || Object.keys(x).length <= 2) ? x.data : x;
          var t = typeof x.updatedAt === "number" ? x.updatedAt : Date.parse(x.updatedAt) || 1;
          if (!docs[rel] || t > docs[rel].t) { ps.push(put(rel, d, t, true)); n++; }
        });
      });
      return Promise.all(ps).then(function () { later(); return n; });
    });
  }
  function exportAll() {
    var out = {};
    Object.keys(docs).forEach(function (rel) {
      var col = rel === "@" ? "@" : rel.slice(0, rel.indexOf("/")), id = rel === "@" ? "margin" : rel.slice(rel.indexOf("/") + 1);
      (out[col] = out[col] || {})[id] = { data: docs[rel].d, updatedAt: new Date(docs[rel].t).toISOString() };
    });
    return { "說明": "Margin 獨立版匯出（集合 → 文件 → 內容），可以在設定頁匯入", "日期": new Date().toISOString().slice(0, 10), "文件數": Object.keys(docs).length, "資料": out };
  }
  function clearLocal() {
    return ready.then(function () {
      docs = {}; meta = { head: null, tree: null, fileSha: {}, last: 0 };
      return Promise.all([tx("docs", "readwrite", function (s) { return s.clear(); }), tx("meta", "readwrite", function (s) { return s.clear(); })]);
    });
  }

  /* ---------- 字型：畫面畫好之後才換上（build.js 把 Google Fonts 設成 media="print"，不擋程式執行） ---------- */
  function fontsOn() { document.querySelectorAll('link[data-font]').forEach(function (l) { l.media = "all"; }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { requestAnimationFrame(fontsOn); });
  else requestAnimationFrame(fontsOn);

  /* ---------- 離線開啟、新版本提示 ---------- */
  function banner(text, btn, fn) {
    var b = document.getElementById("ms-banner");
    if (!b) {
      b = document.createElement("div"); b.id = "ms-banner";
      b.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(72px + env(safe-area-inset-bottom,0px));z-index:9;max-width:536px;margin:0 auto;display:flex;align-items:center;gap:12px;padding:10px 12px 10px 16px;border-radius:14px;background:var(--sheet,#fff);color:var(--ink,#2A2547);box-shadow:0 8px 24px rgba(0,0,0,.18);font:14px/1.5 var(--sans,sans-serif)";
      document.body.appendChild(b);
    }
    b.innerHTML = '<span style="flex:1"></span><button type="button" style="min-height:44px;padding:0 16px;border:0;border-radius:12px;background:var(--pen,#4467C4);color:var(--on-pen,#fff);font:inherit;font-weight:500"></button>';
    b.firstChild.textContent = text; b.lastChild.textContent = btn; b.lastChild.onclick = fn;
  }
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").then(function (reg) {
        function offer(w) { banner("有新版本", "更新", function () { w.postMessage("skip"); }); }
        if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
        reg.addEventListener("updatefound", function () {
          var w = reg.installing;
          w && w.addEventListener("statechange", function () { if (w.state === "installed" && navigator.serviceWorker.controller) offer(w); });
        });
        setInterval(function () { reg.update().catch(function () { }); }, 3600000);
      }).catch(function () { });
      /* 只有「按了更新」才重新整理；第一次裝好時 service worker 接手不用重整（不然第一次打開會莫名跳一下） */
      var reloading = false, hadCtrl = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", function () { if (hadCtrl && !reloading) { reloading = true; location.reload(); } hadCtrl = true; });
    });
  }

  window.__MS = {
    ready: ready, sync: sync, label: label, note: note, meLink: meLink, status: function () { return { state: status.state, err: status.err, last: meta.last, dirty: dirtyN(), docs: Object.keys(docs).length }; },
    cfg: cfg, setCfg: function (c) { setCfg(c); status.state = c.token ? "idle" : "off"; meta.head = null; meta.tree = null; meta.fileSha = {}; return saveMeta(); },
    importBackup: importBackup, exportAll: exportAll, clearLocal: clearLocal, onChange: function (f) { subs.push(f); },
    _fileOf: fileOf, _blobSha: blobSha
  };
})();
