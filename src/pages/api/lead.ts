import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { CONTENTS, SHOPS, TBA_MAX_QTY, leadValue, pkgLabel, validPkg, vnd } from '../../types';

export const prerender = false; // chạy server trên Vercel Function (region sin1 theo vercel.json)

// /hen-suyen: lead tư vấn, chỉ Họ tên + Số điện thoại. Tư vấn viên gọi lại, không chốt đơn trên trang.
// /trabinhan, /nhuan-trang, /thu-can-duong-huyet (SHOPS): đơn đặt hàng, thêm địa chỉ (bắt buộc) và số hộp; giá luôn tính lại ở server.
//             kind "callback" (ô "Gọi lại"): chỉ có số điện thoại, chưa phải đơn hàng. Form "Đăng ký tư vấn" gửi thêm tên và ghi chú.
const sha256 = (s: string) => createHash('sha256').update(s.trim().toLowerCase()).digest('hex');
const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const clean = (p: string) => p.replace(/[\s.\-]/g, '');
const toE164 = (p: string) => clean(p).replace(/^\+?84/, '0').replace(/^0/, '84'); // 84xxxxxxxxx cho Meta
// Bỏ khoảng trắng và dấu nháy bao ngoài nếu lỡ dán kèm (VD: 'abc' hoặc "abc")
const env = (k: string): string =>
  String(process.env[k] ?? (import.meta.env as Record<string, string>)[k] ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const SOURCE: Record<string, string> = { 'thanh-day': 'Thanh đáy', 'form-cuoi': 'Form cuối trang', 'popup-lieu-trinh': 'Popup liệu trình' };
const TBA_SOURCE = ['tu-van', 'thanh-day']; // thanh-day: đơn từ bản trang cũ còn kẹt trên máy khách

// Google Sheet: chữ bắt đầu bằng = + - @ phải ghi dạng văn bản, không chạy như công thức
const cell = (s: string) => (/^[=+\-@]/.test(s) ? `'${s}` : s);

const RETRY_MS = [1000, 3000]; // chờ trước lần gửi lại thứ 1 và thứ 2

export const POST: APIRoute = async ({ request, clientAddress }) => {
  let d: any;
  try { d = await request.json(); } catch { return json({ ok: false }, 400); }

  if (d.website) return json({ ok: true }); // honeypot
  const shop = Object.hasOwn(SHOPS, String(d.slug)) ? SHOPS[d.slug] : undefined;
  const tea = !!shop;
  const c = tea || !Object.hasOwn(CONTENTS, String(d.slug)) ? undefined : CONTENTS[d.slug];
  const callback = tea && d.kind === 'callback';
  const askName = !callback || d.name !== undefined;
  const name = askName ? str(d.name, 60) : '';
  const note = callback ? str(String(d.note ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), 300) : '';
  const phone = clean(str(d.phone, 20));
  const eventId = str(d.eventId, 64);
  const address = tea && !callback ? str(String(d.address ?? '').replace(/\s+/g, ' '), 200) : '';
  const quantity = Math.min(TBA_MAX_QTY, Math.max(1, Math.trunc(Number(d.quantity)) || 1));
  if ((!c && !tea) || (askName && name.length < 2) || (tea && !callback && address.length < 5) || !PHONE.test(phone) || !/^[\w-]{8,64}$/.test(eventId))
    return json({ ok: false, error: 'invalid' }, 422);

  const slug = c?.slug ?? shop!.slug;
  const src0 = callback ? 'goi-lai' : (tea ? TBA_SOURCE.includes(d.source) : SOURCE[d.source]) ? d.source : 'trang';
  // Gói khách chọn trong popup liệu trình (nếu có). Mã lạ → bỏ, giá trị tính lại ở server.
  const pkg = callback ? (shop!.quoteId && d.package === shop!.quoteId ? shop!.quoteId : shop!.callbackId) : !c ? shop!.product.id : typeof d.package === 'string' && validPkg(c, d.package) ? d.package : '';
  const value = c ? leadValue(c, pkg || undefined) : shop!.product.price * quantity;
  // Ghi gói vào cột source để không phải đổi cấu trúc Sheet: "popup-lieu-trinh | Liệu trình nửa tháng"
  const source = !c ? `${src0}|${pkg}` : pkg ? `${src0} | ${pkgLabel(c, pkg)}` : src0;
  // Lead gửi lại muộn giữ đúng giờ khách bấm (tối đa 7 ngày trước)
  const now = Date.now();
  const at = typeof d.at === 'number' && d.at <= now && now - d.at < 7 * 86400_000 ? d.at : now;
  const lead = {
    time: new Date(at).toISOString(), slug, source, name, phone,
    utm: typeof d.utm === 'object' && d.utm ? d.utm : {}, pageUrl: str(d.pageUrl, 1000), eventId,
    ...(tea && !callback ? { address, quantity } : {}), ...(note ? { note } : {}),
  };
  let ip = '';
  try { ip = clientAddress; } catch { ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? ''; }

  const opt = (body: unknown, ms = 9000): RequestInit => ({
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(ms),
  });

  const secret = env('SHEETS_WEBHOOK_SECRET');
  // Phân loại lỗi Sheet để trả kèm lý do ngắn (không lộ URL hay chuỗi bí mật)
  let sheetReason = '';

  const saveToSheet = async () => {
    if (!env('SHEETS_WEBHOOK_URL')) { sheetReason = 'thieu-url'; throw new Error('thiếu SHEETS_WEBHOOK_URL'); }
    let r: Response, t: string;
    try {
      r = await fetch(env('SHEETS_WEBHOOK_URL'), opt({ secret, ...lead, name: cell(name) }, 12000));
      t = (await r.text()).trim();
    } catch (e) {
      sheetReason = (e as Error)?.name === 'TimeoutError' ? 'timeout' : 'network';
      throw e;
    }
    if (r.ok && (t === 'ok' || t === 'ok-dup')) return t; // ok-dup: eventId này đã có trong Sheet
    sheetReason = t.startsWith('forbidden') ? 'forbidden' : /<html|<!doctype/i.test(t) ? 'html' : `http-${r.status}`;
    const hint = sheetReason === 'forbidden'
      ? ` | Vercel đã gửi secret dài ${secret.length} ký tự${secret ? '' : ' (TRỐNG – biến SHEETS_WEBHOOK_SECRET không có trong môi trường này)'}` +
        ` | biến đang có: ${Object.keys(process.env).filter((k) => /SHEET|TELEGRAM|META|ALLOW_TODO/i.test(k)).join(', ') || '(không có)'}`
      : '';
    throw new Error(`Sheet trả về ${r.status} "${t.slice(0, 120)}"${hint}`);
  };

  // Ghi Sheet: lần đầu + 2 lần gửi lại. Khách đã thấy "Cảm ơn" nên chờ ở đây không ảnh hưởng.
  const sheetWithRetry = async () => {
    for (let i = 0; ; i++) {
      try { return await saveToSheet(); } catch (e) {
        console.error(`lead sheet, lần ${i + 1}/3:`, String(e));
        if (i >= RETRY_MS.length || sheetReason === 'thieu-url') return '';
        await new Promise((r) => setTimeout(r, RETRY_MS[i]));
      }
    }
  };

  // Telegram: báo lead mới, đồng thời là nơi lưu dự phòng khi Sheet lỗi cả 3 lần
  const message = c
    ? `Khách cần tư vấn – ${c.slug} (${SOURCE[src0] ?? src0})${pkg ? `\nGói: ${pkgLabel(c, pkg)} – ${vnd(value)}` : ''}\n${name} – ${phone}`
    : callback ? `Khách xin gọi lại, ${shop!.product.name}${name ? ` · ${name}` : ''} · ${phone}${note ? `\nKhách hỏi: ${note}` : ''}`
    : `${shop!.icon}${shop!.product.name} × ${quantity} (${vnd(value)}) · ${name} · ${phone} · ${address} · nguồn: ${src0}`;
  const telegram = async (sheetOk: boolean) => {
    if (!env('TELEGRAM_BOT_TOKEN')) return false;
    try {
      const r = await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, opt({
        chat_id: env('TELEGRAM_CHAT_ID'),
        text: `${sheetOk ? '' : '⚠️ CHƯA VÀO SHEET – hãy chép tay khách này\n'}${message}`,
      }));
      if (!r.ok) throw new Error(`http-${r.status}`);
      return true;
    } catch (e) {
      console.error('lead telegram:', e instanceof Error ? e.name + ' ' + e.message : 'lỗi');
      return false;
    }
  };

  const sendMeta = () =>
    !callback && env('META_CAPI_TOKEN') && env('PUBLIC_META_PIXEL_ID')
      ? fetch(
          `https://graph.facebook.com/${env('META_API_VERSION') || 'v21.0'}/${env('PUBLIC_META_PIXEL_ID')}/events?access_token=${env('META_CAPI_TOKEN')}`,
          opt({
            data: [{
              event_name: 'Lead', event_time: Math.floor(at / 1000), event_id: eventId,
              action_source: 'website', event_source_url: lead.pageUrl,
              user_data: {
                // Các trang này ghi rõ thông tin chỉ dùng để xác nhận đơn và giao hàng → không gửi tên, SĐT (kể cả đã băm) cho Meta
                ...(tea ? {} : { ph: [sha256(toE164(phone))], fn: [sha256(name)] }),
                client_ip_address: ip || undefined,
                client_user_agent: request.headers.get('user-agent') ?? '',
                fbp: d.fbp || undefined, fbc: d.fbc || undefined,
              },
              custom_data: { content_name: c ? pkg || c.slug : shop!.contentName, content_category: src0, value, currency: 'VND' },
            }],
            ...(env('META_TEST_EVENT_CODE') ? { test_event_code: env('META_TEST_EVENT_CODE') } : {}),
          }),
        )
      : Promise.resolve();

  const meta = sendMeta().catch((e) => console.error('lead meta:', (e as Error)?.name));
  const sheet = await sheetWithRetry();
  const backup = sheet === 'ok-dup' ? true : await telegram(!!sheet);
  await meta;

  if (sheet || backup) return json({ ok: true });
  // Không nơi nào nhận: ghi vào log Vercel để còn tra lại, máy khách cũng giữ một bản và tự gửi lại sau
  console.error('LEAD CHƯA LƯU', JSON.stringify({ time: lead.time, source, name, phone, ...(tea && !callback ? { address, quantity } : {}), ...(note ? { note } : {}), eventId }));
  return json({ ok: false, reason: sheetReason || 'unknown' }, 502);
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
