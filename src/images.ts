import type { ImageMetadata } from "astro";

// Ảnh đặt trong src/assets (khai báo trong JSON bằng tên file, không có "/" đầu) → Astro tự tối ưu AVIF/WebP
const files = import.meta.glob<{ default: ImageMetadata }>(
  "./assets/**/*.{jpg,jpeg,png,webp}",
  { eager: true },
);

/** Ảnh đã có trong src/assets chưa (chưa có → ẩn khối ảnh) */
export const hasImg = (name: string) => `./assets/${name}` in files;

export function img(name: string): ImageMetadata {
  const f = files[`./assets/${name}`];
  if (!f) throw new Error(`Không tìm thấy ảnh src/assets/${name}`);
  return f.default;
}
