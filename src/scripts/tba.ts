// Trang bán một sản phẩm (Trà Bình An, Cốm Nhuận Tràng, Thư Can, Hen Suyễn): số hộp, hạn ưu đãi, thanh đáy, form đặt hàng và ô "Gọi lại".
// Chỉ báo thành công khi server đã lưu; lỗi thì giữ nguyên chữ khách đã nhập.
import { track, getFbc, getFbp } from './pixel';
import { send, drop } from './outbox';
import { send as sendEvent } from './track.js';
import { PHONE, cleanPhone, readUtm } from './lead-utils';

const slug = document.body.dataset.slug!;
const hero = document.querySelector<HTMLElement>('[data-section="hero"]');
const PRICE = Number(hero?.dataset.price);
const MAX_QTY = 20;

// ---- Số hộp ----
let qty = 1;
const paint = () => {
  document.querySelectorAll('[data-qty]').forEach((el) => (el.textContent = String(qty)));
  document.querySelectorAll<HTMLInputElement>('[data-qty-input]').forEach((el) => (el.value = String(qty)));
  document.querySelectorAll<HTMLInputElement>('[data-pack]').forEach((r) => (r.checked = Number(r.value) === qty));
  document.querySelectorAll('[data-total]').forEach((el) => (el.textContent = (qty * PRICE).toLocaleString('vi-VN') + 'đ'));
  document.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) => (b.disabled = Number(b.dataset.step) < 0 ? qty <= 1 : qty >= MAX_QTY));
};
document.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) =>
  b.addEventListener('click', () => {
    qty = Math.min(MAX_QTY, Math.max(1, qty + Number(b.dataset.step)));
    paint();
  }),
);
document.querySelectorAll<HTMLInputElement>('[data-pack]').forEach((r) =>
  r.addEventListener('change', () => { qty = Number(r.value); paint(); }),
);
paint(); // trình duyệt có thể tự điền lại ô ẩn khi khách bấm Quay lại

// ---- Hạn ưu đãi ----
document.querySelectorAll<HTMLElement>('[data-offer-end]').forEach((el) => {
  el.hidden = Date.now() > Date.parse(el.dataset.offerEnd!);
});

// ---- Meta Pixel ViewContent: 1 lần, khi khối mua hiện ----
if (hero) {
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    track('ViewContent', { content_name: document.body.dataset.contentName, value: PRICE, currency: 'VND' });
  }, { threshold: 0.3 });
  io.observe(hero);
}

// ---- Thanh đáy: ẩn khi form đặt hàng đang trên màn hình ----
const bar = document.querySelector('.bar');
const order = document.getElementById('dat-hang');
if (bar && order) new IntersectionObserver((es) => bar.classList.toggle('off', es.at(-1)!.isIntersecting)).observe(order);

// ---- Giữ nguồn quảng cáo khi khách bấm qua lại giữa trang chủ và trang sản phẩm ----
const giu = [...new URLSearchParams(location.search)].filter(([key]) => /^utm_|^(gclid|gbraid|wbraid|fbclid)$/.test(key));
if (giu.length) document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]:not([href^="/_astro/"])').forEach((a) => {
  const u = new URL(a.href);
  giu.forEach(([key, v]) => u.searchParams.set(key, v));
  a.href = u.pathname + u.search + u.hash;
});

// ---- Hai form ----
const utm = readUtm(['gclid']);

document.querySelectorAll<HTMLFormElement>('form[data-lead-form]').forEach((form) => {
  const source = form.dataset.source!;
  const callback = form.dataset.leadKind === 'callback';
  const askName = !callback || !!form.querySelector('[name=name]'); // ô "Gọi lại" chỉ có số điện thoại
  const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const label = button.textContent;
  const failBox = form.querySelector<HTMLElement>('[data-lead-err]')!;
  const okBox = form.parentElement!.querySelector<HTMLElement>('[data-lead-ok]')!;
  let sending = false;
  // Lần gửi gần nhất chưa thành công: bấm lại với cùng nội dung thì dùng lại eventId (Sheet tự bỏ dòng trùng)
  let last: { key: string; eventId: string; done: () => void } | null = null;

  const showErr = (field: string, msg: string) => {
    form.querySelector(`[name=${field}]`)?.setAttribute('aria-invalid', String(!!msg));
    const el = form.querySelector<HTMLElement>(`[data-err="${field}"]`);
    if (el) el.textContent = msg;
    return !msg;
  };
  form.addEventListener('input', (e) => {
    showErr((e.target as HTMLInputElement).name, '');
    failBox.hidden = true;
  });
  // Lead kẹt được gửi xong ở phía sau (có mạng trở lại)
  addEventListener('lead-saved', (e) => {
    if (last && (e as CustomEvent<string>).detail === last.eventId) last.done();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const fd = new FormData(form);
    if (fd.get('website')) return; // honeypot
    const phone = cleanPhone(String(fd.get('phone') || ''));
    const name = String(fd.get('name') || '').trim();
    const address = String(fd.get('address') || '').trim().replace(/\s+/g, ' ');
    const oXacNhan = form.querySelector<HTMLInputElement>('input[name=xac_nhan]'); // chỉ trang Hen Suyễn có
    const checks = [
      ...(askName ? [showErr('name', name.length < 2 ? 'Vui lòng nhập họ tên.' : '')] : []),
      showErr('phone', PHONE.test(phone) ? '' : 'Số điện thoại chưa đúng (ví dụ 0912345678).'),
      ...(callback ? [] : [showErr('address', address.length < 5 ? 'Vui lòng nhập địa chỉ nhận hàng.' : '')]),
      ...(oXacNhan ? [showErr('xac_nhan', oXacNhan.checked ? '' : 'Người cao huyết áp, đang mang thai không dùng sản phẩm này. Bạn gọi 0367 352 792 để được tư vấn.')] : []),
    ];
    if (checks.includes(false)) {
      const bad = [...form.querySelectorAll<HTMLInputElement>('[aria-invalid="true"]')];
      // Chỉ gửi tên ô bị lỗi, không gửi nội dung khách gõ
      bad.forEach((i) => sendEvent('form_error', { form_source: source, field: i.name }));
      bad[0]?.focus();
      return;
    }

    const quantity = Number(fd.get('quantity') ?? 1);
    const value = PRICE * quantity;
    const pkg = callback ? form.dataset.package! : form.dataset.order!;
    const key = callback ? [phone, name].join('|').toLowerCase() : [name, phone, address, quantity].join('|').toLowerCase();
    if (last && last.key !== key) { drop(last.eventId); last = null; } // khách đã sửa thông tin: bỏ bản cũ còn kẹt
    const eventId = last?.eventId ?? crypto.randomUUID();

    const done = () => {
      if (!last) return; // chỉ tính một lần cho mỗi đơn
      last = null;
      form.hidden = true;
      okBox.hidden = false;
      okBox.focus({ preventScroll: true });
      okBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
      // GA4 (+ Clarity): không gửi tên, SĐT, địa chỉ. order_submit là chuyển đổi chính trong Google Ads,
      // callback_submit (gọi lại, xin báo giá) là phụ: chưa phải đơn hàng nên không có value, không bắn Pixel.
      if (callback) sendEvent('callback_submit', { form_source: source, package: pkg });
      else sendEvent('order_submit', { form_source: source, package: pkg, currency: 'VND', value, quantity, transaction_id: eventId });
      if (callback) return;
      track('Lead', { content_name: document.body.dataset.contentName, content_category: source, currency: 'VND', value }, { eventID: eventId });
      // Dùng lại eventID của Lead (Meta khử trùng theo tên sự kiện + eventID nên không đụng nhau)
      track('CompleteRegistration', { content_name: hero?.dataset.product ?? 'tra-binh-an', status: true }, { eventID: eventId });
    };
    last = { key, eventId, done };

    sending = true;
    button.disabled = true;
    button.textContent = 'Đang gửi…';
    failBox.hidden = true;
    const ok = await send({
      slug, source, eventId, at: Date.now(), phone, package: pkg, pageUrl: location.href, fbp: getFbp(), fbc: getFbc(), utm,
      ...(callback ? { kind: 'callback', ...(askName ? { name } : {}) } : { name, address, quantity, value }),
    });
    sending = false;
    button.disabled = false;
    button.textContent = label;
    if (ok) done();
    else if (last) failBox.hidden = false; // last = null: đã gửi xong ở phía sau trong lúc chờ
  });
});
