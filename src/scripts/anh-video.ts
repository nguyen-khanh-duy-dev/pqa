// Bộ ảnh và video bấm để phát, dùng chung cho /nhuan-trang và /hen-suyen
// Bấm ảnh nhỏ thì đổi ảnh lớn
document.querySelectorAll('[data-bo-anh]').forEach((bo) => {
  const lon = [...bo.querySelectorAll<HTMLImageElement>('.big img')];
  const nho = [...bo.querySelectorAll('.ths button')];
  const chu = bo.querySelector('.cap');
  nho.forEach((nut, i) => nut.addEventListener('click', () => {
    lon.forEach((anh, n) => { anh.hidden = n !== i; });
    nho.forEach((x, n) => x.setAttribute('aria-pressed', String(n === i)));
    if (chu) chu.textContent = nut.getAttribute('aria-label');
  }));
});

// Bấm video thì phát ngay trên trang. Mỗi lúc chỉ một video chạy.
const videos = [...document.querySelectorAll<HTMLAnchorElement>('a[data-yt]')];
videos.forEach((a) => {
  a.dataset.goc = a.innerHTML;
  a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (a.querySelector('iframe')) return;
    videos.forEach((v) => { if (v.querySelector('iframe')) v.innerHTML = v.dataset.goc!; });
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.yt}?autoplay=1&playsinline=1&rel=0`;
    f.title = (a.getAttribute('aria-label') || 'Video').replace('Xem video: ', '');
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    a.replaceChildren(f);
    f.focus();
  });
});
export {};
