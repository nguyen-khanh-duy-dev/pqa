// Gửi lại lead còn kẹt trong máy khách từ lần ghé trước (outbox.ts). Form trên các trang bán hàng do tba.ts xử lý.
import { flush } from './outbox';

addEventListener('online', () => void flush(0));
void flush();
