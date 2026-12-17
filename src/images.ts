import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('./assets/*.{jpg,jpeg,png,webp}', { eager: true });

/** Lấy ảnh trong src/assets theo tên file khai báo ở JSON */
export function img(name: string): ImageMetadata {
  const f = files[`./assets/${name}`];
  if (!f) throw new Error(`Không tìm thấy ảnh src/assets/${name}`);
  return f.default;
}
