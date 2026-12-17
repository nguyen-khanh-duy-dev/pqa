// Dán vào Google Sheet "PQA Leads" → Extensions → Apps Script, rồi Deploy → Web app
// (Execute as: Me · Who has access: Anyone) và copy URL vào SHEETS_WEBHOOK_URL.
// Hàng 1 của sheet:
// time | slug | form | name | phone | address | user | package | condition | flag | note | utm | pageUrl | eventId
const SECRET = 'DAT_CHUOI_BI_MAT_GIONG_SHEETS_WEBHOOK_SECRET';

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (d.secret !== SECRET) return ContentService.createTextOutput('forbidden');
  const sh = SpreadsheetApp.getActive().getSheets()[0];
  sh.appendRow([d.time, d.slug, d.form, d.name, "'" + d.phone, d.address, d.user, d.package, d.condition,
                d.flag, d.note, JSON.stringify(d.utm), d.pageUrl, d.eventId]);
  return ContentService.createTextOutput('ok');
}
