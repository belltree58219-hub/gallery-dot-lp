/* 予約フォーム：入力 → 確認 → 完了（1予約 = 1日） */
(function () {
  "use strict";
  var C = window.GD_CONFIG, GD = window.GD, Api = window.GDApi, el = GD.el;
  var DRAFT = "gd_draft_v1", DONE = "gd_done_v1";
  var form = document.getElementById("reserveForm");
  var $ = function (id) { return document.getElementById(id); };
  var avail = null, availError = false, sending = false, attempted = false, started = false, requestId = null, done = false;

  function sget(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }
  function sset(k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できない環境では画面上の値のみ保持 */ } }

  /* ───── 入力値 ───── */
  function checked(name) { return Array.prototype.map.call(form.querySelectorAll('input[name="' + name + '"]:checked'), function (i) { return i.value; }); }
  function data() {
    var type = checked("visitType")[0] || "";
    return {
      visitType: type,
      eventIds: type === "event" ? checked("eventIds") : [],
      date: $("date").value,
      slot: checked("slot")[0] || "",
      companions: Number(checked("companions")[0] || 0),
      name: $("name").value.trim(),
      email: $("email").value.trim(),
      phone: $("phone").value.trim(),
      lineConsent: $("lineConsent").checked,
      terms: $("terms").checked
    };
  }
  function saveDraft() { var d = data(); d.requestId = requestId; d.attempted = attempted; sset(DRAFT, d); }

  function eventById(id) { return C.events.filter(function (e) { return e.id === id; })[0]; }
  function bookable(e) {
    var s = GD.statusOf(e);
    if (s !== "open" && s !== "few") return false;
    var a = avail && avail.events[e.id];
    return !a || a.remaining === null || a.remaining === undefined || a.remaining >= 1 + data().companions;
  }

  /* ───── 動的な選択肢 ───── */
  function buildEvents(selected) {
    var box = $("eventOptions");
    box.textContent = "";
    C.events.forEach(function (e) {
      var ok = bookable(e), s = GD.statusOf(e);
      var label = (e.date ? GD.md(e.date) + "（" + GD.WDJ[GD.weekdayIndex(e.date)] + "）" : "日程準備中　") + (e.type || "イベント（詳細は準備中）");
      var state = GD.STATUS[s] + (!ok && (s === "open" || s === "few") ? "（人数分の空きなし）" : "");
      box.appendChild(el("label", { class: "choice choice--event" + (ok ? "" : " is-disabled") }, [
        el("input", { type: "checkbox", name: "eventIds", value: e.id, disabled: !ok, checked: ok && selected.indexOf(e.id) > -1 }),
        el("span", {}, [el("span", { text: label }), e.title ? el("span", { class: "choice__title", text: "「" + e.title + "」" }) : null,
          el("span", { class: "choice__state status status--" + s, text: state })])
      ]));
    });
  }

  function buildSlots(selected) {
    var box = $("slotOptions"), date = $("date").value, now = GD.nowTokyo(), party = 1 + data().companions;
    box.textContent = "";
    if (!date) { box.appendChild(el("p", { class: "hint", text: "先に来場日を選んでください。" })); return; }
    if (!avail) { box.appendChild(el("p", { class: "hint", text: availError ? "空き状況を取得できませんでした。" : "空き状況を確認しています…" })); return; }
    var any = false;
    GD.slots().forEach(function (t) {
      var left = avail.slots[date + " " + t];
      var past = date === now.date && t <= now.time;
      var full = !(left >= party);
      var ok = !past && !full;
      any = any || ok;
      box.appendChild(el("label", { class: "slot" + (ok ? "" : " is-disabled") }, [
        el("input", { type: "radio", name: "slot", value: t, disabled: !ok, checked: ok && selected === t, "aria-label": GD.slotLabel(t) + (past ? " 受付終了" : full ? (left > 0 ? " 人数分の空きなし" : " 満枠") : "") }),
        el("span", {}, [el("span", { text: t }), past ? el("small", { text: "終了" }) : full ? el("small", { text: left > 0 ? "空き不足" : "満枠" }) : null])
      ]));
    });
    if (!any) box.appendChild(el("p", { class: "hint", text: "この日は選べる時間帯がありません。別の日をお選びください。" }));
  }

  function buildDates() {
    var sel = $("date"), now = GD.nowTokyo();
    GD.openDates().forEach(function (d) {
      if (d < now.date || (!C.allowSameDay && d === now.date)) return;
      sel.appendChild(el("option", { value: d, text: GD.dateJa(d) }));
    });
    if (sel.options.length === 1) sel.options[0].textContent = "受付できる日がありません";
  }

  /* イベントを選ぶと来場日はその日に固定する */
  function syncDateLock() {
    var ids = data().eventIds, ev = ids.length ? eventById(ids[0]) : null, sel = $("date");
    Array.prototype.forEach.call(sel.options, function (o) { o.disabled = !!ev && o.value !== ev.date; });
    if (ev) sel.value = ev.date;
    $("dateHint").textContent = ev ? "選択中のイベントの開催日に固定されています。" : "火曜休館。1回の予約につき1日です。";
  }

  function warnings() {
    var d = data(), msgs = [], evs = d.eventIds.map(eventById);
    for (var i = 0; i < evs.length; i++) for (var j = i + 1; j < evs.length; j++) {
      var a = evs[i], b = evs[j];
      if (a.start && a.end && b.start && b.end && a.start < b.end && b.start < a.end)
        msgs.push("「" + a.title + "」と「" + b.title + "」は開催時間が重なっています。");
    }
    evs.forEach(function (e) {
      if (e.start && d.slot && d.slot > e.start) msgs.push("選んだ時間帯は「" + e.title + "」の開始時刻（" + e.start + "）より後です。");
      else if (!e.start) msgs.push("「" + e.title + "」の開始時刻は準備中です。");
    });
    var box = $("eventWarning");
    box.textContent = msgs.join(" ");
    box.hidden = !msgs.length;
  }

  function refresh(keep) {
    var d = data();
    var type = d.visitType;
    var anyEvent = C.events.some(function (e) { var s = GD.statusOf(e); return s === "open" || s === "few"; });
    var eventRadio = form.querySelector('input[name="visitType"][value="event"]');
    var unavailable = !anyEvent && !!avail; /* 空き状況の取得前は選択を変えない */
    eventRadio.disabled = unavailable;
    eventRadio.closest("label").classList.toggle("is-disabled", unavailable);
    $("eventUnavailable").hidden = !unavailable;
    if (unavailable && type === "event") { form.querySelector('input[name="visitType"][value="exhibition"]').checked = true; type = "exhibition"; }
    $("eventField").hidden = type !== "event";
    buildEvents(keep ? keep.eventIds : d.eventIds);
    syncDateLock();
    buildSlots(keep ? keep.slot : d.slot);
    warnings();
  }

  /* ───── 検証 ───── */
  var FIELDS = ["visitType", "eventIds", "date", "slot", "companions", "name", "email", "phone", "terms"];
  function setError(field, msg) {
    var p = $("err-" + field);
    if (!p) return;
    p.textContent = msg || "";
    p.hidden = !msg;
    var wrap = p.closest(".field");
    wrap.classList.toggle("has-error", !!msg);
    wrap.querySelectorAll("input, select").forEach(function (i) {
      if (msg) i.setAttribute("aria-invalid", "true"); else i.removeAttribute("aria-invalid");
    });
  }
  function check(field, d) {
    switch (field) {
      case "visitType": return d.visitType ? "" : "来場区分を選んでください。";
      case "eventIds": return d.visitType === "event" && !d.eventIds.length ? "参加するイベントを1つ以上選んでください。" : "";
      case "date": return d.date ? "" : "来場日を選んでください。";
      case "slot": return d.slot ? "" : "来場時間帯を選んでください。";
      case "name": return !d.name ? "氏名を入力してください。" : d.name.length > 50 ? "氏名は50文字以内で入力してください。" : /https?:|www\./i.test(d.name) ? "氏名にURLは入力できません。" : "";
      case "email":
        if (!d.email) return "メールアドレスを入力してください。";
        return d.email.length <= 254 && /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(d.email) && !/\.\.|^\.|\.@/.test(d.email) ? "" : "メールアドレスの形式を確認してください（例：name@example.com）。";
      case "phone":
        if (!d.phone) return "電話番号を入力してください。";
        var n = normalizePhone(d.phone);
        return /^(0\d{9,10}|\+\d{9,15})$/.test(n) ? "" : "電話番号は10〜11桁で入力してください（ハイフン可）。";
      case "terms": return d.terms ? "" : "個人情報の取扱いと利用規約への同意が必要です。";
      default: return "";
    }
  }
  function normalizePhone(s) {
    return s.replace(/[０-９＋]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[\s\-ー－‐−()（）]/g, "");
  }
  function validate() {
    var d = data(), first = null;
    FIELDS.forEach(function (f) {
      var m = check(f, d);
      setError(f, m);
      if (m && !first) first = f;
    });
    if (first) focusField(first);
    return !first;
  }
  function focusField(f) {
    var wrap = $("err-" + f).closest(".field");
    var target = wrap.querySelector("input:not(:disabled), select");
    wrap.scrollIntoView({ block: "center" });
    if (target) target.focus({ preventScroll: true });
  }

  /* ───── 画面切り替え ───── */
  function show(step, focus) {
    $("stepInput").hidden = step !== "input";
    $("stepConfirm").hidden = step !== "confirm";
    $("stepDone").hidden = step !== "done";
    var order = ["input", "confirm", "done"];
    document.querySelectorAll("#progress li").forEach(function (li, i) {
      var cur = order[i] === step;
      li.classList.toggle("is-current", cur);
      li.classList.toggle("is-past", i < order.indexOf(step));
      if (cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    if (focus) {
      $("progress").scrollIntoView({ block: "start" });
      var h = $({ input: "stepInput", confirm: "stepConfirm", done: "stepDone" }[step]).querySelector("h3");
      if (h) h.focus({ preventScroll: true });
    }
  }

  function renderConfirm() {
    var d = data();
    var rows = [
      ["来場区分", d.visitType === "event" ? "展示＋イベント" : "展示のみ"],
      d.visitType === "event" ? ["イベント", d.eventIds.map(function (id) { var e = eventById(id); return e.type + "「" + e.title + "」"; }).join("／")] : null,
      ["来場日", GD.dateJa(d.date)], ["時間帯", GD.slotLabel(d.slot)], ["同伴人数", d.companions + "名"],
      ["氏名", d.name], ["メールアドレス", d.email], ["電話番号", d.phone],
      ["LINE配信", d.lineConsent ? "同意する" : "同意しない"], ["個人情報・利用規約", "同意する"]
    ].filter(Boolean);
    var dl = $("confirmList");
    dl.textContent = "";
    rows.forEach(function (r) { dl.appendChild(el("div", {}, [el("dt", { text: r[0] }), el("dd", { text: r[1] })])); });
    $("submitError").hidden = true;
  }

  function renderDone(t, focus) {
    done = true;
    var test = !GD.isProduction;
    $("doneTitle").textContent = test ? "テスト表示：予約は完了していません" : "予約が完了しました";
    $("doneLead").textContent = test
      ? (t.savedTo === "memory" ? "この端末では保存できないため、ページを閉じると内容は消えます。" : "入力内容はこのブラウザ内にのみ保存しました。") + "ギャラリーには送信されず、メールも届きません。"
      : t.mailSent ? "確認メールを送信しました。届かない場合は迷惑メールフォルダもご確認ください。"
        : "確認メールを送信できませんでした。この画面のQRコードを保存してください。";
    var box = $("ticketBox");
    box.textContent = "";
    box.appendChild(GD.ticket(t));
    if (t.token) box.appendChild(el("p", { class: "ticket__url" }, [el("a", { class: "textlink", href: "ticket.html#t=" + t.token, text: "予約内容とQRコードを再表示するページ" })]));
    show("done", focus);
  }

  /* ───── 空き状況 ───── */
  function loadAvailability() {
    availError = false;
    $("availError").hidden = true;
    return Api.availability().then(function (a) {
      if (!a.ok) throw new Error(a.code);
      avail = a;
      GD.updateEvents(a.events);
      var closed = !a.accepting;
      $("notAccepting").hidden = !closed;
      $("toConfirm").disabled = closed;
      refresh(restoreOnce);
      restoreOnce = null;
    }).catch(function () {
      avail = null; availError = true;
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

  function submit() {
    if (sending || done) return;
    sending = true;
    var btn = $("submitButton"), back = $("backButton");
    btn.disabled = back.disabled = true;
    btn.textContent = "送信中…";
    $("submitError").hidden = true;
    var d = data();
    d.phone = normalizePhone(d.phone);
    d.requestId = requestId;
    d.website = $("website").value; /* 迷惑送信対策の隠し項目 */
    attempted = true; saveDraft();
    Api.reserve(d).then(function (r) {
      if (r.ok) {
        var t = { reservationNo: r.reservationNo, token: r.token, date: r.date || d.date, slot: r.slot || d.slot, companions: r.companions === undefined ? d.companions : r.companions, eventIds: r.eventIds || d.eventIds, mailSent: !!r.mailSent, savedTo: r.savedTo };
        sset(DRAFT, null); sset(DONE, t);
        form.reset(); requestId = Api.newRequestId(); attempted = false;
        history.replaceState({ gd: "done" }, "", location.pathname + location.search + "#reserve");
        GD.track("reserve_complete", { visit_type: d.visitType, event_count: d.eventIds.length });
        renderDone(t, true);
        loadAvailability();
        return;
      }
      var e = ERRORS[r.code] || [null, "予約を受け付けられませんでした。時間をおいてお試しください。"];
      if (!e[0]) { showSubmitError(e[1]); return; }
      history.replaceState({ gd: "input" }, "");
      show("input");
      loadAvailability().then(function () { setError(e[0], e[1]); focusField(e[0]); });
    }).catch(function () {
      /* 受付できたか不明。同じ requestId で再送すれば二重登録にならない */
      showSubmitError("通信エラーのため、予約できたかを確認できません。通信環境を確認して、内容を変えずにもう一度「この内容で予約する」を押してください（二重には登録されません）。");
    }).finally(function () {
      sending = false;
      btn.disabled = back.disabled = false;
      btn.textContent = submitLabel;
    });
  }
  function showSubmitError(m) { var p = $("submitError"); p.textContent = m; p.hidden = false; p.focus(); }

  /* ───── 初期化 ───── */
  var submitLabel = GD.isProduction ? "この内容で予約する" : "この内容でテスト送信する";
  $("submitButton").textContent = submitLabel;
  $("formTestNote").hidden = GD.isProduction;
  buildDates();

  var saved = sget(DRAFT), restoreOnce = null;
  requestId = (saved && saved.requestId) || Api.newRequestId();
  attempted = !!(saved && saved.attempted);
  if (saved) {
    ["visitType", "companions"].forEach(function (n) {
      var i = form.querySelector('input[name="' + n + '"][value="' + saved[n] + '"]');
      if (i) i.checked = true;
    });
    ["name", "email", "phone", "date"].forEach(function (k) { $(k).value = saved[k] || ""; });
    $("lineConsent").checked = !!saved.lineConsent;
    $("terms").checked = !!saved.terms;
    restoreOnce = { eventIds: saved.eventIds || [], slot: saved.slot || "" };
  }
  refresh(restoreOnce);

  var last = sget(DONE);
  if (last) renderDone(last); else show("input");
  loadAvailability();

  /* イベントカードから：該当イベントを選んだ状態でフォームへ */
  GD.selectEvent = function (id) {
    var ev = eventById(id);
    if (!ev || !bookable(ev)) return;
    if (done) restart();
    if (attempted) { attempted = false; requestId = Api.newRequestId(); }
    var keep = data().eventIds.filter(function (x) { return eventById(x).date === ev.date; });
    if (keep.indexOf(id) === -1) keep.push(id);
    var dateChanged = $("date").value !== ev.date, slot = dateChanged ? "" : data().slot;
    form.querySelector('input[name="visitType"][value="event"]').checked = true;
    $("date").value = ev.date;
    refresh({ eventIds: keep, slot: slot });
    setError("visitType"); setError("eventIds"); setError("date");
    saveDraft();
    history.replaceState({ gd: "input" }, "", location.pathname + location.search + "#reserve");
    show("input");
    GD.track("event_select", { event_id: id });
    var input = form.querySelector('input[name="eventIds"][value="' + id + '"]');
    $("eventField").scrollIntoView({ block: "start" });
    input.focus({ preventScroll: true });
  };

  function onChange(ev) {
    var t = ev.target;
    if (!started) { started = true; GD.track("form_start"); }
    /* 送信後に内容を変えた場合は、別の申込みとして扱う */
    if (attempted) { attempted = false; requestId = Api.newRequestId(); }
    if (ev.type === "change") {
      if (t.name === "eventIds" && t.checked) {
        var date = eventById(t.value).date, removed = false;
        form.querySelectorAll('input[name="eventIds"]:checked').forEach(function (i) {
          if (eventById(i.value).date !== date) { i.checked = false; removed = true; }
        });
        $("eventNotice").hidden = !removed;
        GD.track("event_select", { event_id: t.value });
      }
      if (["visitType", "eventIds", "date", "companions", "slot"].indexOf(t.name) > -1) {
        var focusName = t.name, focusValue = t.value;
        refresh();
        var again = Array.prototype.filter.call(form.elements, function (i) { return i.name === focusName && (i.value === focusValue || i.tagName === "SELECT"); })[0];
        if (again) again.focus({ preventScroll: true });
      }
    }
    if (t.name && FIELDS.indexOf(t.name) > -1 && $("err-" + t.name) && !$("err-" + t.name).hidden) setError(t.name, check(t.name, data()));
    saveDraft();
  }
  form.addEventListener("input", onChange);
  form.addEventListener("change", onChange);
  ["name", "email", "phone"].forEach(function (f) {
    $(f).addEventListener("blur", function () { if ($(f).value) setError(f, check(f, data())); });
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!$("stepInput").hidden) {
      if ($("toConfirm").disabled || !validate()) return;
      renderConfirm();
      history.pushState({ gd: "confirm" }, "", location.pathname + location.search + "#reserve");
      show("confirm", true);
    } else if (!$("stepConfirm").hidden) submit();
  });
  $("backButton").addEventListener("click", function () {
    if (history.state && history.state.gd === "confirm") history.back(); else show("input", true);
  });
  window.addEventListener("popstate", function (e) {
    if (done) { show("done"); return; }
    if (sending) { history.pushState({ gd: "confirm" }, ""); return; }
    if (e.state && e.state.gd === "confirm" && validate()) { renderConfirm(); show("confirm", true); }
    else if (!$("stepConfirm").hidden) show("input", true);
  });
  function restart() {
    done = false; started = false; sset(DONE, null);
    form.reset(); refresh();
    FIELDS.forEach(function (f) { setError(f); });
    show("input", true);
  }
  $("restartButton").addEventListener("click", restart);
  $("retryButton").addEventListener("click", loadAvailability);
})();
