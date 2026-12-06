/* 予約ページ：入力 → 確認 → 完了（1予約 = 1日）
 * 送信先は api.js が切り替えます。
 *   テストモード：ブラウザ内に保存するだけ（ギャラリーには送信されません。メールも送りません）
 *   本番：config.js の gasUrl（GAS）へ送信 */
(function () {
  "use strict";
  var C = window.GD_CONFIG, GD = window.GD, Api = window.GDApi, el = GD.el;
  var form = document.getElementById("reserveForm");
  var $ = function (id) { return document.getElementById(id); };
  var avail = null, sending = false, done = false, requestId = Api.newRequestId();
  var preselect = (new URLSearchParams(location.search)).get("event");

  /* ───── 基本情報の差し込み ───── */
  document.querySelectorAll("[data-text]").forEach(function (n) {
    var texts = { hours: C.open + "〜" + C.close, closed: C.exhibition.closedWeekdays.map(function (i) { return GD.WDJ[i] + "曜日"; }).join("・") };
    n.textContent = texts[n.getAttribute("data-text")];
  });
  document.querySelectorAll("[data-date]").forEach(function (n) { n.textContent = GD.md(C.exhibition[n.getAttribute("data-date")]); });
  document.querySelectorAll("[data-venue]").forEach(function (n) { n.textContent = C.venue[n.getAttribute("data-venue")]; });
  $("modeBanner").hidden = GD.isProduction;
  $("formTestNote").hidden = GD.isProduction;
  $("confirmTestNote").hidden = GD.isProduction;
  $("submitButton").textContent = GD.isProduction ? "この内容で予約する" : "この内容でデモ送信する";

  /* ───── 入力値 ───── */
  function checkedEvents() { return Array.prototype.map.call(form.querySelectorAll('input[name="eventIds"]:checked'), function (i) { return i.value; }).filter(Boolean); }
  function data() {
    var ids = checkedEvents();
    return {
      visitType: ids.length ? "event" : "exhibition",
      eventIds: ids,
      date: $("date").value,
      slot: $("slot").value,
      companions: Number($("companions").value || 0),
      name: $("name").value.trim(),
      email: $("email").value.trim(),
      phone: $("phone").value.trim(),
      lineConsent: false,
      terms: $("terms").checked
    };
  }
  function eventById(id) { return C.events.filter(function (e) { return e.id === id; })[0]; }
  function normalizePhone(s) {
    return s.replace(/[０-９＋]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[\s\-ー－‐−()（）]/g, "");
  }

  /* ───── 選択肢 ───── */
  function buildDates() {
    var sel = $("date"), now = GD.nowTokyo();
    GD.openDates().forEach(function (d) {
      if (d < now.date || (!C.allowSameDay && d === now.date)) return;
      sel.appendChild(el("option", { value: d, text: GD.dateJa(d) }));
    });
    if (sel.options.length === 1) sel.options[0].textContent = "受付できる日がありません";
  }
  function buildCompanions() {
    var sel = $("companions");
    for (var i = 0; i <= C.maxCompanions; i++) sel.appendChild(el("option", { value: String(i), text: i + "名" }));
  }
  function buildSlots(keep) {
    var sel = $("slot"), date = $("date").value, now = GD.nowTokyo(), party = 1 + data().companions;
    sel.textContent = "";
    if (!date) { sel.appendChild(el("option", { value: "", text: "先に来場日を選んでください" })); return; }
    if (!avail) { sel.appendChild(el("option", { value: "", text: "空き状況を確認しています…" })); return; }
    sel.appendChild(el("option", { value: "", text: "選択してください" }));
    var any = false;
    GD.slots().forEach(function (t) {
      var left = avail.slots[date + " " + t];
      var past = date === now.date && t <= now.time;
      var full = !(left >= party);
      var ok = !past && !full;
      any = any || ok;
      sel.appendChild(el("option", { value: t, disabled: !ok, selected: ok && keep === t, text: GD.slotLabel(t) + (past ? "（受付終了）" : full ? "（満枠・人数分の空きなし）" : "") }));
    });
    if (!any) sel.options[0].textContent = "この日は選べる時間帯がありません";
  }
  function eventState(e) {
    if (e.hold) return { ok: false, label: "日程確認中（現在受付していません）" };
    if (e.bookingKind === "none") return { ok: false, label: "予約不要・当日観覧可" };
    var a = avail && avail.events[e.id];
    var s = a ? a.status : "soon";
    var ok = (s === "open" || s === "few") && (!a || a.remaining === null || a.remaining === undefined || a.remaining >= 1 + data().companions);
    return { ok: ok, label: ok ? (s === "few" ? "残りわずか" : "受付中") : s === "closed" ? "受付終了" : "準備中" };
  }
  /* イベントは1つだけ選べる（ラジオ）。先頭は「参加しない（展示のみ）」。予約不要のイベントは並べない */
  function buildEvents(selected) {
    var box = $("eventOptions"), none = !selected.length;
    box.textContent = "";
    box.appendChild(el("label", { class: "choice choice--event" }, [
      el("input", { type: "radio", name: "eventIds", value: "", checked: none }),
      el("span", {}, [el("span", { class: "choice__title", text: "イベントに参加しない（展示のみ）" })])
    ]));
    C.events.filter(function (e) { return e.bookingKind !== "none"; }).forEach(function (e) {
      var st = eventState(e);
      box.appendChild(el("label", { class: "choice choice--event" + (st.ok ? "" : " is-disabled") }, [
        el("input", { type: "radio", name: "eventIds", value: e.id, disabled: !st.ok, checked: st.ok && selected.indexOf(e.id) > -1 }),
        el("span", {}, [
          el("span", { text: (e.date ? GD.eventWhen(e) : "日程準備中") + "　" + (e.type || "イベント") }),
          e.title ? el("span", { class: "choice__title", text: "「" + e.title + "」" }) : null,
          el("span", { class: "hint", text: st.label })
        ])
      ]));
    });    if (!box.querySelector("input:checked")) box.querySelector("input").checked = true; /* 選べないIDが指定されたら「参加しない」に戻す */
  }
  /* 受付できるイベントを選んだら、来場日はその開催日に合わせる */
  function syncDateLock() {
    var ids = checkedEvents(), ev = ids.length ? eventById(ids[0]) : null, sel = $("date");
    Array.prototype.forEach.call(sel.options, function (o) { o.disabled = !!ev && !!o.value && o.value !== ev.date; });
    if (ev && ev.date) sel.value = ev.date;
    $("dateHint").textContent = ev ? "選んだイベントの開催日に固定されています。" : "火曜休館。";
  }
  function refresh(keepSlot) {
    var d = data();
    buildEvents(d.eventIds);
    syncDateLock();
    buildSlots(keepSlot === undefined ? d.slot : keepSlot);
  }

  /* ───── 検証 ───── */
  var FIELDS = ["date", "slot", "companions", "eventIds", "name", "email", "phone", "terms"];
  function setError(field, msg) {
    var p = $("err-" + field);
    if (!p) return;
    p.textContent = msg || "";
    p.hidden = !msg;
    var wrap = p.closest(".field");
    wrap.classList.toggle("has-error", !!msg);
    wrap.querySelectorAll("input, select").forEach(function (i) { if (msg) i.setAttribute("aria-invalid", "true"); else i.removeAttribute("aria-invalid"); });
  }
  function check(field, d) {
    switch (field) {
      case "date": return d.date ? "" : "来場希望日を選んでください。";
      case "slot": return d.slot ? "" : "来場希望時間を選んでください。";
      case "companions": return d.companions >= 0 && d.companions <= C.maxCompanions ? "" : "同伴人数は0〜" + C.maxCompanions + "名で選んでください。";
      case "eventIds":
        return d.eventIds.some(function (id) { var e = eventById(id); return !e || e.date !== d.date; }) ? "選んだイベントの開催日と、来場希望日が一致していません。" : "";
      case "name": return !d.name ? "氏名を入力してください。" : d.name.length > 50 ? "氏名は50文字以内で入力してください。" : /https?:|www\./i.test(d.name) ? "氏名にURLは入力できません。" : "";
      case "email":
        if (!d.email) return "メールアドレスを入力してください。";
        return d.email.length <= 254 && /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(d.email) && !/\.\.|^\.|\.@/.test(d.email) ? "" : "メールアドレスの形式を確認してください（例：name@example.com）。";
      case "phone":
        if (!d.phone) return "電話番号を入力してください。";
        return /^(0\d{9,10}|\+\d{9,15})$/.test(normalizePhone(d.phone)) ? "" : "電話番号は10〜11桁で入力してください（ハイフン可）。";
      case "terms": return d.terms ? "" : "個人情報の取扱いへの同意が必要です。";
      default: return "";
    }
  }
  function focusField(f) {
    var wrap = $("err-" + f).closest(".field");
    var target = wrap.querySelector("input:not(:disabled), select");
    wrap.scrollIntoView({ block: "center" });
    if (target) target.focus({ preventScroll: true });
  }
  function validate() {
    var d = data(), first = null;
    FIELDS.forEach(function (f) { var m = check(f, d); setError(f, m); if (m && !first) first = f; });
    if (first) focusField(first);
    return !first;
  }

  /* ───── 画面切り替え ───── */
  function show(step, focus) {
    $("stepInput").hidden = step !== "input";
    $("stepConfirm").hidden = step !== "confirm";
    $("stepDone").hidden = step !== "done";
    $("reserveForm").hidden = step === "done";
    document.querySelector(".rhead .rhead__back, header .rhead__back").hidden = step === "done"; /* 完了画面では戻るリンクを下部の1つだけにする */
    var order = ["input", "confirm", "done"];
    document.querySelectorAll("#progress li").forEach(function (li, i) {
      li.classList.toggle("is-current", order[i] === step);
      li.classList.toggle("is-past", i < order.indexOf(step));
      if (order[i] === step) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    if (focus) {
      $("progress").scrollIntoView({ block: "start" });
      var h = $({ input: "stepInput", confirm: "stepConfirm", done: "stepDone" }[step]).querySelector("h2");
      if (h) h.focus({ preventScroll: true });
    }
  }
  function renderConfirm() {
    var d = data();
    var rows = [
      ["展示の来場日", GD.dateJa(d.date)],
      ["来場希望時間", GD.slotLabel(d.slot)],
      ["同伴人数", d.companions + "名"],
      ["イベント予約", d.eventIds.length ? d.eventIds.map(function (id) { var e = eventById(id); return e.type + "「" + e.title + "」 " + GD.eventWhen(e); }).join("／") : "なし（展示のみ）"],
      ["氏名", d.name], ["メールアドレス", d.email], ["電話番号", d.phone],
      ["個人情報の取扱い", "同意する"]
    ];
    var dl = $("confirmList");
    dl.textContent = "";
    rows.forEach(function (r) { dl.appendChild(el("div", {}, [el("dt", { text: r[0] }), el("dd", { text: r[1] })])); });
    $("submitError").hidden = true;
  }
  function renderDone(t) {
    done = true;
    var test = !GD.isProduction;
    $("doneTitle").textContent = test ? "デモ表示：予約は完了していません" : "予約が完了しました";
    $("doneSummary").textContent = "予約内容：展示（" + GD.dateJa(t.date) + " " + GD.slotLabel(t.slot) + "）" + ((t.eventIds || []).length ? " ＋ イベント（" + t.eventIds.map(function (id) { var e = eventById(id); return e ? e.type + "「" + e.title + "」 " + GD.eventWhen(e) : id; }).join("／") + "）" : "のみ（イベント予約なし）");
    $("doneLead").textContent = test
      ? (t.savedTo === "memory" ? "この端末では保存できないため、ページを閉じると内容は消えます。" : "入力内容はこのブラウザ内にのみ保存しました。") + "ギャラリーには送信されておらず、確認メールも送信されていません。"
      : t.mailSent ? "確認メールを送信しました。届かない場合は迷惑メールフォルダもご確認ください。"
        : "確認メールを送信できませんでした。予約番号とQRコードを保存してください。";
    var box = $("ticketBox");
    box.textContent = "";
    box.appendChild(GD.ticket(t));
    show("done", true);
  }

  /* ───── 空き状況 ───── */
  function loadAvailability() {
    $("availError").hidden = true;
    return Api.availability().then(function (a) {
      if (!a.ok) throw new Error(a.code);
      avail = a;
      $("notAccepting").hidden = a.accepting;
      $("toConfirm").disabled = !a.accepting;
      refresh();
    }).catch(function () {
      avail = null;
      $("availError").hidden = false;
      $("toConfirm").disabled = true;
      buildSlots("");
    });
  }

  var ERRORS = {
    DUPLICATE: ["email", "このメールアドレスは、同じ来場日ですでに予約されています。別の日を選ぶか、お問い合わせください。"],
    SLOT_FULL: ["slot", "選んだ時間帯は人数分の空きがなくなりました。別の時間帯を選んでください。"],
    EVENT_UNAVAILABLE: ["eventIds", "選んだイベントは受付できなくなりました。内容を確認してください。"],
    INVALID: [null, "入力内容を確認できませんでした。内容を見直してください。"],
    NOT_ACCEPTING: [null, "現在、予約を受け付けていません。"],
    BUSY: [null, "混み合っています。少し時間をおいて、もう一度お試しください。"]
  };
  function showSubmitError(m) { var p = $("submitError"); p.textContent = m; p.hidden = false; p.focus(); }

  function submit() {
    if (sending || done) return;
    sending = true;
    var btn = $("submitButton"), back = $("backButton"), label = btn.textContent;
    btn.disabled = back.disabled = true;
    btn.textContent = "送信中…";
    $("submitError").hidden = true;
    var d = data();
    d.phone = normalizePhone(d.phone);
    d.requestId = requestId;
    d.website = $("website").value; /* 迷惑送信対策の隠し項目 */
    Api.reserve(d).then(function (r) {
      if (r.ok) {
        var t = { reservationNo: r.reservationNo, token: r.token, date: r.date || d.date, slot: r.slot || d.slot, companions: r.companions === undefined ? d.companions : r.companions, eventIds: r.eventIds || d.eventIds, mailSent: !!r.mailSent, savedTo: r.savedTo };
        form.reset(); requestId = Api.newRequestId();
        GD.track("reserve_complete", { event_count: d.eventIds.length });
        renderDone(t);
        return;
      }
      var e = ERRORS[r.code] || [null, "予約を受け付けられませんでした。時間をおいてお試しください。"];
      if (!e[0]) { showSubmitError(e[1]); return; }
      show("input");
      loadAvailability().then(function () { setError(e[0], e[1]); focusField(e[0]); });
    }).catch(function () {
      /* 受付できたか不明。同じ requestId で再送すれば二重登録にならない */
      showSubmitError("通信エラーのため、予約できたかを確認できません。通信環境を確認して、内容を変えずにもう一度「この内容で予約する」を押してください（二重には登録されません）。");
    }).finally(function () {
      sending = false;
      btn.disabled = back.disabled = false;
      btn.textContent = label;
    });
  }

  /* ───── イベント ───── */
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (!$("stepConfirm").hidden) { submit(); return; }
    if (!validate()) return;
    renderConfirm();
    show("confirm", true);
  });
  $("backButton").addEventListener("click", function () { show("input", true); });
  $("retryButton").addEventListener("click", loadAvailability);
  $("restartButton").addEventListener("click", function () { done = false; $("reserveForm").hidden = false; refresh(""); show("input", true); loadAvailability(); });
  $("date").addEventListener("change", function () { setError("date", ""); buildSlots(""); });
  $("companions").addEventListener("change", function () { buildSlots($("slot").value); });
  $("eventOptions").addEventListener("change", function () { setError("eventIds", ""); syncDateLock(); buildSlots($("slot").value); });
  ["name", "email", "phone"].forEach(function (f) { $(f).addEventListener("input", function () { if (!$("err-" + f).hidden) setError(f, check(f, data())); }); });
  $("slot").addEventListener("change", function () { setError("slot", ""); });
  $("terms").addEventListener("change", function () { setError("terms", ""); });

  /* ───── 初期化 ───── */
  buildDates();
  buildCompanions();
  if (preselect && eventById(preselect)) { /* ?event=ev1 で開いた場合、受付できる時だけ選択済みにする */
    buildEvents([preselect]);
  } else buildEvents([]);
  buildSlots("");
  show("input");
  loadAvailability().then(function () {
    if (preselect && eventById(preselect) && eventState(eventById(preselect)).ok) {
      buildEvents([preselect]); syncDateLock(); buildSlots("");
    }
  });
})();
