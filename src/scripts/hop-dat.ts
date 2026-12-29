// Hộp đặt hàng (#hop-dat), dùng chung cho /trabinhan, /nhuan-trang và /hen-suyen
import { send } from './track.js';
const hop = document.getElementById('hop-dat') as HTMLDialogElement | null;
const form = document.querySelector<HTMLFormElement>('#dat-hang form[data-lead-form]');

if (hop && form && typeof hop.showModal === 'function') {
  const khoi = form.parentElement!; // gồm form và lời cảm ơn [data-lead-ok]
  const cha = khoi.parentElement!;
  const cho = hop.querySelector('[data-cho-form]')!;
  const moc = document.createComment('form dat hang');
  khoi.before(moc);
  const root = document.documentElement;

  const moHop = (nut: Element) => {
    const r = form.getBoundingClientRect();
    if (r.top >= 0 && r.bottom <= innerHeight && r.height) {
      form.querySelector<HTMLInputElement>('[name="name"]')!.focus(); // form đã ở trước mắt
      return;
    }
    cha.style.minHeight = cha.offsetHeight + 'px'; // giữ chỗ, trang không giật
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable'; // máy tính: mất thanh cuộn không làm trang xê ngang
    cho.append(khoi);
    hop.showModal();
    // Chỉ để biết bao nhiêu người mở form, không phải đơn hàng hay chuyển đổi
    send('order_open', { button: nut.closest('.bar') ? 'thanh-day' : 'khoi-mua' });
  };

  document.addEventListener('click', (e) => {
    const nut = (e.target as Element).closest('a[href="#dat-hang"]');
    if (!nut || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    moHop(nut);
  });
  hop.querySelector('[data-dong]')!.addEventListener('click', () => hop.close());
  hop.addEventListener('click', (e) => { if (e.target === hop) hop.close(); });
  hop.addEventListener('close', () => {
    moc.after(khoi);
    cha.style.minHeight = '';
    root.style.scrollbarGutter = '';
  });
}
