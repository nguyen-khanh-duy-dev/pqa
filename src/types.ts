import data from './content/hen-suyen.json';
import tba from './content/trabinhan.json';
import nt from './content/nhuan-trang.json';
import tc from './content/thu-can-duong-huyet.json';
import ik from './content/ich-khi-thang-duong.json';

/** Trang Siro PQA Hen Suyễn (/hen-suyen) */
export const HS = data;

/** Trang Trà Bình An (/trabinhan): bán 1 sản phẩm, đơn có địa chỉ và số hộp */
export const TBA = tba as Omit<typeof tba, 'offerEnd' | 'policies'> & { offerEnd: string | null; policies: { slug: string; title: string; body: string[] }[] };
export const TBA_MAX_QTY = 20;
/** Trang Cốm Nhuận Tràng (/nhuan-trang) */
export const NT = nt;
/** Trang PQA Thư Can Dưỡng Huyết 250ml (/thu-can-duong-huyet) */
export const TC = tc;
/** Trang PQA Ích Khí Thăng Dương (/ich-khi-thang-duong) */
export const IK = ik;

/** Các trang nhận đơn trực tiếp (có địa chỉ, số hộp): /api/lead tra theo slug, giá lấy từ đây */
export interface Shop { slug: string; callbackId: string; quoteId?: string; contentName: string; icon: string; product: { id: string; name: string; price: number } }
export const SHOPS: Record<string, Shop> = {
  [TBA.slug]: { ...TBA, contentName: 'landing-pqa', icon: '🧧 ' },
  [NT.slug]: { ...NT, contentName: 'nhuan-trang', icon: '🌿 ' },
  [TC.slug]: { ...TC, contentName: TC.slug, icon: '💧 ' },
  [IK.slug]: { ...IK, contentName: IK.product.name, icon: '🌸 ' },
  [HS.slug]: { ...HS, contentName: HS.slug, icon: '🍃 ' },
};
/** Trang chủ (/): chỉ có ô "Gọi lại". Mã gửi về Sheet → tên trong ô chọn */
export const HOME = {
  slug: 'trang-chu',
  packages: {
    'trang-chu-tu-van': 'Chưa rõ, cần tư vấn',
    'trang-chu-nhuan-trang': 'Cốm Nhuận Tràng PQA',
    'trang-chu-hen-suyen': 'Siro PQA Dùng Cho Người Hen Suyễn',
    'trang-chu-thu-can': 'PQA Thư Can Dưỡng Huyết',
    'trang-chu-ich-khi': 'PQA Ích Khí Thăng Dương',
    'trang-chu-tra-binh-an': 'Trà Bình An',
  } as Record<string, string>,
};
/** Trang chủ dưới dạng Shop cho /api/lead. Mã lạ → "trang-chu-tu-van" */
export const homeShop = (pkg: unknown): Shop => {
  const id = Object.hasOwn(HOME.packages, String(pkg)) ? String(pkg) : 'trang-chu-tu-van';
  return { slug: HOME.slug, callbackId: id, contentName: HOME.slug, icon: '', product: { id, name: `trang chủ: ${HOME.packages[id]}`, price: 0 } };
};
/** Chính sách đã có nội dung (body rỗng = chờ công ty: chưa tạo trang, chưa hiện liên kết) */
export const tbaPolicies = TBA.policies.filter((p) => p.body.length > 0);

export const vnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';

/** Số điện thoại dễ đọc: 0962162350 → "0962 162 350" */
export const phoneText = (p: string) => p.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');

// ---- Đơn của trang Hen Suyễn cũ (chỉ tên + SĐT, có thể kèm mã gói) còn chờ gửi lại trên máy khách ----
const old = HS.oldPackages;
/** Mã gói cũ → tên và giá. Mua lẻ = bottles[].id + số lượng: "le-250ml-x3". Mã lạ → undefined */
export const oldPkg = (id: unknown): { id: string; label: string; price: number } | undefined => {
  const plan = old.plans.find((p) => p.id === id);
  if (plan) return plan;
  const m = String(id).match(/^(.+)-x([1-9]|10)$/);
  const b = m && old.bottles.find((x) => x.id === m[1]);
  return b ? { id: m[0], label: `Mua lẻ ${b.label.replace(/^Chai/, 'chai')} × ${m[2]}`, price: b.price * Number(m[2]) } : undefined;
};
