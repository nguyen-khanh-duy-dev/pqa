import data from './content/hen-suyen.json';
import tba from './content/trabinhan.json';
import nt from './content/nhuan-trang.json';
import tc from './content/thu-can-duong-huyet.json';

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
  feedback: { enabled: boolean; title: string; disclaimer: string; items: FeedbackItem[]; videos: FeedbackVideo[] };
};

export const CONTENT = data as Content;
export const CONTENTS: Record<string, Content> = { [CONTENT.slug]: CONTENT };

/** Trang Trà Bình An (/trabinhan): bán 1 sản phẩm, đơn có địa chỉ và số hộp */
export const TBA = tba as Omit<typeof tba, 'offerEnd' | 'policies'> & { offerEnd: string | null; policies: { slug: string; title: string; body: string[] }[] };
export const TBA_MAX_QTY = 20;
/** Trang Cốm Nhuận Tràng (/nhuan-trang) */
export const NT = nt;
/** Trang PQA Thư Can Dưỡng Huyết 250ml (/thu-can-duong-huyet) */
export const TC = tc;

/** Các trang nhận đơn trực tiếp (có địa chỉ, số hộp): /api/lead tra theo slug, giá lấy từ đây */
export interface Shop { slug: string; callbackId: string; quoteId?: string; contentName: string; icon: string; product: { id: string; name: string; price: number } }
export const SHOPS: Record<string, Shop> = {
  [TBA.slug]: { ...TBA, contentName: 'landing-pqa', icon: '🧧 ' },
  [NT.slug]: { ...NT, contentName: 'nhuan-trang', icon: '🌿 ' },
  [TC.slug]: { ...TC, contentName: TC.slug, icon: '💧 ' },
};
/** Chính sách đã có nội dung (body rỗng = chờ công ty: chưa tạo trang, chưa hiện liên kết) */
export const tbaPolicies = TBA.policies.filter((p) => p.body.length > 0);

export const PLACEHOLDER = '/images/placeholder.svg';
export const vnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';

/** Gói liệu trình: giá phải bằng tổng các món (scripts/check-content.mjs kiểm tra khi build) */
export const planSum = (p: Content['packages']['plans'][number]) => p.items.reduce((s, it) => s + it.qty * it.unitPrice, 0);

/** Số điện thoại dễ đọc: 0367352792 → "0367 352 792" */
export const phoneText = (p: string) => p.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
/** **chữ** trong JSON → in đậm */
export const bold = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/** Mã mua lẻ = bottles[].id + số lượng: "le-250ml-x3" (3 chai 250ml), "thap-toan-x1" */
export const MAX_QTY = 10;

/** Giá trị gửi Pixel/CAPI (VND) theo mã gói khách chọn; không có gói → giá 1 chai 250ml (món đầu tiên) */
export const leadValue = (c: Content, pkgId?: string) => {
  const plan = c.packages.plans.find((p) => p.id === pkgId);
  if (plan) return plan.price;
  for (const b of c.packages.bottles) {
    const m = pkgId?.match(new RegExp('^' + b.id + '-x(\\d{1,2})$'));
    if (m && +m[1] >= 1 && +m[1] <= MAX_QTY) return b.price * +m[1];
  }
  return c.packages.bottles[0].price;
};
/** Mã gói hợp lệ hay không (chặn giá trị lạ gửi lên API) */
export const validPkg = (c: Content, pkgId: string) =>
  c.packages.plans.some((p) => p.id === pkgId) ||
  c.packages.bottles.some((b) => new RegExp('^' + b.id + '-x([1-9]|10)$').test(pkgId));
/** Tên gói đọc được, cho Telegram/Sheet */
export const pkgLabel = (c: Content, pkgId: string) => {
  const plan = c.packages.plans.find((p) => p.id === pkgId);
  if (plan) return plan.label;
  const b = c.packages.bottles.find((b) => pkgId.startsWith(b.id + '-x'));
  return b ? `Mua lẻ ${b.label.replace(/^Chai/, 'chai')} × ${pkgId.split('-x').pop()}` : '';
};

/** Cảm nhận chỉ hiển thị khi khách đã đồng ý và pháp chế đã duyệt */
export const validFeedback = (c: Content) =>
  c.feedback.enabled ? c.feedback.items.filter((i) => i.consent && i.approvedBy && i.approvedDate) : [];
export const validVideos = (c: Content) =>
  c.feedback.enabled ? (c.feedback.videos ?? []).filter((v) => v.youtubeId && v.consent && v.approvedBy && v.approvedDate) : [];
