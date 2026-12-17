import data from './content/hen-suyen.json';

export interface FeedbackItem {
  displayName: string;
  quote: string;
  photo: string;
  videoYoutubeId: string;
  consent: boolean;
  consentFile: string;
  approvedBy: string;
  approvedDate: string;
}
export type Content = Omit<typeof data, 'feedback'> & {
  feedback: { enabled: boolean; title: string; items: FeedbackItem[] };
};

export const CONTENT = data as Content;
export const CONTENTS: Record<string, Content> = { [CONTENT.slug]: CONTENT };

export const PLACEHOLDER = '/images/placeholder.svg';
export const vnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';

/** Lựa chọn trong form đặt hàng: gói liệu trình + mua lẻ từng chai */
export const packageOptions = (c: Content) => [
  ...c.packages.plans.map((p) => ({ id: p.id, label: p.label, price: p.price })),
  ...c.packages.bottles.map((b) => ({
    id: 'le-' + b.label.toLowerCase().replace(/[^0-9a-z]+/g, '-').replace(/^chai-|-$/g, ''),
    label: `Mua lẻ ${b.label.toLowerCase()}`,
    price: b.price,
  })),
];
const minBottle = (c: Content) => Math.min(...c.packages.bottles.map((b) => b.price));
/** Giá trị gửi Pixel/CAPI (VND): giá gói đã chọn; gói chưa có giá hoặc form tư vấn → giá chai rẻ nhất */
export const leadValue = (c: Content, pkgId?: string) => {
  const p = packageOptions(c).find((x) => x.id === pkgId);
  return p && p.price > 0 ? p.price : minBottle(c);
};

export const CONDITIONS = [
  { value: 'cao-huyet-ap', label: 'Cao huyết áp' },
  { value: 'tieu-duong', label: 'Tiểu đường' },
  { value: 'co-thai', label: 'Đang mang thai' },
  { value: 'khong', label: 'Không có bệnh nền' },
  { value: 'khong-ro', label: 'Không rõ' },
];
/** Bệnh nền không dùng được siro → vẫn nhận lead, gắn cờ trong Sheet */
export const FLAGGED = ['cao-huyet-ap', 'co-thai'];
export const USERS = [
  { value: 'ban-than', label: 'Bản thân tôi' },
  { value: 'bo-me', label: 'Bố hoặc mẹ' },
  { value: 'nguoi-than-khac', label: 'Người thân khác' },
];
/** Cảm nhận chỉ hiển thị khi khách đã đồng ý và pháp chế đã duyệt */
export const validFeedback = (c: Content) =>
  c.feedback.enabled ? c.feedback.items.filter((i) => i.consent && i.approvedBy && i.approvedDate) : [];
