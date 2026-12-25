/* 單字（v2 引擎）的存檔在 Margin 資料庫裡怎麼拆：
   vc/state           設定、每天紀錄（log）、答題速度（rt）、不出現的字義（excl）、回報、各種「只做一次」的日期
   vc/pool            新字池（pool）與第 1、2 級快篩清單（scr）：照順序的字義 id
   vcitems/<分片>      每個字義的進度，依單字分成 64 片（一片一份文件，答一題只寫那一片）
   vcev/<日期-編號>     一次練習的答題事件（只寫不讀）
   v2 的存檔（localStorage vocab2_state）＝ state ＋ pool ＋ 所有分片的 items 合起來。
   瀏覽器：window.MarginVocab；Node：require("./vocab-store.js")（每週備份、Claude 搬進度用） */
(function (root) {
  "use strict";
  var SHARDS = 64;
  /* state 文件裡的欄位（items、pool、scr 以外的全部） */
  var STATE_KEYS = ["v", "set", "log", "rt", "gone", "excl", "bad", "mtime", "born", "poolV", "finalAt", "oldAt", "oldDaily", "oldExp", "scrAt", "setV"];

  /* 依單字（不分大小寫）分片：同一個字的字義在同一片 */
  function shardOf(id) {
    var s = String(id), i = s.lastIndexOf("::"), w = (i < 0 ? s : s.slice(0, i)).toLowerCase(), h = 2166136261;
    for (var k = 0; k < w.length; k++) { h ^= w.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; }
    var n = h % SHARDS;
    return "s" + (n < 16 ? "0" : "") + n.toString(16);
  }
  /* 拿掉值是 null 的鍵：刪掉的欄位在資料庫裡是存成 null（合併式寫入刪不掉鍵） */
  function strip(o) {
    if (!o || typeof o !== "object" || Array.isArray(o)) return o;
    var out = {};
    Object.keys(o).forEach(function (k) { if (o[k] !== null) out[k] = o[k]; });
    return out;
  }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  /* v2 存檔 → 文件 */
  function toDocs(S) {
    var state = {}, shards = {};
    STATE_KEYS.forEach(function (k) { state[k] = S[k] === undefined ? null : clone(S[k]); });
    Object.keys(S.items || {}).forEach(function (id) {
      var sh = shardOf(id);
      (shards[sh] = shards[sh] || { items: {} }).items[id] = clone(S.items[id]);
    });
    return { state: state, pool: { pool: (S.pool || []).slice(), scr: (S.scr || []).slice() }, shards: shards };
  }
  /* 文件 → v2 存檔（還沒 normalize；沒有任何單字文件就回傳 null） */
  function fromDocs(state, pool, shards) {
    state = state || {}; pool = pool || {}; shards = shards || {};
    var hasState = Object.keys(state).some(function (k) { return state[k] != null; });
    var keys = Object.keys(shards);
    if (!hasState && !keys.length && !(pool.pool || []).length) return null;
    var S = {};
    STATE_KEYS.forEach(function (k) { if (state[k] != null) S[k] = clone(state[k]); });
    ["excl", "gone", "rt", "set"].forEach(function (k) { if (S[k]) S[k] = strip(S[k]); });
    if (S.log) {
      var log = {};
      Object.keys(S.log).forEach(function (d) { if (S.log[d]) log[d] = strip(S.log[d]); });
      S.log = log;
    }
    S.items = {};
    keys.sort().forEach(function (sh) {
      var it = (shards[sh] && shards[sh].items) || {};
      Object.keys(it).forEach(function (id) { if (it[id]) S.items[id] = clone(it[id]); });
    });
    /* 新字池、快篩清單只在「順序變了」才重寫（學了、快篩完的只是從中間拿掉，不重寫）：組回來時把已經拿掉的濾掉 */
    var gone = S.gone || {}, excl = S.excl || {}, inScr = {};
    S.scr = (pool.scr || []).filter(function (id) { return !S.items[id] && !gone[id]; });
    S.scr.forEach(function (id) { inScr[id] = 1; });
    S.pool = (pool.pool || []).filter(function (id) { return !S.items[id] && !excl[id] && !gone[id] && !inScr[id]; });
    return S;
  }
  /* 兩個物件的差異（只看第一層鍵）：變了的放新值、不見的放 null */
  function objPatch(prev, cur) {
    prev = prev || {}; cur = cur || {};
    var p = {}, n = 0;
    Object.keys(cur).forEach(function (k) { if (JSON.stringify(cur[k]) !== JSON.stringify(prev[k])) { p[k] = clone(cur[k]); n++; } });
    Object.keys(prev).forEach(function (k) { if (!(k in cur) && prev[k] !== null) { p[k] = null; n++; } });
    return n ? p : null;
  }

  var MV = { SHARDS: SHARDS, STATE_KEYS: STATE_KEYS, shardOf: shardOf, strip: strip, toDocs: toDocs, fromDocs: fromDocs, objPatch: objPatch };
  if (typeof module !== "undefined" && module.exports) module.exports = MV;
  else root.MarginVocab = MV;
})(this);
