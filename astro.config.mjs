// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://chinhhang.pqa.com.vn',
  output: 'static', // mọi trang là HTML tĩnh; chỉ /api/lead chạy server
  adapter: vercel({ maxDuration: 60 }), // /api/lead tự thử lại Sheet, lâu nhất ~50 giây
  build: { inlineStylesheets: 'always' }, // nhúng CSS vào HTML → bớt 1 request chặn render
  compressHTML: true,
  image: { responsiveStyles: true },
  integrations: [sitemap({ filter: (page) => !page.includes('/cam-on') })],
  // Tạm thời: chưa có trang chủ riêng nên / mở Trà Bình An. Dùng 302 để trình duyệt và Google không nhớ cứng.
  redirects: { '/': { status: 302, destination: '/trabinhan/' } },
});
