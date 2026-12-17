import { track, getFbc, getFbp } from './pixel';

const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const cleanPhone = (p: string) => p.replace(/[\s.\-]/g, '');

document.querySelectorAll<HTMLFormElement>('form[data-lead-form]').forEach((form) => {
  const kind = form.dataset.kind as 'consult' | 'order';
  const slug = form.dataset.slug!;
  const values: Record<string, number> = JSON.parse(form.dataset.values || '{}');
  const defaultValue = Number(form.dataset.defaultValue || 0);
  const warnList: string[] = JSON.parse(form.dataset.warn || '[]');
  const btn = form.querySelector<HTMLButtonElement>('[data-submit]')!;
  const btnText = btn.textContent;
  const fail = form.querySelector<HTMLElement>('[data-fail]')!;
  const warnMsg = form.querySelector<HTMLElement>('[data-warn-msg]')!;
  const has = (n: string) => !!form.querySelector(`[name="${n}"]`);
  let sending = false;

  const setErr = (name: string, msg: string) => {
    const el = form.querySelector<HTMLElement>(`[data-err="${name}"]`);
    if (el) el.textContent = msg;
    form.querySelectorAll(`[name="${name}"]`).forEach((i) => i.setAttribute('aria-invalid', String(!!msg)));
  };

  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'condition') warnMsg.hidden = !warnList.includes(t.value);
    if (t.name) setErr(t.name, '');
  });

  const validate = (fd: FormData) => {
    let ok = true;
    const fail = (n: string, m: string) => { setErr(n, m); ok = false; };
    const name = String(fd.get('name') || '').trim();
    if (name.length < 2 || name.length > 60) fail('name', 'Vui lòng nhập họ tên (2–60 ký tự).');
    if (!PHONE.test(cleanPhone(String(fd.get('phone') || '')))) fail('phone', 'Số điện thoại chưa đúng (ví dụ 0912345678).');
    if (has('address') && String(fd.get('address') || '').trim().length < 8) fail('address', 'Vui lòng nhập địa chỉ nhận hàng.');
    if (has('package') && !fd.get('package')) fail('package', 'Vui lòng chọn gói.');
    if (has('user') && !fd.get('user')) fail('user', 'Vui lòng chọn người dùng sản phẩm.');
    if (!fd.get('condition')) fail('condition', 'Vui lòng chọn một mục.');
    return ok;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const fd = new FormData(form);
    if (!validate(fd)) {
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    sending = true;
    btn.disabled = true;
    btn.textContent = 'Đang gửi…';
    fail.hidden = true;

    const utm: Record<string, string> = {};
    new URLSearchParams(location.search).forEach((v, k) => { if (k.startsWith('utm_') || k === 'fbclid') utm[k] = v; });
    const eventId = crypto.randomUUID();
    const pkg = String(fd.get('package') || '');
    const payload = {
      form: kind, slug,
      name: String(fd.get('name')).trim(),
      phone: cleanPhone(String(fd.get('phone'))),
      address: String(fd.get('address') || '').trim(),
      user: String(fd.get('user') || ''),
      package: pkg,
      condition: String(fd.get('condition')),
      note: String(fd.get('note') || '').slice(0, 300),
      website: String(fd.get('website') || ''),
      eventId, pageUrl: location.href, fbp: getFbp(), fbc: getFbc(), utm,
    };

    try {
      const res = await fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error(String(res.status));
      track('Lead', { content_name: slug, content_category: kind, value: values[pkg] ?? defaultValue, currency: 'VND' }, { eventID: eventId });
      setTimeout(() => location.assign(`/cam-on?sp=${encodeURIComponent(slug)}&f=${kind}`), 400);
    } catch {
      fail.hidden = false;
      sending = false;
      btn.disabled = false;
      btn.textContent = btnText;
    }
  });
});
