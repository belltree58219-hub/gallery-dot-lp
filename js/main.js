/* 画面表示：開催情報、イベントカード、作家、FAQ、追従CTA */
(function () {
  "use strict";
  var C = window.GD_CONFIG, GD = window.GD, el = GD.el;
  var STATUS = { open: "受付中", few: "残りわずか", closed: "受付終了", soon: "準備中", check: "日程確認中" };
  GD.STATUS = STATUS;

  if (!GD.isProduction) document.getElementById("modeBanner").hidden = false;

  /* [要確認] 項目と基本情報の差し込み */
  var texts = {
    hours: C.open + "〜" + C.close,
    closed: C.exhibition.closedWeekdays.map(function (i) { return GD.WDJ[i] + "曜日"; }).join("・")
  };
  document.querySelectorAll("[data-info]").forEach(function (n) { n.textContent = GD.val(C.info[n.getAttribute("data-info")]); });
  document.querySelectorAll("[data-text]").forEach(function (n) { n.textContent = texts[n.getAttribute("data-text")]; });
  document.querySelectorAll("[data-date]").forEach(function (n) {
    var iso = C.exhibition[n.getAttribute("data-date")];
    n.textContent = "";
    n.appendChild(el("time", { datetime: iso }, [el("span", { class: "dates__num", text: GD.md(iso) }), el("span", { class: "dates__wd", text: GD.WD[GD.weekdayIndex(iso)] })]));
  });
  document.querySelectorAll("[data-venue]").forEach(function (n) {
    var k = n.getAttribute("data-venue");
    n.textContent = C.venue[k];
    if (n.tagName === "A") n.href = k === "tel" ? "tel:" + C.venue.tel.replace(/-/g, "") : "mailto:" + C.venue.email;
  });
  document.querySelectorAll("[data-map]").forEach(function (n) { n.href = C.mapUrl; });
  if (!C.benefitConfirmed) document.querySelectorAll("[data-benefit]").forEach(function (n) { n.remove(); });
  if (C.lineRemindAvailable) document.querySelectorAll("[data-remind]").forEach(function (n) { n.hidden = false; });

  /* イベントカード */
  var serverEvents = null;
  function statusOf(e) {
    if (!e.date) return "soon";
    if (e.hold) return "check"; /* 日程が会期と一致しない等で確認中。予約は受け付けない */
    if (e.date < GD.nowTokyo().date) return "closed";
    if (serverEvents && serverEvents[e.id]) return serverEvents[e.id].status;
    if (GD.isProduction) return "soon"; /* 本番はサーバーで確認できるまで受付しない */
    return e.testStatus || e.status;
  }
  GD.statusOf = statusOf;

  function renderEvents() {
    var list = document.getElementById("eventList");
    list.textContent = "";
    C.events.forEach(function (e) {
      var s = statusOf(e), bookable = s === "open" || s === "few";
      var timeText = e.start ? e.start + "〜" + (e.end || "") : GD.PENDING;
      var action;
      if (e.bookingKind === "none") {
        action = null; /* 予約不要のイベントには予約ボタンを出さない */
      } else if (bookable) {
        action = el("a", { class: "btn btn--event", href: "reserve.html?event=" + e.id, target: "_blank", rel: "noopener noreferrer", text: "このイベントを予約する" });
      } else {
        action = el("button", { type: "button", class: "btn btn--event", "data-event": e.id, disabled: true, text: "このイベントを予約する" });
      }
      var names = (e.speakers || []).join("、");
      var metaRows = [["時間", timeText], ["料金", GD.val(e.price)], e.capacity ? ["定員", e.capacity] : null, e.bookingShort ? ["予約", e.bookingShort] : null].filter(Boolean);
      var more = el("details", { class: "event__more" }, [
        el("summary", { text: "登壇者・時間・予約条件を見る" }),
        el("div", {}, [
          e.date ? el("p", {}, [el("strong", { text: "日時：" }), el("span", { text: GD.dateJa(e.date) + (e.start ? " " + e.start + "〜" + (e.end || "") : "") })]) : null,
          e.speakers && e.speakers.length ? el("p", {}, [
            el("strong", { text: (e.speakersLabel || "登壇者") + (e.speakersTentative ? "（例・確定前）" : "") + "：" }),
            e.speakersNote ? el("span", { text: e.speakersNote + "（例）／" }) : null,
            el("span", { text: names })
          ]) : null,
          e.booking ? el("p", {}, [el("strong", { text: "予約：" }), el("span", { text: e.booking })]) : null,
          e.hold ? el("p", { class: "event__hold", text: "※ 開催日が会期と一致していないため、日程確認中です。確定するまで予約は受け付けません。" }) : null
        ])
      ]);
      list.appendChild(el("li", { class: "event", id: "event-" + e.id }, [
        e.date
          ? el("time", { class: "event__date", datetime: e.date }, [el("span", { class: "event__md", text: GD.md(e.date) }), el("small", { text: e.date.slice(0, 4) + " " + GD.WD[GD.weekdayIndex(e.date)] })])
          : el("div", { class: "event__date event__date--tbd" }, [el("span", { class: "event__md", text: "日程" }), el("small", { text: "準備中" })]),
        el("div", { class: "event__main" }, [
          el("p", { class: "event__type", text: e.type || "イベント種別：" + GD.PENDING }),
          el("h3", { text: e.title ? "「" + e.title + "」" : "タイトル：" + GD.PENDING }),
          e.summary ? el("p", { class: "event__summary", text: e.summary }) : null,
          el("dl", { class: "event__meta" }, metaRows.map(function (r) { return el("div", {}, [el("dt", { text: r[0] }), el("dd", { text: r[1] })]); })),
          more
        ]),
        el("div", { class: "event__side" }, [
          e.bookingKind === "none" ? null : el("p", { class: "status status--" + s, text: STATUS[s] }), /* 予約不要のイベントには受付状況を出さない */
          action,
          s === "closed" ? el("a", { class: "textlink", href: "#schedule", text: "他のイベントを見る" }) : null
        ])
      ]));
    });
  }
  renderEvents();
  GD.updateEvents = function (events) { serverEvents = events; renderEvents(); };

  /* 作家 */
  var artistList = document.getElementById("artistList");
  C.artists.forEach(function (a) {
    var linked = (a.events || []).map(function (id) {
      var e = C.events.filter(function (x) { return x.id === id; })[0];
      return e ? el("a", { class: "textlink", href: "#event-" + id, text: "登壇：" + (e.title || e.type) }) : null;
    }).filter(Boolean);
    var sns = (a.sns || []).filter(function (x) { return /^https:\/\//.test(x.url); })
      .map(function (x) { return el("a", { class: "textlink", href: x.url, target: "_blank", rel: "noopener", text: x.label }); });
    var rows = [
      a.technique ? ["ジャンル", a.technique] : null,
      (a.works || []).length ? ["作品", (a.works || []).map(function (w) { return "《" + w.title + "》" + (w.year ? "（" + w.year + "）" : ""); }).join("／")] : null,
      a.highlight ? [a.highlightLabel || "概要", a.highlight] : null,
      a.note ? ["ご鑑賞", a.note] : null,
      linked.length ? ["登壇", linked] : null,
      sns.length ? ["SNS", sns] : null
    ].filter(Boolean);
    var works = (a.works || []).map(function (w) {
      var spec = [["制作年", w.year], ["素材・技法", w.medium], ["サイズ", w.size], ["所蔵", w.owner]].filter(function (r) { return r[1]; });
      return el("li", {}, [
        el("span", { class: "works__title", text: "《" + w.title + "》" }),
        el("dl", { class: "works__spec" }, spec.map(function (r) { return el("div", {}, [el("dt", { text: r[0] }), el("dd", { text: r[1] })]); }))
      ]);
    });
    artistList.appendChild(el("li", { class: "artist" }, [
      el("div", { class: "artist__img" + (a.ghost ? " artist__img--ghost" : "") }, [el("img", { src: a.image, width: a.w, height: a.h, loading: "lazy", decoding: "async", alt: a.alt || a.name + "の掲載作品画像" })].concat(
        a.ghost ? [1, 2].map(function (n) { return el("img", { class: "ghost ghost--" + n, src: a.image, alt: "", "aria-hidden": "true", loading: "lazy", decoding: "async" }); }) : [])),
      el("h3", { text: a.name }),
      el("dl", { class: "artist__meta" }, rows.map(function (r) {
        return el("div", {}, [el("dt", { text: r[0] }), el("dd", {}, typeof r[1] === "string" ? [r[1]] : r[1])]);
      })),
      works.length ? el("details", { class: "works" }, [el("summary", { text: "作品の詳細（素材・サイズ・所蔵）" }), el("ul", {}, works)]) : null
    ]));
  });

  /* 作家画像：ピントが合うように浮かび上がる（動きを減らす設定の人には出さない） */
  (function () {
    var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || !("IntersectionObserver" in window)) return;
    document.documentElement.classList.add("js-reveal");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.25 });
    artistList.querySelectorAll(".artist").forEach(function (li) { io.observe(li); });
    /* コンセプト画像・特典画像・ギャラリー写真：画面に入ったら浮かび上がる */
    var io2 = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io2.unobserve(en.target); }
      });
    }, { threshold: 0.15 });
    document.querySelectorAll("[data-reveal]").forEach(function (n) { io2.observe(n); });
  })();

  /* イベントの受付状況をサーバー（本番）から取得して反映。取得できなければ設定値のまま */
  if (window.GDApi && window.GDApi.availability) {
    window.GDApi.availability().then(function (a) { if (a && a.ok && a.events) GD.updateEvents(a.events); }).catch(function () { /* 表示は設定値のまま */ });
  }

  document.querySelectorAll("[data-flow]").forEach(function (n) { n.appendChild(GD.flow()); });
  GD.bindSocial(document);

  /* 予約ボタンは別タブの予約ページへ。万一属性が欠けても安全側に補う */
  document.querySelectorAll("a.js-cta").forEach(function (a) {
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
  });

  /* 主CTA計測 */
  document.querySelectorAll(".js-cta").forEach(function (a) {
    a.addEventListener("click", function () {
      GD.track("cta_click", { position: a.getAttribute("data-position") });
    });
  });

  /* 追従CTA：ヒーローCTAが画面上に出た後に表示。予約とフッターが見える間は隠す */
  var sticky = document.getElementById("stickyCta");
  if ("IntersectionObserver" in window) {
    var heroGone = false, visible = {};
    var update = function () { sticky.classList.toggle("is-visible", heroGone && !visible.reserve && !visible.footer); };
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      heroGone = !e.isIntersecting && e.boundingClientRect.top < 0;
      update();
    }).observe(document.getElementById("heroCta"));
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      update();
    });
    io.observe(document.getElementById("reserve"));
    io.observe(document.getElementById("footer"));
    /* 長距離のページ内移動で交差通知が来ない場合に備える */
    var cta = document.getElementById("heroCta"), queued = false;
    window.addEventListener("scroll", function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; heroGone = cta.getBoundingClientRect().bottom < 0; update(); });
    }, { passive: true });
  }
})();

/* FVスライド：作品を6秒ごとにクロスフェード（横スライドなし）。読み込み失敗の画像は順番から外す */
(function () {
  "use strict";
  var box = document.querySelector(".hero__visual");
  if (!box) return;
  var all = Array.prototype.slice.call(box.querySelectorAll(".hero__slide"));
  var slides = all.slice(), cur = 0, timer = null, INTERVAL = 6000;
  if (all.length < 2) return;

  function show(i) {
    slides.forEach(function (s, k) {
      var on = k === i;
      s.classList.toggle("is-active", on);
      s.setAttribute("aria-hidden", on ? "false" : "true");
    });
    cur = i;
  }
  function next() { if (slides.length > 1) show((cur + 1) % slides.length); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function start() {
    stop();
    if (slides.length > 1 && !document.hidden && !reduce) timer = setInterval(next, INTERVAL);
  }
  function drop(img) {
    var k = slides.indexOf(img);
    if (k < 0) return;
    var wasActive = k === cur;
    slides.splice(k, 1);
    img.classList.remove("is-active");
    if (!slides.length) return;
    if (k < cur) cur--;
    if (wasActive) show(cur % slides.length);
  }
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  all.forEach(function (img) {
    img.addEventListener("error", function () { drop(img); });
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) drop(img);
  });
  document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
  start();
})();
