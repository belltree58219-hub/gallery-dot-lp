/* GALLERY DOT LP 設定ファイル
 * ここを書き換えるだけで、イベント情報・未確定項目・接続先を更新できます。
 * 値が null の項目は [要確認] です。画面には「詳細は準備中」と表示されます。推測で埋めないでください。
 * 曜日は日付から自動生成するため、入力欄はありません。
 */
window.GD_CONFIG = {
  /* ───── 接続設定 ───── */
  mode: "production",          // "test"（テスト表示・ブラウザ内保存） / "production"（本番）
  gasUrl: "https://script.google.com/macros/s/AKfycbxSxoLthj9KvS8j6QjtKZ2LVOuMjIEAKDM9XBYmQ7t9UDmS1l1fuLCEKn4pmsInYRK9/exec",            // [要確認] GASウェブアプリのURL（https://script.google.com/macros/s/…/exec）
  legalReady: true,     // privacy.html の本文を確定したら true（false の間は本番受付をしません）
  lineUrl: null,         // [要確認] LINE友だち追加URL（https://lin.ee/…）
  xUrl: null,            // [要確認] XアカウントURL（https://x.com/…）
  instagramUrl: null,    // [要確認] InstagramアカウントURL（https://www.instagram.com/…）
  siteUrl: null,         // [要確認] 公式サイトURL（https://…）
  lineRemindAvailable: false, // 前日リマインドを配信できる仕組みがある場合のみ true

  /* ───── 基本情報 ───── */
  exhibition: { start: "2026-12-10", end: "2026-12-26", closedWeekdays: [2] /* 0=日 … 2=火 */ },
  open: "12:00",
  close: "19:00",
  slotMinutes: 30,
  allowSameDay: true,    // [要確認] 当日のWeb予約を受け付けるか（開始時刻を過ぎた枠は常に選べません）
  maxCompanions: 2,
  venue: {
    name: "GALLERY DOT",
    area: "東京・神宮前",
    postal: "〒150-0001",
    address: "東京都渋谷区神宮前1-2-3 DOT BLDG 1F", // [要確認] 仮の番地でないか
    email: "info@gallery-dot.jp",
    tel: "03-0000-0000"                            // [要確認] 仮の番号でないか
  },
  mapUrl: "https://www.google.com/maps/search/?api=1&query=" +
          encodeURIComponent("東京都渋谷区神宮前1-2-3 DOT BLDG"),

  /* ───── [要確認] 項目 ───── */
  info: {
    admission: null,        // 入場料
    inputTime: null,        // 入力の目安（例：約○分）
    station: "JR原宿駅 東口より徒歩5分\n東京メトロ千代田線・副都心線 明治神宮前駅 5番出口より徒歩3分", // 最寄り駅
    entryMethod: null,      // 予約者の入場方法
    fullPolicy: null,       // 満席時の扱い
    walkIn: null,           // 当日参加の可否
    crowd: "会期中、混雑時は入場制限があります。", // 混雑について
    cancel: null,           // キャンセル方法
    benefitQuantity: null,  // 特典の数量・終了条件
    history: null,          // 10年の実績（3行以内）
    awards: null            // 受賞歴
  },

  /* 特典の条件が未確定に戻った場合は false にすると、特典表示がすべて隠れます */
  benefitConfirmed: true,

  /* ───── イベント ─────
   * status : "open"（受付中） / "few"（残りわずか） / "closed"（受付終了） / "soon"（準備中）
   * testStatus : テストモードでのみ使う状態
   * start / end : "HH:MM"
   * 本番では GAS スプレッドシート「イベント」の内容が受付判定に使われます。両方を更新してください。
   */
  events: [
    /* ※ 5件すべての開催日は、会期（2026-12-10〜12-26）内で確定しています（開催日順に並べています）。
     *   Light Trace（ev3）・Archive Body（ev5）は開始時刻のみ確定で、終了時刻は未定のため end は null です（「16:00〜」と表示）。
     *   日程が会期と一致しない等で保留にしたい場合は、そのイベントに hold: true を付けると「日程確認中」となり予約を受け付けません。
     * bookingKind : "required"（要事前予約） / "recommended"（予約推奨） / "none"（予約不要）
     * speakersTentative : true の間は「例・確定前」と表示します */
    { id: "ev1", date: "2026-12-12", type: "トークイベント", title: "AFTER IMAGE と、10年のキュレーション", start: "17:00", end: "18:15", price: null, capacity: "40名",
      speakersLabel: "登壇者", speakers: ["佐伯奈央（GALLERY DOT ディレクター / キュレーター）", "水野圭太（参加アーティスト）", "久保田ミオ（美術批評 / 編集）"],
      summary: "10周年企画「AFTER IMAGE」のテーマ背景、10年間で扱ってきた表現の変化、今回の展示で見てほしいポイントを語るオープニングトーク。",
      booking: "要事前予約。予約フォームの「参加希望イベント」で選択してお申し込みください。定員40名、着席優先、立ち見の可能性あり。", bookingKind: "required", bookingShort: "要事前予約",
      status: "soon", testStatus: "open" },
    { id: "ev3", date: "2026-12-13", type: "ライブパフォーマンス", title: "AFTER IMAGE / Light Trace", start: "16:00", end: null, price: null, capacity: "30名",
      speakersLabel: "出演", speakers: ["NOA ISHIKAWA（光 / 空間パフォーマンス）", "KEN OTOMO（サウンド）"],
      summary: "光の残像と音の反復をテーマにした、展示空間連動型のライブパフォーマンス。通常展示とは異なる照明演出の中で実施。",
      booking: "要事前予約。定員30名。安全管理のため時間帯別入場制。未就学児は保護者同伴。", bookingKind: "required", bookingShort: "要事前予約",
      status: "soon", testStatus: "open" },
    { id: "ev2", date: "2026-12-19", type: "トークイベント", title: "記憶・物質・イメージの残り方", start: "18:00", end: "19:00", price: null, capacity: "35名",
      speakersLabel: "登壇者", speakers: ["森本紗英（参加アーティスト）", "高橋凌（建築家 / 空間ディレクター）", "司会：佐伯奈央（GALLERY DOT）"],
      summary: "作品制作における素材選び、空間体験、鑑賞者の記憶に残る表現についてクロストーク形式で実施。",
      booking: "要事前予約。定員35名。展示来場予約者優先。空席がある場合のみ当日受付あり。", bookingKind: "required", bookingShort: "要事前予約",
      status: "soon", testStatus: "open" },
    { id: "ev4", date: "2026-12-20", type: "トークイベント", title: "若手作家が語る“AFTER IMAGE”", start: "16:00", end: "17:00", price: null, capacity: "50名",
      speakersLabel: "登壇者", speakersNote: "参加アーティスト3名によるリレートーク", speakers: ["山城遥", "小林新", "Chen Rui"], speakersTentative: true,
      summary: "出展作家自身が、自作における“残像”の捉え方や制作過程を短編プレゼン形式で紹介。来場者とのQ&Aあり。",
      booking: "予約推奨（当日参加可）。定員50名。混雑時は予約者優先。", bookingKind: "recommended", bookingShort: "予約推奨（当日参加可）",
      status: "soon", testStatus: "open" },
    { id: "ev5", date: "2026-12-26", type: "ライブパフォーマンス", title: "Archive Body", start: "16:00", end: null, price: null, capacity: null,
      speakersLabel: "出演", speakers: ["牧村澪（パフォーマー / 振付）", "映像参加：井上湊"],
      summary: "身体と記憶、展示空間内の移動と痕跡をテーマにした短編パフォーマンス。鑑賞者の導線も作品体験の一部として設計。",
      booking: "予約不要 / 当日観覧可。ただし混雑時は入場制限の可能性あり。", bookingKind: "none", bookingShort: "予約不要・当日観覧可",
      status: "soon" }
  ],


  /* ───── 作家 ─────
   * name は画像ファイル名からの仮表記です。[要確認] 正式表記・読み
   * events : 登壇イベントID（例 ["ev1"]）  sns : [{ label:"X", url:"https://…" }]
   */
  artists: [
    { name: "折原 柚衣（Yui Orihara）", image: "assets/img/artist-orihara.webp", w: 900, h: 600, alt: "折原 柚衣《Afterglow #07》（左）と《Blind Spot》（右）の掲載作品画像",
      technique: "光学プリント／残像表現", highlightLabel: "テーマ", highlight: "微光下での長秒露光／視覚の遅延を写真上に定着",
      works: [
        { title: "Afterglow #07", year: "2026", medium: "ラムダプリント＋UVレジン", size: "100×140", owner: "作家蔵" },
        { title: "Blind Spot", year: "2024", medium: "ピグメントプリント", size: "80×120", owner: "個人蔵（東京）" }
      ], events: [], sns: [] },
    { name: "佐伯 凛", image: "assets/img/artist-saeki.webp", w: 900, h: 1350, alt: "佐伯 凛《weave_ghost 3》の掲載作品画像",
      technique: "デジタル織物（テキスタイル×生成アルゴリズム）", highlightLabel: "概要", highlight: "アルゴリズム生成した残像パターンを実布に織り戻すプロジェクト。",
      works: [
        { title: "weave_ghost 3", year: "2026", medium: "ジャカード織（シルク/和紙）", size: "180×90", owner: "個人蔵" }
      ], events: [], sns: [] },
    { name: "境 直斗", image: "assets/img/artist-sakai.webp", w: 900, h: 600, alt: "境 直斗《After Silence》の掲載作品画像",
      technique: "サウンド・インスタレーション", highlightLabel: "概要", highlight: null,
      note: "ギャラリールームBにて、入場10名まで・15分入替。撮影不可。",
      works: [
        { title: "After Silence", year: "2026", medium: "定在波スピーカー・テープループ", size: "可変", owner: null }
      ], events: [], sns: [] },
    { name: "Hanna K.（韓・在ベルリン）", image: "assets/img/artist-hanna.webp", w: 900, h: 1350, ghost: true, alt: "Hanna K.《Residual Bodies》の掲載作品画像",
      technique: "版画／モノタイプ", highlightLabel: "概要", highlight: "身体の動きを一版に重ね刷りして生む多重像。",
      works: [
        { title: "Residual Bodies", year: "2023", medium: "モノタイプ＋グラファイト", size: "70×100", owner: "作家蔵" }
      ], events: [], sns: [] },
    { name: "NORI（野里 直）", image: "assets/img/artist-nori.webp", w: 900, h: 1350, alt: "NORI《Echo Pendulum》の掲載作品画像",
      technique: "キネティック彫刻", highlightLabel: "概要", highlight: "作品は周期的に揺れるアームが残像の軌跡をレーザーで空間描画。",
      works: [
        { title: "Echo Pendulum", year: "2025", medium: "ステンレス・磁石・モーター", size: "W120×D80×H210", owner: "GALLERY DOT 蔵" }
      ], events: [], sns: [] }
  ],


  /* ───── テストモード専用（本番では使いません） ───── */
  test: { slotCapacity: 4, fullSlots: ["2026-12-12 13:00"], eventCapacity: 20 }
};
