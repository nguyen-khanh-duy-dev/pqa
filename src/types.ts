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
type Plan = { id: string; label: string; price: number; freeShip: boolean; desc?: string };
export type Content = Omit<typeof data, 'feedback' | 'packages'> & {
  feedback: { enabled: boolean; title: string; items: FeedbackItem[]; videos: FeedbackVideo[] };
  packages: Omit<typeof data.packages, 'plans'> & { plans: Plan[] };
};

export const CONTENT = data as Content;
export const CONTENTS: Record<string, Content> = { [CONTENT.slug]: CONTENT };

export const PLACEHOLDER = '/images/placeholder.svg';
export const vnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';

export interface PkgOption { id: string; label: string; price: number; freeShip: boolean; desc: string }
/** Lựa chọn trong popup liệu trình / form đặt hàng: gói liệu trình + mua lẻ từng chai */
export const packageOptions = (c: Content): PkgOption[] => [
  ...c.packages.plans.map((p) => ({ id: p.id, label: p.label, price: p.price, freeShip: p.freeShip, desc: p.desc ?? '' })),
  ...c.packages.bottles.map((b) => ({
    id: 'le-' + b.label.toLowerCase().replace(/[^0-9a-z]+/g, '-').replace(/^chai-|-$/g, ''),
    label: `Mua lẻ ${b.label.toLowerCase()}`,
    price: b.price,
    freeShip: false,
    desc: '',
  })),
];
const minBottle = (c: Content) => Math.min(...c.packages.bottles.map((b) => b.price));
/** Giá trị gửi Pixel/CAPI (VND): giá gói đã chọn; chưa chọn gói hoặc gói chưa có giá → giá chai rẻ nhất */
export const leadValue = (c: Content, pkgId?: string) => {
  const p = packageOptions(c).find((x) => x.id === pkgId);
  return p && p.price > 0 ? p.price : minBottle(c);
};

/** Cảm nhận chỉ hiển thị khi khách đã đồng ý và pháp chế đã duyệt */
export const validFeedback = (c: Content) =>
  c.feedback.enabled ? c.feedback.items.filter((i) => i.consent && i.approvedBy && i.approvedDate) : [];
export const validVideos = (c: Content) =>
  c.feedback.enabled ? (c.feedback.videos ?? []).filter((v) => v.youtubeId && v.consent && v.approvedBy && v.approvedDate) : [];
