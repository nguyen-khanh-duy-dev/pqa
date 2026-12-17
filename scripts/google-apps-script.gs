// Dán vào Google Sheet "PQA Leads" → Extensions → Apps Script, rồi Deploy → Web app
// (Execute as: Me · Who has access: Anyone) và copy URL vào SHEETS_WEBHOOK_URL.
// Mỗi lần sửa script: Deploy → Manage deployments → Edit → New version (URL giữ nguyên).
//
// Hàng 1 của sheet (đúng thứ tự):
// time | slug | source | name | phone | utm | pageUrl | eventId | trạng thái gọi | ghi chú tư vấn
// (2 cột cuối để tư vấn viên tự điền, script không ghi vào)
const SECRET = 'DAT_CHUOI_BI_MAT_GIONG_SHEETS_WEBHOOK_SECRET';

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const got = String(d.secret || '').trim();
  // v2: báo độ dài để dò lỗi lệch chuỗi bí mật (không trả lại nội dung chuỗi)
  if (got !== SECRET.trim()) return out('forbidden v2: nhận ' + got.length + ' ký tự, cần ' + SECRET.trim().length + ' ký tự');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    SpreadsheetApp.getActive().getSheets()[0].appendRow([
      d.time, d.slug, d.source, d.name, "'" + d.phone, JSON.stringify(d.utm || {}), d.pageUrl, d.eventId,
    ]);
    return out('ok');
  } finally {
    lock.releaseLock();
  }
}

function out(s) { return ContentService.createTextOutput(s); }
