/**
 * BRI Online 2.3 · Google Apps Script: nhận dữ liệu từ app, ghi vào Google Sheet và đặt lịch 1:1 trên Google Calendar.
 *
 * Cách dùng:
 * 1. Mở Google Sheet sẽ chứa dữ liệu → Tiện ích mở rộng → Apps Script.
 *    Lịch hẹn được tạo trên một lịch riêng (CALENDAR_NAME) trong tài khoản này; khách và các email trong TEAM_GUESTS được mời kèm.
 *    Muốn tránh giờ bận của chuyên gia: chuyên gia chia sẻ lịch (rảnh/bận) cho tài khoản này và thêm email vào BUSY_CALENDARS.
 * 2. Dán toàn bộ file này vào Code.gs, bấm Lưu.
 * 3. (Nên làm) Bật link Google Meet tự động: bên trái chọn Dịch vụ (+) → Google Calendar API → Thêm.
 *    Không bật thì điền MEET_LINK cố định bên dưới.
 * 4. Chạy hàm testSlots rồi testPost một lần để cấp quyền và kiểm tra.
 * 5. Triển khai → Tùy chọn triển khai mới → Loại: Ứng dụng web.
 *    Thực thi với tư cách: Tôi. Ai có quyền truy cập: Bất kỳ ai.
 * 6. Sao chép URL Web App, dán vào CONFIG.endpoint trong index.html.
 *
 * Script ghi theo TÊN CỘT: cột thiếu được tự thêm vào cuối hàng tiêu đề, cột cũ không còn dùng được giữ nguyên.
 */

const SHEET_NAME = 'BRI_Responses';

// Email nhận thông báo khi có người hoàn thành bài hoặc đặt lịch 1:1. Để trống = tắt.
const NOTIFY_EMAIL = '';

// Email nội bộ được mời vào MỌI lịch hẹn 1:1 cùng khách (vd. chuyên gia Business Renew). Cách nhau bằng dấu phẩy.
const TEAM_GUESTS = '';

// Lịch hẹn 1:1. Khách chọn giờ trống ngay trong app; script tạo sự kiện và gửi lời mời tới email khách đã khai.
const BOOKING = {
  // Lịch riêng chứa các buổi hẹn BRI, tự tạo trong tài khoản triển khai nếu chưa có.
  // Sự kiện cá nhân trên lịch chính của tài khoản này KHÔNG chặn giờ của chuyên gia.
  // Để '' thì dùng lịch chính.
  CALENDAR_NAME: 'BRI · Lịch chẩn đoán 1:1',
  TIMEZONE: 'Asia/Ho_Chi_Minh',
  // Khoảng giờ nhận lịch theo từng thứ trong tuần (giờ Việt Nam). Mỗi ngày có thể có nhiều khoảng,
  // vd. ['09:00-11:30', '14:00-17:00']. Buổi hẹn phải nằm trọn trong khoảng. Để [] là không nhận lịch.
  SCHEDULE: {
    1: ['09:00-12:00', '13:30-20:00'],   // Thứ Hai (nghỉ trưa 12:00–13:30)
    2: ['09:00-12:00', '13:30-20:00'],   // Thứ Ba (nghỉ trưa 12:00–13:30)
    3: ['09:00-12:00', '13:30-20:00'],   // Thứ Tư (nghỉ trưa 12:00–13:30)
    4: ['09:00-12:00', '13:30-20:00'],   // Thứ Năm (nghỉ trưa 12:00–13:30)
    5: ['09:00-12:00', '13:30-20:00'],   // Thứ Sáu (nghỉ trưa 12:00–13:30)
    6: ['09:00-12:00', '13:30-20:00'],   // Thứ Bảy (nghỉ trưa 12:00–13:30)
    7: []                 // Chủ nhật
  },
  STEP_MINUTES: 30,                  // giờ bắt đầu cách nhau 30 phút: 9:00, 9:30, 10:00...
  BREAK_MINUTES: 30,                 // nghỉ tối thiểu giữa hai phiên (vd. hẹn 9:00–10:00 thì 10:30 mới nhận tiếp)
  MINUTES: 60,
  MIN_NOTICE_HOURS: 24,              // không nhận lịch sát giờ
  DAYS_AHEAD: 14,                    // chỉ cho chọn trong 14 ngày kể từ hiện tại
  BLOCK_ALL_DAY: true,               // sự kiện cả ngày (nghỉ phép, công tác) chặn cả ngày đó
  // Lịch khác cần tránh giờ bận (vd. lịch của chuyên gia). Chủ lịch phải chia sẻ ít nhất quyền
  // "Chỉ xem trạng thái rảnh/bận" cho tài khoản triển khai. Chưa chia sẻ thì script bỏ qua lịch đó.
  BUSY_CALENDARS: [],
  MEET_LINK: '',                     // link Google Meet cố định, dùng khi chưa bật Google Calendar API
  TITLE: 'BRI · Chẩn đoán 1:1 · {company} · {name}'
};

const Q = ['FDI', 'OCI', 'TCI'];
const HEADERS = [
  'ID', 'Trạng thái', 'Bắt đầu', 'Hoàn thành', 'Đăng ký 1:1', 'Lịch hẹn 1:1', 'Link họp',
  'Họ tên', 'Chức danh', 'Công ty', 'Điện thoại', 'Email',
  'Ngành nghề', 'Số nhân sự', 'Số năm hoạt động', 'Website', 'Đồng ý liên hệ',
  'FDI', 'FDI mức', 'OCI', 'OCI mức', 'TCI', 'TCI mức', 'Điểm nóng', 'Hành động gợi ý'
].concat(
  Q.reduce(function (a, c) { for (let k = 1; k <= 10; k++) a.push(c + k); return a; }, []),
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref', 'Phiên bản', 'Trang', 'Trình duyệt', 'Cập nhật lúc']
);

const STATUS = { started: 'Đang làm', completed: 'Hoàn thành', booking: 'Đăng ký 1:1' };
const STATUS_ORDER = ['Đang làm', 'Hoàn thành', 'Đăng ký 1:1'];

// GET ?action=slots → danh sách giờ trống cho app.
function doGet(e) {
  const action = e && e.parameter ? e.parameter.action : '';
  if (action === 'slots') {
    try {
      return json_({ ok: true, tz: BOOKING.TIMEZONE, minutes: BOOKING.MINUTES, slots: listSlots_().map(slotOut_) });
    } catch (err) {
      return json_({ ok: false, error: String(err) });
    }
  }
  return ContentService.createTextOutput('BRI endpoint OK');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const data = JSON.parse(e.postData.contents);
    if (!data || !data.id || !data.lead || !STATUS[data.status]) throw new Error('Thiếu dữ liệu');

    let booked = null;
    if (data.status === 'booking' && data.slot) {
      booked = book_(data);
      if (!booked) return json_({ ok: false, reason: 'slot_taken' });
    }

    const sheet = getSheet_();
    const headers = ensureHeaders_(sheet);
    const values = toValues_(data);
    if (booked) {
      values['Lịch hẹn 1:1'] = booked.start;
      values['Link họp'] = booked.meet || '';
    }
    const at = findRowById_(sheet, data.id);

    if (at) {
      // Không hạ trạng thái: bản "Đang làm" đến muộn không ghi đè "Hoàn thành" hay "Đăng ký 1:1".
      const col = headers.indexOf('Trạng thái') + 1;
      const current = String(sheet.getRange(at, col).getValue());
      if (STATUS_ORDER.indexOf(current) > STATUS_ORDER.indexOf(values['Trạng thái'])) {
        delete values['Trạng thái'];
      }
      const row = sheet.getRange(at, 1, 1, headers.length).getValues()[0];
      headers.forEach(function (h, i) { if (h in values) row[i] = values[h]; });
      sheet.getRange(at, 1, 1, headers.length).setValues([row]);
    } else {
      sheet.appendRow(headers.map(function (h) { return h in values ? values[h] : ''; }));
    }

    if (NOTIFY_EMAIL && (data.status === 'completed' || data.status === 'booking')) notify_(data, booked);
    if (booked) return json_({ ok: true, start: booked.start.toISOString(), end: booked.end.toISOString(), meet: booked.meet || '' });
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Lịch hẹn ---------- */

let CAL_ = null;
function calendar_() {
  if (CAL_) return CAL_;
  const name = BOOKING.CALENDAR_NAME;
  if (!name) return (CAL_ = CalendarApp.getDefaultCalendar());
  CAL_ = CalendarApp.getCalendarsByName(name)[0] ||
    CalendarApp.createCalendar(name, { timeZone: BOOKING.TIMEZONE, summary: 'Các buổi chẩn đoán 1:1 khách đặt qua BRI Online' });
  return CAL_;
}

function minutes_(hhmm) {
  const p = String(hhmm).trim().split(':');
  return Number(p[0]) * 60 + Number(p[1] || 0);
}

// Các khung giờ còn trống trong DAYS_AHEAD ngày tới (tính từ hiện tại), đã trừ giờ bận trên lịch.
function listSlots_() {
  const tz = BOOKING.TIMEZONE;
  const now = new Date();
  const earliest = new Date(now.getTime() + BOOKING.MIN_NOTICE_HOURS * 3600 * 1000);
  const horizon = new Date(now.getTime() + BOOKING.DAYS_AHEAD * 24 * 3600 * 1000);
  const until = new Date(horizon.getTime() + 24 * 3600 * 1000); // lấy dư để tính cả giờ nghỉ sát cuối kỳ
  const busy = calendar_().getEvents(now, until).filter(function (ev) {
    try { if (ev.getMyStatus && String(ev.getMyStatus()) === 'NO') return false; } catch (e) {}
    return BOOKING.BLOCK_ALL_DAY || !ev.isAllDayEvent();
  }).map(function (ev) {
    return { s: ev.getStartTime().getTime(), e: ev.getEndTime().getTime() };
  }).concat(otherBusy_(now, until));
  const offset = Utilities.formatDate(now, tz, 'XXX'); // +07:00
  const len = BOOKING.MINUTES, step = BOOKING.STEP_MINUTES || 30;
  const rest = (BOOKING.BREAK_MINUTES || 0) * 60 * 1000;
  const pad = function (n) { return (n < 10 ? '0' : '') + n; };
  const out = [];
  for (let d = 0; d <= BOOKING.DAYS_AHEAD; d++) {
    const day = new Date(now.getTime() + d * 24 * 3600 * 1000);
    const weekday = Number(Utilities.formatDate(day, tz, 'u'));
    const ranges = BOOKING.SCHEDULE[weekday] || [];
    const ymd = Utilities.formatDate(day, tz, 'yyyy-MM-dd');
    ranges.forEach(function (r) {
      const ab = String(r).split('-');
      const from = minutes_(ab[0]), to = minutes_(ab[1]);
      for (let m = from; m + len <= to; m += step) {
        const start = new Date(ymd + 'T' + pad(Math.floor(m / 60)) + ':' + pad(m % 60) + ':00' + offset);
        const end = new Date(start.getTime() + len * 60 * 1000);
        if (start < earliest || end > horizon) continue;
        // Trùng giờ bận, hoặc không đủ thời gian nghỉ trước/sau một phiên khác.
        const clash = busy.some(function (b) { return start.getTime() < b.e + rest && end.getTime() + rest > b.s; });
        if (!clash) out.push({ start: start, end: end });
      }
    });
  }
  return out;
}

// Giờ bận trên các lịch trong BUSY_CALENDARS. Ưu tiên Freebusy (cần bật Google Calendar API),
// không có thì đọc sự kiện qua CalendarApp. Lịch chưa được chia sẻ thì bỏ qua.
function otherBusy_(from, to) {
  const out = [];
  (BOOKING.BUSY_CALENDARS || []).forEach(function (id) {
    try {
      if (typeof Calendar !== 'undefined') {
        const r = Calendar.Freebusy.query({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: id }] });
        const c = r.calendars && r.calendars[id];
        if (c && !(c.errors && c.errors.length)) {
          (c.busy || []).forEach(function (b) { out.push({ s: new Date(b.start).getTime(), e: new Date(b.end).getTime() }); });
          return;
        }
      }
      const cal = CalendarApp.getCalendarById(id);
      if (!cal) { console.warn('Chưa đọc được lịch ' + id + ' (chưa chia sẻ?)'); return; }
      cal.getEvents(from, to).forEach(function (ev) {
        if (!BOOKING.BLOCK_ALL_DAY && ev.isAllDayEvent()) return;
        out.push({ s: ev.getStartTime().getTime(), e: ev.getEndTime().getTime() });
      });
    } catch (err) {
      console.warn('Bỏ qua lịch ' + id + ': ' + err);
    }
  });
  return out;
}

function slotOut_(s) {
  return { start: s.start.toISOString(), end: s.end.toISOString() };
}

// Đặt lịch nếu giờ khách chọn vẫn còn trống. Trả về null nếu giờ đã kín.
function book_(d) {
  const want = new Date(d.slot.start).getTime();
  if (isNaN(want)) return null;
  const slot = listSlots_().filter(function (s) { return s.start.getTime() === want; })[0];
  if (!slot) return null;

  const L = d.lead || {};
  const R = d.result || {};
  const title = BOOKING.TITLE.replace('{company}', L.company || '').replace('{name}', L.name || '');
  const scores = (R.indices || []).map(function (i) { return i.code + ': ' + i.raw + '/50 · ' + (i.label || ''); });
  const desc = [
    'Buổi chẩn đoán chuyên sâu 1:1 cùng chuyên gia Business Renew.',
    '',
    'Khách: ' + (L.name || '') + ' · ' + (L.title || ''),
    'Công ty: ' + (L.company || '') + ' · ' + (L.industry || '') + ' · ' + (L.size || '') + ' nhân sự · ' + (L.years || ''),
    'Điện thoại: ' + (L.phone || '') + ' · Email: ' + (L.email || ''),
    '',
    'Kết quả BRI:',
    scores.join('\n'),
    'Điểm nóng: ' + (R.hotspots || ''),
    'Hành động gợi ý: ' + (R.actions || ''),
    '',
    'Mã BRI: ' + d.id,
    'Dữ liệu: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
  ].join('\n');

  const cal = calendar_();
  const opts = { description: desc, sendInvites: true };
  const guests = [L.email].concat(String(TEAM_GUESTS).split(','))
    .map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  if (guests.length) opts.guests = guests.join(',');
  if (BOOKING.MEET_LINK) opts.location = BOOKING.MEET_LINK;
  const ev = cal.createEvent(title, slot.start, slot.end, opts);

  let meet = BOOKING.MEET_LINK || '';
  // Tạo link Google Meet tự động nếu đã bật dịch vụ nâng cao Google Calendar API.
  if (!meet && typeof Calendar !== 'undefined') {
    try {
      const calId = BOOKING.CALENDAR_NAME ? cal.getId() : 'primary';
      const updated = Calendar.Events.patch(
        { conferenceData: { createRequest: { requestId: Utilities.getUuid(), conferenceSolutionKey: { type: 'hangoutsMeet' } } } },
        calId, ev.getId().replace(/@google\.com$/, ''),
        { conferenceDataVersion: 1, sendUpdates: 'all' }
      );
      meet = updated.hangoutLink || '';
    } catch (err) {
      console.warn('Không tạo được link Meet: ' + err);
    }
  }
  return { start: slot.start, end: slot.end, meet: meet, eventId: ev.getId() };
}

/* ---------- Sheet ---------- */

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

// Bảo đảm hàng 1 có đủ tiêu đề; thêm cột thiếu vào cuối. Trả về danh sách tiêu đề hiện có.
function ensureHeaders_(sheet) {
  const lastCol = sheet.getLastColumn();
  let headers = lastCol ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  const missing = HEADERS.filter(function (h) { return headers.indexOf(h) < 0; });
  if (missing.length) {
    sheet.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]);
    headers = headers.concat(missing);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return headers;
}

function findRowById_(sheet, id) {
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const hit = sheet.getRange(2, 1, last - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

// Chỉ trả về những cột mà lần gửi này có dữ liệu, để lần gửi sau không xóa dữ liệu lần trước.
function toValues_(d) {
  const L = d.lead || {};
  const U = d.utm || {};
  const v = {
    'ID': d.id,
    'Trạng thái': STATUS[d.status],
    'Họ tên': clean_(L.name), 'Chức danh': clean_(L.title), 'Công ty': clean_(L.company),
    'Điện thoại': text_(L.phone), 'Email': clean_(L.email), 'Ngành nghề': clean_(L.industry),
    'Số nhân sự': clean_(L.size), 'Số năm hoạt động': clean_(L.years), 'Website': clean_(L.website),
    'Đồng ý liên hệ': L.consent ? 'Có' : 'Không',
    'utm_source': clean_(U.utm_source), 'utm_medium': clean_(U.utm_medium), 'utm_campaign': clean_(U.utm_campaign),
    'utm_content': clean_(U.utm_content), 'ref': clean_(U.ref),
    'Phiên bản': clean_(d.version), 'Trang': clean_(d.page), 'Trình duyệt': clean_(d.userAgent),
    'Cập nhật lúc': new Date()
  };
  if (d.startedAt) v['Bắt đầu'] = toDate_(d.startedAt);
  if (d.completedAt) v['Hoàn thành'] = toDate_(d.completedAt);
  if (d.bookedAt) v['Đăng ký 1:1'] = toDate_(d.bookedAt);
  if (d.result) {
    (d.result.indices || []).forEach(function (i) {
      if (Q.indexOf(i.code) < 0) return;
      v[i.code] = Number(i.raw) || '';
      v[i.code + ' mức'] = clean_(i.label);
    });
    v['Điểm nóng'] = clean_(d.result.hotspots);
    if (d.result.actions) v['Hành động gợi ý'] = clean_(d.result.actions);
  }
  if (d.answers) {
    Q.forEach(function (c) {
      const arr = d.answers[c] || [];
      for (let k = 0; k < 10; k++) v[c + (k + 1)] = Number(arr[k]) || '';
    });
  }
  return v;
}

// Chặn chèn công thức: giá trị bắt đầu bằng = + - @ được thêm dấu ' phía trước.
function clean_(x) {
  if (x === null || x === undefined) return '';
  const s = String(x).slice(0, 500);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

// Giữ số 0 đầu và dấu + của số điện thoại.
function text_(x) {
  const s = clean_(x);
  return s && s.charAt(0) !== "'" ? "'" + s : s;
}

function toDate_(iso) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d;
}

function notify_(d, booked) {
  const L = d.lead || {};
  const R = d.result || {};
  const booking = d.status === 'booking';
  const lines = (R.indices || []).map(function (i) { return i.code + ': ' + i.raw + '/50 · ' + (i.label || ''); });
  const when = booked ? viDate_(booked.start) : '';
  const body = [
    booking ? (booked ? 'Có khách đặt lịch chẩn đoán 1:1: ' + when + '.' : 'Có khách đăng ký chẩn đoán chuyên sâu 1:1, cần gọi lại hẹn lịch.') : 'Có lượt hoàn thành BRI mới.',
    booked && booked.meet ? 'Link họp: ' + booked.meet : '',
    '',
    'Họ tên: ' + (L.name || ''),
    'Chức danh: ' + (L.title || ''),
    'Công ty: ' + (L.company || ''),
    'Điện thoại: ' + (L.phone || ''),
    'Email: ' + (L.email || ''),
    '',
    lines.join('\n'),
    'Điểm nóng: ' + (R.hotspots || ''),
    'Hành động gợi ý: ' + (R.actions || ''),
    '',
    'Xem chi tiết: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
  ].join('\n');
  const subject = 'BRI · ' + (booking ? 'Đăng ký 1:1 · ' : '') + (L.company || 'Lượt mới') + ' · ' + (L.name || '');
  MailApp.sendEmail(NOTIFY_EMAIL, subject, body);
}

// "Thứ Năm 17/12/2026 lúc 09:00" (giờ Việt Nam). Utilities.formatDate chỉ ra thứ bằng tiếng Anh.
function viDate_(d) {
  const tz = BOOKING.TIMEZONE;
  const wd = ['', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'][Number(Utilities.formatDate(d, tz, 'u'))];
  return wd + ' ' + Utilities.formatDate(d, tz, "dd/MM/yyyy 'lúc' HH:mm");
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Chạy trong trình soạn Apps Script: in ra các giờ trống app sẽ hiển thị. */
function testSlots() {
  const s = listSlots_();
  Logger.log(s.length + ' khung giờ trống. 5 khung đầu: ' + s.slice(0, 5).map(function (x) {
    return Utilities.formatDate(x.start, BOOKING.TIMEZONE, 'EEE dd/MM HH:mm');
  }).join(' · '));
}

/** Chạy một lần để kiểm tra Sheet: tạo 1 dòng "Thử nghiệm" qua đủ 3 trạng thái (đăng ký 1:1 không đặt lịch thật). */
function testPost() {
  const id = 'test-' + Date.now();
  const base = {
    id: id, version: 'BRI 2.3', startedAt: new Date().toISOString(),
    lead: { name: 'Thử nghiệm', title: 'CEO', company: 'Công ty test', industry: 'Bán lẻ', phone: '0903123456', email: 'test@example.com', size: '10–49', years: '6–10 năm', website: 'Chưa có', consent: true },
    utm: { utm_source: 'test' }, page: 'apps-script', userAgent: 'apps-script'
  };
  const done = Object.assign({}, base, {
    completedAt: new Date().toISOString(),
    answers: { FDI: [4,4,4,5,4,4,4,4,4,4], OCI: [3,3,3,3,3,5,3,3,2,3], TCI: [3,3,3,1,3,3,3,3,2,3] },
    result: {
      indices: [{ code: 'FDI', raw: 41, label: 'Phụ thuộc cao' }, { code: 'OCI', raw: 31, label: 'Hỗn loạn trung bình' }, { code: 'TCI', raw: 27, label: 'Năng lực trung bình' }],
      hotspots: 'FDI 4, OCI 6, TCI 4',
      actions: 'FDI: Giảm một điểm nghẽn điều hành (Khắc phục) · OCI: Chuẩn hóa một quy trình đang dựa vào kinh nghiệm (Khắc phục) · TCI: Xác định người kế cận cho một vị trí trọng yếu (Khắc phục)'
    }
  });
  const call = function (p) { return doPost({ postData: { contents: JSON.stringify(p) } }).getContent(); };
  Logger.log(call(Object.assign({}, base, { status: 'started' })));
  Logger.log(call(Object.assign({}, done, { status: 'completed' })));
  Logger.log(call(Object.assign({}, done, { status: 'booking', bookedAt: new Date().toISOString() })));
}
