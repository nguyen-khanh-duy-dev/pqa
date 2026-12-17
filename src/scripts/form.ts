import { track, getFbc, getFbp } from './pixel';

const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const cleanPhone = (p: string) => p.replace(/[\s.\-]/g, '');

document.querySelectorAll<HTMLFormElement>('form[data-lead-form]').forEach((form) => {
  const slug = form.dataset.slug!;
  const values: Record<string, number> = JSON.parse(form.dataset.values || '{}');
  const warnList: string[] = JSON.parse(form.dataset.warn || '[]');
  const btn = form.querySelector<HTMLButtonElement>('[data-submit]')!;
  const btnText = btn.textContent;
  const fail = form.querySelector<HTMLElement>('[data-fail]')!;
  const warnMsg = form.querySelector<HTMLElement>('[data-warn-msg]')!;
  let sending = false;

  const setErr = (name: string, msg: string) => {
    const el = form.querySelector<HTMLElement>(`[data-err="${name}"]`);
    if (el) el.textContent = msg;
    form.querySelectorAll<HTMLInputElement>(`[name="${name}"]`).forEach((i) => i.setAttribute('aria-invalid', String(!!msg)));
  };

  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'condition') warnMsg.hidden = !warnList.includes(t.value);
    if (t.name) setErr(t.name, '');
  });

  const validate = (fd: FormData) => {
    let ok = true;
    const name = String(fd.get('name') || '').trim();
    const phone = cleanPhone(String(fd.get('phone') || ''));
    if (name.length < 2 || name.length > 60) { setErr('name', 'Vui lòng nhập họ tên (2–60 ký tự).'); ok = false; }
    if (!PHONE.test(phone)) { setErr('phone', 'Số điện thoại chưa đúng (VD: 0912345678).'); ok = false; }
    if (!fd.get('package')) { setErr('package', 'Vui lòng chọn gói.'); ok = false; }
    if (!fd.get('condition')) { setErr('condition', 'Vui lòng chọn một mục.'); ok = false; }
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

    const qs = new URLSearchParams(location.search);
    const utm: Record<string, string> = {};
    qs.forEach((v, k) => { if (k.startsWith('utm_') || k === 'fbclid') utm[k] = v; });
    const eventId = crypto.randomUUID();
    const pkg = String(fd.get('package'));
    const payload = {
      name: String(fd.get('name')).trim(),
      phone: cleanPhone(String(fd.get('phone'))),
      package: pkg,
      condition: String(fd.get('condition')),
      note: String(fd.get('note') || '').slice(0, 300),
      website: String(fd.get('website') || ''),
      eventId, slug, pageUrl: location.href, fbp: getFbp(), fbc: getFbc(), utm,
    };

    try {
      const res = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(String(res.status));
      track('Lead', { content_name: slug, value: values[pkg] ?? 0, currency: 'VND' }, { eventID: eventId });
      setTimeout(() => location.assign(`/cam-on?sp=${encodeURIComponent(slug)}`), 400);
    } catch {
      fail.hidden = false;
      sending = false;
      btn.disabled = false;
      btn.textContent = btnText;
    }
  });
});
