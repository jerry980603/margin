
(function () {
  "use strict";
  var M = window.__MS, $ = function (s) { return document.getElementById(s); };
  function show() {
    var s = M.status();
    $("st").textContent = M.label() + "。這台裝置有 " + s.docs + " 份資料。";
    $("st").className = s.state === "error" ? "meta err" : s.state === "idle" ? "meta ok" : "meta";
    $("now").hidden = s.state === "off";
  }
  /* 裝置名稱猜一個預設值；建鑰匙的網址把名稱、說明、帳號、期限、權限都填好（GitHub 的 template URL，repo 要自己勾） */
  function guessName() { var u = navigator.userAgent; return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : "電腦"; }
  function mkUrl() {
    var d = new Date(), stamp = (d.getMonth() + 1) + "" + ("0" + d.getDate()).slice(-2) + ("0" + d.getHours()).slice(-2) + ("0" + d.getMinutes()).slice(-2);
    var q = { name: ("Margin " + ($("name").value.trim() || guessName()) + " " + stamp).slice(0, 40), description: "Margin 獨立版同步用：只勾 " + $("repo").value.trim(),
      target_name: $("owner").value.trim(), expires_in: "60", contents: "write" };
    return "https://github.com/settings/personal-access-tokens/new?" + Object.keys(q).map(function (k) { return k + "=" + encodeURIComponent(q[k]); }).join("&");
  }
  M.ready.then(function () {
    var c = M.cfg();
    $("owner").value = c.owner || "jerry980603"; $("repo").value = c.repo || "margin-data"; $("name").value = c.name || guessName();
    $("repoName").textContent = $("repo").value;
    if (c.token) { $("token").placeholder = "已設定（要換才貼新的）"; $("paste").textContent = "換一把鑰匙（貼上）"; }
    show();
  }, function (e) { $("st").textContent = "這個瀏覽器不能存資料：" + e.message; });
  $("mk").onclick = function () { this.href = mkUrl(); };
  $("repo").oninput = function () { $("repoName").textContent = this.value; };
  var TOKEN_RE = /^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/;
  $("paste").onclick = function () {
    if (!navigator.clipboard || !navigator.clipboard.readText) { $("saveMsg").textContent = "這個瀏覽器不能直接貼，請貼在下面的欄位。"; $("token").focus(); return; }
    navigator.clipboard.readText().then(function (t) {
      t = String(t || "").trim();
      if (!TOKEN_RE.test(t)) { $("saveMsg").textContent = "剪貼簿裡不是鑰匙（應該是 github_pat_ 開頭）。回 GitHub 那頁再按一次複製。"; return; }
      $("token").value = t; $("save").onclick();
    }, function () { $("saveMsg").textContent = "沒有允許讀剪貼簿：請長按下面的欄位貼上。"; $("token").focus(); });
  };
  M.onChange(show);
  setInterval(show, 5000);
  $("now").onclick = function () { M.sync().then(show); show(); };
  $("save").onclick = function () {
    var c = M.cfg(), t = $("token").value.trim();
    var n = { owner: $("owner").value.trim(), repo: $("repo").value.trim(), token: t || c.token || "", name: $("name").value.trim() || "裝置", api: c.api, branch: c.branch };
    if (!n.owner || !n.repo) { $("saveMsg").textContent = "帳號和 repo 都要填。"; return; }
    if (!n.token) { $("saveMsg").textContent = "還沒貼鑰匙。"; return; }
    if (t && !TOKEN_RE.test(t)) { $("saveMsg").textContent = "這不像 GitHub 的鑰匙（應該是 github_pat_ 開頭）。"; return; }
    M.setCfg(n).then(function () { $("token").value = ""; $("token").placeholder = "已設定（要換才貼新的）"; $("saveMsg").textContent = "已儲存，同步中…"; return M.sync(); })
      .then(function () {
        var s = M.status();
        $("saveMsg").textContent = s.state === "error" ? "同步失敗：" + s.err + (/權限|找不到/.test(s.err) ? "（建鑰匙時要勾 " + n.repo + "）" : "") : "同步好了：這台裝置有 " + s.docs + " 份資料。";
        $("saveMsg").className = s.state === "error" ? "meta err" : "meta ok"; show();
      });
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
