import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { CONTENTS, CONDITIONS, FLAGGED, leadValue, packageOptions } from '../../types';

export const prerender = false; // chạy server trên Vercel Function (region sin1 theo vercel.json)

/*
 * stage:
 *  quick   – thanh đáy: tên + SĐT            → thêm dòng Sheet, Telegram, CAPI Lead
 *  plan    – PopupPlan: thêm gói              → cập nhật đúng dòng theo eventId
 *  address – PopupAddress: địa chỉ, bệnh nền  → cập nhật dòng, Telegram "đơn hoàn tất"
 *  full    – form cuối trang (hoặc bước 1 lỗi): đủ trường → thêm/cập nhật dòng, Telegram, CAPI Lead
 */
type Stage = 'quick' | 'plan' | 'address' | 'full';
const STAGES: Stage[] = ['quick', 'plan', 'address', 'full'];

const sha256 = (s: string) => createHash('sha256').update(s.trim().toLowerCase()).digest('hex');
const PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const clean = (p: string) => p.replace(/[\s.\-]/g, '');
const toE164 = (p: string) => clean(p).replace(/^\+?84/, '0').replace(/^0/, '84'); // 84xxxxxxxxx cho Meta
const env = (k: string): string => (process.env[k] ?? (import.meta.env as Record<string, string>)[k] ?? '').trim();
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const COND = new Set(CONDITIONS.map((c) => c.value));
const SOURCE: Record<Stage, string> = { quick: 'thanh-day', plan: 'thanh-day', address: 'thanh-day', full: 'form-cuoi' };

export const POST: APIRoute = async ({ request, clientAddress }) => {
  let d: any;
  try { d = await request.json(); } catch { return json({ ok: false }, 400); }

  if (d.website) return json({ ok: true }); // honeypot
  const c = CONTENTS[d.slug];
  const stage = STAGES.includes(d.stage) ? (d.stage as Stage) : 'full';
  const name = str(d.name, 60);
  const phone = clean(str(d.phone, 20));
  const eventId = str(d.eventId, 64);
  const pkg = str(d.package, 40);
  const province = str(d.province, 80), ward = str(d.ward, 80), address = str(d.address, 200);
  const condition = str(d.condition, 40);

  const bad = () => json({ ok: false, error: 'invalid' }, 422);
  if (!c || name.length < 2 || !PHONE.test(phone) || !/^[\w-]{8,64}$/.test(eventId)) return bad();
  const pkgOk = packageOptions(c).some((p) => p.id === pkg);
  const addrOk = province && ward && address.length >= 3 && COND.has(condition);
  if (stage === 'plan' && !pkgOk) return bad();
  if (stage === 'address' && !addrOk) return bad();
  if (stage === 'full' && !(addrOk && pkgOk)) return bad();
  if (pkg && !pkgOk) return bad();

  const lead = {
    time: new Date().toISOString(), slug: c.slug, source: SOURCE[stage], stage, name, phone,
    province, ward, address, package: pkg, condition, note: str(d.note, 300),
    flag: FLAGGED.includes(condition) ? 'CAN_TU_VAN_SP_KHAC' : '',
    utm: typeof d.utm === 'object' && d.utm ? d.utm : {}, pageUrl: str(d.pageUrl, 1000), eventId,
  };
  let ip = '';
  try { ip = clientAddress; } catch { ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? ''; }

  const opt = (body: unknown): RequestInit => ({
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(9000),
  });
  const skip = (why: string) => Promise.reject(new Error(`bỏ qua: ${why}`));

  const tgText = stage === 'quick'
    ? `Lead mới (thanh đáy) – ${c.slug}\n${name} – ${phone}\nChưa có gói/địa chỉ – gọi lại nếu khách không hoàn tất`
    : [
        `${stage === 'full' ? 'Đơn mới (form cuối trang)' : 'Đơn hoàn tất (popup)'} – ${c.slug}`,
        `${name} – ${phone}`,
        pkg && `Gói: ${pkg}`,
        `Địa chỉ: ${[address, ward, province].filter(Boolean).join(', ')}`,
        `Bệnh nền: ${condition}${lead.flag ? ' (CẦN TƯ VẤN SP KHÁC)' : ''}`,
        lead.note,
      ].filter(Boolean).join('\n');
  const sendTg = stage !== 'plan';
  const sendCapi = stage === 'quick' || stage === 'full';

  // Chạy song song; một bên lỗi không làm hỏng bên kia
  const tasks: Promise<unknown>[] = [
    env('SHEETS_WEBHOOK_URL')
      ? fetch(env('SHEETS_WEBHOOK_URL'), opt({ secret: env('SHEETS_WEBHOOK_SECRET'), ...lead })).then(async (r) => {
          const t = (await r.text()).trim();
          if (!r.ok || t !== 'ok') throw new Error(`Sheet trả về ${r.status} "${t.slice(0, 80)}"`);
        })
      : skip('thiếu SHEETS_WEBHOOK_URL'),
    !sendTg ? Promise.resolve()
      : env('TELEGRAM_BOT_TOKEN')
        ? fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, opt({ chat_id: env('TELEGRAM_CHAT_ID'), text: tgText }))
        : skip('thiếu TELEGRAM_BOT_TOKEN'),
    !sendCapi ? Promise.resolve()
      : env('META_CAPI_TOKEN') && env('PUBLIC_META_PIXEL_ID')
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
                custom_data: { content_name: c.slug, content_category: lead.source, value: leadValue(c, pkg), currency: 'VND' },
              }],
              ...(env('META_TEST_EVENT_CODE') ? { test_event_code: env('META_TEST_EVENT_CODE') } : {}),
            }),
          )
        : skip('thiếu META_CAPI_TOKEN/PUBLIC_META_PIXEL_ID'),
  ];
  const results = await Promise.allSettled(tasks);
  results.forEach((r, i) => r.status === 'rejected' && console.error('lead task', i, stage, String(r.reason)));

  // Chỉ báo lỗi cho khách nếu KHÔNG lưu được vào Sheet
  const sheetOk = results[0]!.status === 'fulfilled';
  return json({ ok: sheetOk }, sheetOk ? 200 : 502);
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
