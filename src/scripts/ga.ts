// GA4: lượt bấm Gọi / Zalo. Thẻ gtag được tải trễ trong Base.astro; không có PUBLIC_GA_ID thì gtag không tồn tại.
declare global { interface Window { gtag?: (...args: unknown[]) => void } }

document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="tel:"], a[href*="zalo.me"]');
  if (a) window.gtag?.('event', a.href.startsWith('tel:') ? 'click_call' : 'click_zalo');
});

export {};
