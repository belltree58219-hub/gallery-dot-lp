/* 予約データの入出力。テストモード（ブラウザ内保存）と本番（GAS）を切り替える。
 * どちらも同じ形で結果を返す。
 *   availability() → { ok, accepting, slots:{ "日付 時刻": 残り人数 }, events:{ id:{ status, remaining } } }
 *   reserve(data)  → { ok:true, reservationNo, token, mailSent, … } または { ok:false, code }
 *   ticket(token)  → { ok:true, reservationNo, date, slot, companions, eventIds } または { ok:false, code }
 */
(function () {
  "use strict";
  var C = window.GD_CONFIG, GD = window.GD;
  var KEY = "gd_test_reservations_v1";
  var memory = [];

  function load() {
    try { var s = localStorage.getItem(KEY); return s ? JSON.parse(s) : []; } catch (e) { return memory; }
  }
  function store(list) {
    memory = list;
    try { localStorage.setItem(KEY, JSON.stringify(list)); return "browser"; } catch (e) { return "memory"; }
  }
  function randomHex(bytes) {
    var a = new Uint8Array(bytes);
    crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function testAvailability() {
    var list = load(), slots = {}, events = {};
    GD.openDates().forEach(function (d) {
      GD.slots().forEach(function (t) {
        var key = d + " " + t;
        var used = list.filter(function (r) { return r.date === d && r.slot === t; })
          .reduce(function (n, r) { return n + 1 + r.companions; }, 0);
        slots[key] = C.test.fullSlots.indexOf(key) > -1 ? 0 : Math.max(0, C.test.slotCapacity - used);
      });
    });
    C.events.forEach(function (e) {
      var used = list.filter(function (r) { return r.eventIds.indexOf(e.id) > -1; })
        .reduce(function (n, r) { return n + 1 + r.companions; }, 0);
      var remaining = Math.max(0, C.test.eventCapacity - used);
      var status = e.date ? (e.testStatus || e.status) : "soon";
      if (remaining === 0 && status !== "soon") status = "closed";
      events[e.id] = { status: status, remaining: remaining };
    });
    return { ok: true, accepting: true, slots: slots, events: events };
  }

  var test = {
    availability: function () { return Promise.resolve(testAvailability()); },
    reserve: function (d) {
      return wait(600).then(function () {
        var list = load();
        var same = list.filter(function (r) { return r.requestId === d.requestId; })[0];
        if (same) return Object.assign({ ok: true, mailSent: false }, same);
        var email = d.email.trim().toLowerCase();
        if (list.some(function (r) { return r.email === email && r.date === d.date; })) return { ok: false, code: "DUPLICATE" };
        var a = testAvailability(), party = 1 + d.companions;
        if (!(a.slots[d.date + " " + d.slot] >= party)) return { ok: false, code: "SLOT_FULL" };
        var bad = d.eventIds.some(function (id) {
          var ev = C.events.filter(function (e) { return e.id === id; })[0], s = a.events[id];
          return !ev || ev.date !== d.date || (s.status !== "open" && s.status !== "few") || s.remaining < party;
        });
        if (bad) return { ok: false, code: "EVENT_UNAVAILABLE" };
        var rec = Object.assign({}, d, {
          email: email,
          reservationNo: "TEST-" + d.date.slice(5).replace("-", "") + "-" + randomHex(3).toUpperCase(),
          token: randomHex(16),
          createdAt: new Date().toISOString()
        });
        list.push(rec);
        var where = store(list);
        return Object.assign({ ok: true, mailSent: false, savedTo: where }, rec);
      });
    },
    ticket: function (token) {
      var r = load().filter(function (x) { return x.token === token; })[0];
      return Promise.resolve(r ? Object.assign({ ok: true }, r) : { ok: false, code: "NOT_FOUND" });
    }
  };

  function request(url, options) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 30000);
    return fetch(url, Object.assign({ signal: ctrl.signal, redirect: "follow" }, options))
      .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
      .then(function (j) { if (!j || typeof j.ok !== "boolean") throw new Error("unexpected response"); return j; })
      .finally(function () { clearTimeout(timer); });
  }
  /* Content-Type を text/plain にすることで、GASが対応できないプリフライトを避ける */
  function post(body) {
    return request(C.gasUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) });
  }
  var production = {
    availability: function () { return request(C.gasUrl + "?action=availability&_=" + Date.now()); },
    reserve: function (d) { return post({ action: "reserve", data: d }); },
    ticket: function (token) { return post({ action: "ticket", token: token }); }
  };
  var closed = {
    availability: function () { return Promise.resolve({ ok: true, accepting: false, slots: {}, events: {} }); },
    reserve: function () { return Promise.resolve({ ok: false, code: "NOT_ACCEPTING" }); },
    ticket: function () { return Promise.resolve({ ok: false, code: "NOT_ACCEPTING" }); }
  };

  window.GDApi = GD.isProduction ? (GD.productionReady ? production : closed) : test;
  window.GDApi.newRequestId = function () { return randomHex(16); };
})();
