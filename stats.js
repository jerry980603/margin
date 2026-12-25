/* Margin 打卡統計：照搬 .claude/skills/checkin/checkin.py 的 print_stats，輸出要一字不差。
   App（瀏覽器）和 export.js、test-stats.js（node）共用這一份。
   輸入是「CSV 形狀」的列：每個欄位都是字串，跟 Python 的 csv.DictReader 讀出來的一樣。 */
(function (root) {
  "use strict";

  var EXAM = "2027-01-22";
  var CUTOFF_HOUR = 4;
  var SLEEP_MIN_HOURS = 8;
  var STUDY_COLS = ["日期", "科目", "分鐘", "方法", "專注", "答對", "題數"];
  var DAILY_COLS = ["日期", "就寢", "起床", "番茄", "手機", "運動分鐘", "心情", "如果就", "如果就達成"];
  var NATURE = { "物理": 1, "化學": 1, "生物": 1, "地科": 1 };
  var ORDER = ["英文", "數A", "物理", "化學", "生物", "地科", "國文"];
  var METHODS = ["寫題", "自我測驗", "背單字", "訂正", "看講解", "重讀", "摘要"];
  var LOW_EFFICIENCY = { "重讀": 1, "摘要": 1 };
  var POMO = ["25/5", "50/10", "無"];
  var PHONE = ["別的房間", "收起來", "手邊"];
  var DONE = ["做到", "部分", "沒做到"];
  var WEEKDAY = "一二三四五六日";

  /* ---------- 日期：一律用 YYYY-MM-DD 字串，以 UTC 計算，避免時區干擾 ---------- */
  function toDays(s) { var p = s.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function fromDays(n) { var d = new Date(n * 86400000); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function addDays(s, n) { return fromDays(toDays(s) + n); }
  function weekday(s) { return (new Date(toDays(s) * 86400000).getUTCDay() + 6) % 7; } /* 星期一 = 0，同 Python */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function label(s) { return s + "（" + WEEKDAY[weekday(s)] + "）"; }
  /* 凌晨 4 點前算前一天（本地時間） */
  function checkinDay(now) {
    var t = new Date(now.getTime() - CUTOFF_HOUR * 3600000);
    return t.getFullYear() + "-" + pad(t.getMonth() + 1) + "-" + pad(t.getDate());
  }

  /* ---------- Python 的數字格式 ---------- */
  /* round()：剛好 .5 時取偶數（banker's rounding） */
  function pyRound(x) {
    var f = Math.floor(x);
    if (x - f === 0.5) return f % 2 === 0 ? f : f + 1;
    return Math.round(x);
  }
  /* f"{x:.1f}"：只有 x 剛好是 .25／.75 時 JS 的 toFixed 會跟 Python 不同（Python 取偶數） */
  function fmt1(x) {
    var q = x * 4;
    if (Number.isInteger(q) && Math.abs(q % 2) === 1 && Math.abs(q % 4) === 1) return (Math.floor(x * 10) / 10).toFixed(1);
    return x.toFixed(1);
  }

  function sleepHours(bed, wake) {
    if (!bed || !wake) return null;
    var b = bed.split(":").map(Number), w = wake.split(":").map(Number);
    var m = ((w[0] * 60 + w[1]) - (b[0] * 60 + b[1])) % 1440;
    if (m < 0) m += 1440;
    return m / 60;
  }
  function isLow(x) { return x !== null && x !== undefined && x !== "" && parseFloat(x) <= 2; }
  function avgFocus(study, key) {
    var xs = study.filter(function (r) { return r["日期"] === key && r["專注"]; }).map(function (r) { return parseInt(r["專注"], 10); });
    return xs.length ? xs.reduce(function (a, b) { return a + b; }, 0) / xs.length : null;
  }
  function subjectRank(s) { var i = ORDER.indexOf(s); return i >= 0 ? [i, ""] : [ORDER.length, s]; }
  function cmpRank(a, b) {
    var x = subjectRank(a), y = subjectRank(b);
    return x[0] - y[0] || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0);
  }
  /* Python 的字串排序是照 Unicode 碼位 */
  function cmpStr(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function fmtSubjects(totals) {
    var keys = ORDER.filter(function (k) { return k in totals; })
      .concat(Object.keys(totals).filter(function (k) { return ORDER.indexOf(k) < 0; }).sort(cmpStr));
    return keys.map(function (k) { return k + " " + totals[k]; }).join("｜");
  }

  /* 回傳 print_stats 印出的每一行 */
  function printStats(d, study, dailyRows) {
    var out = [], key = d, daily = {};
    dailyRows.forEach(function (r) { daily[r["日期"]] = r; });

    var streak = 0;
    while (addDays(d, -streak) in daily) streak++;
    out.push(label(d) + "｜距學測 " + (toDays(EXAM) - toDays(d)) + " 天｜連續打卡 " + streak + " 天");

    var today = study.filter(function (r) { return r["日期"] === key; });
    var totals = {}, order = [];
    today.forEach(function (r) {
      if (!(r["科目"] in totals)) { totals[r["科目"]] = 0; order.push(r["科目"]); }
      totals[r["科目"]] += parseInt(r["分鐘"], 10);
    });
    if (order.length) {
      var sum = order.reduce(function (a, k) { return a + totals[k]; }, 0);
      out.push("今日讀書 " + sum + " 分：" + fmtSubjects(totals));
    } else out.push("今日讀書：無紀錄");

    var acc = {}, accKeys = [];
    today.forEach(function (r) {
      if (r["題數"]) {
        if (!(r["科目"] in acc)) { acc[r["科目"]] = [0, 0]; accKeys.push(r["科目"]); }
        acc[r["科目"]][0] += parseInt(r["答對"], 10);
        acc[r["科目"]][1] += parseInt(r["題數"], 10);
      }
    });
    if (accKeys.length) {
      /* Python 的 sorted 是穩定排序：同名次（同為非 ORDER 科目且同名）不會發生，因為 key 含科目名 */
      out.push("今日練習：" + accKeys.slice().sort(cmpRank).map(function (k) {
        var a = acc[k][0], b = acc[k][1];
        return k + " " + a + "/" + b + "（" + pyRound(a * 100 / b) + "%）";
      }).join("｜"));
    }

    var row = daily[key];
    var h = row ? sleepHours(row["就寢"], row["起床"]) : null;
    if (h !== null) out.push("睡眠 " + fmt1(h) + " 小時" + (h < SLEEP_MIN_HOURS ? " ⚠ 低於 " + SLEEP_MIN_HOURS + " 小時" : ""));

    var wd = weekday(d), monday = addDays(d, -wd), weekKeys = {};
    for (var i = 0; i <= wd; i++) weekKeys[addDays(monday, i)] = 1;
    var groups = { "英文": 0, "數A": 0, "自然": 0, "國文": 0, "其他": 0 }, gOrder = ["英文", "數A", "自然", "國文", "其他"];
    study.forEach(function (r) {
      if (r["日期"] in weekKeys) {
        var s = r["科目"], g = NATURE[s] ? "自然" : (s in groups ? s : "其他");
        groups[g] += parseInt(r["分鐘"], 10);
      }
    });
    var weekTotal = gOrder.reduce(function (a, g) { return a + groups[g]; }, 0);
    var keys = Object.keys(weekKeys).sort();
    var sleeps = keys.filter(function (k) { return k in daily; })
      .map(function (k) { return sleepHours(daily[k]["就寢"], daily[k]["起床"]); })
      .filter(function (s) { return s !== null; });
    var days = keys.filter(function (k) { return k in daily; }).length;
    var mp = monday.split("-");
    var line = "本週（" + (+mp[1]) + "/" + (+mp[2]) + " 起，打卡 " + days + " 天）：讀書 " + weekTotal + " 分";
    if (weekTotal) {
      line += "｜" + gOrder.filter(function (g) { return groups[g] || g !== "其他"; })
        .map(function (g) { return g + " " + pyRound(groups[g] * 100 / weekTotal) + "%"; }).join("、");
    }
    if (sleeps.length) line += "｜平均睡眠 " + fmt1(sleeps.reduce(function (a, b) { return a + b; }, 0) / sleeps.length) + " 小時";
    out.push(line);

    var low = today.filter(function (r) { return LOW_EFFICIENCY[r["方法"]]; })
      .map(function (r) { return r["科目"] + " " + r["方法"] + " " + r["分鐘"] + " 分"; });
    if (low.length) out.push("⚠ 低效方法：" + low.join("、"));

    var yesterday = addDays(d, -1), prev = daily[yesterday];
    if (row && prev && isLow(row["心情"]) && isLow(prev["心情"])) out.push("⚠ 心情連續兩天 ≤ 2");
    if (isLow(avgFocus(study, key)) && isLow(avgFocus(study, yesterday))) out.push("⚠ 專注連續兩天 ≤ 2");
    return out;
  }

  /* 回饋要挑的「觀察」：照 checkin SKILL.md 的順序，回傳第一條成立的 */
  function observe(d, study, dailyRows) {
    var daily = {};
    dailyRows.forEach(function (r) { daily[r["日期"]] = r; });
    var row = daily[d], h = row ? sleepHours(row["就寢"], row["起床"]) : null;
    if (h !== null && h < SLEEP_MIN_HOURS) return { rule: 1, fact: "昨晚睡 " + fmt1(h) + " 小時" };
    var today = study.filter(function (r) { return r["日期"] === d; });
    var low = today.filter(function (r) { return LOW_EFFICIENCY[r["方法"]]; });
    if (low.length) return { rule: 2, fact: low.map(function (r) { return r["科目"] + "用「" + r["方法"] + "」" + r["分鐘"] + " 分"; }).join("、") };
    var wd = weekday(d), monday = addDays(d, -wd), groups = { "英文": 0, "數A": 0, "自然": 0, "國文": 0, "其他": 0 }, days = 0;
    for (var i = 0; i <= wd; i++) if (addDays(monday, i) in daily) days++;
    study.forEach(function (r) {
      if (toDays(r["日期"]) >= toDays(monday) && toDays(r["日期"]) <= toDays(d)) {
        var s = r["科目"], g = NATURE[s] ? "自然" : (s in groups ? s : "其他");
        groups[g] += parseInt(r["分鐘"], 10);
      }
    });
    var maxOther = Math.max(groups["數A"], groups["自然"], groups["國文"], groups["其他"]);
    if (days >= 3 && groups["英文"] < maxOther) return { rule: 3, fact: "本週英文 " + groups["英文"] + " 分，比數A " + groups["數A"] + "、自然 " + groups["自然"] + "、國文 " + groups["國文"] + " 分中最多的少" };
    var prev = daily[addDays(d, -1)];
    if (row && prev && isLow(row["心情"]) && isLow(prev["心情"])) return { rule: 4, fact: "心情連續兩天 ≤ 2" };
    if (isLow(avgFocus(study, d)) && isLow(avgFocus(study, addDays(d, -1)))) return { rule: 4, fact: "專注連續兩天 ≤ 2" };
    return { rule: 5, fact: "" };
  }

  /* ---------- Margin 的每日文件 → CSV 形狀的列 ---------- */
  /* 番茄：有休息紀錄時，每段平均 35 分以內算 25/5，以上算 50/10；沒休息算「無」【我的估計】 */
  function pomoOf(day) {
    if (day.legacy && day.legacy.pomo !== undefined) return day.legacy.pomo;
    var ss = day.sessions || [], rs = day.rests || [];
    if (!ss.length) return "";
    if (!rs.length) return "無";
    var avg = ss.reduce(function (a, s) { return a + (s.minutes || 0); }, 0) / ss.length;
    return avg <= 35 ? "25/5" : "50/10";
  }
  /* 手機：各段最常出現的；一樣多時取比較差的 */
  function phoneOf(day) {
    if (day.legacy && day.legacy.phone !== undefined) return day.legacy.phone;
    var c = {};
    (day.sessions || []).forEach(function (s) { if (s.phone) c[s.phone] = (c[s.phone] || 0) + 1; });
    var best = "", n = 0;
    PHONE.forEach(function (p) { if ((c[p] || 0) >= n && c[p]) { best = p; n = c[p]; } });
    return best;
  }
  function str(v) { return v === null || v === undefined ? "" : String(v); }
  /* days：{ "YYYY-MM-DD": 文件 }。回傳 { study, daily }，日期由舊到新 */
  function toRows(days) {
    var study = [], daily = [];
    Object.keys(days).sort().forEach(function (k) {
      var day = days[k] || {};
      (day.sessions || []).forEach(function (s) {
        study.push({ "日期": k, "科目": str(s.subject), "分鐘": str(s.minutes), "方法": str(s.method), "專注": str(s.focus), "答對": str(s.right), "題數": str(s.total) });
      });
      if (day.checkedAt) daily.push({
        "日期": k, "就寢": str(day.bed), "起床": str(day.wake), "番茄": pomoOf(day), "手機": phoneOf(day),
        "運動分鐘": str(day.exercise), "心情": str(day.mood), "如果就": str(day.plan), "如果就達成": str(day.planDone)
      });
    });
    return { study: study, daily: daily };
  }
  /* Python 的 csv 模組：含逗號、引號、換行的欄位才加引號；換行用 \r\n；檔頭有 BOM */
  function toCSV(cols, rows) {
    function cell(v) { v = str(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    return "﻿" + [cols.join(",")].concat(rows.map(function (r) { return cols.map(function (c) { return cell(r[c]); }).join(","); })).join("\r\n") + "\r\n";
  }

  var api = {
    EXAM: EXAM, STUDY_COLS: STUDY_COLS, DAILY_COLS: DAILY_COLS, ORDER: ORDER, METHODS: METHODS, POMO: POMO, PHONE: PHONE, DONE: DONE,
    LOW_EFFICIENCY: LOW_EFFICIENCY, SLEEP_MIN_HOURS: SLEEP_MIN_HOURS, WEEKDAY: WEEKDAY,
    addDays: addDays, weekday: weekday, label: label, checkinDay: checkinDay, toDays: toDays,
    sleepHours: sleepHours, fmt1: fmt1, pyRound: pyRound,
    printStats: printStats, observe: observe, toRows: toRows, toCSV: toCSV
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MarginStats = api;
})(this);
