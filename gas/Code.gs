/**
 * GALLERY DOT 来場予約 API（Google Apps Script）
 * 新しいスプレッドシートの「拡張機能 > Apps Script」に貼り付けて使います。
 * ※ 別のLPで使っているスプレッドシートやデプロイには上書きしないでください。
 * 手順は README.md を参照。
 */
var RULES = {
  start: '2026-12-10', end: '2026-12-26', closedWeekdays: [2], // 火曜
  open: '12:00', close: '19:00', slotMinutes: 30,
  allowSameDay: true, maxCompanions: 2, maxPostsPerMinute: 30
};
var VENUE = '〒150-0001 東京都渋谷区神宮前1-2-3 DOT BLDG 1F';
var CONTACT = 'info@gallery-dot.jp / 03-0000-0000';
var SHEET = { res: '予約', events: 'イベント', slots: '枠調整', settings: '設定' };
var RES_HEAD = ['予約番号', '受付日時', '状態', '来場日', '時間帯', '同伴人数', 'イベントID', '氏名', 'メール', '電話番号', 'LINE配信同意', '規約同意', 'メール送信', 'チェックイン日時', '特典引換', '備考', 'requestId', 'token'];
var STATUS = { '受付中': 'open', '残りわずか': 'few', '受付終了': 'closed', '準備中': 'soon' };

/** 最初に一度だけ実行。既存のシートは変更しません。 */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  assertNoForeignSheets_(ss);
  create_(ss, SHEET.res, [RES_HEAD]);
  create_(ss, SHEET.events, [
    ['ID', '開催日', '種別', 'タイトル', '開始', '終了', '状態', '定員'],
    // ※ 開催日・時刻は確定済み（ev3・ev5は開始16:00のみ、終了は未定）。ev1〜ev4は「受付中」。ev5（Archive Body）は予約不要のため「準備中」のまま（予約フォームには出ません）。定員は「設定」シートの「受付」が「受付」で、枠の定員が入るまで有効になりません。
    ['ev1', '2026-12-12', 'トークイベント', 'AFTER IMAGE と、10年のキュレーション', '17:00', '18:15', '受付中', 40],
    ['ev2', '2026-12-19', 'トークイベント', '記憶・物質・イメージの残り方', '18:00', '19:00', '受付中', 35],
    ['ev3', '2026-12-13', 'ライブパフォーマンス', 'AFTER IMAGE / Light Trace', '16:00', '', '受付中', 30],
    ['ev4', '2026-12-20', 'トークイベント', '若手作家が語る“AFTER IMAGE”', '16:00', '17:00', '受付中', 50],
    ['ev5', '2026-12-26', 'ライブパフォーマンス', 'Archive Body', '', '', '準備中', '']
  ]);
  create_(ss, SHEET.slots, [['来場日', '時間帯（開始）', '定員（0で満枠）']]);
  create_(ss, SHEET.settings, [
    ['項目', '値', '説明'],
    ['受付', '停止', '「受付」にすると予約を受け付けます'],
    ['枠の定員', '', '30分枠ごとの人数（同伴者を含む）。空欄の間は受け付けません'],
    ['チケットページURL', '', '例 https://ユーザー名.github.io/リポジトリ名/ticket.html'],
    ['地図URL', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('東京都渋谷区神宮前1-2-3 DOT BLDG'), ''],
    ['返信先メール', 'info@gallery-dot.jp', '確認メールの返信先']
  ]);
}
/** 別のLPなどで使っている同名シートがあれば、何も作らずに中止する */
function assertNoForeignSheets_(ss) {
  var heads = {};
  heads[SHEET.res] = RES_HEAD;
  heads[SHEET.events] = ['ID', '開催日', '種別', 'タイトル', '開始', '終了', '状態', '定員'];
  heads[SHEET.slots] = ['来場日', '時間帯（開始）', '定員（0で満枠）'];
  heads[SHEET.settings] = ['項目', '値', '説明'];
  Object.keys(heads).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) return;
    var first = sh.getRange(1, 1, 1, heads[name].length).getDisplayValues()[0];
    if (first.join('|') !== heads[name].join('|')) {
      throw new Error('同名で列構成の違うシートがあります: ' + name + '。新しいスプレッドシートを使ってください。');
    }
  });
}
function create_(ss, name, rows) {
  if (ss.getSheetByName(name)) return;
  var sh = ss.insertSheet(name);
  sh.getRange(1, 1, sh.getMaxRows(), rows[0].length).setNumberFormat('@');
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sh.setFrozenRows(1);
}

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.action === 'availability') return json_(availability_());
    return json_({ ok: false, code: 'INVALID' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, code: 'ERROR' });
  }
}
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'reserve') return json_(reserve_(body.data || {}));
    if (body.action === 'ticket') return json_(ticket_(body.token));
    return json_({ ok: false, code: 'INVALID' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, code: 'ERROR' });
  }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ───── 読み込み ───── */
function sheet_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('シートがありません: ' + name + '（setup を実行してください）');
  return sh;
}
function rows_(name) { return sheet_(name).getDataRange().getDisplayValues().slice(1); }
function settings_() {
  var o = {};
  rows_(SHEET.settings).forEach(function (r) { o[r[0]] = String(r[1]).trim(); });
  return o;
}
function normDate_(s) {
  var m = String(s).trim().match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
  return m ? m[1] + '-' + pad_(m[2]) + '-' + pad_(m[3]) : '';
}
function normTime_(s) {
  var m = String(s).trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? pad_(m[1]) + ':' + m[2] : '';
}
function pad_(n) { return ('0' + n).slice(-2); }
function count_(s) { s = String(s).trim(); return /^\d+$/.test(s) ? Number(s) : null; }
function reservations_() {
  return rows_(SHEET.res).map(function (r) {
    return {
      no: r[0], status: r[2].trim(), date: normDate_(r[3]), slot: normTime_(r[4]), companions: Number(r[5]) || 0,
      eventIds: r[6] ? r[6].split(',') : [], email: r[8].replace(/^'/, '').trim().toLowerCase(),
      mail: r[12], requestId: r[16], token: r[17]
    };
  });
}
function now_() {
  var s = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
  return { date: s.slice(0, 10), time: s.slice(11) };
}
function slotTimes_() {
  var out = [], toMin = function (t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); };
  for (var m = toMin(RULES.open); m + RULES.slotMinutes <= toMin(RULES.close); m += RULES.slotMinutes) out.push(pad_(Math.floor(m / 60)) + ':' + pad_(m % 60));
  return out;
}
function openDates_() {
  var out = [];
  for (var d = new Date(RULES.start + 'T12:00:00+09:00'); d <= new Date(RULES.end + 'T12:00:00+09:00'); d = new Date(d.getTime() + 864e5)) {
    var wd = d.getUTCDay(); // 日本時間の正午はUTCでも同じ日付
    if (RULES.closedWeekdays.indexOf(wd) === -1) out.push(Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy-MM-dd'));
  }
  return out;
}
/** 空き状況。個人情報は含めない。 */
function state_(list) {
  var set = settings_(), cap = count_(set['枠の定員'] || ''), override = {}, used = {}, evUsed = {};
  rows_(SHEET.slots).forEach(function (r) {
    var c = count_(r[2]);
    if (c !== null) override[normDate_(r[0]) + ' ' + normTime_(r[1])] = c;
  });
  list.forEach(function (r) {
    if (r.status === 'キャンセル') return;
    var n = 1 + r.companions, k = r.date + ' ' + r.slot;
    used[k] = (used[k] || 0) + n;
    r.eventIds.forEach(function (id) { evUsed[id] = (evUsed[id] || 0) + n; });
  });
  var accepting = set['受付'] === '受付' && cap !== null;
  var slots = {};
  openDates_().forEach(function (d) {
    slotTimes_().forEach(function (t) {
      var k = d + ' ' + t, c = override.hasOwnProperty(k) ? override[k] : cap;
      slots[k] = accepting ? Math.max(0, c - (used[k] || 0)) : 0;
    });
  });
  var events = {}, dates = {};
  rows_(SHEET.events).forEach(function (r) {
    var id = r[0].trim(), date = normDate_(r[1]), c = count_(r[7]);
    if (!id) return;
    var status = STATUS[r[6].trim()] || 'soon';
    var remaining = c === null ? 0 : Math.max(0, c - (evUsed[id] || 0));
    if (!date || c === null || !accepting) status = status === 'closed' ? 'closed' : 'soon';
    else if (remaining === 0 && status !== 'soon') status = 'closed';
    events[id] = { status: status, remaining: remaining };
    dates[id] = date;
  });
  return { accepting: accepting, slots: slots, events: events, dates: dates, settings: set };
}
function availability_() {
  var s = state_(reservations_());
  return { ok: true, accepting: s.accepting, slots: s.slots, events: s.events };
}

/* ───── 予約 ───── */
function validate_(d) {
  var email = String(d.email || '').trim().toLowerCase(), name = String(d.name || '').trim(), phone = String(d.phone || '').trim();
  var ids = Array.isArray(d.eventIds) ? d.eventIds.map(String).filter(function (v, i, a) { return a.indexOf(v) === i; }) : null;
  var now = now_();
  var ok = !d.website &&
    (d.visitType === 'exhibition' || d.visitType === 'event') &&
    ids !== null && (d.visitType === 'event' ? ids.length > 0 && ids.length <= 10 : ids.length === 0) &&
    openDates_().indexOf(d.date) > -1 &&
    (d.date > now.date || (RULES.allowSameDay && d.date === now.date && d.slot > now.time)) &&
    slotTimes_().indexOf(d.slot) > -1 &&
    Number.isInteger(d.companions) && d.companions >= 0 && d.companions <= RULES.maxCompanions &&
    name.length > 0 && name.length <= 50 && !/https?:|www\.|[\r\n]/i.test(name) &&
    email.length <= 254 && /^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) &&
    /^(0\d{9,10}|\+\d{9,15})$/.test(phone) &&
    d.terms === true &&
    /^[a-f0-9]{32}$/.test(String(d.requestId || ''));
  return ok ? { visitType: d.visitType, eventIds: ids, date: d.date, slot: d.slot, companions: d.companions, name: name, email: email, phone: phone, lineConsent: d.lineConsent === true, requestId: d.requestId } : null;
}
/** 数式として解釈される文字列を無害化 */
function safe_(s) { s = String(s); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }
function ok_(r, mailSent) { return { ok: true, reservationNo: r.no, token: r.token, date: r.date, slot: r.slot, companions: r.companions, eventIds: r.eventIds, mailSent: mailSent }; }

function reserve_(input) {
  var d = validate_(input);
  if (!d) return { ok: false, code: 'INVALID' };
  var cache = CacheService.getScriptCache(), key = 'posts_' + Math.floor(Date.now() / 60000);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, code: 'BUSY' };
  var rec, row, set;
  try {
    var list = reservations_();
    var same = list.filter(function (r) { return r.requestId === d.requestId; })[0];
    if (same) return ok_(same, same.mail === '送信済'); // 再送：登録せず同じ結果を返す
    var posts = Number(cache.get(key) || 0);
    if (posts >= RULES.maxPostsPerMinute) return { ok: false, code: 'BUSY' };
    var s = state_(list);
    if (!s.accepting) return { ok: false, code: 'NOT_ACCEPTING' };
    if (list.some(function (r) { return r.status !== 'キャンセル' && r.email === d.email && r.date === d.date; })) return { ok: false, code: 'DUPLICATE' };
    var party = 1 + d.companions;
    if (!(s.slots[d.date + ' ' + d.slot] >= party)) return { ok: false, code: 'SLOT_FULL' };
    var bad = d.eventIds.some(function (id) {
      var e = s.events[id];
      return !e || s.dates[id] !== d.date || (e.status !== 'open' && e.status !== 'few') || e.remaining < party;
    });
    if (bad) return { ok: false, code: 'EVENT_UNAVAILABLE' };

    var no, uuid = function () { return Utilities.getUuid().replace(/-/g, ''); };
    do { no = 'GD-' + d.date.slice(5).replace('-', '') + '-' + uuid().slice(0, 6).toUpperCase(); }
    while (list.some(function (r) { return r.no === no; }));
    rec = { no: no, token: uuid(), date: d.date, slot: d.slot, companions: d.companions, eventIds: d.eventIds };
    var sameEmail = list.some(function (r) { return r.status !== 'キャンセル' && r.email === d.email; });
    var values = [no, Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss'), '予約済', d.date, d.slot, String(d.companions),
      d.eventIds.join(','), safe_(d.name), safe_(d.email), safe_(d.phone), d.lineConsent ? '同意' : '未同意', '同意', '未送信', '', '',
      [sameEmail ? '同じメールで別日の予約あり（特典の扱いを確認）' : '', eventNote_(d.eventIds)].filter(String).join(' / '), d.requestId, rec.token];
    var sh = sheet_(SHEET.res);
    row = sh.getLastRow() + 1;
    if (row > sh.getMaxRows()) sh.insertRowAfter(sh.getMaxRows());
    sh.getRange(row, 1, 1, values.length).setNumberFormat('@').setValues([values]);
    SpreadsheetApp.flush();
    cache.put(key, String(posts + 1), 120);
    set = s.settings;
  } finally {
    lock.releaseLock();
  }

  var sent = false, mailState = '送信失敗';
  try { sendMail_(d, rec, set); sent = true; mailState = '送信済'; }
  catch (err) { console.error(err); }
  try {
    // 行の並べ替えがあっても正しい行に記録する
    var sheet = sheet_(SHEET.res);
    var found = sheet.getRange(1, 1, sheet.getLastRow(), 1).getDisplayValues().map(function (r) { return r[0]; }).indexOf(rec.no);
    if (found > -1) sheet.getRange(found + 1, 13).setValue(mailState);
  } catch (err2) { console.error(err2); }
  return ok_(rec, sent);
}

/** 予約シートの備考に「展示のみ」またはイベントの日時・名称を残す（見て分かるように） */
function eventNote_(ids) {
  if (!ids.length) return '展示のみ';
  return 'イベント: ' + rows_(SHEET.events).filter(function (r) { return ids.indexOf(r[0].trim()) > -1; })
    .map(function (r) { return r[0] + ' ' + r[1] + (r[4] ? ' ' + r[4] + '〜' + r[5] : '') + ' ' + r[2] + '「' + r[3] + '」'; }).join(' / ');
}

function sendMail_(d, rec, set) {
  var events = rows_(SHEET.events).filter(function (r) { return d.eventIds.indexOf(r[0].trim()) > -1; })
    .map(function (r) { return r[2] + '「' + r[3] + '」' + (r[4] ? ' ' + r[4] + '〜' + r[5] : ''); });
  var wd = '日月火水木金土'.charAt(new Date(d.date + 'T12:00:00+09:00').getUTCDay());
  var url = set['チケットページURL'];
  var body = [
    d.name + ' 様', '',
    'GALLERY DOT 10th Anniversary「AFTER IMAGE」の来場予約を受け付けました。', '',
    '予約番号：' + rec.no,
    '来場日　：' + d.date + '（' + wd + '）',
    '時間帯　：' + d.slot + 'から30分枠',
    '同伴人数：' + d.companions + '名',
    'イベント：' + (events.join('／') || '展示のみ'), '',
    url ? '▼受付用QRコード（当日、受付で提示してください）\n' + url + '#t=' + rec.token : '受付では予約番号をお伝えください。', '',
    '会場：' + VENUE,
    '地図：' + set['地図URL'], '',
    '【注意事項】',
    '・同伴者は予約1件につき最大2名まで入場できます。',
    '・10周年記念マグカップは、来場日の10日前までに事前予約し、当日来場してQRチェックインを完了した方全員に、当日限り1人1点進呈します。先着順・日別在庫制ではありません。色は選べない場合があります。',
    '・展示の予約は、来場日の10日前を過ぎてもできます（その場合はマグの対象外です）。',
    '・キャンセルをご希望の場合は、来場当日までにメールでご連絡ください。',
    '・このメールに心当たりがない場合は、下記までご連絡ください。', '',
    'お問い合わせ：' + CONTACT
  ].join('\n');
  var options = { name: 'GALLERY DOT' };
  if (set['返信先メール']) options.replyTo = set['返信先メール'];
  MailApp.sendEmail(d.email, '【GALLERY DOT】来場予約を受け付けました（' + rec.no + '）', body, options);
}

function ticket_(token) {
  if (!/^[a-f0-9]{32}$/.test(String(token || ''))) return { ok: false, code: 'NOT_FOUND' };
  var r = reservations_().filter(function (x) { return x.token === token && x.status !== 'キャンセル'; })[0];
  if (!r) return { ok: false, code: 'NOT_FOUND' };
  return { ok: true, reservationNo: r.no, date: r.date, slot: r.slot, companions: r.companions, eventIds: r.eventIds };
}
