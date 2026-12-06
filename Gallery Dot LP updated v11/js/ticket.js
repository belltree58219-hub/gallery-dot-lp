(function () {
  "use strict";
  var GD = window.GD, box = document.getElementById("ticketBox"), msg = document.getElementById("ticketMessage");
  if (!GD.isProduction) document.getElementById("modeBanner").hidden = false;
  function load() {
    var m = location.hash.match(/^#t=([a-f0-9]{32})$/);
    box.textContent = "";
    if (!m) { msg.textContent = "予約完了画面または確認メールのURLから開いてください。"; return; }
    msg.textContent = "読み込んでいます…";
    window.GDApi.ticket(m[1]).then(function (t) {
      if (!t.ok) {
        msg.textContent = GD.isProduction ? "予約が見つかりません。お問い合わせください。" : "テストの予約は、送信したブラウザでのみ表示できます。";
        return;
      }
      msg.textContent = GD.isProduction ? "受付でこの画面を提示してください。" : "テスト表示：予約は完了していません。";
      box.appendChild(GD.ticket(t));
    }).catch(function () { msg.textContent = "通信エラーです。時間をおいて再読み込みしてください。"; });
  }
  window.addEventListener("hashchange", load);
  load();
})();
