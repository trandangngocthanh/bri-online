/**
 * BRI Online 2.2 · Google Apps Script nhận dữ liệu từ app và ghi vào Google Sheet.
 *
 * Cách dùng:
 * 1. Mở Google Sheet sẽ chứa dữ liệu → Tiện ích mở rộng → Apps Script.
 * 2. Dán toàn bộ file này vào Code.gs, bấm Lưu.
 * 3. Chạy hàm testPost một lần để cấp quyền và kiểm tra.
 * 4. Triển khai → Tùy chọn triển khai mới → Loại: Ứng dụng web.
 *    Thực thi với tư cách: Tôi. Ai có quyền truy cập: Bất kỳ ai.
 * 5. Sao chép URL Web App, dán vào CONFIG.endpoint trong index.html.
 *
 * Từ bản 2.2, script ghi theo TÊN CỘT: cột thiếu được tự thêm vào cuối hàng tiêu đề,
 * cột cũ không còn dùng (VD "FDI vùng" của bản 2.1) được giữ nguyên và để trống.
 */

const SHEET_NAME = 'BRI_Responses';

// Email nhận thông báo khi có người hoàn thành bài hoặc bấm đăng ký 1:1. Để trống = tắt.
const NOTIFY_EMAIL = '';

const Q = ['FDI', 'OCI', 'TCI'];
const HEADERS = [
  'ID', 'Trạng thái', 'Bắt đầu', 'Hoàn thành', 'Đăng ký 1:1',
  'Họ tên', 'Chức danh', 'Công ty', 'Điện thoại', 'Email',
  'Ngành nghề', 'Số nhân sự', 'Số năm hoạt động', 'Website', 'Đồng ý liên hệ',
  'FDI', 'FDI mức', 'OCI', 'OCI mức', 'TCI', 'TCI mức', 'Điểm nóng'
].concat(
  Q.reduce(function (a, c) { for (let k = 1; k <= 10; k++) a.push(c + k); return a; }, []),
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref', 'Phiên bản', 'Trang', 'Trình duyệt', 'Cập nhật lúc']
);

const STATUS = { started: 'Đang làm', completed: 'Hoàn thành', booking: 'Đăng ký 1:1' };
const STATUS_ORDER = ['Đang làm', 'Hoàn thành', 'Đăng ký 1:1'];

function doGet() {
  return ContentService.createTextOutput('BRI endpoint OK');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = JSON.parse(e.postData.contents);
    if (!data || !data.id || !data.lead || !STATUS[data.status]) throw new Error('Thiếu dữ liệu');

    const sheet = getSheet_();
    const headers = ensureHeaders_(sheet);
    const values = toValues_(data);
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

    if (NOTIFY_EMAIL && (data.status === 'completed' || data.status === 'booking')) notify_(data);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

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

function notify_(d) {
  const L = d.lead || {};
  const R = d.result || {};
  const booking = d.status === 'booking';
  const lines = (R.indices || []).map(function (i) { return i.code + ': ' + i.raw + '/50 · ' + (i.label || ''); });
  const body = [
    booking ? 'Có khách đăng ký chẩn đoán chuyên sâu 1:1.' : 'Có lượt hoàn thành BRI mới.',
    '',
    'Họ tên: ' + (L.name || ''),
    'Chức danh: ' + (L.title || ''),
    'Công ty: ' + (L.company || ''),
    'Điện thoại: ' + (L.phone || ''),
    'Email: ' + (L.email || ''),
    '',
    lines.join('\n'),
    'Điểm nóng: ' + (R.hotspots || ''),
    '',
    'Xem chi tiết: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
  ].join('\n');
  const subject = 'BRI · ' + (booking ? 'Đăng ký 1:1 · ' : '') + (L.company || 'Lượt mới') + ' · ' + (L.name || '');
  MailApp.sendEmail(NOTIFY_EMAIL, subject, body);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Chạy một lần trong trình soạn Apps Script để kiểm tra: tạo 1 dòng "Thử nghiệm" qua đủ 3 trạng thái. */
function testPost() {
  const id = 'test-' + Date.now();
  const base = {
    id: id, version: 'BRI 2.2', startedAt: new Date().toISOString(),
    lead: { name: 'Thử nghiệm', title: 'CEO', company: 'Công ty test', industry: 'Bán lẻ', phone: '0903123456', email: 'test@example.com', size: '10–49', years: '6–10 năm', website: 'Chưa có', consent: true },
    utm: { utm_source: 'test' }, page: 'apps-script', userAgent: 'apps-script'
  };
  const done = Object.assign({}, base, {
    completedAt: new Date().toISOString(),
    answers: { FDI: [4,4,4,5,4,4,4,4,4,4], OCI: [3,3,3,3,3,5,3,3,2,3], TCI: [3,3,3,1,3,3,3,3,2,3] },
    result: { indices: [{ code: 'FDI', raw: 41, label: 'Phụ thuộc cao' }, { code: 'OCI', raw: 31, label: 'Rối loạn trung bình' }, { code: 'TCI', raw: 27, label: 'Năng lực trung bình' }], hotspots: 'FDI 4, OCI 6, TCI 4' }
  });
  const call = function (p) { return doPost({ postData: { contents: JSON.stringify(p) } }).getContent(); };
  Logger.log(call(Object.assign({}, base, { status: 'started' })));
  Logger.log(call(Object.assign({}, done, { status: 'completed' })));
  Logger.log(call(Object.assign({}, done, { status: 'booking', bookedAt: new Date().toISOString() })));
}
