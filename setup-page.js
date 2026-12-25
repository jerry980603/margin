
(function () {
  "use strict";
  var M = window.__MS, $ = function (s) { return document.getElementById(s); };
  function show() {
    var s = M.status();
    $("st").textContent = M.label() + "。這台裝置有 " + s.docs + " 份資料。";
    $("st").className = s.state === "error" ? "meta err" : s.state === "idle" ? "meta ok" : "meta";
  }
  M.ready.then(function () {
    var c = M.cfg();
    $("owner").value = c.owner || "jerry980603"; $("repo").value = c.repo || "margin-data"; $("name").value = c.name || "";
    if (c.token) $("token").placeholder = "已設定（要換才貼新的）";
    show();
  }, function (e) { $("st").textContent = "這個瀏覽器不能存資料：" + e.message; });
  M.onChange(show);
  setInterval(show, 5000);
  $("now").onclick = function () { M.sync().then(show); show(); };
  $("save").onclick = function () {
    var c = M.cfg(), t = $("token").value.trim();
    var n = { owner: $("owner").value.trim(), repo: $("repo").value.trim(), token: t || c.token || "", name: $("name").value.trim() || "裝置", api: c.api, branch: c.branch };
    if (!n.owner || !n.repo) { $("saveMsg").textContent = "帳號和 repo 都要填。"; return; }
    if (!n.token) { $("saveMsg").textContent = "還沒貼 token。"; return; }
    M.setCfg(n).then(function () { $("token").value = ""; $("token").placeholder = "已設定（要換才貼新的）"; $("saveMsg").textContent = "已儲存，同步中…"; return M.sync(); })
      .then(function () { var s = M.status(); $("saveMsg").textContent = s.state === "error" ? "同步失敗：" + s.err : "同步好了。"; show(); });
  };
  $("file").onchange = function () {
    var f = this.files[0]; if (!f) return;
    $("impMsg").textContent = "讀取中…";
    f.text().then(function (txt) { return M.importBackup(JSON.parse(txt)); })
      .then(function (n) { $("impMsg").textContent = "匯入好了：更新了 " + n + " 份資料。" + (M.cfg().token ? "幾秒後會自動上傳。" : ""); show(); },
        function (e) { $("impMsg").textContent = "沒辦法匯入：" + e.message; });
  };
  $("exp").onclick = function () {
    var blob = new Blob([JSON.stringify(M.exportAll())], { type: "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "Margin備份-" + new Date().toISOString().slice(0, 10) + ".json"; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  };
  $("clr").onclick = function () {
    var n = M.status().dirty;
    if (!confirm("確定清除這台裝置的資料？" + (n ? "還有 " + n + " 份沒上傳，會不見。" : ""))) return;
    M.clearLocal().then(function () { show(); alert("清除了。"); });
  };
})();
