// Webhook lưu lead tư vấn vào Google Sheet + trả danh sách khách gần đây (đã che tên) cho thông báo trên trang.
// Cài: Extensions → Apps Script (hoặc script.google.com) → dán toàn bộ file này → sửa SECRET, SHEET_ID → Save
//      → Deploy → New deployment → Web app · Execute as: Me · Who has access: Anyone → Deploy
//      → copy URL (đuôi /exec) vào biến SHEETS_WEBHOOK_URL trên Vercel → Redeploy.
// Sửa code sau này: Deploy → Manage deployments → bút chì → Version: New version → Deploy (URL giữ nguyên).
// Kiểm tra: mở URL /exec trên trình duyệt phải thấy "PQA lead webhook v9".
//
// Hàng 1 của sheet (đúng thứ tự):
// time | slug | source | name | phone | utm | pageUrl | eventId | trạng thái gọi | ghi chú tư vấn | xưng hô | Địa chỉ | Số lượng | Khách hỏi
// Cột N "Khách hỏi": ghi chú khách gõ ở form "Đăng ký tư vấn" (/nhuan-trang). Khác cột J do tư vấn viên điền.
// Cột L "Địa chỉ" và M "Số lượng" chỉ có ở đơn Trà Bình An (/trabinhan).
// Cột "trạng thái gọi" do tư vấn viên điền. Ghi chữ có "chốt" hoặc "đặt" (VD: "Đã chốt 1 liệu trình")
// thì thông báo trên trang hiện "đã đặt <gói khách chọn>" (lấy từ cột source); còn lại "vừa đăng ký nhận tư vấn".
// Cột K "xưng hô" (Chú / Cô / Anh / Chị / Bác) do tư vấn viên điền sau khi gọi; trống thì hiện "Khách hàng".

const SECRET = 'DAT_CHUOI_BI_MAT_GIONG_SHEETS_WEBHOOK_SECRET';
// ID của Google Sheet: đoạn giữa /d/ và /edit trong link Sheet.
const SHEET_ID = 'DAN_ID_GOOGLE_SHEET_VAO_DAY';
const RECENT_HOURS = 1118; // chỉ lấy khách trong 48 giờ gần nhất
const RECENT_MAX = 15;

// ───── Sheet đơn hàng riêng (tuỳ chọn) ─────
// Nếu bạn có Google Sheet đơn hàng khác, điền vào đây để thông báo trên trang lấy thêm đơn từ đó.
// Sheet phải mở được bằng chính tài khoản Google đang chạy script này. Để id trống = không dùng.
// cols: chữ cái cột trong Sheet của bạn. Cột nào không có thì để ''.
const ORDERS = {
  id: "", // ID Sheet đơn hàng (đoạn giữa /d/ và /edit)
  tab: "", // tên tab chứa đơn, VD 'Đơn hàng'. Trống = tab đầu tiên
  headerRows: 1, // số dòng tiêu đề ở trên cùng
  cols: {
    time: "A", // ngày giờ đặt (bắt buộc)
    name: "B", // họ tên khách (bắt buộc)
    pkg: "", // gói/sản phẩm, đúng mẫu: "Liệu trình nửa tháng" hoặc "Mua lẻ chai 250ml × 2"
    title: "", // xưng hô: Chú / Cô / Anh / Chị / Bác / Ông / Bà
    status: "", // trạng thái đơn; trống = coi mọi dòng là đơn đã chốt
    note: "", // cột ghi chú: dòng có chữ TEST sẽ bị bỏ qua (dữ liệu thử không lên trang)
  },
  okStatus: /chốt|chot|đã giao|da giao|thành công|thanh cong/i, // dòng nào được tính là đơn thật
};

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === "recent") {
    if (String(p.secret || "").trim() !== SECRET.trim())
      return out("forbidden v9");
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
        if (/test/i.test(String(r[9] || ""))) continue; // cột J ghi chú có TEST = dữ liệu thử
        const status = String(r[8] || "").toLowerCase();
        const pkg = String(r[2] || "").split("|")[1] || ""; // "popup-lieu-trinh | Liệu trình nửa tháng"
        const title = String(r[10] || "")
          .trim()
          .match(/^(Chú|Cô|Anh|Chị|Bác|Ông|Bà)$/i);
        list.push({
          n: mask(r[3]),
          t: new Date(t).toISOString(),
          o: /chốt|chot|đặt|dat hang/.test(status),
          p: pkg.trim().slice(0, 60),
          x: title
            ? title[1].charAt(0).toUpperCase() + title[1].slice(1).toLowerCase()
            : "",
        });
      }
      readOrders(since).forEach((o) => list.push(o));
      list.sort((a, b) => (a.t < b.t ? 1 : -1));
      list.length = Math.min(list.length, RECENT_MAX);
      return json(list);
    } catch (err) {
      return out(
        "error v9: " + (err && err.message ? err.message : String(err)),
      );
    }
  }
  return out("PQA lead webhook v9");
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const got = String(d.secret || "").trim();
    if (got !== SECRET.trim()) {
      return out(
        "forbidden v9: nhận " +
          got.length +
          " ký tự, cần " +
          SECRET.trim().length +
          " ký tự",
      );
    }
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      const sh = SpreadsheetApp.openById(SHEET_ID.trim()).getSheets()[0];
      // Web gửi lại khi mạng chập chờn: eventId (cột H) đã có trong 300 dòng cuối → không ghi trùng
      const last = sh.getLastRow(),
        n = Math.min(300, last - 1);
      if (
        d.eventId &&
        n > 0 &&
        sh
          .getRange(last - n + 1, 8, n, 1)
          .getValues()
          .some((r) => r[0] === d.eventId)
      )
        return out("ok-dup");
      sh.appendRow([
        d.time,
        d.slug,
        d.source,
        d.name,
        "'" + d.phone,
        JSON.stringify(d.utm || {}),
        d.pageUrl,
        d.eventId,
        "",
        "",
        "", // I, J, K do tư vấn viên điền
        d.address ? "'" + d.address : "", // L
        d.quantity || "", // M
        d.note ? "'" + d.note : "", // N, ghi dạng văn bản
      ]);
    } finally {
      lock.releaseLock();
    }
    return out("ok");
  } catch (err) {
    return out("error v9: " + (err && err.message ? err.message : String(err)));
  }
}

// Đọc đơn từ Sheet đơn hàng riêng (ORDERS). Lỗi ở đây không làm hỏng phần lead.
function readOrders(since) {
  if (!ORDERS.id.trim()) return [];
  try {
    const ss = SpreadsheetApp.openById(ORDERS.id.trim());
    const sh = ORDERS.tab ? ss.getSheetByName(ORDERS.tab) : ss.getSheets()[0];
    if (!sh) return [];
    const last = sh.getLastRow(),
      first = ORDERS.headerRows + 1;
    if (last < first) return [];
    const n = Math.min(200, last - first + 1);
    const rows = sh
      .getRange(last - n + 1, 1, n, sh.getLastColumn())
      .getValues();
    const col = (letter) =>
      letter ? letter.toUpperCase().charCodeAt(0) - 65 : -1;
    const c = ORDERS.cols,
      iT = col(c.time),
      iN = col(c.name),
      iP = col(c.pkg),
      iX = col(c.title),
      iS = col(c.status),
      iNote = col(c.note);
    const res = [];
    rows.forEach((r) => {
      const t = new Date(r[iT]).getTime();
      if (!t || t < since || !String(r[iN] || "").trim()) return;
      if (iS >= 0 && !ORDERS.okStatus.test(String(r[iS] || ""))) return;
      if (iNote >= 0 && /test/i.test(String(r[iNote] || ""))) return; // dòng thử
      const title =
        iX >= 0
          ? String(r[iX] || "")
              .trim()
              .match(/^(Chú|Cô|Anh|Chị|Bác|Ông|Bà)$/i)
          : null;
      res.push({
        n: mask(r[iN]),
        t: new Date(t).toISOString(),
        o: true,
        p:
          iP >= 0
            ? String(r[iP] || "")
                .split("|")
                .pop()
                .trim()
                .slice(0, 60)
            : "", // 'hotline | Liệu trình nửa tháng' → 'Liệu trình nửa tháng'
        x: title
          ? title[1].charAt(0).toUpperCase() + title[1].slice(1).toLowerCase()
          : "",
      });
    });
    return res;
  } catch (err) {
    console.error("readOrders: " + err);
    return [];
  }
}

// "Nguyễn Văn Hưng" → "H***" (chỉ chữ cái đầu của tên, không lộ họ tên đầy đủ, không lộ SĐT)
function mask(name) {
  const w =
    String(name || "")
      .trim()
      .split(/\s+/)
      .pop() || "";
  return w ? w.charAt(0).toUpperCase() + "***" : "";
}
function json(v) {
  return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function out(s) {
  return ContentService.createTextOutput(s);
}
