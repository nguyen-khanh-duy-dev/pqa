import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { CONTENTS, leadValue, pkgLabel, validPkg, vnd } from '../../types';

export const prerender = false; // chạy server trên Vercel Function (region sin1 theo vercel.json)

// Lead tư vấn: chỉ Họ tên + Số điện thoại. Tư vấn viên gọi lại để tư vấn, không chốt đơn trên trang.
const sha256 = (s: string) => createHash('sha256').update(s.trim().toLowerCase()).digest('hex');
const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const clean = (p: string) => p.replace(/[\s.\-]/g, '');
const toE164 = (p: string) => clean(p).replace(/^\+?84/, '0').replace(/^0/, '84'); // 84xxxxxxxxx cho Meta
// Bỏ khoảng trắng và dấu nháy bao ngoài nếu lỡ dán kèm (VD: 'abc' hoặc "abc")
const env = (k: string): string =>
  String(process.env[k] ?? (import.meta.env as Record<string, string>)[k] ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const SOURCE: Record<string, string> = { 'thanh-day': 'Thanh đáy', 'form-cuoi': 'Form cuối trang', 'popup-lieu-trinh': 'Popup liệu trình' };

export const POST: APIRoute = async ({ request, clientAddress }) => {
  let d: any;
  try { d = await request.json(); } catch { return json({ ok: false }, 400); }

  if (d.website) return json({ ok: true }); // honeypot
  const c = CONTENTS[d.slug];
  const name = str(d.name, 60);
  const phone = clean(str(d.phone, 20));
  const eventId = str(d.eventId, 64);
  if (!c || name.length < 2 || !PHONE.test(phone) || !/^[\w-]{8,64}$/.test(eventId))
    return json({ ok: false, error: 'invalid' }, 422);

  const src0 = SOURCE[d.source] ? d.source : 'trang';
  // Gói khách chọn trong popup liệu trình (nếu có). Mã lạ → bỏ, giá trị tính lại ở server.
  const pkg = typeof d.package === 'string' && validPkg(c, d.package) ? d.package : '';
  const value = leadValue(c, pkg || undefined);
  // Ghi gói vào cột source để không phải đổi cấu trúc Sheet: "popup-lieu-trinh | Liệu trình nửa tháng"
  const source = pkg ? `${src0} | ${pkgLabel(c, pkg)}` : src0;
  const lead = {
    time: new Date().toISOString(), slug: c.slug, source, name, phone,
    utm: typeof d.utm === 'object' && d.utm ? d.utm : {}, pageUrl: str(d.pageUrl, 1000), eventId,
  };
  let ip = '';
  try { ip = clientAddress; } catch { ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? ''; }

  const opt = (body: unknown): RequestInit => ({
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(9000),
  });
  const skip = (why: string) => Promise.reject(new Error(`bỏ qua: ${why}`));

  const secret = env('SHEETS_WEBHOOK_SECRET');
  // Phân loại lỗi Sheet để trả kèm lý do ngắn (không lộ URL hay chuỗi bí mật)
  let sheetReason = '';

  // Chạy song song; một bên lỗi không làm hỏng bên kia
  const tasks: Promise<unknown>[] = [
    env('SHEETS_WEBHOOK_URL')
      ? fetch(env('SHEETS_WEBHOOK_URL'), opt({ secret, ...lead })).then(async (r) => {
          const t = (await r.text()).trim();
          if (r.ok && t === 'ok') return;
          sheetReason = t.startsWith('forbidden') ? 'forbidden' : /<html|<!doctype/i.test(t) ? 'html' : `http-${r.status}`;
          const hint = sheetReason === 'forbidden'
            ? ` | Vercel đã gửi secret dài ${secret.length} ký tự${secret ? '' : ' (TRỐNG – biến SHEETS_WEBHOOK_SECRET không có trong môi trường này)'}` +
              ` | biến đang có: ${Object.keys(process.env).filter((k) => /SHEET|TELEGRAM|META|ALLOW_TODO/i.test(k)).join(', ') || '(không có)'}`
            : '';
          throw new Error(`Sheet trả về ${r.status} "${t.slice(0, 120)}"${hint}`);
        }, (e) => {
          sheetReason = String(e?.name) === 'TimeoutError' ? 'timeout' : 'network';
          throw e;
        })
      : (sheetReason = 'thieu-url', skip('thiếu SHEETS_WEBHOOK_URL')),
    env('TELEGRAM_BOT_TOKEN')
      ? fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, opt({
          chat_id: env('TELEGRAM_CHAT_ID'),
          text: `Khách cần tư vấn – ${c.slug} (${SOURCE[src0] ?? src0})${pkg ? `\nGói: ${pkgLabel(c, pkg)} – ${vnd(value)}` : ''}\n${name} – ${phone}`,
        }))
      : skip('thiếu TELEGRAM_BOT_TOKEN'),
    env('META_CAPI_TOKEN') && env('PUBLIC_META_PIXEL_ID')
      ? fetch(
          `https://graph.facebook.com/${env('META_API_VERSION') || 'v21.0'}/${env('PUBLIC_META_PIXEL_ID')}/events?access_token=${env('META_CAPI_TOKEN')}`,
          opt({
            data: [{
              event_name: 'Lead', event_time: Math.floor(Date.now() / 1000), event_id: eventId,
              action_source: 'website', event_source_url: lead.pageUrl,
              user_data: {
                ph: [sha256(toE164(phone))], fn: [sha256(name)],
                client_ip_address: ip || undefined,
                client_user_agent: request.headers.get('user-agent') ?? '',
                fbp: d.fbp || undefined, fbc: d.fbc || undefined,
              },
              custom_data: { content_name: pkg || c.slug, content_category: src0, value, currency: 'VND' },
            }],
            ...(env('META_TEST_EVENT_CODE') ? { test_event_code: env('META_TEST_EVENT_CODE') } : {}),
          }),
        )
      : skip('thiếu META_CAPI_TOKEN/PUBLIC_META_PIXEL_ID'),
  ];
  const results = await Promise.allSettled(tasks);
  results.forEach((r, i) => r.status === 'rejected' && console.error('lead task', i, String(r.reason)));

  // Chỉ báo lỗi cho khách nếu KHÔNG lưu được vào Sheet
  const sheetOk = results[0]!.status === 'fulfilled';
  return json(sheetOk ? { ok: true } : { ok: false, reason: sheetReason || 'unknown' }, sheetOk ? 200 : 502);
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
