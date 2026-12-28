// Dữ liệu có cấu trúc về công ty, dùng chung cho các trang sản phẩm
export const ORG_ID = 'https://chinhhang.pqa.com.vn/#pqa';
export const organization = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': ORG_ID,
  name: 'Công ty Cổ phần Dược phẩm PQA',
  url: 'https://pqa.com.vn/',
  foundingDate: '2011',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Thửa 99, đường 10, phường Trường Thi',
    addressRegion: 'Ninh Bình',
    addressCountry: 'VN',
  },
  sameAs: [
    'https://www.facebook.com/PQAofficialVN',
    'https://www.youtube.com/@duocphampqa.officialVN',
    'https://www.tiktok.com/@pqapharmavn',
  ],
};
/** Đặt vào <script type="application/ld+json"> */
export const ldJson = (...items: object[]) => JSON.stringify(items).replace(/</g, '\\u003c');
