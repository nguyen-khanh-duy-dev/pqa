// Theo dõi hành vi – chỉ gửi GA4 (+ Clarity event), KHÔNG gửi Meta Pixel.
// Chỉ gửi tên section, vị trí nút, số %, số giây, thứ tự. Không bao giờ gửi nội dung khách gõ.
export const send = (name, params = {}) => {
  window.gtag?.('event', name, params);
  window.clarity?.('event', name);
};
const sectionOf = (el) => el?.closest('[data-section]')?.dataset.section || 'khac';

// 3.1 Section được xem (mỗi section 1 lần) + thời gian xem.
// "Đang xem" = hiện ≥50% section, hoặc section chiếm ≥50% màn hình (section dài hơn 2 màn hình không bao giờ hiện đủ 50%).
const sections = [...document.querySelectorAll('[data-section]')];
const seen = new Set();
const inView = new Set();
const visibleSince = new Map();
const dwell = new Map(); // tên section -> số mili-giây đã xem
const stopTimer = (name, now) => {
  if (!visibleSince.has(name)) return;
  dwell.set(name, (dwell.get(name) || 0) + now - visibleSince.get(name));
  visibleSince.delete(name);
};
const io = new IntersectionObserver((entries) => {
  const now = performance.now();
  for (const e of entries) {
    const name = e.target.dataset.section;
    if (e.isIntersecting && (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= innerHeight * 0.5)) {
      inView.add(name);
      if (!visibleSince.has(name) && document.visibilityState === 'visible') visibleSince.set(name, now);
      if (!seen.has(name)) {
        seen.add(name);
        send('section_view', { section: name, section_order: sections.indexOf(e.target) + 1 });
      }
    } else {
      inView.delete(name);
      stopTimer(name, now);
    }
  }
}, { threshold: Array.from({ length: 51 }, (_, i) => i / 50) });
sections.forEach((s) => io.observe(s));

// 3.2 Độ sâu cuộn 25 / 50 / 75 / 90 %
const marks = [25, 50, 75, 90];
const hit = new Set();
const onScroll = () => {
  const h = document.documentElement;
  const pct = Math.round(((h.scrollTop + innerHeight) / h.scrollHeight) * 100);
  for (const m of marks) if (pct >= m && !hit.has(m)) { hit.add(m); send('scroll_depth', { percent: m }); }
  if (hit.size === marks.length) removeEventListener('scroll', onScroll);
};
addEventListener('scroll', onScroll, { passive: true });

// 3.3 Mốc thời gian ở lại (chỉ đếm khi tab đang hiện)
let activeMs = 0, lastTick = performance.now();
const timeMarks = [10, 30, 60, 120, 180];
const timer = setInterval(() => {
  const now = performance.now();
  if (document.visibilityState === 'visible') activeMs += now - lastTick;
  lastTick = now;
  while (timeMarks.length && activeMs >= timeMarks[0] * 1000) send('time_on_page', { seconds: timeMarks.shift() });
  if (!timeMarks.length) clearInterval(timer);
}, 1000);

// Ẩn tab (chuyển app, khóa máy) → dừng mọi đồng hồ; quay lại → đếm tiếp
document.addEventListener('visibilitychange', () => {
  const now = performance.now();
  if (document.visibilityState === 'visible') {
    lastTick = now;
    inView.forEach((name) => visibleSince.set(name, now));
  } else {
    inView.forEach((name) => stopTimer(name, now));
  }
});

// 3.4 Khi rời trang: gửi 3 section xem lâu nhất
addEventListener('pagehide', () => {
  const now = performance.now();
  inView.forEach((name) => stopTimer(name, now));
  const top = [...dwell.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  dwell.clear();
  top.forEach(([name, ms], i) => window.gtag?.('event', 'section_dwell', {
    section: name, seconds: Math.round(ms / 1000), rank: i + 1, transport_type: 'beacon',
  }));
});

// 3.5 Bấm nút / link: vị trí + loại
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('a, button');
  if (!el) return;
  const href = el.getAttribute('href') || '';
  let type = null;
  if (href.startsWith('tel:')) type = 'goi';
  else if (href.includes('zalo.me')) type = 'zalo';
  else if (href === '#tu-van' || el.dataset.cta) type = 'tu-van';
  else if (href === '#dat-hang') type = 'dat-hang';
  else if (el.closest('[data-package]')) type = 'chon-goi';
  else if (el.matches('[data-cert]')) type = 'xem-chung-nhan';
  if (!type) return;
  send('cta_click', {
    cta_type: type,
    cta_location: sectionOf(el),
    cta_text: (el.textContent || '').trim().slice(0, 40),
    package: el.closest('[data-package]')?.dataset.package,
  });
}, { capture: true });

// 3.6 Bắt đầu điền form (1 lần cho mỗi form). Lỗi validate (form_error) gửi từ form.ts vì form tự kiểm tra, không dùng `invalid`.
document.querySelectorAll('form[data-lead-form]').forEach((f) => {
  f.addEventListener('focusin', () => {
    send('form_start', { form_source: f.dataset.source || sectionOf(f) });
  }, { once: true });
});

// 3.7 Mở câu hỏi FAQ (chỉ chạy nếu FAQ dùng <details>; hiện FAQ mở sẵn toàn bộ)
document.querySelectorAll('[data-section="faq"] details').forEach((d, i) => {
  d.addEventListener('toggle', () => { if (d.open) send('faq_open', { faq_index: i + 1 }); });
});

// 3.8 Video khách hàng: bấm phát video YouTube (VideoFacade.astro)
document.querySelectorAll('[data-section="chia-se"] .vf-play, [data-section="cam-nhan"] .vf-play').forEach((b, i) => {
  b.addEventListener('click', () => send('video_play', { video_index: i + 1 }), { once: true });
});
