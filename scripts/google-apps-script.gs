// Webhook lưu lead tư vấn vào Google Sheet.
// Cài: Extensions → Apps Script (hoặc script.google.com) → dán toàn bộ file này → Save
//      → Deploy → New deployment → Web app · Execute as: Me · Who has access: Anyone → Deploy
//      → copy URL (đuôi /exec) vào biến SHEETS_WEBHOOK_URL trên Vercel → Redeploy.
// Sửa code sau này: Deploy → Manage deployments → bút chì → Version: New version → Deploy (URL giữ nguyên).
// Kiểm tra: mở URL /exec trên trình duyệt phải thấy "PQA lead webhook v3".
//
// Hàng 1 của sheet (đúng thứ tự):
// time | slug | source | name | phone | utm | pageUrl | eventId | trạng thái gọi | ghi chú tư vấn
// (2 cột cuối để tư vấn viên tự điền, script không ghi vào)

const SECRET = 'DAT_CHUOI_BI_MAT_GIONG_SHEETS_WEBHOOK_SECRET';
// ID của Google Sheet: đoạn giữa /d/ và /edit trong link Sheet.
// VD link https://docs.google.com/spreadsheets/d/1AbC...xyz/edit → SHEET_ID = '1AbC...xyz'
const SHEET_ID = 'DAN_ID_GOOGLE_SHEET_VAO_DAY';

function doGet() {
  return out('PQA lead webhook v3');
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const got = String(d.secret || '').trim();
    if (got !== SECRET.trim()) {
      return out('forbidden v3: nhận ' + got.length + ' ký tự, cần ' + SECRET.trim().length + ' ký tự');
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
    // Trả lỗi dạng chữ (thay vì trang HTML của Google) để log trên Vercel đọc được lý do
    return out('error v3: ' + (err && err.message ? err.message : String(err)));
  }
}

function out(s) {
  return ContentService.createTextOutput(s);
}
