# Auth Token qua HttpOnly Cookie — Kiến trúc đã triển khai (as-built)

> Trạng thái: **đã chốt và đã triển khai trong code** (không còn là kế hoạch). Tài liệu này mô tả đúng
> những gì đang chạy trong repo tại thời điểm cập nhật, không phải bản dự thảo trước khi code. Các tài
> liệu phân tích nền trước đó (`auth-cookies-solutions.md`, `auth-cookies-technical-deep-dive.md`,
> `auth-cookies-decision-option-a.md`) đã bị xoá khỏi `tee-docs/` sau khi kiến trúc chốt — nội dung liên
> quan còn giá trị đã được gói lại trong tài liệu này.

## 0. Tóm tắt (TL;DR)

- `token` (access) và `refreshToken` đều là cookie `HttpOnly` — JS trình duyệt không bao giờ đọc được.
  Ngoài ra còn 2 cookie phụ **không** `HttpOnly`: `rememberMe` (ghi lại lựa chọn "ghi nhớ đăng nhập") và
  `isLoggedIn` (cờ đọc được từ client, chỉ dùng để tối ưu UX loading — xem mục 2.2).
- **Login dùng OTP, không phải email/password** — khác với bản kế hoạch ban đầu. Luồng thật: nhập
  `identifier` (số điện thoại/email) → gọi thẳng Strapi qua `strapiHttp` (`login()`) → nhận `devOtp` (chỉ
  có ở môi trường dev) → verify OTP (`verifyOtp()`) → nhận `jwt` + `refreshToken` → set cookie.
- **Login/Logout là Server Action** (`'use server'`) ở
  `src/app/[locale]/(auth)/actions.ts`, nhưng gọi trực tiếp từ `onClick` (không dùng `useActionState`/
  `<form action>` như bản kế hoạch ban đầu).
- **Chưa có luồng đăng ký (register)** — chỉ có login (OTP) + logout + lấy profile.
- **Mọi API user-scoped khác**: viết `repository.ts` như bình thường, gọi
  `internalHttp.get/post/put/delete('/api/protected/<path-bên-BE>', ...)`.
- `src/app/api/protected/[...path]/route.ts` là **1 Route Handler catch-all duy nhất** cho toàn bộ API
  cần token. Route này gọi vào `authCookieHttp.ts` (không phải `authService.ts` như tên gọi trong bản kế
  hoạch) — module core đọc/ghi cookie, gắn `Authorization`, gọi BE thật, tự refresh + retry khi gặp `401`
  (coalesce theo `refresh_token` để tránh race).
- **Không có bước SSR hydrate profile qua Server Component đọc `cookies()`** như bản kế hoạch ban đầu
  (`AuthBootstrap`/`AuthHydrator`). Quyết định thực tế: hydrate profile ở **client**, trong
  `useEffect` của `Providers.tsx`, kết hợp 1 script inline chèn thẳng vào `<body>` (chạy trước khi React
  hydrate) để tránh "flash trạng thái chưa đăng nhập" — xem mục 2.2.
- **Phát hiện cần lưu ý:** khi `remember=false`, cookie hiện đang được set **không có `maxAge`** (session
  cookie), khác với quyết định "đã fix" trong bản kế hoạch gốc (vốn yêu cầu đặt `maxAge` tuyệt đối ngắn
  thay vì session cookie). Xem mục 6.
- UI login/profile hiện tại (`login-test`, `profile-test` class name) vẫn là **trang scaffold/test**, chưa
  phải UI sản phẩm cuối cùng.

---

## 1. Kiến trúc tổng thể (đã triển khai)

```mermaid
flowchart TB
    subgraph Core["authCookieHttp.ts (server-only, KHÔNG có 'use server')"]
        direction TB
        A1["applyAuthCookies / clearAuthCookies"]
        A2["refreshAccessToken() — coalesce bằng 1 promise dùng chung theo refresh_token"]
        A3["execute() — gắn Authorization, gọi BE, retry 1 lần sau 401"]
    end

    Actions["actions.ts ('use server')<br/>loginAction / logoutAction<br/>gọi trực tiếp từ onClick, KHÔNG dùng useActionState"]

    Proxy["src/app/api/protected/[...path]/route.ts<br/>Route Handler catch-all — 1 file duy nhất<br/>mọi API BE cần token đi qua đây"]

    Bootstrap["Providers.tsx (useEffect) + authSession.ts<br/>Client-side bootstrap profile — KHÔNG SSR hydrate qua cookies()"]

    Client["Client Component / repository.ts<br/>internalHttp.get('/api/protected/user/me/123')"]

    Actions -- "import nội bộ" --> Core
    Proxy -- "import nội bộ" --> Core
    Client -- "gọi qua internalHttp" --> Proxy
    Bootstrap -- "gọi qua internalHttp (getProfile)" --> Proxy
```

### 1.1. Vai trò từng phần (tên file thật)

| File | Vai trò | Ai gọi |
|---|---|---|
| `src/core/repository/authCookieHttp.ts` | Đọc/ghi cookie, gọi BE thật (`CONFIG.API_BASE_URL`), coalesce refresh, `execute()` dùng chung (đính `Authorization` + retry sau `401`) | `route.ts` catch-all, `actions.ts` (chỉ `applyAuthCookies`/`clearAuthCookies`) |
| `src/app/[locale]/(auth)/actions.ts` (`'use server'`) | `loginAction(identifier, remember)`, `logoutAction()` — nhận tham số trực tiếp (không phải `FormData`), gọi `authenticationRepository.login/verifyOtp` (qua `strapiHttp`) rồi `authCookieHttp.applyAuthCookies` | `LoginClient.tsx`/`ProfileClient.tsx` (`onClick`, không qua `<form action>`) |
| `src/app/api/protected/[...path]/route.ts` | Nhận mọi method, đọc path động, gọi `authCookieHttp.execute()`, retry sau refresh, chuẩn hoá JSON envelope, bắt exception thật (try/catch + `AppError`) | `internalHttp` từ mọi `repository.ts` |
| `src/app/api/auth/logout/route.ts` | Route riêng chỉ gọi `authCookieHttp.clearAuthCookies()` — dùng bởi `internalHttp` khi phát hiện session hết hạn thật sự (không phải Server Action) | `internalHttp.handleSessionExpired()` (client, qua `axios.post`) |
| `src/app/providers.tsx` | Bootstrap: nếu có cookie `isLoggedIn` thì gọi `getProfile()` để hydrate Redux, luôn gỡ overlay loading (`clearAuthLoading()`) khi xong | Next.js mount `Providers` (client) |
| `src/shared/lib/authSession.ts` | Cờ `isLoggedIn` (đọc/kiểm tra client), script inline set `data-auth-loading` lên `<html>` trước khi React hydrate | `[locale]/layout.tsx` (script tag), `Providers.tsx` |
| `src/proxy.ts` | Middleware: redirect `/` → `/{locale}`, optimistic check login/protected route dựa trên cookie `token` (chỉ đọc, không gọi BE), im lặng probe DevTools | Next.js (tự động, theo `matcher`) |

### 1.2. Vì sao `repository.ts` không cần đổi cách viết — cơ chế catch-all tự bóc tách path

Không đổi so với bản kế hoạch — vẫn đúng với code thật:

```ts
// src/modules/authentication/repository.ts — code thật hiện tại
export const getProfile = (opts?: Partial<IInternalHttpOptions>) =>
  internalHttp.request('/api/protected/user/me/123', {
    method: 'get',
    showSuccess: true,
    showError: true,
    ...opts,
  });
```

> Lưu ý: `user/me/123` đang hardcode id `123` — đây là endpoint test tạm thời phía BE, chưa phải endpoint
> "current user" thật (thường sẽ là `/user/me` không kèm id, BE tự suy user từ token). Cần xác nhận lại
> path thật trước khi coi UI này là sản phẩm cuối — xem mục 6.

`login`/`verifyOtp` **không** đi qua `internalHttp`/proxy — 2 hàm này chưa có token nên gọi thẳng
`strapiHttp` (dùng token CMS cố định phía server, không phải token user):

```ts
// src/modules/authentication/repository.ts
export const login = (payload: { identifier: string }) =>
  strapiHttp.execute<ILoginOtpResponse>({
    method: 'post',
    path: '/auth/login/otp',
    payload: { data: payload },
  });

export const verifyOtp = (payload: { identifier: string; otp: string }) =>
  strapiHttp.execute<IVerifyOtpResponse>({
    method: 'post',
    path: '/auth/otp/verify',
    payload: { data: payload },
  });
```

**Điểm khác biệt kiến trúc quan trọng:** OTP login (`/auth/login/otp`, `/auth/otp/verify`) là **plugin tuỳ
biến trên chính Strapi CMS** (gọi qua `strapiHttp`, `CONFIG.STRAPI_URL`), trong khi API user-scoped sau khi
đã đăng nhập (`/user/me/123`, và mọi API `/api/protected/<path>` tương lai) lại gọi tới **1 backend khác**
(`CONFIG.API_BASE_URL`, dùng trong `authCookieHttp.execute()`). Đây không phải 1 domain BE duy nhất như
bản kế hoạch ban đầu ngầm giả định — cần nắm rõ để tránh nhầm lẫn khi thêm module mới.

---

## 2. `authCookieHttp.ts` — core xử lý token (code thật, không còn là minh hoạ)

```ts
// src/core/repository/authCookieHttp.ts
import { CONFIG } from '@config';
import { LOGGED_IN_COOKIE } from '@shared/lib/authSession';
import axios, { AxiosInstance } from 'axios';
import { cookies } from 'next/headers';
import 'server-only';

export const ACCESS_TOKEN_COOKIE = 'token';
export const REFRESH_TOKEN_COOKIE = 'refreshToken';
export const REMEMBER_COOKIE = 'rememberMe';

const COOKIE_BASE_OPTIONS = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;

class AuthCookieHttp {
  private service: AxiosInstance;
  private inFlightRefreshByToken = new Map<string, Promise<string | null>>();

  constructor() {
    // validateStatus: luôn true để tự đọc `status` như fetch (không throw ở 4xx/5xx) — giữ code xử lý
    // 401/retry ở dưới gọn, khớp đúng cấu trúc đã thiết kế cho execute()/refreshAccessToken().
    this.service = axios.create({
      baseURL: CONFIG.API_BASE_URL,
      timeout: 10000,
      validateStatus: () => true,
    });
  }

  async applyAuthCookies(token: string, refreshToken: string, remember = false) {
    const store = await cookies();
    const options = (maxAge: number) => ({
      ...COOKIE_BASE_OPTIONS,
      ...(remember ? { maxAge } : {}), // remember=false -> KHÔNG set maxAge -> session cookie (xem mục 6)
    });

    store.set(ACCESS_TOKEN_COOKIE, token, options(CONFIG.ACCESS_TOKEN_MAX_AGE));
    store.set(REFRESH_TOKEN_COOKIE, refreshToken, options(CONFIG.REFRESH_TOKEN_MAX_AGE));
    store.set(REMEMBER_COOKIE, String(remember), options(CONFIG.REFRESH_TOKEN_MAX_AGE));
    store.set(LOGGED_IN_COOKIE, '1', { ...options(CONFIG.REFRESH_TOKEN_MAX_AGE), httpOnly: false });
  }

  async clearAuthCookies() {
    const store = await cookies();
    store.delete(ACCESS_TOKEN_COOKIE);
    store.delete(REFRESH_TOKEN_COOKIE);
    store.delete(REMEMBER_COOKIE);
    store.delete(LOGGED_IN_COOKIE);
  }

  async refreshAccessToken(): Promise<string | null> {
    const store = await cookies();
    const refreshToken = store.get(REFRESH_TOKEN_COOKIE)?.value;
    if (!refreshToken) return null;

    const existing = this.inFlightRefreshByToken.get(refreshToken);
    if (existing) return existing; // request khác của CÙNG user này đang refresh -> chờ chung

    const promise = (async () => {
      try {
        const res = await this.service.post(
          '/auth/token/refresh',
          { data: { refreshToken } },
          { headers: { Authorization: `Bearer ${CONFIG.AUTH_TOKEN}` } },
        );
        if (res.status < 200 || res.status >= 300) return null;

        const { jwt, refreshToken: newRefreshToken } = res.data?.data ?? {};
        if (!jwt || !newRefreshToken) return null;

        const remember = store.get(REMEMBER_COOKIE)?.value === 'true';
        await this.applyAuthCookies(jwt, newRefreshToken, remember);
        return jwt as string;
      } catch {
        // CHỦ Ý KHÔNG clear cookie ở đây — có thể chỉ thua race refresh với worker khác (mục 2.3)
        return null;
      }
    })();

    this.inFlightRefreshByToken.set(refreshToken, promise);
    try {
      return await promise;
    } finally {
      this.inFlightRefreshByToken.delete(refreshToken);
    }
  }

  async execute(
    path: string,
    init: { method: string; headers: Headers; body?: ArrayBuffer },
  ): Promise<Response> {
    const store = await cookies();
    const token = store.get(ACCESS_TOKEN_COOKIE)?.value;

    const sendRequest = (authToken?: string) => {
      const headers: Record<string, string> = {};
      init.headers.forEach((value, key) => { headers[key] = value; });
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      return this.service.request({
        url: `/${path}`,
        method: init.method,
        headers,
        data: init.body ? Buffer.from(init.body) : undefined,
        responseType: 'text',
      });
    };

    let res = await sendRequest(token);
    if (res.status === 401) {
      const newToken = await this.refreshAccessToken();
      if (newToken) res = await sendRequest(newToken);
    }

    const isNullBodyStatus = [204, 205, 304].includes(res.status);
    return new Response(isNullBodyStatus ? null : res.data, { status: res.status });
  }
}

const authCookieHttp = new AuthCookieHttp();
export default authCookieHttp;
```

**Khác biệt so với bản kế hoạch ban đầu:**

- Không có `loginWithCredentials`/`registerUser`/`getProfileServerSide` trong file này — login/register
  không nằm ở `authCookieHttp.ts` (login đi qua `strapiHttp`, không có register), và không có SSR hydrate
  (xem mục 2.2).
- `validateStatus: () => true` là quyết định thiết kế mới (không có trong bản kế hoạch) — biến lỗi HTTP
  4xx/5xx thành dữ liệu (đọc qua `status`) thay vì exception, để logic retry-401 gọn hơn. Exception thật
  (mạng đứt, timeout...) vẫn throw bình thường — không bị nuốt.
- `execute()` tự convert 204/205/304 thành body `null` khi build `Response` — chi tiết kỹ thuật phát sinh
  khi code thật (`new Response(body, {status})` throw nếu các status này có body khác null).

### 2.1. Coalesce refresh khi nhiều API 401 song song — vẫn đúng như phân tích ban đầu

Phần phân tích race-condition trong bản kế hoạch gốc (coalesce theo `refresh_token`, không dùng 1 biến
toàn cục chung cho mọi user) **giữ nguyên đúng với code thật** — chỉ đổi tên nhận diện:
`authService.ts` → `authCookieHttp.ts`, `callBackend()` → `execute()`.

```mermaid
sequenceDiagram
    participant Client as 1 Client (cùng 1 tab/session)
    participant Proxy as Route Handler catch-all
    participant Auth as authCookieHttp.ts (cùng 1 process)
    participant BE as Backend thật (CONFIG.API_BASE_URL)

    par Request 1
        Client->>Proxy: GET /api/protected/orders
        Proxy->>Auth: execute('orders', ...)
        Auth->>BE: gọi BE bằng access_token cũ
        BE-->>Auth: 401
    and Request 2
        Client->>Proxy: GET /api/protected/bookings
        Proxy->>Auth: execute('bookings', ...)
        Auth->>BE: gọi BE bằng access_token cũ
        BE-->>Auth: 401
    end

    Note over Auth: Cả 2 request (CÙNG refresh_token) đều gọi refreshAccessToken().<br/>Request đến trước tạo entry trong inFlightRefreshByToken,<br/>request sau chỉ AWAIT lại đúng promise đó.

    Auth->>BE: POST /auth/token/refresh (chỉ đúng 1 lần)
    BE-->>Auth: access_token mới

    par Retry request 1
        Auth->>BE: GET /orders (access_token mới)
        BE-->>Auth: 200 OK
        Auth-->>Proxy: 200
        Proxy-->>Client: 200 OK
    and Retry request 2
        Auth->>BE: GET /bookings (access_token mới)
        BE-->>Auth: 200 OK
        Auth-->>Proxy: 200
        Proxy-->>Client: 200 OK
    end
```

**Giới hạn vẫn giữ nguyên:** `inFlightRefreshByToken` là `Map` trong bộ nhớ 1 process — không coalesce
được xuyên nhiều worker (PM2 cluster)/node (load balancer). Xem mục 2.3.

### 2.2. Vì sao KHÔNG dùng SSR hydrate (`AuthBootstrap`/`AuthHydrator`) như bản kế hoạch ban đầu

Bản kế hoạch gốc đề xuất 1 Server Component đọc `cookies()` + gọi BE `/me` trực tiếp trong lúc render để
hydrate Redux trước khi client thấy trang, tránh "flash trạng thái chưa đăng nhập". **Quyết định thực tế
đã đổi hướng — không triển khai theo cách đó.** Thay vào đó:

1. **Bootstrap chạy ở client**, trong `useEffect` của `src/app/providers.tsx`:
   ```tsx
   useEffect(() => {
     if (!CONFIG.AUTH_ENABLED) return;
     if (!hasLoggedInCookie()) {
       clearAuthLoading();
       return;
     }
     getProfile.execute().catch(() => {}).finally(clearAuthLoading);
   }, []);
   ```
   `hasLoggedInCookie()` đọc cookie `isLoggedIn` (không `HttpOnly`, chỉ là cờ "có khả năng đã đăng nhập",
   **không phải** token thật) để quyết định có cần gọi `getProfile()` hay không.
2. **Chống "flash chưa đăng nhập" bằng CSS + inline script**, không phải SSR: `AUTH_LOADING_SCRIPT`
   (`src/shared/lib/authSession.ts`) được chèn thẳng vào đầu `<body>` trong
   `src/app/[locale]/layout.tsx`, chạy **trước khi React hydrate**, tự đọc `document.cookie` và gắn
   attribute `data-auth-loading` lên `<html>` nếu thấy `isLoggedIn=1`. CSS (`auth-loading.scss`) dựa vào
   attribute này để hiện overlay loading, che UI thật cho tới khi `Providers.tsx` gọi
   `clearAuthLoading()` (gỡ attribute) sau khi `getProfile()` xong (dù thành công hay thất bại).

**Vì sao đổi hướng — lý do thực tế đáng lưu, không phải chỉ đơn giản là "chưa làm kịp":**

- Tránh đúng rủi ro mà bản kế hoạch gốc mục 2.2 đã cảnh báo: Next.js cấm ghi cookie trong lúc render Server
  Component, nên 1 Server Component tự refresh token khi SSR sẽ crash trang nếu access token hết hạn đúng
  lúc render. Bootstrap ở client loại bỏ hẳn rủi ro này — không có code nào tự refresh trong lúc render.
- Layout `[locale]/layout.tsx` là layout dùng chung cho **mọi trang** (kể cả khách chưa đăng nhập xem
  landing page) — không chèn `cookies()` trực tiếp ở đây giữ nguyên được tối ưu cache/static của các phần
  không liên quan tới auth (Header/Footer/CMS content), đúng đánh đổi mà bản kế hoạch gốc cũng từng cân
  nhắc.
- Đánh đổi phải chấp nhận: có 1 khoảng loading ngắn (che bằng overlay) thay vì có ngay dữ liệu profile từ
  lần render đầu tiên (SSR). Với UI hiện tại (trang test) đánh đổi này chấp nhận được; nếu sau này có
  trang cần profile ngay từ lần paint đầu (vd. để tránh Cumulative Layout Shift), cần đánh giá lại.

### 2.3. Chạy nhiều node (load balancer) / nhiều worker (PM2 cluster) — phân tích vẫn còn nguyên giá trị

Nội dung phân tích trong bản kế hoạch gốc (coalesce module-level không hoạt động xuyên worker/node, rủi ro
race giữa các worker khi BE rotate refresh-token dùng-1-lần, hướng xử lý "client tự retry 1 lần trước khi
kết luận logout") **vẫn đúng với kiến trúc thật**, chỉ đổi tên file. Cơ chế "retry 1 lần trước khi logout"
đã có sẵn trong `internalHttp.ts` thật (mục 3.1), tuy triển khai chi tiết khác 1 chút so với đoạn code minh
hoạ gốc (dùng `WeakSet`) — bản thật dùng `config._retried` (đánh dấu ngay trên object config của axios) và
có thêm `RETRY_DELAY_MS = 300` (chờ 300ms trước khi retry, tăng khả năng worker thắng cuộc đã set xong
cookie mới).

---

## 3. Route Handler catch-all — code thật (đã có try/catch chuẩn hoá exception)

```ts
// src/app/api/protected/[...path]/route.ts
import { CONFIG } from '@config';
import { logger } from '@core/logger';
import authCookieHttp from '@repository/authCookieHttp';
import { AppError } from '@shared/lib/app-error';
import { NextRequest, NextResponse } from 'next/server';

async function proxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  if (!CONFIG.AUTH_ENABLED) return new NextResponse(null, { status: 404 });

  try {
    const { path } = await params;
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const body = hasBody ? await req.arrayBuffer() : undefined; // KHÔNG dùng .text() — hỏng multipart/binary

    const headers = new Headers();
    const contentType = req.headers.get('content-type');
    if (contentType) headers.set('content-type', contentType); // giữ nguyên, gồm cả boundary=...

    const res = await authCookieHttp.execute(`${path.join('/')}${req.nextUrl.search}`, {
      method: req.method,
      headers,
      body,
    });

    const json = await res.json().catch(() => null);
    if (res.ok) {
      const status = res.status === 204 || res.status === 205 ? 200 : res.status;
      return NextResponse.json({ data: json, message: json?.message ?? 'Success' }, { status });
    }

    // Strapi trả lỗi dạng { error: { status, name, message, details } } — ưu tiên đọc đúng field
    // này trước, tránh trả nguyên object làm FE render object làm ReactNode và crash.
    const errorMessage =
      (typeof json?.error?.message === 'string' && json.error.message) ||
      (typeof json?.message === 'string' && json.message) ||
      'Request failed';
    logger.error('protectedProxy', errorMessage, { method: req.method, path: req.nextUrl.pathname, status: res.status });
    return NextResponse.json(
      { error: { status: res.status, message: errorMessage, details: json } },
      { status: res.status },
    );
  } catch (error: unknown) {
    // Exception thật (mạng đứt, timeout, cookies() lỗi...) — chuẩn hoá về cùng envelope { error }
    const appError = AppError.fromUnknown(error, 'Proxy request failed');
    logger.error('protectedProxy', appError.message, {
      method: req.method, path: req.nextUrl.pathname, status: appError.status, code: appError.code,
    });
    return NextResponse.json(
      { error: { status: appError.status, message: appError.message, details: appError.details } },
      { status: appError.status },
    );
  }
}

export { proxy as DELETE, proxy as GET, proxy as POST, proxy as PUT };
```

Ý tưởng "đọc/trả body qua `ArrayBuffer` để byte-safe với multipart/binary" trong bản kế hoạch gốc giữ
nguyên và đã triển khai đúng. Điểm mới so với bản kế hoạch gốc: **try/catch bao toàn bộ hàm** để chuẩn hoá
cả exception thật (không chỉ lỗi HTTP 4xx/5xx) về cùng 1 shape `{ error: { status, message, details } }`
— bản kế hoạch gốc chưa xử lý case này (dựa vào Next.js tự trả 500 mặc định, shape khác).

### 3.1. `internalHttp.ts` — code thật (đã bật message, có antd bridge riêng)

```ts
// src/core/repository/internalHttp.ts (rút gọn, giữ phần liên quan auth)
import { getMessageApi } from '@shared/lib/antdMessageBridge';
import { message as staticMessage } from 'antd';

private async handleSessionExpired() {
  if (typeof window === 'undefined') return;
  try {
    await axios.post(LOGOUT_ENDPOINT); // '/api/auth/logout' — chỉ clear cookie, không gọi BE revoke
    const [{ default: store }, { removeProfile }] = await Promise.all([
      import('@core/store/redux'),
      import('@modules/authentication/profileStore'),
    ]);
    store.dispatch(removeProfile());
    const { locale } = getLocaleAndSlugFromPathname(window.location.pathname);
    const loginPath = withLocalePath(CONFIG.LOGIN_PAGE, locale);
    if (window.location.pathname !== loginPath) window.location.href = loginPath;
  } catch {
    // Không xoá được cookie thì giữ nguyên trạng thái, caller vẫn nhận lỗi 401 gốc.
  }
}

// interceptor response — retry đúng 1 lần sau 401 trước khi kết luận logout
this.service.interceptors.response.use(
  response => response,
  async error => {
    const config = error?.config;
    if (error?.response?.status === 401 && config && !config._retried) {
      config._retried = true;
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS)); // 300ms
      try {
        return await this.service.request(config);
      } catch (retryError) {
        if (retryError?.response?.status === 401) await this.handleSessionExpired();
        return Promise.reject(retryError);
      }
    }
    return Promise.reject(error);
  },
);
```

`getMessageApi()` không phải static `message` từ `antd` như bản kế hoạch gốc — đây là 1 bridge riêng
(`src/shared/lib/antdMessageBridge.ts`) trỏ tới instance `message` lấy từ hook `App.useApp()`
(`ThemeContext.tsx`), vì project có custom theme qua `ConfigProvider`. Static `message` từ `antd` không đọc
được theme/token context đó (antd tự warn "Static function can not consume context..."), dẫn đến message
có thể không hiện đúng. `errMsg` cũng được validate phải là `string` trước khi đưa vào `message.error()` —
tránh trường hợp BE trả `message` sai shape (object) làm React crash ("Objects are not valid as a React
child").

---

## 4. Phạm vi & Non-goal (cập nhật)

**Đã triển khai:** `authCookieHttp.ts`, `internalHttp.ts` (retry-401 + message qua bridge), Route Handler
catch-all (`/api/protected/[...path]`, có try/catch chuẩn hoá exception), `/api/auth/logout` (route riêng,
chỉ clear cookie), `src/app/[locale]/(auth)/*` (layout gate theo `CONFIG.AUTH_ENABLED`, `actions.ts`,
trang login/profile dạng test), `src/proxy.ts` (optimistic redirect), bootstrap profile ở client
(`Providers.tsx` + `authSession.ts`), bỏ token khỏi Redux/`profileStore.ts` và whitelist persist
(`redux.ts` chỉ còn whitelist `['remember']`).

**Chưa triển khai / ngoài phạm vi hiện tại:**
- Đăng ký tài khoản (register) — không có action, không có API.
- UI login/profile sản phẩm cuối — hiện là trang test/scaffold.
- Endpoint "current user" thật (`/user/me/123` đang hardcode id, cần BE xác nhận path chuẩn).
- BE endpoint revoke token thật khi logout (logout hiện chỉ xoá cookie phía FE).
- Chạy multi-worker/multi-node thật (phân tích rủi ro đã có ở mục 2.3, nhưng chưa test trên hạ tầng thật).

**Ngoài phạm vi (giữ nguyên như bản kế hoạch gốc):** `strapiHttp.ts`/token CMS cố định cho các API không
cần user token; render manifest/data flow trang landing; API contract phía backend.

---

## 5. Đối chiếu kế hoạch gốc vs. thực tế triển khai

| # | Kế hoạch gốc | Thực tế | Ghi chú |
|---|---|---|---|
| 1 | `authService.ts` | `src/core/repository/authCookieHttp.ts` | Đổi tên, thêm `validateStatus:true`, bỏ `getProfileServerSide`/`loginWithCredentials`/`registerUser` |
| 2 | `authActions.ts` (`'use server'`, `useActionState`+`<form action>`) | `src/app/[locale]/(auth)/actions.ts`, gọi trực tiếp qua `onClick` | Không dùng React 19 Action state hook; chỉ có `loginAction(identifier, remember)`/`logoutAction()`, không có register |
| 3 | Route Handler catch-all | `src/app/api/protected/[...path]/route.ts` | Đúng như kế hoạch, có thêm try/catch + `AppError` chuẩn hoá exception thật (mục 3) |
| 4 | `AuthBootstrap`/`AuthHydrator` (Server Component SSR hydrate) | `Providers.tsx` (`useEffect`) + `authSession.ts` (loading script) | Đổi hướng hoàn toàn — client bootstrap thay vì SSR, xem lý do ở mục 2.2 |
| 5 | `LoginForm` dùng `useActionState` | `LoginClient.tsx` — `useState` local + gọi `loginAction` trực tiếp | Đơn giản hoá, không dùng progressive enhancement của Server Action form |
| 6 | Bỏ `token`/`refreshToken` khỏi `profileStore.ts` | Đã làm | Khớp kế hoạch |
| 7 | Bỏ whitelist persist token | `redux.ts` whitelist chỉ còn `['remember']` | Khớp kế hoạch |
| 8 | `internalHttp.ts` retry 401 + bật message | Đã làm, nhưng dùng `config._retried` + `RETRY_DELAY_MS=300ms` (không phải `WeakSet` đơn giản), message qua `antdMessageBridge` (không phải static `message`) | Chi tiết triển khai khác, hành vi tương đương hoặc tốt hơn |
| 9 | `src/proxy.ts` optimistic check | Đã có, mở rộng thêm: gate theo `CONFIG.AUTH_ENABLED`, redirect `/`, im lặng probe Chrome DevTools, dùng `withLocalePath`/`getLocaleAndSlugFromPathname` để giữ đúng locale khi redirect | Đầy đủ hơn kế hoạch gốc |
| 10 | `repository.ts` module user-scoped gọi `/api/protected/<path>` | Đã có ví dụ thật: `getProfile()` | Đúng pattern |
| 11 | Login/Register email+password | **Login OTP** (`login`/`verifyOtp` qua `strapiHttp`), **không có register** | Thay đổi lớn nhất về nghiệp vụ so với kế hoạch gốc |
| — | (không có trong kế hoạch gốc) | `remember=false` → cookie **không set `maxAge`** (session cookie) | Xem cảnh báo ở mục 6 — ngược lại với hướng "đã fix" của kế hoạch gốc |

---

## 6. Điểm còn mở / rủi ro thật cần xác nhận

- **`remember=false` đang dùng session cookie** (`applyAuthCookies` không set `maxAge` khi `remember` là
  `false`) — bản kế hoạch gốc từng liệt kê rủi ro này ở mục "Rủi ro & lưu ý vận hành" và coi là "đã fix"
  bằng cách đặt `maxAge` tuyệt đối ngắn (12h). Code thật hiện tại **không** áp dụng fix đó — cần xác nhận
  đây là quyết định có chủ ý (chấp nhận rủi ro session cookie không đáng tin ở 1 số trình duyệt/PWA) hay
  là hồi quy (regression) cần sửa lại.
- **`/api/protected/user/me/123`** hardcode id `123` — cần xác nhận path thật của endpoint "current user"
  phía BE trước khi coi UI này production-ready.
- **Logout không gọi BE revoke** — `/api/auth/logout` chỉ xoá cookie phía FE, `refresh_token` vẫn hợp lệ ở
  BE cho tới khi tự hết hạn. Giống hệt giới hạn đã ghi nhận ở bản kế hoạch gốc, vẫn chưa được BE giải
  quyết.
- **Chưa có register** — nếu sản phẩm cần luồng đăng ký, phải bổ sung thêm action + repository function
  mới, theo đúng pattern `login`/`verifyOtp` hiện có (qua `strapiHttp`).
- Thời hạn cookie hiện đọc từ `CONFIG.ACCESS_TOKEN_MAX_AGE` (mặc định 7 ngày) và
  `CONFIG.REFRESH_TOKEN_MAX_AGE` (mặc định 30 ngày), cấu hình được qua env — khác con số tạm trong bản kế
  hoạch gốc (15 phút/30 ngày). Cần BE xác nhận các giá trị này khớp đúng thời hạn access/refresh token
  thật, tránh cookie sống lâu hơn token thật (client tưởng còn phiên nhưng BE đã từ chối).
- Chạy nhiều worker/node thật — phân tích rủi ro đã có (mục 2.3) nhưng chưa test trên hạ tầng thật (PM2
  cluster/load balancer).

---

## 7. Rủi ro & lưu ý vận hành

| Rủi ro | Trạng thái |
|---|---|
| Rò rỉ access_token chéo giữa 2 user khi coalesce refresh | Đã fix — khoá coalesce theo giá trị `refresh_token` thực tế (mục 2.1) |
| Ghi cookie lúc SSR gây crash trang | Không còn áp dụng — không còn code nào tự refresh trong lúc render Server Component (mục 2.2, đổi hướng sang client bootstrap) |
| BE auth sập/timeout kéo sập toàn site | Giảm rủi ro — bootstrap chạy ở client trong `useEffect`, có `.catch(() => {})`, không throw ra render server nào cả |
| Cache nhầm `Set-Cookie` giữa user | Route Handler vốn luôn dynamic, không có `revalidate` dương ở các route auth — không cần thao tác gì thêm |
| CSRF | Server Action: Next tự kiểm Origin/Host. Catch-all: `SameSite=Lax` — chỉ chặn được nếu mọi API `GET` ở BE thật sự an toàn (không side-effect) |
| Multipart/binary qua proxy | Đã xử lý bằng `ArrayBuffer` (mục 3) |
| Nhiều API 401 song song | Coalesce `inFlightRefreshByToken`, chỉ đảm bảo trong 1 process (mục 2.1) |
| Nhiều worker/node → race refresh → logout oan | Đã có hướng xử lý: không tự xoá cookie khi refresh thất bại + `internalHttp` retry 1 lần trước khi kết luận logout (mục 2.3) |
| Logout không revoke `refresh_token` phía BE thật | **Vẫn còn** — giới hạn của BE, chưa có endpoint revoke (mục 6) |
| `remember=false` không đặt `maxAge` (session cookie) | **Mới phát hiện, cần xác nhận** — ngược với "đã fix" của kế hoạch gốc (mục 6) |
| `refresh_token` đặt `Path=/` thay vì thu hẹp | Có chủ đích — Server Action `login`/`logout` chạy trên path trang bất kỳ, cần cookie gửi tới mọi nơi |
| Latency thêm 1 hop cho API user-scoped | Đánh đổi chấp nhận được cho bảo mật httpOnly + BE khác domain |

---

## 8. Test plan & Acceptance Criteria (cập nhật trạng thái)

**Acceptance Criteria:**

- [x] Cookie `token`/`refreshToken` đều `HttpOnly`; không có token nào trong `localStorage`/`sessionStorage`.
- [x] Mọi API user-scoped mới chỉ cần thêm hàm trong `repository.ts`, không cần tạo Route Handler mới.
- [x] `401` tự động refresh + retry đúng 1 lần; refresh fail mới coi như hết phiên.
- [x] `internalHttp` retry lại request gốc 1 lần khi gặp `401` trước khi kết luận logout.
- [x] Coalesce refresh khoá đúng theo `refresh_token`.
- [x] Logout xoá sạch cookie (`token`, `refreshToken`, `rememberMe`, `isLoggedIn`).
- [x] Upload file/multipart và response nhị phân qua catch-all dùng `ArrayBuffer` (byte-safe).
- [x] Không có Route Handler nào dưới `src/app/api/**` đặt `revalidate` dương/`dynamic = 'force-static'`.
- [ ] **Reload trang vẫn giữ trạng thái đăng nhập không có flash** — cần verify thực tế trên trình duyệt
      (cơ chế loading-script/overlay đã code nhưng chưa xác nhận UX thật mượt).
- [ ] `remember=false`/`true` cho đúng hạn cookie như kỳ vọng — **cần verify lại vì phát hiện ở mục 6**
      (`remember=false` hiện là session cookie, không phải `maxAge` ngắn).
- [ ] Chạy ≥ 2 instance/worker không văng logout oan — chưa test trên hạ tầng multi-worker thật.
- [ ] `yarn lint && yarn typecheck && yarn build` pass — chạy lại sau mỗi lần sửa liên quan auth.
- [ ] UI login/profile sản phẩm cuối (hiện vẫn là trang test `login-test`/`profile-test`).
- [ ] Luồng register (nếu sản phẩm cần).

---

## 9. Rollback plan

Auth module hiện đã có code thật chạy được (login OTP, logout, lấy profile, refresh, catch-all proxy),
nhưng UI vẫn ở dạng test/scaffold, chưa có user thật nào phụ thuộc vào nó trong production. Rủi ro rollback
vẫn thấp — có thể revert nhánh liên quan mà không ảnh hưởng người dùng thật, miễn chưa bật `CONFIG.AUTH_ENABLED`
cho môi trường có traffic thật.

---

## 10. Nguồn tham khảo

- `AGENTS.md`, `CLAUDE.md` — quy ước kiến trúc & HTTP layer hiện có của template (đã cập nhật mục "API
  Layer Rules" để phản ánh đúng `authCookieHttp.ts`/`internalHttp.ts`, không còn nhắc `authHttp.ts` cũ).
- Các tài liệu phân tích nền trước đây (`auth-cookies-solutions.md`,
  `auth-cookies-technical-deep-dive.md`, `auth-cookies-decision-option-a.md`) đã bị xoá khỏi `tee-docs/`
  sau khi kiến trúc chốt — nếu cần tra lại lý luận gốc, tìm trong lịch sử git (`git log --all --
  tee-docs/`).
