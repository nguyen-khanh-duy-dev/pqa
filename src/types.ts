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
type Plan = { id: string; label: string; price: number; freeShip: boolean; desc?: string };
export type Content = Omit<typeof data, 'feedback' | 'packages'> & {
  feedback: { enabled: boolean; title: string; items: FeedbackItem[] };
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

export const CONDITIONS = [
  { value: 'cao-huyet-ap', label: 'Cao huyết áp' },
  { value: 'tieu-duong', label: 'Tiểu đường' },
  { value: 'co-thai', label: 'Đang mang thai' },
  { value: 'khong', label: 'Không có bệnh nền' },
  { value: 'khong-ro', label: 'Không rõ' },
];
/** Bệnh nền không dùng được siro → vẫn nhận đơn, gắn cờ trong Sheet */
export const FLAGGED = ['cao-huyet-ap', 'co-thai'];
export const WARN_TEXT = 'Siro không dùng cho tình trạng này. Tư vấn viên sẽ gọi để giới thiệu sản phẩm phù hợp.';
export const DISCLAIMER = 'Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.';

/** Cảm nhận chỉ hiển thị khi khách đã đồng ý và pháp chế đã duyệt */
export const validFeedback = (c: Content) =>
  c.feedback.enabled ? c.feedback.items.filter((i) => i.consent && i.approvedBy && i.approvedDate) : [];
