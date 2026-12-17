// Webhook lưu lead tư vấn vào Google Sheet + trả danh sách khách gần đây (đã che tên) cho thông báo trên trang.
// Cài: Extensions → Apps Script (hoặc script.google.com) → dán toàn bộ file này → sửa SECRET, SHEET_ID → Save
//      → Deploy → New deployment → Web app · Execute as: Me · Who has access: Anyone → Deploy
//      → copy URL (đuôi /exec) vào biến SHEETS_WEBHOOK_URL trên Vercel → Redeploy.
// Sửa code sau này: Deploy → Manage deployments → bút chì → Version: New version → Deploy (URL giữ nguyên).
// Kiểm tra: mở URL /exec trên trình duyệt phải thấy "PQA lead webhook v5".
//
// Hàng 1 của sheet (đúng thứ tự):
// time | slug | source | name | phone | utm | pageUrl | eventId | trạng thái gọi | ghi chú tư vấn | xưng hô
// Cột "trạng thái gọi" do tư vấn viên điền. Ghi chữ có "chốt" hoặc "đặt" (VD: "Đã chốt 1 liệu trình")
// thì thông báo trên trang hiện "đã đặt <gói khách chọn>" (lấy từ cột source); còn lại "vừa đăng ký nhận tư vấn".
// Cột K "xưng hô" (Chú / Cô / Anh / Chị / Bác) do tư vấn viên điền sau khi gọi; trống thì hiện "Khách hàng".

const SECRET = 'DAT_CHUOI_BI_MAT_GIONG_SHEETS_WEBHOOK_SECRET';
// ID của Google Sheet: đoạn giữa /d/ và /edit trong link Sheet.
const SHEET_ID = 'DAN_ID_GOOGLE_SHEET_VAO_DAY';
const RECENT_HOURS = 48; // chỉ lấy khách trong 48 giờ gần nhất
const RECENT_MAX = 15;

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'recent') {
    if (String(p.secret || '').trim() !== SECRET.trim()) return out('forbidden v5');
    try {
      const sh = SpreadsheetApp.openById(SHEET_ID.trim()).getSheets()[0];
      const last = sh.getLastRow();
      if (last < 2) return json([]);
      const n = Math.min(60, last - 1);
      const rows = sh.getRange(last - n + 1, 1, n, 11).getValues(); // A..K
      const since = Date.now() - RECENT_HOURS * 3600 * 1000;
      const list = [];
      for (let i = rows.length - 1; i >= 0 && list.length < RECENT_MAX; i--) {
        const r = rows[i];
        const t = new Date(r[0]).getTime();
        if (!t || t < since) continue;
        const status = String(r[8] || '').toLowerCase();
        const pkg = String(r[2] || '').split('|')[1] || ''; // "popup-lieu-trinh | Liệu trình nửa tháng"
        const title = String(r[10] || '').trim().match(/^(Chú|Cô|Anh|Chị|Bác|Ông|Bà)$/i);
        list.push({ n: mask(r[3]), t: new Date(t).toISOString(), o: /chốt|chot|đặt|dat hang/.test(status),
          p: pkg.trim().slice(0, 60), x: title ? title[1].charAt(0).toUpperCase() + title[1].slice(1).toLowerCase() : '' });
      }
      return json(list);
    } catch (err) {
      return out('error v5: ' + (err && err.message ? err.message : String(err)));
    }
  }
  return out('PQA lead webhook v5');
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const got = String(d.secret || '').trim();
    if (got !== SECRET.trim()) {
      return out('forbidden v5: nhận ' + got.length + ' ký tự, cần ' + SECRET.trim().length + ' ký tự');
    }
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      SpreadsheetApp.openById(SHEET_ID.trim()).getSheets()[0].appendRow([
        d.time, d.slug, d.source, d.name, "'" + d.phone, JSON.stringify(d.utm || {}), d.pageUrl, d.eventId,
      ]);
    } finally {
      lock.releaseLock();
    }
    return out('ok');
  } catch (err) {
    return out('error v5: ' + (err && err.message ? err.message : String(err)));
  }
}

// "Nguyễn Văn Hưng" → "H***" (chỉ chữ cái đầu của tên, không lộ họ tên đầy đủ, không lộ SĐT)
function mask(name) {
  const w = String(name || '').trim().split(/\s+/).pop() || '';
  return w ? w.charAt(0).toUpperCase() + '***' : '';
}
function json(v) {
  return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);
}
function out(s) {
  return ContentService.createTextOutput(s);
}
