// Chỉ cần khi build trên Windows local để test Docker (Ngày 3 rollout) — CI thật build trên Linux
// nên không bị bug này, script tự no-op (path.sep === '/').
//
// Next.js dùng path.relative() nội bộ để ghi giá trị `cacheHandler` vào required-server-files.json
// — trên Windows luôn trả path dùng "\" bất kể next.config.js truyền vào "/". Container Linux đọc
// lại "\" thì bị hiểu nhầm thành ký tự escape trong module specifier (ERR_INVALID_MODULE_SPECIFIER),
// app không start được. Patch lại thành "/" ngay sau build.
const fs = require('fs');
const path = require('path');

if (path.sep !== '\\') process.exit(0);

const jsonTargets = ['.next/required-server-files.json', '.next/standalone/.next/required-server-files.json'];

for (const relPath of jsonTargets) {
  const filePath = path.join(__dirname, '..', relPath);
  if (!fs.existsSync(filePath)) continue;

  const json = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (typeof json.config?.cacheHandler === 'string' && json.config.cacheHandler.includes('\\')) {
    json.config.cacheHandler = json.config.cacheHandler.split('\\').join('/');
    fs.writeFileSync(filePath, JSON.stringify(json));
    console.log(`[fix-standalone-cache-handler-path] patched ${relPath}`);
  }
}

// .next/standalone/server.js nhúng nguyên nextConfig dưới dạng JSON literal trong source
// ("const nextConfig = {...}") — đây mới là chỗ server thật sự đọc lúc runtime, không đọc lại
// required-server-files.json. Phải patch riêng vì nó không phải file JSON hợp lệ để parse thẳng.
const serverJsPath = path.join(__dirname, '..', '.next/standalone/server.js');
if (fs.existsSync(serverJsPath)) {
  const source = fs.readFileSync(serverJsPath, 'utf8');
  const patched = source.replace(/"cacheHandler":"((?:\\.|[^"\\])*)"/, (match, value) => {
    if (!value.includes('\\\\')) return match;
    return `"cacheHandler":"${value.split('\\\\').join('/')}"`;
  });
  if (patched !== source) {
    fs.writeFileSync(serverJsPath, patched);
    console.log('[fix-standalone-cache-handler-path] patched .next/standalone/server.js');
  }
}
