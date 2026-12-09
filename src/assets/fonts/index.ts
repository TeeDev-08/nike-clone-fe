// ⚠️ Luôn ưu tiên dùng next/font thay vì <link>/@import Google Fonts. Google Fonts làm chậm
// trang vì phải gọi request ra ngoài; next/font tải font ngay lúc build và phục vụ local —
// không có request ra ngoài, không bị layout shift. Chỉ cần cấu hình đúng cách là font không
// còn là điểm nghẽn performance nữa.

export { MTDValky } from './MTD-Valky';
export { Manrope } from './Manrope';
