/* 共通処理：日付、表示用テキスト、DOM生成、計測、QR、チケット表示 */
(function () {
  "use strict";
  var C = window.GD_CONFIG;
  var PENDING = "詳細は準備中";
  var WD = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  var WDJ = ["日", "月", "火", "水", "木", "金", "土"];

  var isProduction = C.mode === "production";
  var productionReady = isProduction && C.legalReady === true &&
    /^https:\/\/script\.google\.com\//.test(C.gasUrl || "");

  /* "YYYY-MM-DD" を日本の日付として扱う（端末のタイムゾーンに影響されない） */
  function toDate(iso) { return new Date(iso + "T12:00:00+09:00"); }
  function weekdayIndex(iso) {
    var s = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", weekday: "short" }).format(toDate(iso));
    return WD.indexOf(s.toUpperCase());
  }
  function md(iso) { return Number(iso.slice(5, 7)) + "." + Number(iso.slice(8, 10)); }
  function dateJa(iso) {
    return Number(iso.slice(0, 4)) + "年" + Number(iso.slice(5, 7)) + "月" + Number(iso.slice(8, 10)) + "日（" + WDJ[weekdayIndex(iso)] + "）";
  }
  function nowTokyo() {
    var p = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return { date: p.year + "-" + p.month + "-" + p.day, time: p.hour + ":" + p.minute };
  }
  function openDates() {
    var out = [], d = toDate(C.exhibition.start), end = toDate(C.exhibition.end);
    for (; d <= end; d = new Date(d.getTime() + 864e5)) {
      var iso = d.toISOString().slice(0, 10);
      if (C.exhibition.closedWeekdays.indexOf(weekdayIndex(iso)) === -1) out.push(iso);
    }
    return out;
  }
  function minutes(t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); }
  function hhmm(m) { return ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + (m % 60)).slice(-2); }
  function slots() {
    var out = [];
    for (var m = minutes(C.open); m + C.slotMinutes <= minutes(C.close); m += C.slotMinutes) out.push(hhmm(m));
    return out;
  }
  function slotLabel(t) { return t + "〜" + hhmm(minutes(t) + C.slotMinutes); }
  function val(v) { return v === null || v === undefined || v === "" ? PENDING : v; }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k === "class") n.className = v;
      else n.setAttribute(k, v === true ? "" : v);
    });
    (children || []).forEach(function (c) {
      if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return n;
  }

  /* 計測：個人情報は渡さないこと */
  function track(name, params) {
    window.dataLayer = window.dataLayer || [];
    var o = { event: name, test_mode: !isProduction };
    Object.keys(params || {}).forEach(function (k) { o[k] = params[k]; });
    window.dataLayer.push(o);
  }

  function safeUrl(u) { return typeof u === "string" && /^https:\/\//.test(u) ? u : null; }

  /* LINE・XのリンクをURL設定に応じて有効化（未設定は押せない「準備中」表示） */
  function bindSocial(root) {
    (root || document).querySelectorAll("[data-social]").forEach(function (n) {
      var kind = n.getAttribute("data-social");
      var url = safeUrl({ line: C.lineUrl, x: C.xUrl, instagram: C.instagramUrl, site: C.siteUrl }[kind]);
      if (url) {
        n.setAttribute("href", url);
        n.setAttribute("target", "_blank");
        n.setAttribute("rel", "noopener");
        n.addEventListener("click", function () { track(kind + "_click", { position: n.getAttribute("data-position") }); });
      } else {
        n.removeAttribute("href");
        n.setAttribute("aria-disabled", "true");
        n.classList.add("is-pending");
        if (!n.querySelector(".pending-note")) n.appendChild(el("span", { class: "pending-note", text: "（準備中）" }));
      }
    });
  }

  function drawQr(canvas, text) {
    var lib = window.QRCodeLib;
    var qr = new lib.QRCode(-1, lib.Level.M);
    qr.addData(text);
    qr.make();
    var n = qr.getModuleCount(), q = 4, s = 8, size = (n + q * 2) * s;
    canvas.width = canvas.height = size;
    var g = canvas.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, size, size);
    g.fillStyle = "#000";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect((c + q) * s, (r + q) * s, s, s);
  }

  function flow() {
    return el("ol", { class: "flow", "aria-label": "来場までの流れ" },
      ["予約", "QR受取", "受付でチェックイン"].map(function (t, i) {
        return el("li", {}, [el("span", { class: "flow__no", text: String(i + 1), "aria-hidden": "true" }), el("span", { text: t })]);
      }));
  }

  /* 予約番号・QR・内容・注意事項（完了画面とチケット画面で共通） */
  function eventWhen(e) {
    return dateJa(e.date) + (e.start ? " " + e.start + "〜" + (e.end || "") : "");
  }
  function ticket(t) {
    var test = !isProduction;
    var canvas = el("canvas", { class: "ticket__qr", role: "img", "aria-label": (test ? "テスト用" : "受付用") + "QRコード 予約番号 " + t.reservationNo });
    drawQr(canvas, (test ? "TEST-ONLY:" : "GALLERYDOT:") + t.reservationNo);
    var events = (t.eventIds || []).map(function (id) {
      var e = C.events.filter(function (x) { return x.id === id; })[0];
      return e ? e.type + "「" + e.title + "」" + eventWhen(e) : id;
    });
    var rows = [
      ["来場日", dateJa(t.date)],
      ["時間帯", slotLabel(t.slot)],
      ["同伴人数", t.companions + "名"],
      ["イベント", events.length ? events.join("／") : "展示のみ"],
      ["会場", C.venue.postal + " " + C.venue.address]
    ];
    var notes = [
      test ? "これはテスト用のQRコードです。受付では使えません。" : "来場当日、受付でこのQRコードを提示してください。",
      "同伴者は予約1件につき最大" + C.maxCompanions + "名までです。",
      C.benefitConfirmed ? "10周年記念マグカップは、事前予約のうえ、当日来場してQRチェックインを完了した予約者本人に、当日限り1点進呈します。同伴者は入場できますが、特典の対象は予約者本人のみです。先着順・日別在庫制ではありません。色は選べない場合があります。" : null,
      "予約者の入場方法：ご予約完了画面のQRコードを受付でご提示ください。",
      "キャンセル方法：キャンセルをご希望の場合は、来場当日までにメールにてご連絡ください。",
      "お問い合わせ：" + C.venue.email + "／" + C.venue.tel
    ].filter(Boolean);
    var save = el("button", { type: "button", class: "btn btn--ghost", text: "QRコードを画像で保存" });
    save.addEventListener("click", function () {
      var a = el("a", { href: canvas.toDataURL("image/png"), download: t.reservationNo + ".png" });
      document.body.appendChild(a); a.click(); a.remove();
    });
    return el("div", { class: "ticket" }, [
      el("p", { class: "ticket__label", text: test ? "テスト用の番号" : "予約番号" }),
      el("p", { class: "ticket__no", text: t.reservationNo }),
      canvas, save,
      el("dl", { class: "summary" }, rows.map(function (r) { return el("div", {}, [el("dt", { text: r[0] }), el("dd", { text: r[1] })]); })),
      el("a", { class: "btn btn--ghost", href: C.mapUrl, target: "_blank", rel: "noopener", text: "会場の地図を開く" }),
      el("h4", { text: "注意事項" }),
      el("ul", { class: "notes" }, notes.map(function (x) { return el("li", { text: x }); }))
    ]);
  }

  window.GD = {
    PENDING: PENDING, WD: WD, WDJ: WDJ, isProduction: isProduction, productionReady: productionReady,
    weekdayIndex: weekdayIndex, md: md, dateJa: dateJa, nowTokyo: nowTokyo, openDates: openDates,
    slots: slots, slotLabel: slotLabel, minutes: minutes, val: val, el: el, track: track,
    bindSocial: bindSocial, flow: flow, ticket: ticket, eventWhen: eventWhen
  };
})();
