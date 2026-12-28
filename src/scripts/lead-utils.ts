// Dùng chung cho form.ts (/hen-suyen) và tba.ts (/trabinhan)
export const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
export const cleanPhone = (p: string) => p.replace(/[\s.\-]/g, '');

/** utm_* và fbclid trên URL, thêm các tham số trong extra */
export const readUtm = (extra: string[] = []) => {
  const utm: Record<string, string> = {};
  new URLSearchParams(location.search).forEach((v, k) => { if (k.startsWith('utm_') || k === 'fbclid' || extra.includes(k)) utm[k] = v; });
  return utm;
};
