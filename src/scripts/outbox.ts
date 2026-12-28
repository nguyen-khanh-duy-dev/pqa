// Hàng chờ gửi lead: khách thấy "Cảm ơn" ngay, việc gửi chạy ngầm phía sau.
// Gửi lần đầu + tối đa 2 lần gửi lại. Vẫn lỗi → lead nằm lại trong localStorage của máy khách,
// tự gửi tiếp khi có mạng trở lại hoặc khi khách mở lại trang. Gửi xong thì xóa khỏi máy.
export interface Lead { eventId: string; at: number; [k: string]: unknown }

const KEY = 'pqa-outbox';
const RETRY_MS = [2000, 6000]; // chờ trước lần gửi lại thứ 1 và thứ 2
const MAX_AGE = 7 * 86400_000; // quá 7 ngày thì bỏ, không giữ SĐT khách trên máy lâu hơn
const SETTLE = 90_000; // lead mới hơn mức này có thể đang được tab khác gửi

let memory: Lead[] = []; // dự phòng khi trình duyệt chặn localStorage
const read = (): Lead[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch { return memory; }
};
const write = (list: Lead[]) => {
  memory = list;
  try { list.length ? localStorage.setItem(KEY, JSON.stringify(list)) : localStorage.removeItem(KEY); } catch { /* dùng memory */ }
};
const remove = (id: string) => write(read().filter((l) => l.eventId !== id));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** saved: đã lưu · rejected: dữ liệu không hợp lệ, gửi lại vô ích · failed: server đã tự thử đủ lần · network: chưa có phản hồi */
async function post(lead: Lead): Promise<'saved' | 'rejected' | 'failed' | 'network'> {
  try {
    const res = await fetch('/api/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lead),
      keepalive: true, // vẫn gửi tiếp nếu khách đóng trang ngay
    });
    if (res.ok) return 'saved';
    if (res.status === 400 || res.status === 422) return 'rejected';
    const body = await res.json().catch(() => null);
    return body?.reason ? 'failed' : 'network';
  } catch { return 'network'; }
}

const busy = new Set<string>();
async function deliver(lead: Lead): Promise<boolean> {
  if (busy.has(lead.eventId)) return false;
  busy.add(lead.eventId);
  try {
    for (let i = 0; ; i++) {
      const r = await post(lead);
      if (r === 'saved' || r === 'rejected') {
        remove(lead.eventId);
        if (r === 'saved') dispatchEvent(new CustomEvent('lead-saved', { detail: lead.eventId })); // tba.ts: lead kẹt đã gửi xong ở phía sau
        return r === 'saved';
      }
      if (r === 'failed' || i >= RETRY_MS.length) return false;
      await wait(RETRY_MS[i]!);
    }
  } finally { busy.delete(lead.eventId); }
}

/** Cất lead vào máy trước rồi mới gửi. Trả về true nếu server đã lưu. */
export function send(lead: Lead) {
  write([...read().filter((l) => l.eventId !== lead.eventId), lead]);
  return deliver(lead);
}

/** Bỏ một lead còn kẹt (khách đã sửa thông tin và gửi bản mới) */
export const drop = remove;

/** Gửi lại các lead còn kẹt. Trả về mã những lead đã gửi được. */
export async function flush(minAge = SETTLE): Promise<string[]> {
  const now = Date.now();
  const all = read();
  const list = all.filter((l) => now - l.at < MAX_AGE);
  if (list.length !== all.length) write(list);
  const done: string[] = [];
  for (const l of list) if (now - l.at >= minAge && (await deliver(l))) done.push(l.eventId);
  return done;
}
