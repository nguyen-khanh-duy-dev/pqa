// Meta Pixel tải trễ: sau `load` + idle (dự phòng 1500ms) hoặc lần tương tác đầu – cái nào đến trước.
type Fbq = ((...args: unknown[]) => void) & { callMethod?: Function; queue: unknown[]; push: Fbq; loaded: boolean; version: string };
declare global { interface Window { fbq?: Fbq; _fbq?: Fbq } }

const PIXEL_ID = import.meta.env.PUBLIC_META_PIXEL_ID as string | undefined;
let started = false;

export function loadPixel() {
  if (started) return;
  started = true;
  if (!PIXEL_ID || window.fbq) return;
  const n = function (...args: unknown[]) {
    n.callMethod ? n.callMethod(...args) : n.queue.push(args);
  } as Fbq;
  n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
  window.fbq = n;
  if (!window._fbq) window._fbq = n;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(s);
  n('init', PIXEL_ID);
  n('track', 'PageView');
}

export function track(event: string, params?: Record<string, unknown>, opts?: { eventID: string }) {
  loadPixel();
  window.fbq?.('track', event, params ?? {}, opts ?? {});
}

const readCookie = (k: string) => document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)'))?.[1] ?? '';

/** _fbc: lấy cookie; nếu Pixel chưa tạo mà URL có fbclid thì tự tạo fb.1.<ts_ms>.<fbclid> */
export function getFbc() {
  const c = readCookie('_fbc');
  if (c) return decodeURIComponent(c);
  const id = new URLSearchParams(location.search).get('fbclid');
  if (!id) return '';
  const v = `fb.1.${Date.now()}.${id}`;
  document.cookie = `_fbc=${v}; max-age=7776000; path=/; SameSite=Lax`;
  return v;
}
export const getFbp = () => decodeURIComponent(readCookie('_fbp'));

// ---- Khởi động ----
getFbc();
const kick = () => loadPixel();
['scroll', 'touchstart', 'pointerdown', 'keydown'].forEach((e) =>
  addEventListener(e, kick, { once: true, passive: true }),
);
const idle = () =>
  'requestIdleCallback' in window ? requestIdleCallback(kick, { timeout: 1500 }) : setTimeout(kick, 1500);
document.readyState === 'complete' ? idle() : addEventListener('load', idle, { once: true });

// Contact khi bấm Gọi / Zalo / Messenger
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('[data-contact]') as HTMLElement | null;
  if (a) track('Contact', { content_category: a.dataset.contact });
});
