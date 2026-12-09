// Payload webhook Strapi v5 gửi tới — chỉ khai các field thực sự dùng tới.
export interface StrapiWebhookPayload {
  event: string;
  model?: string;
  uid?: string;
  createdAt?: string;
  entry?: {
    slug?: string;
    locale?: string;
  };
}

export type ContentTypeKind = 'page' | 'shared' | 'ignored';

// Đã xác nhận qua log payload thật (2026-09-18) — Menu thực chất dùng plugin Navigation, không
// phải content-type "api::menu.menu" như đoán ban đầu.
const CONTENT_TYPE_KIND_MAP: Record<string, ContentTypeKind> = {
  'api::page.page': 'page',
  'api::header.header': 'shared',
  'api::footer.footer': 'shared',
  'plugin::navigation.navigation-item': 'shared',
  'api::setting-page.setting-page': 'shared',
  // Media không có entry.slug/entry.locale (không biết ảnh dùng ở trang nào) — coi như "shared
  // không locale", revalidate toàn bộ. BE phải tự gọi endpoint này qua lifecycle hook riêng (Strapi
  // Admin Webhook UI không hỗ trợ bắn theo file Media dùng chung interface entry.slug như content-type
  // thường). Xem docs/guidelines/strapi-webhook-revalidate.md.
  'plugin::upload.file': 'shared',
};

export const resolveContentTypeKind = (payload: StrapiWebhookPayload): ContentTypeKind => {
  // Payload Strapi có 2 field: "model" (dạng rút gọn, vd "page") và "uid" (dạng đầy đủ, vd
  // "api::page.page"). Map ở trên khai theo "uid" nên PHẢI ưu tiên đọc uid trước — đọc nhầm model
  // trước sẽ luôn miss (không khớp bất kỳ key nào), rơi về "ignored" dù model đó có theo dõi.
  const uid = payload.uid ?? payload.model ?? '';
  return CONTENT_TYPE_KIND_MAP[uid] ?? 'ignored';
};
