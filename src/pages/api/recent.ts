import type { APIRoute } from 'astro';

export const prerender = false;

// Danh sách khách gần đây cho thông báo chạy trên trang. Lấy từ Apps Script (đã che tên, không có SĐT).
// Cache 60 giây ở Vercel để không gọi Google mỗi lượt xem.
const env = (k: string): string =>
  String(process.env[k] ?? (import.meta.env as Record<string, string>)[k] ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();

type Item = { n: string; t: string; o: boolean; p: string; x: string };

export const GET: APIRoute = async () => {
  const url = env('SHEETS_WEBHOOK_URL');
  let items: Item[] = [];
  if (url) {
    try {
      const u = new URL(url);
      u.searchParams.set('action', 'recent');
      u.searchParams.set('secret', env('SHEETS_WEBHOOK_SECRET'));
      const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(6000) });
      const text = await r.text();
      const data = JSON.parse(text);
      if (Array.isArray(data)) {
        items = data
          .filter((x) => x && typeof x.n === 'string' && /^\p{L}\*\*\*$/u.test(x.n) && !isNaN(Date.parse(x.t)))
          .slice(0, 15)
          .map((x) => ({
            n: x.n, t: x.t, o: !!x.o,
            // Gói khách chọn: chỉ nhận đúng các mẫu do /api/lead ghi, tránh chèn nội dung lạ
            p: typeof x.p === 'string' && /^(Liệu trình [\p{L} ]{1,30}|Mua lẻ chai \d{2,4}ml × \d{1,2})$/u.test(x.p) ? x.p : '',
            x: typeof x.x === 'string' && /^(Chú|Cô|Anh|Chị|Bác|Ông|Bà)$/.test(x.x) ? x.x : '',
          }));
      }
    } catch (e) {
      console.error('recent:', String(e).slice(0, 200));
    }
  }
  return new Response(JSON.stringify({ items }), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
    },
  });
};
