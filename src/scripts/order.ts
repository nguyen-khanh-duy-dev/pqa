// Luồng đặt hàng (mục 7): thanh đáy → PopupPlan → PopupAddress → PopupThanks, và form cuối trang (gửi 1 lần).
import { track, getFbc, getFbp } from './pixel';

const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const cleanPhone = (p: string) => p.replace(/[\s.\-]/g, '');
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);

type Stage = 'quick' | 'plan' | 'address' | 'full';
interface Payload { stage: Stage; eventId: string; [k: string]: unknown }

const slug = $<HTMLFormElement>('[data-quick-form]')?.dataset.slug ?? 'hen-suyen';
const utm = (() => {
  const o: Record<string, string> = {};
  new URLSearchParams(location.search).forEach((v, k) => { if (k.startsWith('utm_') || k === 'fbclid') o[k] = v; });
  return o;
})();

async function send(p: Payload): Promise<boolean> {
  try {
    const res = await fetch('/api/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, pageUrl: location.href, fbp: getFbp(), fbc: getFbc(), utm, ...p }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ---------- Lỗi từng ô ----------
function setErr(form: HTMLElement, name: string, msg: string) {
  const el = $(`[data-err="${name}"]`, form);
  if (el) el.textContent = msg;
  form.querySelectorAll(`[name="${name}"]`).forEach((i) => i.setAttribute('aria-invalid', String(!!msg)));
}
function clearOnChange(form: HTMLElement) {
  form.addEventListener('input', (e) => { const n = (e.target as HTMLInputElement).name; if (n) setErr(form, n, ''); });
  form.addEventListener('change', (e) => { const n = (e.target as HTMLInputElement).name; if (n) setErr(form, n, ''); });
}
const nameOk = (s: string) => s.trim().length >= 2 && s.trim().length <= 60;

// ---------- Bệnh nền: cảnh báo ngay ----------
document.querySelectorAll<HTMLFormElement>('form[data-warn]').forEach((form) => {
  const list: string[] = JSON.parse(form.dataset.warn || '[]');
  const msg = $('[data-warn-msg]', form);
  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'condition' && msg) msg.hidden = !list.includes(t.value);
  });
});

// ---------- Địa giới hành chính (tải khi cần) ----------
type Dvhc = { p: [string, string[]][] };
let dvhcP: Promise<Dvhc> | null = null;
const loadDvhc = () => (dvhcP ??= fetch('/data/dvhc.json').then((r) => r.json() as Promise<Dvhc>));
function initAddress(form: HTMLElement) {
  const prov = $<HTMLSelectElement>('[data-dvhc-province]', form);
  const ward = $<HTMLSelectElement>('[data-dvhc-ward]', form);
  if (!prov || !ward || prov.dataset.ready) return;
  prov.dataset.ready = '1';
  loadDvhc().then((d) => {
    const opt = (v: string) => new Option(v, v);
    prov.append(...d.p.map(([n]) => opt(n)));
    prov.addEventListener('change', () => {
      const wards = d.p.find(([n]) => n === prov.value)?.[1] ?? [];
      ward.replaceChildren(new Option('Chọn Phường / Xã', ''), ...wards.map(opt));
      ward.disabled = !wards.length;
    });
  }).catch(() => { dvhcP = null; prov.dataset.ready = ''; });
}
function readAddress(form: HTMLFormElement, fd: FormData) {
  let ok = true;
  const province = String(fd.get('province') || ''), ward = String(fd.get('ward') || '');
  const address = String(fd.get('address') || '').trim();
  if (!province) { setErr(form, 'province', 'Vui lòng chọn Tỉnh / Thành phố.'); ok = false; }
  if (!ward) { setErr(form, 'ward', 'Vui lòng chọn Phường / Xã.'); ok = false; }
  if (address.length < 3) { setErr(form, 'address', 'Vui lòng nhập địa chỉ cụ thể.'); ok = false; }
  if (!fd.get('condition')) { setErr(form, 'condition', 'Vui lòng chọn một mục.'); ok = false; }
  return { ok, province, ward, address, condition: String(fd.get('condition') || ''), note: String(fd.get('note') || '').slice(0, 300) };
}

// ---------- Popup ----------
const dlg = (id: string) => document.getElementById(id) as HTMLDialogElement | null;
const open = (id: string) => { document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close()); dlg(id)?.showModal(); };
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const d = t.closest('dialog');
  if (t.closest('[data-close]') && d) d.close();
  else if (t === d) d.close(); // bấm vào nền mờ
});

const btnBusy = (b: HTMLButtonElement | null, busy: boolean) => {
  if (!b) return;
  b.dataset.text ??= b.textContent ?? '';
  b.disabled = busy;
  b.textContent = busy ? 'Đang gửi…' : b.dataset.text;
};

// ---------- Luồng thanh đáy ----------
const state = { eventId: '', name: '', phone: '', pkg: '', quick: Promise.resolve(false) as Promise<boolean>, done: false };

const quickForm = $<HTMLFormElement>('[data-quick-form]');
const quickErr = $('[data-sc-err]');
quickForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(quickForm);
  if (fd.get('website')) return;
  const name = String(fd.get('name') || '').trim();
  const phone = cleanPhone(String(fd.get('phone') || ''));
  const errs: string[] = [];
  quickForm.querySelector('[name=name]')!.setAttribute('aria-invalid', String(!nameOk(name)));
  quickForm.querySelector('[name=phone]')!.setAttribute('aria-invalid', String(!PHONE.test(phone)));
  if (!nameOk(name)) errs.push('Vui lòng nhập họ tên.');
  if (!PHONE.test(phone)) errs.push('Số điện thoại chưa đúng (ví dụ 0912345678).');
  if (quickErr) { quickErr.textContent = errs.join(' '); quickErr.hidden = !errs.length; }
  if (errs.length) return;

  // Cùng tên + SĐT với lần trước (và đơn chưa hoàn tất) → mở lại popup, không tạo lead mới
  if (!(state.eventId && !state.done && state.name === name && state.phone === phone)) {
    Object.assign(state, { eventId: crypto.randomUUID(), name, phone, pkg: '', done: false });
    const eventId = state.eventId;
    // Bước 1: gửi lead ngay (chỉ tên + SĐT) và bắn Pixel Lead
    state.quick = send({ stage: 'quick', eventId, name, phone }).then((ok) => {
      if (ok) track('Lead', { content_name: slug, content_category: 'thanh-day', currency: 'VND' }, { eventID: eventId });
      return ok;
    });
  }
  open('pp-plan');
});
quickForm?.addEventListener('input', () => { if (quickErr) quickErr.hidden = true; });

// PopupPlan
const planForm = $<HTMLFormElement>('[data-plan-form]');
const planDesc = $('[data-plan-desc]');
const showDesc = () => {
  const r = planForm?.querySelector<HTMLInputElement>('input[name=package]:checked');
  if (planDesc) planDesc.textContent = r?.dataset.desc ?? '';
};
planForm?.addEventListener('change', showDesc);
showDesc();
planForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const pkg = String(new FormData(planForm).get('package') || '');
  if (!pkg) { setErr(planForm, 'package', 'Vui lòng chọn gói.'); return; }
  state.pkg = pkg;
  const { eventId, name, phone } = state;
  // Bước 2: cập nhật gói vào đúng dòng cũ (sau khi bước 1 xong)
  state.quick.then((ok) => ok && send({ stage: 'plan', eventId, name, phone, package: pkg }));
  const addr = $<HTMLFormElement>('[data-address-form]');
  if (addr) initAddress(addr);
  open('pp-address');
});

// PopupAddress
const addrForm = $<HTMLFormElement>('[data-address-form]');
if (addrForm) clearOnChange(addrForm);
addrForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = readAddress(addrForm, new FormData(addrForm));
  if (!a.ok) { $<HTMLElement>('[aria-invalid="true"]', addrForm)?.focus(); return; }
  const btn = $<HTMLButtonElement>('[data-submit]', addrForm);
  const fail = $('[data-fail]', addrForm)!;
  btnBusy(btn, true);
  fail.hidden = true;
  const { eventId, name, phone, pkg } = state;
  const quickOk = await state.quick;
  // Bước 1 đã lưu → cập nhật dòng cũ; bước 1 lỗi → gửi đủ thông tin (stage full) và bắn Pixel lúc này
  const ok = await send({ stage: quickOk ? 'address' : 'full', eventId, name, phone, package: pkg, ...a });
  btnBusy(btn, false);
  if (!ok) { fail.hidden = false; return; }
  if (!quickOk) {
    state.quick = Promise.resolve(true);
    track('Lead', { content_name: slug, content_category: 'thanh-day', currency: 'VND' }, { eventID: eventId });
  }
  state.done = true;
  addrForm.reset();
  quickForm?.reset();
  open('pp-thanks');
});

// ---------- Form cuối trang: gửi đủ trường một lần ----------
const orderForm = $<HTMLFormElement>('[data-order-form]');
if (orderForm) {
  clearOnChange(orderForm);
  new IntersectionObserver((ents, io) => {
    if (ents.some((x) => x.isIntersecting)) { initAddress(orderForm); io.disconnect(); }
  }, { rootMargin: '800px' }).observe(orderForm);
  orderForm.addEventListener('focusin', () => initAddress(orderForm), { once: true });

  const values: Record<string, number> = JSON.parse(orderForm.dataset.values || '{}');
  const defaultValue = Number(orderForm.dataset.defaultValue || 0);
  let sending = false;
  orderForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const fd = new FormData(orderForm);
    if (fd.get('website')) return;
    const name = String(fd.get('name') || '').trim();
    const phone = cleanPhone(String(fd.get('phone') || ''));
    const pkg = String(fd.get('package') || '');
    let ok = true;
    if (!nameOk(name)) { setErr(orderForm, 'name', 'Vui lòng nhập họ tên (2–60 ký tự).'); ok = false; }
    if (!PHONE.test(phone)) { setErr(orderForm, 'phone', 'Số điện thoại chưa đúng (ví dụ 0912345678).'); ok = false; }
    if (!pkg) { setErr(orderForm, 'package', 'Vui lòng chọn gói.'); ok = false; }
    const a = readAddress(orderForm, fd);
    if (!ok || !a.ok) { $<HTMLElement>('[aria-invalid="true"]', orderForm)?.focus(); return; }

    sending = true;
    const btn = $<HTMLButtonElement>('[data-submit]', orderForm);
    const fail = $('[data-fail]', orderForm)!;
    btnBusy(btn, true);
    fail.hidden = true;
    const eventId = crypto.randomUUID();
    const sent = await send({ stage: 'full', eventId, name, phone, package: pkg, ...a });
    btnBusy(btn, false);
    sending = false;
    if (!sent) { fail.hidden = false; return; }
    track('Lead', { content_name: slug, content_category: 'form-cuoi', value: values[pkg] ?? defaultValue, currency: 'VND' }, { eventID: eventId });
    orderForm.reset();
    open('pp-thanks');
  });
}
