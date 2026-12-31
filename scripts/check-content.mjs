import { readFileSync, readdirSync } from 'node:fs';

const BANNED = [
  'trị', 'chữa', 'khỏi hẳn', 'dứt điểm', 'đặc trị', 'cam kết hiệu quả', 'đảm bảo khỏi',
  '100%', 'thần dược', 'tốt nhất', 'cắt cơn', 'hết bệnh', 'tận gốc', 'phòng ngừa tái phát',
  'bác sĩ', 'dược sĩ', 'bệnh viện',
  'không tác dụng phụ', 'chủ trị', '0904 032 499', '0904032499', '144.000',
  // Từ cấm của công ty và từ không được dùng cho thực phẩm tự công bố
  'tiệt trừ', 'chuyên trị', 'hàng đầu', 'đầu bảng', 'đầu tay', 'chất lượng cao', 'an toàn', 'cắt đứt', 'chặn đứng',
  'giảm ngay', 'giảm liền', 'tức thì', 'khỏi ngay', 'khỏi bệnh', 'yên tâm', 'không lo', 'khỏi lo', 'hết lo', 'khuyên dùng',
  'hotline', 'điện thoại tư vấn', 'duy nhất', 'số một', '99%', 'đột quỵ', 'đột tử', 'alzheimer', 'trầm cảm', 'tăng động',
  'ung thư', 'khối u', 'viêm gan', 'xơ cứng', 'mất ngủ', 'lương huyết', 'chỉ huyết', 'thanh can',
];
// Cụm được phép (câu khuyến cáo an toàn) – bỏ ra trước khi quét
const ALLOW = [
  'ý kiến bác sĩ', 'hỏi bác sĩ trước khi dùng', 'thuốc bác sĩ', 'chỉ định của bác sĩ',
  'điều trị theo chỉ định', 'thay thế thuốc chữa bệnh', 'giá trị', 'sản phẩm chất lượng vàng',
];
// Chỉ được phép trong đúng file ghi ở đây
const ALLOW_IN = {
  'BaoChi.astro': ['chi cục an toàn thực phẩm ninh bình'], // tên cơ quan
  // Lời nguyên văn trong ảnh tin nhắn của chị Thanh; chờ pháp chế xem (mục 9 PQA-tra-binh-an-cap-nhat.md)
  'trabinhan.json': ['mẹ chị nói uống ngon lắm mà thấy khoẻ nữa đó em'],
  // Cốm Nhuận Tràng: chỉ cho đúng các câu khuyên khách đi hỏi bác sĩ và tên cơ quan
  'nhuan-trang.json': ['hỏi bác sĩ đang điều trị', 'hỏi bác sĩ'],
  'nt/nhuan-trang.astro': ['hỏi bác sĩ, đừng tự ngừng thuốc', 'cục an toàn thực phẩm',
    // Chủ dự án yêu cầu giữ nguyên câu này trong Cách dùng (31/12/2026)
    'nếu uống chưa đủ 3 tháng mà đã hết táo bón thì vẫn nên uống đủ 3 tháng để không bị táo bón trở lại'],
  // Thư Can Dưỡng Huyết: chỉ đúng các câu khuyên đi khám và tên cơ quan
  'thu-can-duong-huyet.astro': [
    'cục an toàn thực phẩm', 'hỏi bác sĩ kê đơn, không tự ngừng thuốc', 'hỏi bác sĩ trước khi', 'nên hỏi bác sĩ',
    // Chủ dự án đồng ý giữ nguyên hai câu này (30/12/2026): chân trang và mô tả ảnh bìa video bấm huyệt
    'hỏi bác sĩ trước.', 'bác sĩ hướng dẫn bấm huyệt trung phong khi bị run chân tay',
  ],
  'hen-suyen.json': ['"hotline":', '{hotline}'], // tên trường, không phải chữ hiện trên trang
};
// Câu đã có sẵn trên trang đang chạy: chỉ nhắc, chờ chủ dự án đổi
const WARN_IN = { 'hen-suyen.json': ['mua hàng yên tâm'] };
// Trà Bình An là thực phẩm tự công bố: không nhắc công dụng với sức khỏe
const BANNED_TBA = ['phòng ngừa', 'huyết áp', 'tiểu đường', 'mỡ máu', 'đề kháng', 'giải độc', 'an thần', 'bổ não', 'tim mạch', 'mạch máu', 'mao mạch', 'đường huyết', 'thần kinh', 'chống oxy hóa', 'khoẻ nữa', 'khỏe nữa'];
// Cốm Nhuận Tràng: theo mục "Không đưa vào" trong PQA-nhuan-trang-nghien-cuu-trang-chay-ads.md
const BANNED_NT = ['không quay trở lại', 'thánh dược', 'lô hội', 'đã bán', 'fda', 'hết táo bón', 'chống ung thư', 'suy nhược'];
// Thư Can Dưỡng Huyết: theo mục 1 trong PQA-thu-can-duong-huyet.md
const BANNED_TC = ['parkinson', 'khỏi', 'cam kết', 'cần điền'];
const AFTER_X_DAYS = /sau\s+\d+\s+(ngày|tuần|tháng)/i;
const TODO = 'CẦN XÁC NHẬN';
// ALLOW_TODO=1 (chỉ dùng cho bản xem thử): ô chưa xác nhận chỉ cảnh báo, từ cấm vẫn chặn build
const ALLOW_TODO = process.env.ALLOW_TODO === '1';

let errors = 0;
// --built (chạy sau astro build): quét HTML thật của trang Trà Bình An
if (process.argv.includes('--built')) {
  const html = readFileSync('.vercel/output/static/trabinhan/index.html', 'utf8').normalize('NFC').toLowerCase();
  const bad = ['ung thư', 'alzheimer', 'chữa mất ngủ', 'ngăn ngừa đột', 'kìm hãm'].filter((w) => html.includes(w));
  bad.forEach((w) => console.error(`✖ trabinhan/index.html: có cụm cấm "${w}"`));
  if (!html.includes('từng bị đột quỵ')) bad.push(console.error('✖ trabinhan/index.html: thiếu cảnh báo "từng bị đột quỵ" ở phần Đọc trước khi mua'));
  if (bad.length) process.exit(1);
  console.log('✔ HTML trang Trà Bình An không có cụm cấm.');
  process.exit(0);
}
// Cảnh báo an toàn trong trabinhan.json: đúng khóa này được nhắc tên bệnh, tên thuốc. Mọi chỗ khác vẫn quét đủ.
const SAFETY_KEYS = ['audience.askDoctor'];
const SAFETY_WORDS = /đột quỵ|warfarin|aspirin|clopidogrel|đông máu/giu;
const maskSafety = (f, raw) => {
  if (f !== 'trabinhan.json') return raw;
  const walk = (v, path) =>
    typeof v === 'string' ? (SAFETY_KEYS.includes(path) ? v.normalize('NFC').replace(SAFETY_WORDS, ' ') : v)
    : Array.isArray(v) ? v.map((x) => walk(x, path))
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, path ? `${path}.${k}` : k)]))
    : v;
  return JSON.stringify(walk(JSON.parse(raw), ''), null, 1);
};
const TBA_DIR = 'src/components/tba';
const stripSrc = (path) => {
  const src = readFileSync(path, 'utf8')
    .replace(/<style[\s\S]*?<\/style>/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/ .*$/gm, '');
  return src + '\n' + src.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
};
const files = [
  ...readdirSync('src/components/nt').filter((f) => f.endsWith('.astro')).map((f) => [`nt/${f}`, stripSrc(`src/components/nt/${f}`)]),
  ['thu-can-duong-huyet.astro', stripSrc('src/pages/thu-can-duong-huyet.astro')],
  ['nt/nhuan-trang.astro', stripSrc('src/pages/nhuan-trang.astro')],
  ...readdirSync('src/content').filter((f) => f.endsWith('.json')).map((f) => [f, maskSafety(f, readFileSync(`src/content/${f}`, 'utf8'))]),
  // Component: bỏ CSS và ghi chú, rồi quét cả bản còn thẻ (alt, aria-label) lẫn bản bỏ thẻ (cụm từ bị thẻ <b> cắt đôi)
  ...readdirSync(TBA_DIR).filter((f) => f.endsWith('.astro')).map((f) => [f, stripSrc(`${TBA_DIR}/${f}`)]),
];
for (const [f, raw] of files) {
  const text = raw.normalize('NFC');
  let lower = text.toLowerCase();
  for (const a of ALLOW_IN[f] ?? []) lower = lower.split(a).join(' ');
  for (const w of WARN_IN[f] ?? []) if (lower.includes(w)) {
    console.warn(`⚠ ${f}: "${w}" có từ cấm của công ty`);
    lower = lower.split(w).join(' ');
  }
  for (const a of ALLOW) lower = lower.split(a).join(' ');
  const nt = f === 'nhuan-trang.json' || f.startsWith('nt/');
  const tc = f.startsWith('thu-can-duong-huyet.');
  for (const w of tc ? [...BANNED, ...BANNED_TC] : nt ? [...BANNED, ...BANNED_NT] : f === 'trabinhan.json' || f.endsWith('.astro') ? [...BANNED, ...BANNED_TBA] : BANNED) {
    const re = new RegExp(`(^|[^\\p{L}])${w.replaceAll('.', '\\.')}([^\\p{L}]|$)`, 'iu');
    if (re.test(lower)) { console.error(`✖ ${f}: có từ cấm "${w}"`); errors++; }
  }
  if (AFTER_X_DAYS.test(text)) { console.error(`✖ ${f}: có "sau X ngày"`); errors++; }
  const todo = text.split(TODO).length - 1;
  if (todo) {
    if (ALLOW_TODO) console.warn(`⚠ ${f}: còn ${todo} ô "${TODO}" (ALLOW_TODO=1 – KHÔNG chạy quảng cáo)`);
    else { console.error(`✖ ${f}: còn ${todo} ô "${TODO}"`); errors++; }
  }
}

// Trà Bình An: số tiền tiết kiệm phải khớp, tin nhắn khách cần có đồng ý
{
  const d = JSON.parse(readFileSync('src/content/trabinhan.json', 'utf8'));
  const p = d.product;
  if (p.compareAt - p.price !== p.saving) { console.error('✖ trabinhan.json: saving ≠ compareAt − price'); errors++; }
  for (const m of d.messages) if (!m.consent) console.warn(`⚠ trabinhan.json: ${m.name} chưa có đồng ý (consent: false) – ẩn trên trang thật`);
}

// Gói liệu trình: giá phải bằng tổng các món
{
  const d = JSON.parse(readFileSync('src/content/hen-suyen.json', 'utf8'));
  for (const p of d.packages?.plans ?? []) {
    const sum = (p.items ?? []).reduce((s, it) => s + it.qty * it.unitPrice, 0);
    if (sum !== p.price) { console.error(`✖ Gói ${p.id}: tổng các món ${sum} ≠ giá ${p.price}`); errors++; }
  }
  // Sản phẩm kèm trong liệu trình phải có đủ thông tin pháp lý trước khi chạy quảng cáo
  const a = d.addOnProduct;
  if (a) {
    const miss = ['type', 'xnqc', 'contraindications'].filter((k) => !(Array.isArray(a[k]) ? a[k].length : a[k]));
    if (miss.length) {
      const msg = `${a.name}: chưa có ${miss.join(', ')} (khối pháp lý của sản phẩm kèm đang ẩn)`;
      if (ALLOW_TODO) console.warn(`⚠ ${msg} – KHÔNG chạy quảng cáo`);
      else { console.error(`✖ ${msg}`); errors++; }
    }
  }
}

// Cảm nhận khách hàng: chỉ bật khi có đồng ý của khách và pháp chế đã duyệt
const data = JSON.parse(readFileSync('src/content/hen-suyen.json', 'utf8'));
if (data.feedback?.enabled) {
  // Mục mẫu còn nguyên ngoặc vuông ở tên = chưa dùng → bỏ qua (trang cũng không hiện vì consent=false)
  data.feedback.items = data.feedback.items.filter((it) => !(/^\[/.test(it.displayName) && !it.consent));
  (data.feedback.videos ?? []).filter((v) => v.youtubeId).forEach((v, i) => {
    if (!v.consent || !v.approvedBy || !v.approvedDate) { console.error(`✖ video feedback #${i + 1} thiếu đồng ý của khách hoặc chưa được duyệt`); errors++; }
  });
  if (!data.feedback.items.length && !(data.feedback.videos ?? []).some((v) => v.youtubeId)) { console.error('✖ feedback bật nhưng không có cảm nhận'); errors++; }
  data.feedback.items.forEach((it, i) => {
    if (!it.consent || !it.approvedBy || !it.approvedDate) {
      console.error(`✖ feedback #${i + 1} thiếu đồng ý của khách hoặc chưa được duyệt`); errors++;
    }
    if (/\[.*\]/.test(it.displayName + it.quote)) {
      console.error(`✖ feedback #${i + 1} còn chữ mẫu trong ngoặc vuông`); errors++;
    }
  });
}

if (errors) { console.error(`\n${errors} lỗi nội dung – sửa trước khi build.`); process.exit(1); }
console.log('✔ Nội dung đạt kiểm tra từ cấm.');
