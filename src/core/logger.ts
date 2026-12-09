/**
 * Console logger có cấu trúc — dùng chung cho HTTP client (strapiHttp) và data-flow layer
 * (page/layout) để trả lời "lỗi ở module nào, vì sao" ngay trên terminal, thay vì
 * console.log/console.warn rải rác hoặc antd `message` (chỉ chạy được ở client, vô dụng khi
 * gọi từ Server Component).
 *
 * Chưa tích hợp OTel/telemetry (xem docs/template-v2-observability.md) — đây chỉ là bước
 * chuẩn hóa format log terminal. Giữ nguyên chữ ký `logger.<level>(scope, message, meta?)` để
 * sau này nâng cấp nội dung file (đẩy thêm vào OTel Logs API) mà không phải sửa nơi gọi.
 *
 * Format 1 dòng, lấy cảm hứng từ chính dòng log request của Next.js ("GET /vi/ 200 in 411ms"):
 *   [giờ] [LEVEL] [scope]         METHOD path STATUS → message (field=value, ...)
 * - method/path/status là cột riêng, CHỈ hiện khi caller có truyền — level không phải HTTP
 *   (debug/render...) thì bỏ hẳn cột này, không hiện chỗ trống.
 * - field còn lại (ngoài method/path/status) rơi vào (...) cuối dòng — không còn field nào thì
 *   bỏ luôn cặp ngoặc.
 */

type LogLevel = 'error' | 'warn' | 'info' | 'debug';

type LogMeta = Record<string, unknown>;

const getEnv = (key: string): string | undefined =>
  typeof process !== 'undefined' && process.env ? process.env[key] : undefined;

// Phòng hờ — không bao giờ in giá trị các field có tên nhạy cảm, kể cả khi caller lỡ truyền vào.
const REDACTED_KEY_PATTERN = /authorization|cookie|token|password|secret/i;

const formatValue = (key: string, value: unknown): string => {
  if (REDACTED_KEY_PATTERN.test(key)) return '[redacted]';
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : JSON.stringify(value);
};

// new Date().toISOString() luôn trả giờ UTC — hiển thị sai lệch với đồng hồ máy dev (VD VN
// UTC+7 sẽ thấy log "sớm" hơn 7 tiếng). Dùng giờ local của máy đang chạy Node.
// Format YYYY-MM-DD HH:mm:ss — có ngày tháng để phân biệt được log qua đêm/nhiều ngày khi đọc
// lại file log tổng hợp (chỉ giờ:phút:giây không đủ phân biệt log hôm qua với hôm nay).
const formatLocalDateTime = (date: Date): string => {
  const pad = (value: number) => String(value).padStart(2, '0');
  const datePart = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const timePart = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  return `${datePart} ${timePart}`;
};

// Màu ANSI cho terminal Node. Tự tắt khi: chạy trong browser (ANSI không có nghĩa ở
// DevTools console — cơ chế màu ở đó là "%c", khác hẳn), output không phải TTY thật (pipe ra
// file/log aggregator sẽ nhận rác ký tự escape), hoặc env NO_COLOR được set (quy ước chuẩn,
// xem https://no-color.org).
const ANSI = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
} as const;

const LEVEL_LABEL: Record<LogLevel, string> = {
  error: 'ERROR',
  warn: 'WARN',
  info: 'INFO',
  debug: 'DEBUG',
};

const LEVEL_COLOR: Record<LogLevel, string> = {
  error: ANSI.red,
  warn: ANSI.yellow,
  info: ANSI.cyan,
  debug: ANSI.gray,
};

const supportsColor = (): boolean => {
  if (typeof window !== 'undefined') return false;
  if (getEnv('NO_COLOR')) return false;
  return Boolean(typeof process !== 'undefined' && process.stdout && process.stdout.isTTY);
};

const paint = (text: string, color: string): string =>
  supportsColor() ? `${color}${text}${ANSI.reset}` : text;

// method/path/status được kéo ra thành cột riêng (nếu caller có truyền). Field còn lại rơi vào
// cụm (key=value) cuối dòng.
const REQUEST_KEYS = new Set(['method', 'path', 'status']);

// Độ rộng cố định cho "[scope]" để cột METHOD/STATUS/message thẳng hàng giữa các dòng có scope
// khác độ dài nhau (vd [strapiHttp] vs [getLayoutsByLocale]). Scope dài hơn độ rộng này thì tự
// lệch cột trở lại — không cắt chữ, không throw.
const SCOPE_WIDTH = 22;

// export riêng để test format độc lập (src/core/logger.test.ts) mà không phải spy console.
export const buildLine = (level: LogLevel, scope: string, message: string, meta?: LogMeta): string => {
  const timestamp = `[${formatLocalDateTime(new Date())}]`;
  const levelTag = paint(`[${LEVEL_LABEL[level]}]`, LEVEL_COLOR[level]);
  const scopeTag = `[${scope}]`.padEnd(SCOPE_WIDTH);

  const segments = [timestamp, levelTag, scopeTag];

  const method = meta?.method;
  const path = meta?.path;
  const status = meta?.status;

  if (method !== undefined) segments.push(String(method).toUpperCase());
  if (path !== undefined) segments.push(String(path));
  if (status !== undefined) segments.push(paint(String(status), LEVEL_COLOR[level]));

  segments.push(`→ ${message}`);

  if (meta) {
    const rest = Object.entries(meta).filter(
      ([key, value]) => value !== undefined && !REQUEST_KEYS.has(key),
    );
    if (rest.length > 0) {
      const parens = `(${rest.map(([key, value]) => `${key}=${formatValue(key, value)}`).join(', ')})`;
      segments.push(paint(parens, ANSI.gray));
    }
  }

  return segments.join(' ');
};

const write = (level: LogLevel, scope: string, message: string, meta?: LogMeta) => {
  const line = buildLine(level, scope, message, meta);

  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
};

export const logger = {
  error: (scope: string, message: string, meta?: LogMeta) => write('error', scope, message, meta),
  warn: (scope: string, message: string, meta?: LogMeta) => write('warn', scope, message, meta),
  info: (scope: string, message: string, meta?: LogMeta) => write('info', scope, message, meta),
  debug: (scope: string, message: string, meta?: LogMeta) => write('debug', scope, message, meta),
};

export default logger;
