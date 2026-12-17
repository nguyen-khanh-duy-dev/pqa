// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

export default defineConfig({
  site: 'https://chinhhang.pqa.com.vn',
  output: 'static', // mọi trang là HTML tĩnh; chỉ /api/lead chạy server
  adapter: vercel(),
  build: { inlineStylesheets: 'always' }, // nhúng CSS vào HTML → bớt 1 request chặn render
  compressHTML: true,
  image: { responsiveStyles: true },
  redirects: { '/': '/hen-suyen' },
});
