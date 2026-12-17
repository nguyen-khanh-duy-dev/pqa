import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { CONTENTS, FLAGGED, leadValue, packageOptions } from '../../types';

export const prerender = false; // chạy server trên Vercel Function (region sin1 theo vercel.json)

const sha256 = (s: string) => createHash('sha256').update(s.trim().toLowerCase()).digest('hex');
const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const clean = (p: string) => p.replace(/[\s.\-]/g, '');
// chuẩn hóa SĐT sang 84xxxxxxxxx cho Meta
const toE164 = (p: string) => clean(p).replace(/^\+?84/, '0').replace(/^0/, '84');
// Biến môi trường: ưu tiên runtime (Vercel), dự phòng giá trị lúc build/dev
const env = (k: string): string => (process.env[k] ?? (import.meta.env as Record<string, string>)[k] ?? '').trim();
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

const FORM_LABEL: Record<string, string> = { consult: 'Tư vấn', order: 'Đặt hàng' };

export const POST: APIRoute = async ({ request, clientAddress }) => {
  let d: any;
  try { d = await request.json(); } catch { return json({ ok: false }, 400); }

  if (d.website) return json({ ok: true }); // honeypot
  const c = CONTENTS[d.slug];
  const form = d.form === 'order' ? 'order' : 'consult';
  const name = str(d.name, 60);
  const phone = clean(str(d.phone, 20));
  const address = str(d.address, 200);
  const pkg = str(d.package, 40);
  if (!c || name.length < 2 || !PHONE.test(phone)) return json({ ok: false, error: 'invalid' }, 422);
  if (form === 'order' && (address.length < 8 || !packageOptions(c).some((p) => p.id === pkg)))
    return json({ ok: false, error: 'invalid' }, 422);

  const now = Math.floor(Date.now() / 1000);
  const condition = str(d.condition, 40);
  const lead = {
    time: new Date().toISOString(), slug: c.slug, form, name, phone, address,
    user: str(d.user, 40), package: pkg, condition, note: str(d.note, 300),
    flag: FLAGGED.includes(condition) ? 'CAN_TU_VAN_SP_KHAC' : '',
    utm: typeof d.utm === 'object' && d.utm ? d.utm : {}, pageUrl: str(d.pageUrl, 1000), eventId: str(d.eventId, 64),
  };
  let ip = '';
  try { ip = clientAddress; } catch { ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? ''; }

  const opt = (body: unknown): RequestInit => ({
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
  });
  const skip = (why: string) => Promise.reject(new Error(`bỏ qua: thiếu ${why}`));
  const tg = [
    `Lead ${FORM_LABEL[form]} – ${lead.slug}`,
    `${lead.name} – ${lead.phone}`,
    lead.address && `Địa chỉ: ${lead.address}`,
    lead.user && `Người dùng: ${lead.user}`,
    lead.package && `Gói: ${lead.package}`,
    `Bệnh nền: ${lead.condition}${lead.flag ? ' (CẦN TƯ VẤN SP KHÁC)' : ''}`,
    lead.note,
  ].filter(Boolean).join('\n');

  // Chạy song song; một bên lỗi không làm hỏng bên kia
  const tasks: Promise<Response>[] = [
    env('SHEETS_WEBHOOK_URL')
      ? fetch(env('SHEETS_WEBHOOK_URL'), opt({ secret: env('SHEETS_WEBHOOK_SECRET'), ...lead }))
      : skip('SHEETS_WEBHOOK_URL'),
    env('TELEGRAM_BOT_TOKEN')
      ? fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, opt({ chat_id: env('TELEGRAM_CHAT_ID'), text: tg }))
      : skip('TELEGRAM_BOT_TOKEN'),
    env('META_CAPI_TOKEN') && env('PUBLIC_META_PIXEL_ID')
      ? fetch(
          `https://graph.facebook.com/${env('META_API_VERSION') || 'v21.0'}/${env('PUBLIC_META_PIXEL_ID')}/events?access_token=${env('META_CAPI_TOKEN')}`,
          opt({
            data: [{
              event_name: 'Lead', event_time: now, event_id: lead.eventId,
              action_source: 'website', event_source_url: lead.pageUrl,
              user_data: {
                ph: [sha256(toE164(phone))], fn: [sha256(name)],
                client_ip_address: ip || undefined,
                client_user_agent: request.headers.get('user-agent') ?? '',
                fbp: d.fbp || undefined, fbc: d.fbc || undefined,
              },
              custom_data: { content_name: c.slug, content_category: form, value: leadValue(c, pkg), currency: 'VND' },
            }],
            ...(env('META_TEST_EVENT_CODE') ? { test_event_code: env('META_TEST_EVENT_CODE') } : {}),
          }),
        )
      : skip('META_CAPI_TOKEN/PUBLIC_META_PIXEL_ID'),
  ];
  const results = await Promise.allSettled(tasks);
  results.forEach((r, i) => r.status === 'rejected' && console.error('lead task', i, String(r.reason)));

  // Chỉ báo lỗi cho khách nếu KHÔNG lưu được vào Sheet
  const r0 = results[0];
  const sheetOk = r0.status === 'fulfilled' && r0.value.ok;
  return json({ ok: sheetOk }, sheetOk ? 200 : 502);
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
