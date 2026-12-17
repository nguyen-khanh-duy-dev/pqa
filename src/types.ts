import henSuyen from './content/hen-suyen.json';
import hoTreEm from './content/ho-tre-em.json';

export type Content = typeof henSuyen;
export const CONTENTS: Record<string, Content> = { 'hen-suyen': henSuyen, 'ho-tre-em': hoTreEm as Content };

export const vnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';
export const minPrice = (c: Content) => Math.min(...c.product.sizes.map((s) => s.price));
/** Giá trị đơn (VND) để gửi Pixel/CAPI: giá gói nếu có, không thì giá chai nhỏ nhất */
export const leadValue = (c: Content, pkgId: string) => {
  const p = c.usage.packages.find((x) => x.id === pkgId);
  return p && p.price > 0 ? p.price : minPrice(c);
};
/** Các giá trị "condition" cần gắn cờ tư vấn sản phẩm khác */
export const flaggedConditions = (c: Content) => c.form.conditions.filter((x) => x.warn).map((x) => x.value);
