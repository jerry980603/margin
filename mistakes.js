/* Margin 錯題核心：照搬 .claude/skills/mistakes/mistakes.py 的登記、排程、複習、修改、統計，輸出要一字不差。
   資料是「CSV 形狀」的列（欄位名稱同 錯題.csv／練習.csv，值都是字串）；App 把它們原樣存進資料庫。
   每個函式都不改傳入的陣列，回傳新的 rows／papers 和要印的 lines；驗證不過就丟出 Error（訊息同 Python）。 */
(function (root) {
  "use strict";
  var St = root.MarginStats || (typeof require !== "undefined" ? require("./stats.js") : null);

  var DAILY_LIMIT = 5, ACTIVE_LIMIT = 30, FIRST_GAP = 3, GAPS = { 1: 7, 2: 14 }, GRADUATE = 3;
  var COLS = ["編號", "登記日", "科目", "單元", "出處", "錯因", "把握", "照片", "狀態", "輪數", "下次", "上次複習", "複習紀錄"];
  var PAPER_COLS = ["日期", "科目", "出處", "得分", "滿分", "計時分鐘"];
  var SUBJECTS = {
    "英": "英文", "英文": "英文", "數": "數A", "數學": "數A", "數A": "數A", "數a": "數A",
    "物": "物理", "物理": "物理", "化": "化學", "化學": "化學", "生": "生物", "生物": "生物",
    "地": "地科", "地科": "地科", "地球科學": "地科", "國": "國文", "國文": "國文"
  };
  var ORDER = ["英文", "數A", "物理", "化學", "生物", "地科", "國文"];
  var CAUSES = {
    "觀": "觀", "觀念": "觀", "法": "法", "方法": "法", "下手": "法", "忘": "忘", "記憶": "忘", "忘記": "忘",
    "讀": "讀", "看錯": "讀", "審題": "讀", "算": "算", "計算": "算", "時": "時", "時間": "時"
  };
  var REVIEW_CAUSES = ["觀", "法", "忘"], COUNT_ONLY = ["讀", "算", "時"], CAUSE_ORDER = REVIEW_CAUSES.concat(COUNT_ONLY);
  var CAUSE_NAMES = { "觀": "觀念不會", "法": "不知道怎麼下手", "忘": "忘了", "讀": "看錯題目", "算": "算錯、抄錯", "時": "時間不夠" };
  var FIX = { "讀": "練圈關鍵字、條件", "算": "寫完加一步驗算", "時": "多做計時練習" };

  function fail(msg) { throw new Error(msg); }
  function clone(a) { return JSON.parse(JSON.stringify(a)); }
  function isDigits(s) { return /^\d+$/.test(s); }
  function cmpStr(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function keysInOrder(obj) {
    return ORDER.filter(function (k) { return k in obj; }).concat(Object.keys(obj).filter(function (k) { return ORDER.indexOf(k) < 0; }).sort(cmpStr));
  }
  /* Python 的 sorted(..., key=lambda x: -x[1])：數量多的在前，一樣多的照出現順序（穩定排序） */
  function byCountDesc(entries) { return entries.map(function (e, i) { return [e, i]; }).sort(function (a, b) { return b[0][1] - a[0][1] || a[1] - b[1]; }).map(function (x) { return x[0]; }); }

  function subject(s) { s = (s || "").trim(); if (!s) fail("科目不能空白"); return SUBJECTS[s] || s; }
  function cause(s) { var c = CAUSES[(s || "").trim()]; if (!c) fail("錯因只能是 " + CAUSE_ORDER.join("／") + "：" + s); return c; }
  function confidence(s) { s = String(s == null ? "" : s).trim(); if (["1", "2", "3"].indexOf(s) < 0) fail("把握要是 1–3：" + s); return s; }

  /* 越前面越先複習：把握高 → 錯因（觀 > 法 > 忘）→ 越早到期 → 越早登記 */
  function cmpPriority(a, b) {
    return (-+a["把握"]) - (-+b["把握"]) || REVIEW_CAUSES.indexOf(a["錯因"]) - REVIEW_CAUSES.indexOf(b["錯因"]) ||
      cmpStr(a["下次"], b["下次"]) || +a["編號"] - +b["編號"];
  }
  function initialState(r, d) {
    if (REVIEW_CAUSES.indexOf(r["錯因"]) >= 0) { r["狀態"] = "複習中"; r["輪數"] = "0"; r["下次"] = St.addDays(d, FIRST_GAP); }
    else { r["狀態"] = "只統計"; r["輪數"] = ""; r["下次"] = ""; }
  }
  function enforceCap(rows) {
    var active = rows.filter(function (r) { return r["狀態"] === "複習中"; }).sort(cmpPriority);
    var moved = active.slice(ACTIVE_LIMIT);
    moved.forEach(function (r) { r["狀態"] = "考前"; r["下次"] = ""; });
    return moved;
  }
  function sortRows(rows) { return rows.slice().sort(function (a, b) { return +a["編號"] - +b["編號"]; }); }
  function sortPapers(ps) { return ps.map(function (p, i) { return [p, i]; }).sort(function (a, b) { return cmpStr(a[0]["日期"], b[0]["日期"]) || a[1] - b[1]; }).map(function (x) { return x[0]; }); }
  function fmtPaper(p) { return p["出處"] + " " + p["得分"] + "/" + p["滿分"] + "（" + (p["計時分鐘"] ? "計時 " + p["計時分鐘"] + " 分" : "沒計時") + "）"; }

  function parsePaper(spec, d, papers) {
    var usage = "卷子要寫成「科目|出處|得分/滿分|計時分鐘」（沒計時就留空）：" + spec.raw;
    var subj = spec.subject, src = (spec.source || "").trim(), mins = String(spec.minutes || "").trim();
    var sc = String(spec.score || "").split("／").join("/"), i = sc.indexOf("/");
    var a = (i >= 0 ? sc.slice(0, i) : sc).trim(), b = (i >= 0 ? sc.slice(i + 1) : "").trim();
    var got = Number(a), full = Number(b);
    if (a === "" || b === "" || isNaN(got) || isNaN(full)) fail(usage);
    if (!src || full <= 0 || !(got >= 0 && got <= full)) fail(usage);
    if (mins && (!isDigits(mins) || +mins <= 0)) fail("計時分鐘要是正整數，沒計時就留空：" + spec.raw);
    var s = subject(subj);
    if (papers.some(function (p) { return p["出處"] === src && p["科目"] === s; })) fail("「" + src + "」已經記過了");
    return { "日期": d, "科目": s, "出處": src, "得分": a, "滿分": b, "計時分鐘": mins };
  }

  /* add：items 每題 {科目, 單元, 出處, 錯因, 把握, 照片}（照片是 App 存好的檔名或編號，可空） */
  function add(rows0, papers0, d, paperSpec, items) {
    if (!items.length && !paperSpec) fail("至少要給 --paper 或 --item");
    var rows = clone(rows0), papers = clone(papers0);
    var paper = paperSpec ? parsePaper(paperSpec, d, papers) : null;
    var nextId = rows.reduce(function (m, r) { return Math.max(m, +r["編號"]); }, 0) + 1;
    var news = items.map(function (it) {
      var src = (it["出處"] || "").trim(), photo = it["照片"] || "";
      if (!src && !photo) fail("出處和照片至少要有一個：" + (it.raw || ""));
      return { "科目": subject(it["科目"]), "單元": (it["單元"] || "").trim(), "出處": src, "錯因": cause(it["錯因"]), "把握": confidence(it["把握"]), "_photo": photo };
    });
    news.forEach(function (r) {
      r["編號"] = String(nextId++); r["登記日"] = d; r["照片"] = r["_photo"]; delete r["_photo"];
      r["上次複習"] = ""; r["複習紀錄"] = "";
      initialState(r, d);
      rows.push(r);
    });
    var moved = enforceCap(rows);
    var lines = [];
    if (paper) {
      var same = papers.filter(function (p) { return p["科目"] === paper["科目"]; }).slice(-3);
      var prev = same.length ? "｜前幾次：" + same.map(function (p) { return p["得分"] + "/" + p["滿分"]; }).join("、") : "";
      lines.push("卷子：" + paper["科目"] + " " + fmtPaper(paper) + prev);
      papers.push(paper);
    }
    news.forEach(function (r) {
      var tag = r["狀態"] === "複習中" ? r["下次"] + " 第一次複習" : "只統計";
      if (moved.indexOf(r) >= 0) tag = "考前清單";
      lines.push("#" + r["編號"] + " " + r["科目"] + "｜" + (r["單元"] || "（未填單元）") + "｜" + r["錯因"] + " 把握" + r["把握"] + "｜" + tag);
    });
    if (news.some(function (r) { return r["把握"] === "3" && REVIEW_CAUSES.indexOf(r["錯因"]) >= 0; })) lines.push("⚠ 有把握卻答錯：代表觀念有誤解，複習時排最前面");
    var oldMoved = moved.filter(function (r) { return news.indexOf(r) < 0; });
    if (oldMoved.length) lines.push("複習中超過 " + ACTIVE_LIMIT + " 題：" + oldMoved.length + " 題移到考前清單（" + oldMoved.map(function (r) { return "#" + r["編號"]; }).join(", ") + "）");
    return { rows: sortRows(rows), papers: sortPapers(papers), lines: lines, added: news.map(function (r) { return r["編號"]; }), paper: paper, changed: news.concat(moved) };
  }

  function show(r) {
    var photo = (r["照片"] || "").split("+").filter(Boolean).map(function (n) { return "照片/" + n; }).join("、");
    var rnd = r["狀態"] === "複習中" ? "第 " + (+r["輪數"] + 1) + " 輪" : "";
    return ["#" + r["編號"] + " " + r["科目"], r["單元"] || "（未填單元）", r["出處"] || "（只有照片）", r["錯因"] + " 把握" + r["把握"], rnd, photo].filter(Boolean).join("｜");
  }

  /* review：今天要複習的題（最多 5 題；刻意不說還有幾題到期） */
  function review(rows, d) {
    var doneToday = rows.filter(function (r) { return r["上次複習"] === d; }).length, left = DAILY_LIMIT - doneToday;
    if (left <= 0) return { lines: ["今天的 " + DAILY_LIMIT + " 題做完了"], due: [], doneToday: doneToday };
    var due = rows.filter(function (r) { return r["狀態"] === "複習中" && r["下次"] <= d; }).sort(cmpPriority).slice(0, left);
    if (!due.length) return { lines: [doneToday ? "今天做完 " + doneToday + " 題，沒有其他到期的了" : "今天沒有要複習的錯題"], due: [], doneToday: doneToday };
    return { lines: ["今天複習 " + due.length + " 題（蓋住解答，在紙上寫）："].concat(due.map(show)), due: due, doneToday: doneToday };
  }
  /* more：今天的 5 題做完還想做（2026-11-29 使用者：「想要也可以繼續做嗎」）：再 5 題，逾期的先、再來是最快到期的（提前複習）；今天做過的不再出 */
  function more(rows, d) {
    var due = rows.filter(function (r) { return r["狀態"] === "複習中" && r["上次複習"] !== d; })
      .sort(function (a, b) { return cmpStr(a["下次"], b["下次"]) || cmpPriority(a, b); }).slice(0, DAILY_LIMIT);
    return { lines: [due.length ? "再做 " + due.length + " 題（還沒到期的是提前複習）：" : "複習中的錯題今天都做過了"].concat(due.map(show)), due: due };
  }
  function finalList(rows) {
    var f = rows.filter(function (r) { return r["狀態"] === "考前"; }).sort(function (a, b) {
      return (-+a["把握"]) - (-+b["把握"]) || REVIEW_CAUSES.indexOf(a["錯因"]) - REVIEW_CAUSES.indexOf(b["錯因"]) || +a["編號"] - +b["編號"];
    });
    return { lines: [f.length ? "考前清單 " + f.length + " 題" : "考前清單是空的"].concat(f.map(show)), list: f };
  }

  /* result：right／wrong 是編號字串的陣列 */
  function result(rows0, d, right, wrong) {
    if (!right.length && !wrong.length) fail("要給 --right 或 --wrong");
    if (right.some(function (i) { return wrong.indexOf(i) >= 0; })) fail("同一題不能同時對又錯");
    var rows = clone(rows0), by = {};
    rows.forEach(function (r) { by[r["編號"]] = r; });
    right.concat(wrong).forEach(function (i) {
      var r = by[i];
      if (!r) fail("沒有 #" + i);
      if (r["狀態"] !== "複習中") fail("#" + i + " 的狀態是「" + r["狀態"] + "」，不在複習中");
      if (r["上次複習"] === d) fail("#" + i + " 今天已經記過結果了");
    });
    var out = [];
    right.forEach(function (i) {
      var r = by[i], n = +r["輪數"] + 1;
      if (n >= GRADUATE) { r["狀態"] = "畢業"; r["輪數"] = String(n); r["下次"] = ""; out.push("#" + i + " ✓ 畢業"); }
      else { var nx = St.addDays(d, GAPS[n]); r["輪數"] = String(n); r["下次"] = nx; out.push("#" + i + " ✓ 下次 " + nx); }
    });
    wrong.forEach(function (i) {
      var r = by[i], nx = St.addDays(d, FIRST_GAP);
      r["輪數"] = "0"; r["下次"] = nx; out.push("#" + i + " ✗ 重來，" + nx + " 再考");
    });
    var md = d.slice(5);
    right.concat(wrong).forEach(function (i) {
      var r = by[i], mark = md + (right.indexOf(i) >= 0 ? "對" : "錯");
      r["上次複習"] = d; r["複習紀錄"] = r["複習紀錄"] ? r["複習紀錄"] + ";" + mark : mark;
    });
    var lines = [out.join("、")];
    if (wrong.length) lines.push("答錯的：看解答訂正，今天結束前蓋住解答再寫一次");
    return { rows: sortRows(rows), lines: lines, changed: right.concat(wrong).map(function (i) { return by[i]; }) };
  }

  /* fix：changes 例如 {錯因: "法", 單元: "指數對數"} */
  function fix(rows0, id, changes) {
    var rows = clone(rows0), r = rows.filter(function (x) { return x["編號"] === String(id).replace(/^#/, ""); })[0];
    if (!r) fail("沒有 #" + id);
    var oldCause = r["錯因"];
    Object.keys(changes).forEach(function (k) {
      var v = String(changes[k]).trim();
      if (k === "科目") r[k] = subject(v);
      else if (k === "錯因") r[k] = cause(v);
      else if (k === "把握") r[k] = confidence(v);
      else if (k === "單元" || k === "出處") r[k] = v;
      else fail("只能改 科目／單元／出處／錯因／把握：" + k);
    });
    var switched = (REVIEW_CAUSES.indexOf(oldCause) >= 0) !== (REVIEW_CAUSES.indexOf(r["錯因"]) >= 0);
    if (switched && !r["複習紀錄"]) initialState(r, r["登記日"]);
    /* 跟 Python 不同的地方：已經複習過、改成讀／算／時的題，mistakes.py 會當掉（錯因不在複習清單裡）。這裡改成只統計、不再排複習 */
    else if (switched && r["狀態"] === "複習中" && REVIEW_CAUSES.indexOf(r["錯因"]) < 0) { r["狀態"] = "只統計"; r["輪數"] = ""; r["下次"] = ""; }
    var moved = enforceCap(rows);
    return { rows: sortRows(rows), lines: [show(r) + "｜" + r["狀態"]], changed: [r].concat(moved) };
  }

  function units(rows) {
    var by = {}, ord = {};
    rows.forEach(function (r) {
      if (r["單元"]) {
        var s = r["科目"]; by[s] = by[s] || {}; ord[s] = ord[s] || [];
        if (!(r["單元"] in by[s])) { by[s][r["單元"]] = 0; ord[s].push(r["單元"]); }
        by[s][r["單元"]]++;
      }
    });
    if (!Object.keys(by).length) return ["還沒有單元紀錄"];
    return keysInOrder(by).map(function (s) {
      return s + "：" + byCountDesc(ord[s].map(function (u) { return [u, by[s][u]]; })).map(function (e) { return e[0] + "(" + e[1] + ")"; }).join("、");
    });
  }

  function pct(a, b) { return b ? St.pyRound(a * 100 / b) + "%" : "—"; }

  /* stats：study 是打卡的讀書列（CSV 形狀），算練習正確率用 */
  function stats(rows, papersAll, study, d, days) {
    days = days || 28;
    var start = St.addDays(d, -(days - 1)), end = d, out = [];
    var recent = rows.filter(function (r) { return start <= r["登記日"] && r["登記日"] <= end; });
    out.push("錯題統計（" + start + " ～ " + end + "，" + days + " 天）");
    var acc = {};
    study.forEach(function (r) {
      if (start <= r["日期"] && r["日期"] <= end && r["題數"]) {
        acc[r["科目"]] = acc[r["科目"]] || [0, 0];
        acc[r["科目"]][0] += parseInt(r["答對"] || "0", 10);
        acc[r["科目"]][1] += parseInt(r["題數"], 10);
      }
    });
    if (Object.keys(acc).length) out.push("練習正確率：" + keysInOrder(acc).map(function (k) { return k + " " + acc[k][0] + "/" + acc[k][1] + "（" + pct(acc[k][0], acc[k][1]) + "）"; }).join("｜"));
    var keys = [];
    if (!recent.length) out.push("這段期間沒有登記錯題");
    else {
      var subj = {};
      recent.forEach(function (r) { subj[r["科目"]] = (subj[r["科目"]] || 0) + 1; });
      keys = keysInOrder(subj);
      out.push("錯題 " + recent.length + " 題：" + keys.map(function (k) { return k + " " + subj[k]; }).join("｜"));
      out.push("錯因：" + CAUSE_ORDER.map(function (c) { return [c, recent.filter(function (r) { return r["錯因"] === c; }).length]; })
        .filter(function (e) { return e[1]; }).map(function (e) { return e[0] + " " + e[1]; }).join("、"));
      var combo = {}, cord = [];
      recent.forEach(function (r) {
        var k = JSON.stringify([r["科目"], r["單元"] || "（未填單元）", r["錯因"]]);
        if (!(k in combo)) { combo[k] = 0; cord.push(k); }
        combo[k]++;
      });
      out.push("最常錯：" + byCountDesc(cord.map(function (k) { return [k, combo[k]]; })).slice(0, 3).map(function (e) {
        var t = JSON.parse(e[0]); return t[0] + " " + t[1] + "（" + t[2] + "）" + e[1] + " 題";
      }).join("；"));
      var hc = recent.filter(function (r) { return r["把握"] === "3" && REVIEW_CAUSES.indexOf(r["錯因"]) >= 0; });
      if (hc.length) {
        var u = {}, uo = [];
        hc.forEach(function (r) { var k = r["科目"] + " " + (r["單元"] || "（未填單元）"); if (!(k in u)) { u[k] = 0; uo.push(k); } u[k]++; });
        out.push("把握 3 卻錯：" + hc.length + " 題，最多在 " + byCountDesc(uo.map(function (k) { return [k, u[k]]; })).slice(0, 3).map(function (e) { return e[0] + "（" + e[1] + "）"; }).join("、"));
      }
      keys.forEach(function (s) {
        var mine = recent.filter(function (r) { return r["科目"] === s; });
        COUNT_ONLY.forEach(function (c) {
          var n = mine.filter(function (r) { return r["錯因"] === c; }).length;
          if (mine.length >= 5 && n * 10 >= mine.length * 3) out.push("⚠ " + s + "「" + c + "」占 " + pct(n, mine.length) + "：" + FIX[c]);
        });
      });
    }
    var papers = papersAll.filter(function (p) { return start <= p["日期"] && p["日期"] <= end; });
    ORDER.filter(function (k) { return papers.some(function (p) { return p["科目"] === k; }); }).forEach(function (s) {
      var mine = papers.filter(function (p) { return p["科目"] === s; }).slice(-5);
      out.push(s + " 卷子：" + mine.map(function (p) { return p["日期"].slice(5) + " " + fmtPaper(p); }).join("｜"));
    });
    var st = {};
    ["複習中", "畢業", "考前"].forEach(function (s) { st[s] = rows.filter(function (r) { return r["狀態"] === s; }).length; });
    var marks = [];
    rows.forEach(function (r) { (r["複習紀錄"] || "").split(";").forEach(function (m) { if (m) marks.push(m); }); });
    var ok = marks.filter(function (m) { return m.slice(-1) === "對"; }).length;
    out.push("複習中 " + st["複習中"] + "｜畢業 " + st["畢業"] + "｜考前清單 " + st["考前"] + (marks.length ? "｜複習答對率 " + pct(ok, marks.length) + "（" + ok + "/" + marks.length + "）" : ""));
    return out;
  }

  var api = {
    COLS: COLS, PAPER_COLS: PAPER_COLS, ORDER: ORDER, CAUSE_ORDER: CAUSE_ORDER, CAUSE_NAMES: CAUSE_NAMES, REVIEW_CAUSES: REVIEW_CAUSES, DAILY_LIMIT: DAILY_LIMIT,
    subject: subject, cause: cause, show: show, fmtPaper: fmtPaper,
    add: add, review: review, more: more, finalList: finalList, result: result, fix: fix, units: units, stats: stats
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MarginMistakes = api;
})(this);
