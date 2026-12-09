// Chạy đúng 1 lần lúc container khởi động (xem Dockerfile CMD), TRƯỚC khi pm2-runtime fork worker.
// JS thuần, không import package ngoài fs/path — image production đã gỡ sạch npm/yarn/npx
// (Dockerfile), script này phải tự chạy được chỉ bằng `node`.
//
// Ghi ĐÈ public/env.js (file tĩnh) — file này LUÔN có sẵn trong repo (commit 1 bản rỗng
// window.__ENV__={}, không phải .gitignore) để Next luôn phục vụ được như static asset ở MỌI môi
// trường (dev, yarn start tay, Docker). Thiếu bước ghi đè này thì vẫn an toàn — không phải "thiếu
// file thì lỗi", chỉ là chưa có giá trị runtime, rơi về build-time.
//
// Từng thử để .gitignore file này rồi chỉ sinh lúc container khởi động — gặp bug thật: khi chạy
// `yarn start` tay (không qua Docker) thì file không tồn tại, request GET /env.js không khớp static
// file nào, rơi vào catch-all [locale]/[[...slug]] (đọc nhầm locale="env.js"), bị cache lại thành 1
// "trang" trong Redis (key "/env.js"). Xem docs/guidelines/nextjs-runtime-env-guide.md (mục 7) cho
// lý do chọn cơ chế window.__ENV__ kiểu Vite+nginx thay vì connection()/Route Handler sống.
const fs = require('fs');
const path = require('path');

// Chỉ đúng các key đã xác nhận là CLIENT đọc (không có key nào chỉ-server đọc ở đây) — xem
// docs/guidelines/nextjs-runtime-env-guide.md. Dùng chung tên biến NEXT_PUBLIC_* với giá trị inline
// lúc build (script này đọc process.env sống của container, không đụng gì tới bundle đã build).
// Thêm key mới ở đây thì cũng phải thêm cặp getRuntimeEnv(...) tương ứng trong src/config/index.ts.
const ALLOWLIST = [
  { envVar: 'NEXT_PUBLIC_RECAPTCHA_KEY', key: 'RECAPTCHA_KEY' },
  { envVar: 'NEXT_PUBLIC_TELEMETRY_ENABLED', key: 'TELEMETRY_ENABLED' },
  { envVar: 'NEXT_PUBLIC_TELEMETRY_ENDPOINT', key: 'TELEMETRY_ENDPOINT' },
  { envVar: 'NEXT_PUBLIC_APP_NAME', key: 'APP_NAME' },
  { envVar: 'NEXT_PUBLIC_LOGIN_PAGE', key: 'LOGIN_PAGE' },
];

// Dùng String.fromCharCode thay vì gõ thẳng ký tự Unicode trong source — U+2028/U+2029 là ký tự
// xuống dòng theo spec JS, gõ thẳng vào file .cjs sẽ làm hỏng cú pháp ngay tại chỗ gõ.
const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

// Chống XSS nếu giá trị env lỡ chứa "</script>", và U+2028/U+2029 làm JS engine một số trình duyệt
// cũ hiểu nhầm là xuống dòng, vỡ cú pháp khi nhúng thẳng vào <script>.
function escapeForInlineScript(value) {
  return value
    .split('<')
    .join('\\u003c')
    .split(LINE_SEPARATOR)
    .join('\\u2028')
    .split(PARAGRAPH_SEPARATOR)
    .join('\\u2029');
}

function buildEnvObject() {
  const env = {};
  for (const { envVar, key } of ALLOWLIST) {
    const value = process.env[envVar];
    if (value !== undefined && value !== '') {
      env[key] = value;
    }
  }
  return env;
}

function generate() {
  const env = buildEnvObject();
  const json = escapeForInlineScript(JSON.stringify(env));
  const content = `window.__ENV__=${json};\n`;

  const outPath = path.join(__dirname, '..', 'public', 'env.js');
  fs.writeFileSync(outPath, content, 'utf8');
  console.error(`[generate-runtime-env] wrote ${outPath} (${Object.keys(env).length} key)`);
}

// Chỉ tự chạy khi gọi trực tiếp (`node generate-runtime-env.cjs`, đúng cách Dockerfile CMD dùng) —
// không chạy khi bị require() từ file test, tránh ghi đè public/env.js thật lúc chạy `yarn test`.
if (require.main === module) {
  generate();
}

module.exports = { buildEnvObject, escapeForInlineScript };
