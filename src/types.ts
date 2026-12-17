import data from './content/hen-suyen.json';

export interface FeedbackItem {
  displayName: string;
  quote: string;
  photo: string;
  videoYoutubeId: string;
  consent: boolean;
  consentFile?: string;
  /** Số sao do chính khách chấm (1–5), bỏ trống nếu khách không chấm */
  rating?: number;
  approvedBy: string;
  approvedDate: string;
}
export interface FeedbackVideo { title: string; youtubeId: string; consent: boolean; approvedBy: string; approvedDate: string }
export type Content = Omit<typeof data, 'feedback'> & {
  feedback: { enabled: boolean; title: string; items: FeedbackItem[]; videos: FeedbackVideo[] };
};

export const CONTENT = data as Content;
export const CONTENTS: Record<string, Content> = { [CONTENT.slug]: CONTENT };

export const PLACEHOLDER = '/images/placeholder.svg';
export const vnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';

/** Gói liệu trình: giá phải bằng tổng các món (scripts/check-content.mjs kiểm tra khi build) */
export const planSum = (p: Content['packages']['plans'][number]) => p.items.reduce((s, it) => s + it.qty * it.unitPrice, 0);

/** Mã mua lẻ: "le-250ml-x3" (3 chai 250ml) */
export const bottleId = (label: string) => 'le-' + label.toLowerCase().replace(/[^0-9a-z]+/g, '-').replace(/^chai-|-$/g, '');
export const MAX_QTY = 10;

/** Giá trị gửi Pixel/CAPI (VND) theo mã gói khách chọn; không có gói → giá 1 chai rẻ nhất */
export const leadValue = (c: Content, pkgId?: string) => {
  const plan = c.packages.plans.find((p) => p.id === pkgId);
  if (plan) return plan.price;
  for (const b of c.packages.bottles) {
    const m = pkgId?.match(new RegExp('^' + bottleId(b.label) + '-x(\\d{1,2})$'));
    if (m && +m[1] >= 1 && +m[1] <= MAX_QTY) return b.price * +m[1];
  }
  return Math.min(...c.packages.bottles.map((b) => b.price));
};
/** Mã gói hợp lệ hay không (chặn giá trị lạ gửi lên API) */
export const validPkg = (c: Content, pkgId: string) =>
  c.packages.plans.some((p) => p.id === pkgId) ||
  c.packages.bottles.some((b) => new RegExp('^' + bottleId(b.label) + '-x([1-9]|10)$').test(pkgId));
/** Tên gói đọc được, cho Telegram/Sheet */
export const pkgLabel = (c: Content, pkgId: string) => {
  const plan = c.packages.plans.find((p) => p.id === pkgId);
  if (plan) return plan.label;
  const b = c.packages.bottles.find((b) => pkgId.startsWith(bottleId(b.label) + '-x'));
  return b ? `Mua lẻ ${b.label.toLowerCase()} × ${pkgId.split('-x').pop()}` : '';
};

/** Cảm nhận chỉ hiển thị khi khách đã đồng ý và pháp chế đã duyệt */
export const validFeedback = (c: Content) =>
  c.feedback.enabled ? c.feedback.items.filter((i) => i.consent && i.approvedBy && i.approvedDate) : [];
export const validVideos = (c: Content) =>
  c.feedback.enabled ? (c.feedback.videos ?? []).filter((v) => v.youtubeId && v.consent && v.approvedBy && v.approvedDate) : [];
