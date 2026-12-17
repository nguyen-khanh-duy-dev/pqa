// Dán vào Google Sheet "PQA Leads" → Extensions → Apps Script, rồi Deploy → Web app
// (Execute as: Me · Who has access: Anyone) và copy URL vào SHEETS_WEBHOOK_URL.
// Mỗi lần sửa script phải Deploy → Manage deployments → Edit → New version (URL giữ nguyên).
//
// Hàng 1 của sheet (đúng thứ tự):
// time | updated | slug | source | stage | name | phone | province | ward | address | package | condition | flag | note | utm | pageUrl | eventId
//
// Luồng thanh đáy gửi 3 lần cùng eventId (quick → plan → address): script tìm dòng theo eventId
// và CẬP NHẬT dòng đó thay vì thêm dòng mới (mục 7.1).
const SECRET = 'DAT_CHUOI_BI_MAT_GIONG_SHEETS_WEBHOOK_SECRET';
const COLS = ['time', 'updated', 'slug', 'source', 'stage', 'name', 'phone', 'province', 'ward', 'address',
              'package', 'condition', 'flag', 'note', 'utm', 'pageUrl', 'eventId'];

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (d.secret !== SECRET) return out('forbidden');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000); // các bước gửi sát nhau → tránh ghi chồng
  try {
    const sh = SpreadsheetApp.getActive().getSheets()[0];
    const now = new Date().toISOString();
    const cell = (k) => {
      if (k === 'updated') return now;
      if (k === 'phone') return "'" + (d.phone || '');
      if (k === 'utm') return JSON.stringify(d.utm || {});
      return d[k] == null ? '' : d[k];
    };

    const idCol = COLS.indexOf('eventId') + 1;
    const last = sh.getLastRow();
    let row = 0;
    if (d.eventId && last > 1) {
      const f = sh.getRange(2, idCol, last - 1, 1).createTextFinder(d.eventId).matchEntireCell(true).findNext();
      if (f) row = f.getRow();
    }

    if (!row) {
      sh.appendRow(COLS.map(cell));
    } else {
      const range = sh.getRange(row, 1, 1, COLS.length);
      const cur = range.getValues()[0];
      const next = COLS.map((k, i) => {
        if (k === 'time' || k === 'utm' || k === 'pageUrl') return cur[i];      // giữ giá trị lần đầu
        if (k === 'updated' || k === 'stage') return cell(k);
        if (k === 'phone') return "'" + String(cur[i]).replace(/^'/, '');
        const v = d[k];
        return v == null || v === '' ? cur[i] : v;                              // chỉ ghi đè ô có dữ liệu mới
      });
      range.setValues([next]);
    }
    return out('ok');
  } finally {
    lock.releaseLock();
  }
}

function out(s) { return ContentService.createTextOutput(s); }
