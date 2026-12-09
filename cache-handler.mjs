// Custom cacheHandler cho Next.js — thay in-memory mặc định (per-process) bằng Redis dùng chung
// giữa mọi worker/container. Xem lý do + trade-off đầy đủ trong
// docs/guidelines/strapi-cache-fortedigital-plan.md (mục 2a: luồng build vs runtime).
//
import { PHASE_PRODUCTION_BUILD } from 'next/constants.js';

import { CacheHandler } from '@fortedigital/nextjs-cache-handler';


const supportsColor = () => !process.env.NO_COLOR && Boolean(process.stdout && process.stdout.isTTY);
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';
const LEVEL_COLOR = { ERROR: RED, INFO: CYAN };

const logLine = (level, message) => {
  const pad = n => String(n).padStart(2, '0');
  const now = new Date();
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const levelTag = supportsColor() ? `${LEVEL_COLOR[level]}[${level}]${RESET}` : `[${level}]`;
  const line = `[${datePart} ${timePart}] ${levelTag} [cache-handler] → ${message}`;
  (level === 'ERROR' ? console.error : console.log)(line);
};

const isBuildPhase = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

// `next dev` không có Full Route Cache/ISR nên không cần Redis — tự đặt NODE_ENV=development (còn
// `next build`/`next start` là production). Dùng NODE_ENV thay vì "thiếu CACHE_REDIS_URL" để production
// quên CACHE_REDIS_URL vẫn báo lỗi kết nối rõ ràng, không âm thầm rơi về cache riêng từng process.
// Muốn chạy `yarn start` local mà không có Redis: đặt DISABLE_REDIS=true.
const isDev = process.env.NODE_ENV !== 'production';

if (isBuildPhase || isDev || process.env.DISABLE_REDIS === 'true') {
  const { default: createLruHandler } = await import('@fortedigital/nextjs-cache-handler/local-lru');

  CacheHandler.onCreation(() => ({
    handlers: [createLruHandler()],
  }));
} else {
  const { default: createRedisHandler } = await import('@fortedigital/nextjs-cache-handler/redis-strings');
  const { createClient } = await import('redis');

  const client = createClient({
    url: process.env.CACHE_REDIS_URL || 'redis://localhost:6379',
    // Mặc định retry mỗi ≤500ms vô hạn → Redis chết là log lỗi ~2 dòng/giây. Giãn dần tới tối đa 5s.
    socket: { reconnectStrategy: retries => Math.min(retries * 200, 5000) },
  });

  // Bắt buộc phải có listener 'error' — redis client (v5) sẽ làm crash cả process bằng unhandled
  // rejection nếu mất kết nối giữa chừng mà không có listener này, dù chỉ log lại chứ không xử lý gì.
  // ECONNREFUSED có message rỗng (AggregateError) nên phải fallback sang err.code, không thì log cụt.
  client.on('error', err => {
    logLine('ERROR', `Redis connection error: ${err.message || err.code || 'unknown'}`);
  });

  // 'ready' bắn lại mỗi lần client sẵn sàng nhận lệnh — cả lúc connect lần đầu LẪN sau khi tự
  // reconnect thành công (redis client v5 tự động retry, không cần code tay). Có log này để biết
  // chắc "đã hồi phục", không phải chỉ thấy log lỗi rồi im lặng không biết bao giờ hết lỗi.
  client.on('ready', () => {
    logLine('INFO', 'Redis connected');
  });

  // KHÔNG await: khi Redis chết lúc khởi động, connect() không bao giờ resolve/reject (retry ngầm
  // vô hạn theo reconnectStrategy) → await ở top-level sẽ treo việc nạp module, server không lên
  // được (đã test thực tế: pending >15s). Để chạy ngầm — app khởi động ngay, cache miss (gọi thẳng
  // Strapi) cho tới khi Redis sẵn sàng, event 'ready' ở trên sẽ log khi tự nối lại được.
  client.connect().catch(err => {
    logLine('ERROR', `Redis connect failed, app continues running: ${err.message || err.code || 'unknown'}`);
  });

  CacheHandler.onCreation(() => ({
    handlers: [createRedisHandler({ client })],
  }));
}

export default CacheHandler;
