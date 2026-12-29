// Thanh đáy và form cuối trang: chỉ xin Họ tên + Số điện thoại → lưu lead → popup Cảm ơn. Tư vấn viên gọi lại.
import { track, getFbc, getFbp } from './pixel';
import { send, flush } from './outbox';
import { send as sendEvent } from './track.js';
import { PHONE, cleanPhone, readUtm } from './lead-utils';

const slug = document.body.dataset.slug || 'hen-suyen';
const utm = readUtm();

// Các bộ tên + SĐT + gói đã bấm gửi trong lượt xem này
const sent = new Set<string>();

const thanks = document.getElementById('pp-thanks') as HTMLDialogElement | null;
const openThanks = () => { if (thanks && !thanks.open) thanks.showModal(); };
let stuckId = ''; // lead gần nhất chưa gửi được
const setStuck = (id: string) => {
  stuckId = id;
  const title = document.getElementById('pp-thanks-t');
  if (title) title.textContent = id ? 'Chưa gửi được' : 'Cảm ơn';
  thanks?.querySelector<HTMLElement>('[data-ok]')?.toggleAttribute('hidden', !!id);
  thanks?.querySelector<HTMLElement>('[data-stuck]')?.toggleAttribute('hidden', !id);
};
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (thanks && (t === thanks || t.closest('[data-close]'))) thanks.close();
});

// Form các trang bán hàng (SHOPS trong types.ts) do tba.ts xử lý. Thêm trang mới phải thêm slug vào đây
if (!['trabinhan', 'nhuan-trang', 'thu-can-duong-huyet'].includes(slug)) document.querySelectorAll<HTMLFormElement>('form[data-lead-form]').forEach((form) => {
  const source = form.dataset.source || 'trang';
  const errBox = form.parentElement?.querySelector<HTMLElement>('[data-sc-err]') ?? null; // thanh đáy: 1 ô báo lỗi chung

  const showErr = (field: 'name' | 'phone', msg: string) => {
    const input = form.querySelector(`[name=${field}]`);
    input?.setAttribute('aria-invalid', String(!!msg));
    const el = form.querySelector<HTMLElement>(`[data-err="${field}"]`);
    if (el) el.textContent = msg;
  };
  form.addEventListener('input', (e) => {
    const n = (e.target as HTMLInputElement).name;
    if (n === 'name' || n === 'phone') showErr(n, '');
    if (errBox) errBox.hidden = true;
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (fd.get('website')) return; // honeypot
    const name = String(fd.get('name') || '').trim();
    const phone = cleanPhone(String(fd.get('phone') || ''));
    const errs: string[] = [];
    if (name.length < 2) { showErr('name', 'Vui lòng nhập họ tên.'); errs.push('Vui lòng nhập họ tên.'); } else showErr('name', '');
    if (!PHONE.test(phone)) { showErr('phone', 'Số điện thoại chưa đúng (ví dụ 0912345678).'); errs.push('Số điện thoại chưa đúng (ví dụ 0912345678).'); } else showErr('phone', '');
    if (errBox) { errBox.textContent = errs.join(' '); errBox.hidden = !errs.length; }
    // Chỉ gửi tên ô bị lỗi, không gửi nội dung khách gõ
    form.querySelectorAll<HTMLInputElement>('[aria-invalid="true"]').forEach((i) => sendEvent('form_error', { form_source: source, field: i.name }));
    if (errs.length) { form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); return; }


    // Popup liệu trình: radio "pkg" (mã gói, hoặc mã mua lẻ cần ghép số lượng) + ô "qty"
    const pkgInput = form.querySelector<HTMLInputElement>('input[name=pkg]:checked');
    // Form cuối trang: ô chọn "Gói quan tâm" (value rỗng = chưa chắc)
    const pkgOpt = form.querySelector<HTMLSelectElement>('select[name=pkg]')?.selectedOptions[0];
    let pkg = '';
    let value = 0;
    if (pkgInput) {
      // Mỗi dòng mua lẻ có ô số lượng riêng → lấy ô nằm cùng dòng với lựa chọn đang chọn
      const sel = pkgInput.closest('label')?.querySelector<HTMLSelectElement>('select[name=qty]');
      const qty = Math.min(10, Math.max(1, Number(sel?.value || 1)));
      pkg = pkgInput.dataset.retail ? `${pkgInput.value}-x${qty}` : pkgInput.value;
      value = Number(pkgInput.dataset.price || 0) * (pkgInput.dataset.retail ? qty : 1);
    } else if (pkgOpt?.value) {
      pkg = pkgOpt.value;
      value = Number(pkgOpt.dataset.price || 0);
    }

    // Đã gửi đúng tên + SĐT + gói này rồi → không tạo lead trùng; nếu lần trước còn kẹt thì gửi lại
    const key = `${name.toLowerCase()}|${phone}|${pkg}`;
    const again = sent.has(key);
    sent.add(key);
    const eventId = crypto.randomUUID();
    const lead = { slug, source, eventId, at: Date.now(), name, phone, package: pkg || undefined, pageUrl: location.href, fbp: getFbp(), fbc: getFbc(), utm };

    // Cảm ơn ngay, không chờ mạng. Việc gửi chạy ngầm (xem outbox.ts).
    form.reset();
    form.closest('dialog')?.close();
    if (again) { openThanks(); void resend(0); return; }
    setStuck('');
    openThanks();
    void send(lead).then((ok) => {
      if (ok) {
        track('Lead', { content_name: document.body.dataset.contentName || pkg || slug, content_category: source, currency: 'VND', ...(value ? { value } : {}) }, { eventID: eventId });
        // GA4: tuyệt đối không gửi tên, SĐT hay eventId
        window.gtag?.('event', 'generate_lead', { currency: 'VND', ...(value ? { value } : {}), package: pkg || slug, form_source: source });
      } else {
        // Không để khách ngồi chờ cuộc gọi sẽ không đến: báo lại và đưa số gọi trực tiếp
        setStuck(eventId);
        openThanks();
      }
    });
  });
});

async function resend(minAge?: number) {
  const done = await flush(minAge);
  if (stuckId && done.includes(stuckId)) setStuck('');
}
addEventListener('online', () => void resend(0));
void resend(); // lead còn kẹt từ lần ghé trước
