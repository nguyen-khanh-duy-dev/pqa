// Thanh đáy và form cuối trang: chỉ xin Họ tên + Số điện thoại → lưu lead → popup Cảm ơn. Tư vấn viên gọi lại.
import { track, getFbc, getFbp } from './pixel';

const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const cleanPhone = (p: string) => p.replace(/[\s.\-]/g, '');
const slug = document.body.dataset.slug || 'hen-suyen';
const utm: Record<string, string> = {};
new URLSearchParams(location.search).forEach((v, k) => { if (k.startsWith('utm_') || k === 'fbclid') utm[k] = v; });

// Đã gửi thành công cặp tên + SĐT này rồi → không tạo lead trùng, chỉ hiện lại lời cảm ơn
const sentKey = (name: string, phone: string) => `${name.toLowerCase()}|${phone}`;
const sent = new Set<string>();

const thanks = document.getElementById('pp-thanks') as HTMLDialogElement | null;
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (thanks && (t === thanks || t.closest('[data-close]'))) thanks.close();
});

document.querySelectorAll<HTMLFormElement>('form[data-lead-form]').forEach((form) => {
  const source = form.dataset.source || 'trang';
  const btn = form.querySelector<HTMLButtonElement>('[data-submit], button[type=submit]')!;
  const btnText = btn.textContent;
  const fail = form.querySelector<HTMLElement>('[data-fail]');
  const errBox = form.parentElement?.querySelector<HTMLElement>('[data-sc-err]') ?? null; // thanh đáy: 1 ô báo lỗi chung
  let sending = false;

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

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const fd = new FormData(form);
    if (fd.get('website')) return; // honeypot
    const name = String(fd.get('name') || '').trim();
    const phone = cleanPhone(String(fd.get('phone') || ''));
    const errs: string[] = [];
    if (name.length < 2) { showErr('name', 'Vui lòng nhập họ tên.'); errs.push('Vui lòng nhập họ tên.'); } else showErr('name', '');
    if (!PHONE.test(phone)) { showErr('phone', 'Số điện thoại chưa đúng (ví dụ 0912345678).'); errs.push('Số điện thoại chưa đúng (ví dụ 0912345678).'); } else showErr('phone', '');
    if (errBox) { errBox.textContent = errs.join(' '); errBox.hidden = !errs.length; }
    if (errs.length) { form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); return; }


    // Popup liệu trình: radio "pkg" (mã gói, hoặc mã mua lẻ cần ghép số lượng) + ô "qty"
    const pkgInput = form.querySelector<HTMLInputElement>('input[name=pkg]:checked');
    let pkg = '';
    let value = 0;
    if (pkgInput) {
      // Mỗi dòng mua lẻ có ô số lượng riêng → lấy ô nằm cùng dòng với lựa chọn đang chọn
      const sel = pkgInput.closest('label')?.querySelector<HTMLSelectElement>('select[name=qty]');
      const qty = Math.min(10, Math.max(1, Number(sel?.value || 1)));
      pkg = pkgInput.dataset.retail ? `${pkgInput.value}-x${qty}` : pkgInput.value;
      value = Number(pkgInput.dataset.price || 0) * (pkgInput.dataset.retail ? qty : 1);
    }

    // Đã gửi đúng tên + SĐT + gói này rồi → không tạo lead trùng
    if (sent.has(sentKey(name, phone) + "|" + pkg)) { form.reset(); form.closest("dialog")?.close(); thanks?.showModal(); return; }

    sending = true;
    btn.disabled = true;
    btn.textContent = 'Đang gửi…';
    if (fail) fail.hidden = true;
    const eventId = crypto.randomUUID();
    let ok = false;
    try {
      const res = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, source, eventId, name, phone, package: pkg || undefined, pageUrl: location.href, fbp: getFbp(), fbc: getFbc(), utm }),
      });
      ok = res.ok;
    } catch { ok = false; }
    sending = false;
    btn.disabled = false;
    btn.textContent = btnText;

    if (!ok) {
      if (fail) fail.hidden = false;
      else if (errBox) { errBox.textContent = 'Chưa gửi được, vui lòng thử lại hoặc bấm nút gọi.'; errBox.hidden = false; }
      return;
    }
    sent.add(sentKey(name, phone) + "|" + pkg);
    track('Lead', { content_name: pkg || slug, content_category: source, currency: 'VND', ...(value ? { value } : {}) }, { eventID: eventId });
    form.reset();
    form.closest('dialog')?.close();
    thanks?.showModal();
  });
});
