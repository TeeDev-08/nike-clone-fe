# Bản thảo: Chuyển token sang httpOnly cookie + BFF Proxy

> Trạng thái: thảo luận, **chưa triển khai**. Ghi lại để đọc lại và làm cơ sở lập plan implement.
> Ngày viết: 2026-09-13.

## Bối cảnh / vấn đề hiện tại

- Token đang lưu trong Redux (`profile.token`) và được `redux-persist` ghi xuống
  `localStorage` ([src/core/store/redux.ts](../src/core/store/redux.ts), whitelist
  `['token', 'refreshToken', 'remember']`). JS đọc được toàn bộ token → rủi ro XSS.
- [src/core/repository/authHttp.ts](../src/core/repository/authHttp.ts) là axios instance
  chạy **phía client**, interceptor đọc `store.getState().profile.token` rồi gắn
  `Authorization: Bearer` khi gọi thẳng ra CMS/API auth từ trình duyệt.
- `strapiHttp.ts` dùng token tĩnh (`CONFIG.AUTH_TOKEN`), server-only, không liên quan phần
  auth user — không đổi.
- BE hiện có 2 API xác nhận: **login**, **refreshToken**. Có thể có **register**; **logout
  hình như chưa có** endpoint riêng.
- Module `authentication` hiện chỉ có 1 hàm `test()` gọi `authHttp` — chưa có login thật
  trong code, cần xây từ đầu.

## Vì sao không thể chỉ "đổi chỗ lưu"

Cookie httpOnly theo định nghĩa **JS không đọc được**, kể cả axios interceptor phía client.
authHttp.ts hiện tại không thể tiếp tục gắn Bearer token lấy từ Redux như cũ — phải đổi kiến
trúc, không chỉ đổi storage.

BE ở domain khác (`connect-cms.mtcsolution.io` / CMS domain riêng), không cùng domain với
Next app → cookie set trên domain Next sẽ **không tự động gửi kèm** khi gọi sang domain BE.
Vì vậy bắt buộc phải có 1 lớp server đứng giữa đọc cookie rồi tự tay gắn `Authorization`
trước khi gọi BE — đây là giới hạn bảo mật cố hữu của httpOnly cookie + cross-origin BE,
không phải do Next.js thêm lớp cho vui. Cái tối ưu được là **số file/boilerplate phải viết
tay**, không phải số hop mạng.

## Kiến trúc chốt

```
Server Action ('use server')      →  login / register / logout — set/xoá cookie httpOnly
authService.ts (server-only, KHÔNG 'use server') →  logic dùng chung: gọi BE, set cookie, refresh
BFF Proxy Route Handler           →  '/api/be/[...path]' — mọi API cần token SAU khi đăng nhập
Server Component (layout)         →  đọc cookie lúc app khởi động, hydrate Redux
```

### Vì sao tách `authService.ts` khỏi `authActions.ts`

Một file có `'use server'` ở đầu sẽ **tự động biến MỌI export thành 1 Server Action công
khai**, gọi được từ client kể cả hàm chỉ định dùng nội bộ. Nếu để `refreshAccessToken` chung
file với `loginAction`, nó vô tình trở thành 1 endpoint public không cố ý.

→ `refreshAccessToken`, `applyAuthCookies`, `clearAuthCookies`, `getProfileServerSide`,
`loginWithCredentials`, `registerUser` nằm ở `authService.ts` (file thường, không có
directive). Cả `authActions.ts` (Server Action) lẫn BFF Proxy Route Handler đều import và gọi
trực tiếp như hàm nội bộ — không ai gọi được từ ngoài.

**Lưu ý khi code thật**: nên comment cảnh báo ngay tại các hàm trong `authService.ts` để
người sau không vô tình move chúng vào file `'use server'`.

## 1. Luồng khi CÓ token / KHÔNG có token

Vì Next App Router render Server Component trước, việc "biết ai đang đăng nhập" nên xử lý
**ở server, trước khi HTML gửi về trình duyệt** — tránh phải đợi client hydrate xong mới biết
(khác cách cũ dựa vào `redux-persist` đọc `localStorage`).

```tsx
// src/app/[locale]/(landing)/layout.tsx (Server Component)
import { cookies } from 'next/headers';
import { getProfileServerSide } from '@modules/authentication/authService';

export default async function LandingLayout({ children, params }) {
  const { locale } = await params;
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;

  const user = token ? await getProfileServerSide(token) : null;
  // getProfileServerSide gọi BE /me trực tiếp, KHÔNG qua BFF proxy — đang đứng ở server rồi,
  // tự gắn Authorization gọi BE luôn, không cần vòng qua chính app.

  return (
    <LandingPageClient locale={locale} initialUser={user}>
      {children}
    </LandingPageClient>
  );
}
```

```tsx
// landing-page-client.tsx — thêm bước hydrate, cùng chỗ đang sync locale
useEffect(() => {
  if (initialUser) {
    dispatch(profileStore.actions.fetchProfile({ user: initialUser }));
    dispatch(profileStore.actions.updateProfile({ statusLogin: true }));
  }
}, []);
```

**Có token nhưng đã hết hạn** (BE `/me` trả 401 ngay ở Server Component): `getProfileServerSide`
nên tự thử `refreshAccessToken()` một lần trước khi bỏ cuộc — thành công thì gọi lại `/me`
bằng token mới; thất bại thì coi như không có token. Không cố `cookies().delete()` ở đây —
**Server Component không được ghi cookie lúc render**. Việc dọn cookie rác tự xảy ra ở lượt
gọi BFF proxy kế tiếp (proxy có quyền xoá) hoặc lần login sau (ghi đè).

| | Có token hợp lệ | Không có token / hết hạn không refresh được |
|---|---|---|
| Redux sau hydrate | `statusLogin: true`, `user` có data | `statusLogin: false`, `user: null` (mặc định, không cần làm gì) |
| UI | Hiện thông tin user, menu tài khoản | Hiện nút đăng nhập, ẩn khu vực cần auth |
| Gọi API cần token | Qua BFF proxy bình thường | Không nên gọi; nếu cố gọi, proxy trả 401 do thiếu cookie |
| Trang bắt buộc đăng nhập | Render bình thường | `redirect(CONFIG.LOGIN_PAGE)` ngay trong Server Component của trang đó |

**Khi 1 API qua BFF proxy trả 401 thật** (sau khi proxy đã tự retry vẫn 401): cần 1 chỗ xử lý
tập trung phía client (bổ sung vào `internalHttp.ts`, hiện file này chưa có logic lỗi):
bắt status 401 → `dispatch(logOut())` (action có sẵn trong `profileStore.ts`) →
`router.push(CONFIG.LOGIN_PAGE)`. Cookie đã bị proxy xoá ở server rồi, client chỉ cần dọn UI
state.

**Tác động tới `profileStore.ts` hiện có**: `TokenSelector`/`BaseTokenSelector` suy ra
`statusLogin` từ việc có `token` trong Redux hay không — khi bỏ token khỏi Redux, cần thay
bằng action set `statusLogin` trực tiếp (như ví dụ `updateProfile({ statusLogin: true })` ở
trên). Đã kiểm tra: các selector này **chưa được dùng ở đâu khác** trong repo ngoài chính
`profileStore.ts` → an toàn để đổi contract, không phá vỡ chỗ khác.

## 2. Server Action: login / register / refresh

```ts
// src/modules/authentication/authService.ts (KHÔNG có 'use server')
import { cookies } from 'next/headers';
import AuthenticationPresenter from './presenter';

const ACCESS_TOKEN_MAX_AGE = 60 * 60;          // TODO: khớp hạn access token thật của BE
const REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 30; // TODO: khớp hạn refresh token thật của BE

export async function applyAuthCookies(token: string, refreshToken: string) {
  const store = await cookies();
  store.set('token', token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: ACCESS_TOKEN_MAX_AGE });
  store.set('refreshToken', refreshToken, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: REFRESH_TOKEN_MAX_AGE });
}

export async function clearAuthCookies() {
  const store = await cookies();
  store.delete('token');
  store.delete('refreshToken');
}

export async function loginWithCredentials(email: string, password: string) {
  const { token, refreshToken, user } = await AuthenticationPresenter.login({ email, password });
  await applyAuthCookies(token, refreshToken);
  return user;
}

export async function registerUser(payload: RegisterPayload) {
  // Chốt tạm: BE trả token/refreshToken/user y như login, KHÔNG cần login lại sau đăng ký.
  const { token, refreshToken, user } = await AuthenticationPresenter.register(payload);
  await applyAuthCookies(token, refreshToken);
  return user;
}

export async function refreshAccessToken(): Promise<string | null> {
  const store = await cookies();
  const refreshToken = store.get('refreshToken')?.value;
  if (!refreshToken) return null;

  try {
    const { token, refreshToken: newRefreshToken } = await AuthenticationPresenter.refresh({ refreshToken });
    await applyAuthCookies(token, newRefreshToken ?? refreshToken);
    return token;
  } catch {
    await clearAuthCookies();
    return null;
  }
}

export async function getProfileServerSide(token: string) {
  // gọi BE /me trực tiếp bằng token này (server-only http client, KHÔNG dùng authHttp.ts cũ)
}
```

```ts
// src/modules/authentication/authActions.ts
'use server';
import { loginWithCredentials, registerUser, clearAuthCookies } from './authService';

export interface AuthActionState {
  error?: string;
  user?: UserEntity | null;
}

export async function loginAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;
  try {
    const user = await loginWithCredentials(email, password);
    return { user };
  } catch {
    return { error: 'Sai email hoặc mật khẩu' };
  }
}

export async function registerAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  try {
    const user = await registerUser({ /* map từ formData */ });
    return { user }; // giống hệt shape loginAction — client không cần phân biệt xử lý sau đăng ký/đăng nhập
  } catch {
    return { error: 'Đăng ký thất bại' };
  }
}

export async function logoutAction(): Promise<AuthActionState> {
  await clearAuthCookies(); // chưa xác nhận BE có endpoint logout — tạm chỉ dọn cookie phía FE
  return { user: null };
}
```

**Client dùng `<form action>` + `useActionState`** (đã chốt):

```tsx
'use client';
import { useActionState } from 'react';
import { loginAction, AuthActionState } from '@modules/authentication/authActions';

const initialState: AuthActionState = {};

export default function LoginForm() {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);

  return (
    <form action={formAction}>
      <input name="email" type="email" required />
      <input name="password" type="password" required />
      {state.error && <p className="login-form__error">{state.error}</p>}
      <button disabled={isPending}>Đăng nhập</button>
    </form>
  );
}
```

`registerAction` dùng chung khuôn này vì trả cùng shape `AuthActionState { error?, user? }`.

**Về refresh**: không cần 1 Server Action riêng gọi từ UI — chạy ngầm bên trong BFF Proxy khi
gặp 401 (mục 3). Chỉ thêm `refreshAction` public nếu sau này cần UI chủ động refresh (vd theo
interval khi tab đang mở). Mặc định `authActions.ts` chỉ cần 3 export: `loginAction`,
`registerAction`, `logoutAction`.

**Về logout không có API BE**: theo giả định hiện tại, `logoutAction` chỉ xoá cookie, không
gọi BE. Nếu sau này BE bổ sung endpoint, chỉ sửa `clearAuthCookies()` trong `authService.ts`.

**CSRF**: Server Action có sẵn cơ chế chống CSRF built-in (Next so khớp header Origin/Host).
Repo đã có `serverActionsAllowedOrigin` cấu hình sẵn trong
[next.config.js](../next.config.js) (dòng ~16-27) — không cần làm thêm gì cho phần này.

## 3. BFF Proxy — chi tiết, ví dụ, ưu/nhược điểm

```ts
// src/app/api/be/[...path]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { refreshAccessToken } from '@modules/authentication/authService';
import { CONFIG } from '@config';

async function proxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;
  const targetUrl = `${CONFIG.API_BASE_URL}/${path.join('/')}${req.nextUrl.search}`;
  const body = ['POST', 'PUT', 'DELETE'].includes(req.method) ? await req.text() : undefined;

  const callBE = (authToken?: string) =>
    fetch(targetUrl, {
      method: req.method,
      headers: {
        'Content-Type': req.headers.get('content-type') ?? 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body,
    });

  let res = await callBE(token);

  if (res.status === 401) {
    const newToken = await refreshAccessToken(); // gọi hàm nội bộ, KHÔNG phải Server Action
    if (newToken) res = await callBE(newToken);
  }

  const data = await res.text();
  return new NextResponse(data, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as DELETE };
```

**Dùng ở module bất kỳ, không tạo Route Handler mới:**

```ts
// src/modules/somefeature/repository.ts
import internalHttp from '@repository/internalHttp';

export const getMyBookings = () => internalHttp.get('/api/be/bookings/me');
export const updateMyBooking = (id: string, payload: unknown) =>
  internalHttp.put(`/api/be/bookings/${id}`, payload);
```

→ Có API BE mới cần token, chỉ thêm 1 hàm repository trỏ đúng path — **zero file Route
Handler mới**.

### Ưu điểm

- 1 file duy nhất xử lý toàn bộ API cần token, không phình theo số lượng API BE.
- Token luôn nằm ở server (httpOnly), JS trình duyệt không đọc được → chặn nguy cơ đánh cắp
  token qua XSS.
- Refresh chạy ngầm, trong suốt với mọi lần gọi — không phải nhớ xử lý refresh ở từng nơi gọi
  API.
- Domain/API BE thật bị che hoàn toàn khỏi client (client chỉ thấy `/api/be/...`) — sau này
  đổi BE hoặc thêm rewrite/logging tập trung mà không đụng code component.

### Nhược điểm / lưu ý khi triển khai thật

- **Thêm 1 network hop** cho mọi API cần token (client → Next server → BE) → tăng latency
  nhẹ so với gọi thẳng trước đây. Chi phí bắt buộc đổi lấy bảo mật, không tránh được với
  thiết kế httpOnly + BE khác domain.
- **Upload file/multipart**: `req.text()` ở ví dụ trên sẽ làm hỏng dữ liệu nhị phân. API nào
  cần `multipart/form-data` phải rẽ nhánh riêng (forward `req.body` dạng stream thay vì
  `.text()`) — tham khảo cách `authHttp.ts`/`strapiHttp.ts` cũ xử lý `FormData` qua hàm
  `processData` để không bỏ sót case này.
- **Response nhị phân từ BE** (ảnh, file export...) nếu có API nào trả về qua proxy này cũng
  cần `arrayBuffer()`/stream thay vì `.text()` — ví dụ trên chỉ đúng cho JSON.
- **Lọc header khi forward**: không nên forward nguyên `cookie` header của chính Next app
  sang BE (rò rỉ thông tin không liên quan); giữ đúng `Content-Type`, cẩn thận
  `Content-Length` khi body bị đổi qua tay.
- `refreshAccessToken` phải nằm ngoài file `'use server'` (xem phần "Vì sao tách
  authService.ts"). Nếu ai đó sau này vô tình move hàm này vào `authActions.ts`, nó sẽ âm
  thầm biến thành endpoint public — nên có comment cảnh báo tại chỗ khi code thật.

## Điểm còn mở, cần xác nhận trước khi code

- Response shape thật của `login`/`register`/`refresh` (tên field `token` hay `accessToken`,
  có `expiresIn` không) — hiện `ACCESS_TOKEN_MAX_AGE`/`REFRESH_TOKEN_MAX_AGE` đang hard-code
  tạm trong `authService.ts`.
- BE có endpoint logout/revoke thật không (hiện giả định KHÔNG có).
- Refresh token gửi lên BE bằng cách nào (body, header riêng) — vì BE khác domain nên chắc
  chắn phải gửi tường minh, không thể dựa vào cookie tự động của BE.
- Register có thật sự trả `token`/`refreshToken` như login không, hay cần xác nhận lại với
  BE khi có API thật.

## Danh sách file dự kiến khi vào code (chỉ để hình dung, chưa tạo)

- `src/modules/authentication/authService.ts` — mới.
- `src/modules/authentication/authActions.ts` — mới.
- `src/app/api/be/[...path]/route.ts` — mới.
- `src/core/store/redux.ts` — sửa: bỏ `token`, `refreshToken` khỏi whitelist persist của
  `profile`.
- `src/modules/authentication/profileStore.ts` — sửa: bỏ phụ thuộc `statusLogin` vào
  `token`, set trực tiếp qua action riêng.
- `src/core/repository/internalHttp.ts` — sửa: thêm xử lý 401 tập trung (dispatch `logOut`,
  redirect `CONFIG.LOGIN_PAGE`).
- `src/core/repository/authHttp.ts` — ngưng dùng cho luồng auth user (không tự xoá khi chưa
  có thống nhất, theo rule "Do not remove existing user changes or unrelated code").

---

## Phụ lục: cache Strapi (Next 16 `use cache`) — tóm tắt thảo luận liên quan

Thảo luận riêng, không phụ thuộc phần auth ở trên (data landing page không cần token nên
không xung đột với ràng buộc "`use cache` không được gọi `cookies()`/`headers()` bên trong").

- Hiện tại `strapiHttp.ts` dùng axios, không dùng `fetch()` → cơ chế cache "cổ điển" của Next
  (`fetch(..., { next: { revalidate, tags } })`) không tự áp dụng. `React.cache()` trong
  [landing-data.ts](../src/app/[locale]/(landing)/landing-data.ts) chỉ dedupe trong 1 request,
  không cache xuyên request.
- Hướng khuyến nghị: bật `cacheComponents: true` trong `next.config.js`, dùng directive
  `'use cache'` + `cacheLife()` + `cacheTag()` bọc trực tiếp lên các hàm repository/presenter
  hiện có (không cần viết lại `strapiHttp` sang `fetch`, vì `use cache` cache theo
  input/output của function, không phụ thuộc HTTP client bên trong).
- Vì hiện **không chắc có quyền cấu hình webhook Strapi**, chọn `cacheLife` theo thời gian cố
  định thay vì `cacheTag` + webhook on-demand:
  - Header/Footer/Menu/SettingPage: `'days'` hoặc `'max'` (ít đổi).
  - Nội dung trang (`ViewsPresenter.getViews`): `'hours'` hoặc profile tuỳ chỉnh
    (revalidate 15p-1h).
  - Vẫn nên gọi `cacheTag()` dù chưa dùng webhook — không tốn gì thêm, mở đường cho on-demand
    invalidation sau này (vd nút "làm mới cache" nội bộ gọi `revalidateTag`).
- Đã chốt bật `cacheComponents: true` **toàn app** (theo khuyến nghị chuẩn Next 16) — cần
  audit trước khi bật:
  - Mọi chỗ dùng `cookies()`/`headers()`/`searchParams` trong Server Component (bao gồm cả
    layout đọc cookie ở mục 1 phía trên — phải đọc cookie NGOÀI scope `'use cache'`, không
    được gọi `cookies()` bên trong hàm có `'use cache'`).
  - `layout.tsx` theo locale, `page.tsx` gốc, `sitemap.ts`, `robots.ts`.
  - Route Handler dưới `src/app/api/**/route.ts` (bao gồm cả BFF Proxy mới) luôn dynamic theo
    bản chất, không bị ảnh hưởng bởi `cacheComponents`.
