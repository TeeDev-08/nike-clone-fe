# Scaling & Worker Model

Last updated: 2026-09-14

Giải thích cơ chế chạy nhiều worker / nhiều node của app này, và vì sao nó được thiết kế
như vậy. Dành cho dev đọc để hiểu kiến trúc deploy, không phải hướng dẫn vận hành (phần
vận hành thật do DevOps quản lý ngoài repo này). Tài liệu này đi sâu vào 3 file cấu hình
cốt lõi mà `docs/architecture/AI_TEMPLATE_STRUCTURE.md` mới chỉ nhắc lướt qua.

## 1) Vấn đề gốc: Node.js chạy đơn luồng

Node.js thực thi JavaScript trên **một thread duy nhất** (event loop). I/O (gọi Strapi,
gọi DB) là non-blocking nên không chặn thread, nhưng phần **tính toán JS** (SSR render,
xử lý JSON...) thì không tự chia ra nhiều core được.

Hệ quả: chạy thẳng `node server.js` trên một máy nhiều core → chỉ dùng được **1 core**,
các core còn lại gần như rảnh khi xử lý CPU-bound work. Đây là lý do cần một cơ chế
"nhân bản" tiến trình Node để dùng hết phần cứng.

App này scale theo 2 tầng độc lập, xử lý 2 vấn đề khác nhau:

| Tầng | Vấn đề giải quyết | Ai cấu hình | File |
|---|---|---|---|
| **1. PM2 cluster** | Dùng hết **core của 1 máy** | Repo này | `ecosystem.config.cjs` |
| **2. Nhiều node + Load Balancer** | Vượt giới hạn 1 máy + redundancy | DevOps | `Dockerfile` + `docker-compose.pm2.yml` đóng gói cho tầng này, phần LB thật nằm ngoài repo |

---

## 2) `ecosystem.config.cjs` — cấu hình PM2 cluster

File cấu hình cho **PM2** (process manager cho Node), nằm ở gốc repo, được `Dockerfile`
copy thẳng vào image và chạy bằng lệnh `pm2-runtime ecosystem.config.cjs`.

```js
function resolveInstances(value) {
  const normalized = value?.trim().toLowerCase();

  if (normalized === 'max') {
    return 'max';
  }

  if (normalized && /^\d+$/.test(normalized)) {
    const instances = Number(normalized);

    if (Number.isSafeInteger(instances) && instances > 0) {
      return instances;
    }
  }

  return 2;
}

module.exports = {
  apps: [
    {
      name: 'woh-heineken-landing-page',
      script: './server.js',
      exec_mode: 'cluster',
      instances: resolveInstances(process.env.APP_WORKERS),
      instance_var: 'NODE_APP_INSTANCE',
      autorestart: true,
      watch: false,
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 1000,
      listen_timeout: 10000,
      kill_timeout: 10000,
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: 'production',
        HOSTNAME: '0.0.0.0',
        PORT: 8087,
      },
    },
  ],
};
```

### `resolveInstances(value)` — parse an toàn biến môi trường `APP_WORKERS`

Không tin thẳng giá trị từ env (có thể rỗng, sai định dạng, số âm...), nên tự validate:

- `"max"` (không phân biệt hoa/thường, tự trim khoảng trắng) → trả `'max'`, PM2 sẽ tự dò
  số **logical CPU core** của máy/container và tạo đúng số đó worker.
- Chuỗi toàn số (regex `/^\d+$/`) và là **safe integer dương** → dùng đúng số đó, vd
  `APP_WORKERS=3` → 3 worker.
- Mọi trường hợp khác (rỗng, `"abc"`, số âm, số thập phân...) → fallback về `2` — **an
  toàn theo hướng thấp**, thà chạy ít worker còn hơn crash hoặc nhận giá trị vô nghĩa.

### Từng field trong `apps[0]`

| Field | Giá trị | Ý nghĩa |
|---|---|---|
| `script` | `'./server.js'` | Entry point — file server Next.js standalone build ra (xem mục 3) |
| `exec_mode` | `'cluster'` | Bật cluster mode: PM2 dùng module `cluster` của Node, fork nhiều process, tự load-balance connection round-robin giữa chúng. (Khác `exec_mode: 'fork'` — chỉ chạy 1 process duy nhất) |
| `instances` | kết quả `resolveInstances()` | Số worker process |
| `instance_var` | `'NODE_APP_INSTANCE'` | PM2 set biến env này khác nhau cho mỗi worker (`0`, `1`, `2`...) — dùng để phân biệt worker trong code, vd guard job chỉ chạy 1 lần |
| `autorestart` | `true` | Worker crash → PM2 tự khởi động lại |
| `watch` | `false` | **Không** theo dõi file thay đổi để tự reload — đúng cho production (chỉ dùng khi dev local với `pm2 start --watch`) |
| `min_uptime` | `'10s'` | Worker phải sống tối thiểu 10s mới tính là "khởi động thành công" |
| `max_restarts` | `10` | Nếu worker restart liên tục trước khi đạt `min_uptime` (crash-loop), dừng thử lại sau 10 lần — tránh vòng lặp restart vô tận ngốn CPU |
| `restart_delay` | `1000` | Đợi 1s giữa các lần restart |
| `listen_timeout` | `10000` | Khi reload, đợi tối đa 10s để worker mới bắt đầu lắng nghe port trước khi coi là thất bại |
| `kill_timeout` | `10000` | Khi tắt/reload worker cũ, đợi tối đa 10s cho request đang xử lý dở hoàn tất (graceful shutdown) trước khi force-kill |
| `merge_logs` | `true` | Gộp log của tất cả worker vào 1 luồng thay vì tách file theo từng worker |
| `time` | `true` | Thêm timestamp vào mỗi dòng log |
| `env.PORT` | `8087` | Port app lắng nghe **bên trong container** — khớp với `EXPOSE 8087` trong Dockerfile và port map trong `docker-compose.pm2.yml` |

---

## 3) `Dockerfile` — build image, chạy `pm2-runtime`

```dockerfile
FROM node:22-alpine
WORKDIR /app

ENV NODE_ENV production

RUN npm install --global pm2@7.0.4 \
    && apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm \
      /usr/local/lib/node_modules/corepack \
      /opt/yarn-v1.22.22 \
      /usr/local/bin/npm \
      /usr/local/bin/npx \
      /usr/local/bin/yarn \
      /usr/local/bin/yarnpkg

COPY ./public ./public
COPY  .next/standalone ./
COPY .next/static ./.next/static
COPY ecosystem.config.cjs ./ecosystem.config.cjs

EXPOSE 8087
ENV PORT 8087
CMD ["pm2-runtime", "ecosystem.config.cjs"]
```

Đọc từng phần:

**`FROM node:22-alpine`** — base image Node 22 trên Alpine Linux (bản Linux tối giản,
image nhỏ hơn nhiều so với `node:22` bản Debian) → image cuối gọn, ít lỗ hổng bề mặt hơn.

**`RUN npm install --global pm2@7.0.4 && ...`** — 1 lệnh `RUN` duy nhất (gộp nhiều bước
bằng `&&`) để chỉ tạo **1 layer Docker**, tránh các bước trung gian bị giữ lại làm phình
image:
1. Cài `pm2` bản **pin cứng version** `7.0.4` (không dùng `latest` — tránh build hôm nay
   khác build ngày mai vì PM2 ra bản mới).
2. `apk upgrade --no-cache` — vá lỗ hổng OS packages của Alpine, không cache lại index
   (giảm dung lượng).
3. `rm -rf npm/corepack/yarn/npx` — **xoá sạch package manager khỏi image sau khi dùng
   xong**. Lý do bảo mật: image production không cần cài thêm gói gì nữa; nếu container
   bị chiếm quyền (RCE), attacker **không có sẵn `npm install` để tải thêm mã độc**. Đây
   là kỹ thuật giảm bề mặt tấn công (attack surface reduction), tương tự triết lý
   "distroless image".

**`COPY ./public ./public`** — copy static assets công khai (favicon, manifest.json...).

**`COPY .next/standalone ./`** — copy bản build **standalone** của Next.js. Đây là chế
độ build đặc biệt (`output: 'standalone'` trong `next.config.js`) tự động trace và chỉ
đóng gói **đúng những package thực sự được dùng lúc runtime** thành 1 thư mục tự chứa
kèm `server.js` — không cần copy nguyên `node_modules` (vốn rất nặng do có cả
devDependencies, cache, docs...). Đây là lý do `ecosystem.config.cjs` chạy được
`script: './server.js'` — file này chính là sản phẩm của bước build standalone.

**`COPY .next/static ./.next/static`** — riêng thư mục `static` (JS/CSS chunk cho
browser) **không nằm trong** gói standalone (vì standalone chỉ trace server-side deps),
phải copy tay thêm bước này, nếu quên thì mọi asset `/_next/static/*` sẽ 404.

**`COPY ecosystem.config.cjs ./ecosystem.config.cjs`** — copy config PM2 đã phân tích ở
mục 2 vào image.

**`EXPOSE 8087` + `ENV PORT 8087`** — khai báo port container lắng nghe, khớp
`env.PORT` trong `ecosystem.config.cjs`.

**`CMD ["pm2-runtime", "ecosystem.config.cjs"]`** — lệnh chạy khi container start.
`pm2-runtime` (không phải `pm2 start`) là **chế độ PM2 thiết kế riêng cho container**:
- Chạy **foreground** (không tự daemonize/fork về nền như `pm2 start` thường làm) —
  đúng mô hình 1 process = PID 1 mà Docker cần để theo dõi container còn sống hay không.
- Là **PID 1** trong container nên **nhận trực tiếp tín hiệu** `SIGTERM` khi
  `docker stop`/Kubernetes yêu cầu tắt, rồi **forward tín hiệu đó xuống từng worker** để
  chúng tắt graceful (khớp với `kill_timeout` đã cấu hình) — thay vì worker bị kill đột
  ngột giữa chừng khi đang xử lý request của user.

---

## 4) `docker-compose.pm2.yml` — chạy 1 node/container

```yaml
name: woh-heineken-landing-page-pm2

services:
  landing-page:
    image: ${APP_IMAGE:?APP_IMAGE must be set in .env}
    restart: unless-stopped
    init: true

    env_file:
      - ${ENV_FILE:-.env}

    environment:
      NODE_ENV: production
      HOSTNAME: 0.0.0.0
      PORT: 8087
      APP_WORKERS: ${APP_WORKERS:-2}
      OTEL_SERVICE_INSTANCE_ID: ${NODE_ID:-landing-page}
      OTEL_RESOURCE_ATTRIBUTES: >-
        service.version=${APP_VERSION:-unknown},deployment.environment.name=${DEPLOYMENT_ENVIRONMENT:-production}

    ports:
      - "${HOST_PORT:-3001}:8087"

    stop_grace_period: 15s

    healthcheck:
      test:
        - CMD
        - node
        - -e
        - >-
          fetch('http://127.0.0.1:8087/api/health/ready/', { signal:
          AbortSignal.timeout(2000) }).then(response => { if (!response.ok)
          process.exit(1) }).catch(() => process.exit(1))
      interval: 10s
      timeout: 3s
      retries: 3
      start_period: 20s
```

File này mô tả cách chạy **1 container** của app trên **1 node** — mỗi node deploy dùng
1 file `.env` riêng (mẫu ở `.env.pm2.example`), cùng trỏ về **1 image** build sẵn.

**`image: ${APP_IMAGE:?...}`** — cú pháp `${VAR:?message}` là **bắt buộc phải có**, nếu
`.env` không set `APP_IMAGE` thì Docker Compose **báo lỗi và dừng ngay** thay vì chạy với
giá trị rỗng/sai. Image = build sẵn từ Dockerfile ở trên, đẩy lên registry, mỗi node kéo
về đúng 1 image giống nhau (đảm bảo mọi node chạy cùng 1 phiên bản code).

**`restart: unless-stopped`** — container tự khởi động lại nếu crash hoặc máy chủ
reboot, trừ khi bị `docker stop` chủ động.

**`init: true`** — bật `tini` (init process nhỏ gọn) làm PID 1 **thay vì** trực tiếp
`pm2-runtime`. `tini` xử lý đúng việc reap "zombie process" và forward signal chuẩn —
lớp đệm an toàn thêm bên ngoài `pm2-runtime` (vốn đã tự xử lý PID 1 tốt, nhưng `init: true`
là best practice chung khi chạy Docker, phòng trường hợp có process con phát sinh ngoài
dự kiến).

**`env_file: - ${ENV_FILE:-.env}`** — nạp toàn bộ biến môi trường từ file `.env` của node
đó (mặc định) hoặc file khác nếu override bằng `ENV_FILE`. File `.env.pm2.example` ở gốc
repo là **mẫu tham khảo** cho file `.env` thật của từng node, gồm:

```env
APP_IMAGE=registry.example.com/woh-heineken/landing-page:release-tag  # image + tag cụ thể
HOST_PORT=3001              # port publish ra host — MỖI NODE port khác nhau nếu chạy chung máy
APP_WORKERS=2               # số worker PM2 bên trong container này — "load test rồi tăng dần khi cần"
NODE_ID=landing-node-2      # định danh RIÊNG cho từng node, dùng làm OTEL_SERVICE_INSTANCE_ID
APP_VERSION=release-tag
DEPLOYMENT_ENVIRONMENT=production
NEXT_PUBLIC_TURNSTILE_SITE_KEY=...   # các biến NEXT_PUBLIC_* thực ra chỉ có tác dụng lúc `yarn build`, không phải lúc container chạy
NEXT_PUBLIC_TURNSTILE_ENABLED=true
CMS_CACHE_ENABLED=true
CMS_LAYOUT_CACHE_SECONDS=60
CMS_PAGE_CACHE_SECONDS=30
CMS_SETTING_PAGE_CACHE_SECONDS=60
OTEL_SERVICE_NAME=eventale-hub-web
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
```

→ Mỗi node có `NODE_ID` và `HOST_PORT` riêng, còn lại phần lớn config giống nhau giữa
các node vì cùng chạy 1 image.

**`environment:`** — set thêm/override biến môi trường (ưu tiên cao hơn `env_file`):
- `APP_WORKERS: ${APP_WORKERS:-2}` — đọc từ `.env` của node, truyền tiếp vào
  `ecosystem.config.cjs` (mục 2) để PM2 biết tạo bao nhiêu worker **trong container này**.
- `OTEL_SERVICE_INSTANCE_ID: ${NODE_ID:-landing-page}` — gắn `NODE_ID` của node đó làm
  định danh instance cho OpenTelemetry, để log/trace phân biệt được request tới từ node
  nào khi debug hệ thống nhiều node.
- `OTEL_RESOURCE_ATTRIBUTES` — gắn thêm version + environment vào mọi trace/metric xuất
  ra, phục vụ observability (lọc theo bản release, theo môi trường).

**`ports: - "${HOST_PORT:-3001}:8087"`** — map port container `8087` ra port `HOST_PORT`
của host. Đây chính là điểm mà ghi chú trong `AI_TEMPLATE_STRUCTURE.md` nhắc tới: file
này "publish thẳng 1 host port" — dùng cho topology nơi **không có HAProxy** đứng giữa,
tức là có thể có 1 biến thể compose khác (không có trong repo hiện tại) dùng network nội
bộ + HAProxy thay vì publish port ra host trực tiếp.

**`stop_grace_period: 15s`** — Docker đợi tối đa 15s sau khi gửi `SIGTERM` trước khi
`SIGKILL` cưỡng chế — đủ thời gian cho `kill_timeout: 10000` (10s) của PM2 hoàn tất.

**`healthcheck:`** — Docker tự gọi định kỳ (`interval: 10s`) endpoint
`GET /api/health/ready/` (route handler nội bộ của app, xem
`src/app/api/health/ready/route.ts`) để biết container còn phục vụ được không:
- `start_period: 20s` — 20 giây đầu sau khi start, healthcheck fail **không** bị tính là
  container die (cho app đủ thời gian khởi động PM2 + N worker).
- `retries: 3` — phải fail liên tiếp 3 lần (mỗi lần cách nhau `interval: 10s`) mới coi là
  unhealthy.
- Dùng `node -e "fetch(...)"` thay vì cài `curl`/`wget` — vì đã xoá hết tool ngoài Node
  runtime ở bước build Dockerfile (mục 3), nên healthcheck phải tự viết bằng chính Node
  (có sẵn `fetch` global từ Node 18+).

Kết quả healthcheck này chính là tín hiệu mà **load balancer đa node ở tầng 2** (HAProxy
hoặc tương đương) dùng để quyết định có route traffic vào node đó hay không — 1 node
đang unhealthy sẽ tự động bị loại khỏi vòng round-robin cho tới khi khoẻ lại.

---

## 5) Tầng 2 — Nhiều node + Load Balancer (DevOps quản lý)

DevOps chạy **cùng một Docker image** (build từ Dockerfile ở mục 3) trên **nhiều
máy/node**, mỗi node có 1 file `.env` riêng (mục 4) chạy qua `docker-compose.pm2.yml`,
rồi đặt một load balancer phía trước để rải traffic.

```
                    [Load Balancer]
                    /      |      \
            [Node 1]   [Node 2]   [Node 3]     <- DevOps chia, nhiều máy/container
           (container)  (container)  (container)
           NODE_ID=...1  NODE_ID=...2  NODE_ID=...3
                |            |            |
          PM2 cluster   PM2 cluster   PM2 cluster
           /      \      /      \      /      \
      Worker0  Worker1 Worker0 Worker1 Worker0 Worker1   <- PM2 chia, nhiều core/máy
```

Tổng công suất ≈ (số worker mỗi container, từ `APP_WORKERS`) × (số container/node).
Tầng này còn cho **redundancy**: 1 node chết (healthcheck fail), load balancer tự loại
nó ra, các node khác vẫn phục vụ được.

Theo ghi chú kiến trúc hiện có (`docs/architecture/AI_TEMPLATE_STRUCTURE.md`), load
balancer chuẩn cho topology này là **HAProxy**; môi trường dev/staging quan sát được
đang có **Apache** đứng trước domain — cần xác nhận với DevOps đây là cùng 1 lớp hay 2
lớp khác nhau (vd Apache terminate TLS rồi forward cho HAProxy).

---

## 6) Hệ quả lên cách viết code

Vì có N worker × M node = nhiều process **độc lập, không chia sẻ memory**:

- **Không lưu state quan trọng trong biến/memory cấp module của server** (vd một `Map`
  đếm số lần gọi khai báo ở top-level file). Request thứ 2 của cùng 1 user có thể rơi vào
  worker/container khác với request đầu, biến đó sẽ rỗng/khác — dữ liệu không nhất quán.
- Session/token app này đang làm đúng theo nguyên tắc trên: JWT lưu phía client
  (cookie/localStorage), không có session lưu trong RAM server, nên request tới
  worker/node nào cũng nhận diện được user.
- CMS cache (`createCmsCachedReader` trong `viewsRepository.ts`, dùng Next.js Data Cache)
  là cache **theo từng container** (đúng như câu "Each self-hosted replica owns an
  independent local [cache]" trong AI_TEMPLATE_STRUCTURE.md) — không tự đồng bộ giữa các
  node. Revalidate ở container A không cập nhật ngay cho container B; mỗi container tự
  hết hạn theo `revalidate`/`CMS_*_CACHE_SECONDS` riêng của nó.
- Nếu cần logic "chỉ chạy đúng 1 lần" (cron job, seed data lúc start...) phải guard bằng
  `process.env.NODE_APP_INSTANCE === '0'`, nếu không N worker × M node sẽ chạy trùng.
- Biến `NEXT_PUBLIC_*` (vd `NEXT_PUBLIC_TURNSTILE_SITE_KEY`) chỉ có tác dụng **lúc
  `yarn build`** (Next inline chúng vào bundle) — set trong `.env` của
  `docker-compose.pm2.yml` **không** đổi được giá trị của 1 image đã build sẵn; phải build
  lại image nếu cần đổi.

## 7) Điểm cần DevOps xác nhận

- Topology thật của load balancer đa-node: có phải luôn là HAProxy, hay tuỳ môi trường
  (Apache ở dev/staging, HAProxy ở production)?
- Có sticky session ở load balancer không? (Hiện tại app không cần vì session không lưu
  server-side, nhưng cần biết để không vô tình dựa vào giả định sai khi thêm tính năng mới.)
- Cache/CDN có nằm giữa load balancer và các node không (ảnh hưởng cách đọc header/redirect
  đã bàn ở phần security scan).

## Tham chiếu

- [`ecosystem.config.cjs`](../../ecosystem.config.cjs) — cấu hình PM2 cluster
- [`Dockerfile`](../../Dockerfile) — build image, chạy `pm2-runtime`
- [`docker-compose.pm2.yml`](../../docker-compose.pm2.yml) — chạy 1 node/container
- [`.env.pm2.example`](../../.env.pm2.example) — mẫu biến môi trường cho 1 node
- [`docs/architecture/AI_TEMPLATE_STRUCTURE.md`](../architecture/AI_TEMPLATE_STRUCTURE.md) —
  tổng quan kiến trúc, có đoạn nhắc PM2/HAProxy/cache per-replica
