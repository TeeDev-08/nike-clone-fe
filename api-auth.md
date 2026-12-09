# Tài liệu API LD

Tài liệu này mô tả các API trong folder **LD** của Postman collection `Heniken`.

## 1. Thông tin chung

### Base URL

| Môi trường  | Base URL                                              |
| ----------- | ----------------------------------------------------- |
| Local       | `http://localhost:2669/api`                           |
| Development | `https://heineken-cms-strapi.dev.altasoftware.vn/api` |

Trong các ví dụ bên dưới sử dụng biến:

```text
{{BASE_URL}} = http://localhost:2669/api
{{JWT_TOKEN}} = access token nhận sau khi xác thực OTP
{{EVENT_DOCUMENT_ID}} = documentId của sự kiện trên CMS
```

### Response chung

Các custom API trả dữ liệu trong thuộc tính `data`:

```json
{
  "data": {
    "success": true,
    "code": "RESPONSE_CODE",
    "message": "Thông báo kết quả"
  }
}
```

Các API content của Strapi như Header, Footer và Page sử dụng cấu trúc response chuẩn của Strapi:

```json
{
  "data": {},
  "meta": {}
}
```

### Xác thực

Hệ thống sử dụng hai loại Bearer token khác nhau:

| Loại token         | Dùng cho API                                                  | Nguồn cấp                                      |
| ------------------ | ------------------------------------------------------------- | ---------------------------------------------- |
| `STRAPI_API_TOKEN` | API nội dung CMS: Header, Footer, Page                        | Tạo trong Strapi Admin → Settings → API Tokens |
| `JWT_TOKEN`        | API theo tài khoản hiện tại: `/user/me...` và đăng ký sự kiện | Nhận sau khi verify OTP thành công             |

Header cho API nội dung CMS:

```http
Authorization: Bearer {{STRAPI_API_TOKEN}}
```

Header cho API theo user đăng nhập:

```http
Authorization: Bearer {{JWT_TOKEN}}
```

Các API đăng ký, đăng nhập, resend OTP, verify OTP và refresh token không dùng JWT user, nhưng route
hiện tại vẫn yêu cầu `STRAPI_API_TOKEN`. Chỉ webhook SMS và API tổng kết nối được cấu hình
`auth: false`. Không đưa API token, JWT hoặc refresh token thật vào source code, tài liệu hoặc Git.

---

## 2. Header

Lấy dữ liệu đầu trang, logo và menu điều hướng.

- **Method:** `GET`
- **Endpoint:** `/header`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.

```bash
curl --location --globoff '{{BASE_URL}}/header?locale=vi&populate[logo]=true&populate[menu][populate]=*' \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}'
```

### Query parameters

| Tham số                    | Ý nghĩa                                    |
| -------------------------- | ------------------------------------------ |
| `locale`                   | Ngôn ngữ dữ liệu, ví dụ `vi` hoặc `en`.    |
| `populate[logo]`           | Lấy thông tin media logo.                  |
| `populate[menu][populate]` | Lấy các relation/component bên trong menu. |

### Response

```json
{
  "data": {
    "id": 1,
    "documentId": "header-document-id",
    "logo": {
      "id": 1,
      "documentId": "media-document-id",
      "name": "logo.png",
      "url": "/uploads/logo.png"
    },
    "menu": {}
  },
  "meta": {}
}
```

---

## 3. Footer

Lấy thông báo, logo, background và các cột nội dung chân trang.

- **Method:** `GET`
- **Endpoint:** `/footer`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.

```bash
curl --location --globoff '{{BASE_URL}}/footer?locale=vi&populate[notice]=true&populate[footer][populate][logo]=true&populate[footer][populate][background]=true&populate[footer][populate][column1][populate]=*&populate[footer][populate][column2][populate]=*&populate[footer][populate][column3][populate]=*' \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}'
```

### Response

```json
{
  "data": {
    "id": 1,
    "documentId": "footer-document-id",
    "notice": {},
    "footer": {
      "logo": {},
      "background": {},
      "column1": [],
      "column2": [],
      "column3": []
    }
  },
  "meta": {}
}
```

---

## 4. Page

Lấy page theo slug, SEO, dynamic zone và toàn bộ media/relation cần cho FE.

- **Method:** `GET`
- **Endpoint:** `/pages`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.

Do URL populate dài, nên lưu request này trong Postman và luôn gửi Strapi API Token:

```bash
curl --location --globoff \
'{{BASE_URL}}/pages?filters[slug][$eq]=trang-chu&locale=vi&...' \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}'
```

Các tham số chính:

```text
filters[slug][$eq]=trang-chu
locale=vi
populate[seo]...
populate[dynamicZone][on][block.sliders]...
populate[dynamicZone][on][block.content]...
populate[dynamicZone][on][block.content-carousel]...
populate[dynamicZone][on][block.stat-highlight]...
populate[dynamicZone][on][block.interactive-map]...
populate[dynamicZone][on][block.progress-map]...
populate[dynamicZone][on][block.showcase]...
populate[dynamicZone][on][block.register]...
populate[dynamicZone][on][block.user-summary]...
populate[dynamicZone][on][block.trip]...
populate[dynamicZone][on][block.redeemed-gift-list]...
populate[dynamicZone][on][block.profile]...
populate[dynamicZone][on][block.my-ticket]...
```

### Response

```json
{
  "data": [
    {
      "id": 1,
      "documentId": "page-document-id",
      "title": "Trang chủ",
      "slug": "trang-chu",
      "seo": {},
      "dynamicZone": [
        {
          "__component": "block.sliders",
          "id": 1
        }
      ],
      "locale": "vi"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "pageSize": 25,
      "pageCount": 1,
      "total": 1
    }
  }
}
```

---

## 5. Đăng ký tài khoản và gửi OTP

Tạo yêu cầu đăng ký bằng số điện thoại. OTP đầu tiên được gửi ưu tiên qua SMS.

- **Method:** `POST`
- **Endpoint:** `/auth/register`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.
- **Idempotency-Key:** Bắt buộc nên có và phải khác nhau giữa các nghiệp vụ mới.

```bash
curl --location '{{BASE_URL}}/auth/register' --header 'Content-Type: application/json' --header 'Idempotency-Key: signup-84352329110-001' --data '{
 \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}' \
  "data": {
    "phone": "0352329110",
    "username": "Đặng Minh Đoàn"
  }
}'
```

### Request body

| Trường     | Bắt buộc | Ý nghĩa                                                       |
| ---------- | -------: | ------------------------------------------------------------- |
| `phone`    |       Có | Số điện thoại đăng ký, hệ thống sẽ chuẩn hóa về dạng `84...`. |
| `username` |       Có | Họ tên người dùng.                                            |

### Response thành công

```json
{
  "data": {
    "success": true,
    "code": "REGISTER_OTP_QUEUED",
    "message": "Yêu cầu đã được ghi nhận, worker sẽ gửi OTP.",
    "queueMessageId": "redis-stream-message-id",
    "flow": "signup",
    "channel": "sms",
    "otpStatus": "queued",
    "devOtp": "1234",
    "expiresIn": 300
  }
}
```

> `devOtp` chỉ xuất hiện ở môi trường được bật chế độ trả OTP phục vụ phát triển, không được phụ
> thuộc vào field này trên production.

---

## 6. Gửi lại OTP qua SMS

Chỉ được gửi lại sau thời gian cooldown của OTP hiện tại.

- **Method:** `POST`
- **Endpoint:** `/auth/otp/resend`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.

```bash
curl --location '{{BASE_URL}}/auth/otp/resend' --header 'Content-Type: application/json' --data '{
 \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}' \
  "data": {
    "identifier": "0352329115",
    "channel": "sms"
  }
}'
```

### Response thành công

```json
{
  "data": {
    "success": true,
    "code": "OTP_RESEND_QUEUED",
    "message": "Yêu cầu gửi lại OTP đã được xếp hàng.",
    "queueMessageId": "redis-stream-message-id",
    "flow": "signup",
    "channel": "sms",
    "resendCount": 1,
    "devOtp": "1234",
    "expiresIn": 300
  }
}
```

---

## 7. Gửi lại OTP qua Email

Khi đăng ký chưa nhận được SMS, người dùng có thể chọn email và nhập email nhận OTP mới. OTP cũ bị
thay thế.

- **Method:** `POST`
- **Endpoint:** `/auth/otp/resend`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.

```bash
curl --location '{{BASE_URL}}/auth/otp/resend' --header 'Content-Type: application/json' --data '{
 \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}' \
  "data": {
    "identifier": "0352329110",
    "channel": "email",
    "email": "user@example.com"
  }
}'
```

### Response thành công

```json
{
  "data": {
    "success": true,
    "code": "OTP_RESEND_QUEUED",
    "message": "Yêu cầu gửi lại OTP đã được xếp hàng.",
    "flow": "signup",
    "channel": "email",
    "resendCount": 1,
    "devOtp": "1234",
    "expiresIn": 300
  }
}
```

Sau khi chuyển sang email, API verify phải nhận `identifier` là email tương ứng.

---

## 8. Xác thực OTP

Dùng chung cho đăng ký và đăng nhập. `identifier` phải đúng với phương thức nhận OTP hiện tại.

- **Method:** `POST`
- **Endpoint:** `/auth/otp/verify`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.

### Verify bằng số điện thoại

```bash
curl --location '{{BASE_URL}}/auth/otp/verify' --header 'Content-Type: application/json' --data '{
 \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}' \
  "data": {
    "identifier": "0352329115",
    "otp": "3339"
  }
}'
```

### Verify bằng email

```json
{
  "data": {
    "identifier": "user@example.com",
    "otp": "3339"
  }
}
```

### Response thành công

```json
{
  "data": {
    "success": true,
    "code": "REGISTER_COMPLETED",
    "message": "Đăng ký tài khoản thành công.",
    "jwt": "ACCESS_TOKEN",
    "refreshToken": "REFRESH_TOKEN",
    "refreshTokenExpiresIn": 604800,
    "user": {
      "id": 25,
      "documentId": "user-document-id",
      "username": "Đặng Minh Đoàn",
      "phone": "84352329115",
      "email": null,
      "confirmed": true,
      "blocked": false,
      "otpChannel": "sms"
    }
  }
}
```

Khi đăng nhập thành công, `code` là `LOGIN_COMPLETED`.

---

## 9. Yêu cầu OTP đăng nhập

Người dùng có thể nhập số điện thoại hoặc email đã được xác nhận. OTP được gửi theo `otpChannel` đã
lưu trên tài khoản và không tự ý đổi kênh khi đăng nhập.

- **Method:** `POST`
- **Endpoint:** `/auth/login/otp`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.

```bash
curl --location '{{BASE_URL}}/auth/login/otp' --header 'Content-Type: application/json' --header 'Idempotency-Key: login-phone-84352329115-001' --data '{
 \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}' \
  "data": {
    "identifier": "0352329115"
  }
}'
```

### Response

```json
{
  "data": {
    "success": true,
    "code": "LOGIN_OTP_QUEUED",
    "message": "Yêu cầu đã được ghi nhận, worker sẽ gửi OTP.",
    "queueMessageId": "redis-stream-message-id",
    "flow": "login",
    "channel": "sms",
    "otpStatus": "queued",
    "devOtp": "1234",
    "expiresIn": 300
  }
}
```

Sau đó gọi API **Xác thực OTP** để nhận JWT và refresh token.

---

## 10. Lấy thông tin tài khoản

- **Method:** `GET`
- **Endpoint:** `/user/me`
- **Bearer token:** Bắt buộc dùng `JWT_TOKEN` của user.

```bash
curl --location '{{BASE_URL}}/user/me' --header 'Authorization: Bearer {{JWT_TOKEN}}'
```

### Response

```json
{
  "data": {
    "success": true,
    "code": "USER_ME",
    "message": "Lấy thông tin tài khoản thành công.",
    "user": {
      "id": 25,
      "documentId": "user-document-id",
      "username": "Đặng Minh Đoàn",
      "phone": "84352329115",
      "email": "user@example.com",
      "birthday": "2000-10-17",
      "gender": "male",
      "otpChannel": "sms"
    }
  }
}
```

---

## 11. Cập nhật tài khoản

Hiện tại request cập nhật gửi đủ 5 trường. Trường đã dùng để xác nhận OTP không được thay đổi trái
với phương thức đã xác nhận của tài khoản.

- **Method:** `PUT`
- **Endpoint:** `/user/me`
- **Bearer token:** Bắt buộc dùng `JWT_TOKEN` của user.

```bash
curl --location --request PUT '{{BASE_URL}}/user/me' --header 'Authorization: Bearer {{JWT_TOKEN}}' --header 'Content-Type: application/json' --data '{
  "data": {
    "username": "Đặng Minh Đoàn",
    "birthday": "2000-10-17",
    "email": "user@example.com",
    "phone": "84352329115",
    "gender": "male"
  }
}'
```

### Giá trị gender

```text
male
female
other
```

### Response

```json
{
  "data": {
    "success": true,
    "code": "USER_PROFILE_UPDATED",
    "message": "Cập nhật thông tin tài khoản thành công.",
    "user": {
      "documentId": "user-document-id",
      "username": "Đặng Minh Đoàn",
      "birthday": "2000-10-17",
      "email": "user@example.com",
      "phone": "84352329115",
      "gender": "male"
    }
  }
}
```

Lần hoàn thành hồ sơ đầu tiên được cộng điểm theo nghiệp vụ hiện tại cho các phiếu đăng ký sự kiện
của user.

---

## 12. Đăng ký tham gia sự kiện

- **Method:** `POST`
- **Endpoint:** `/events/register`
- **Bearer token:** Bắt buộc dùng `JWT_TOKEN` của user.

```bash
curl --location '{{BASE_URL}}/events/register' --header 'Authorization: Bearer {{JWT_TOKEN}}' --header 'Content-Type: application/json' --data '{
  "data": {
    "eventDocumentId": "{{EVENT_DOCUMENT_ID}}",
    "note": "Tôi muốn đăng ký tham gia sự kiện này"
  }
}'
```

### Điều kiện

- Event phải tồn tại.
- `statusRegistration` phải là `open`.
- `ticketType` phải là `free`.
- Mỗi user chỉ được đăng ký một lần cho một event.
- Nếu yêu cầu đang nằm trong queue, request tiếp theo sẽ bị báo trùng.

### Response thành công

```json
{
  "data": {
    "success": true,
    "code": "EVENT_REGISTRATION_QUEUED",
    "message": "Đã ghi nhận yêu cầu đăng ký sự kiện.",
    "request": {
      "documentId": "request-document-id",
      "registrationCode": "HE-2026-00000001",
      "registrationSignedCode": "HE-2026-00000001.signature",
      "requestStatus": "queued",
      "eventDocumentId": "{{EVENT_DOCUMENT_ID}}",
      "queuedAt": "2026-07-30T08:00:00.000Z"
    }
  }
}
```

---

## 13. Lịch sử đăng ký sự kiện

Trả chung phiếu thật và yêu cầu còn trong hàng đợi.

- **Method:** `GET`
- **Endpoint:** `/user/me/event-registrations/history`
- **Bearer token:** Bắt buộc dùng `JWT_TOKEN` của user.

```bash
curl --location '{{BASE_URL}}/user/me/event-registrations/history?page=1&pageSize=10' --header 'Authorization: Bearer {{JWT_TOKEN}}'
```

### Query parameters

| Tham số    | Ý nghĩa              |
| ---------- | -------------------- |
| `page`     | Trang hiện tại.      |
| `pageSize` | Số record mỗi trang. |

### Response

```json
{
  "data": {
    "success": true,
    "code": "EVENT_REGISTRATION_HISTORY",
    "message": "Lấy lịch sử đăng ký sự kiện thành công.",
    "items": [
      {
        "documentId": "registration-or-request-document-id",
        "registrationCode": "HE-2026-00000001",
        "registrationSignedCode": "HE-2026-00000001.signature",
        "point": 0,
        "requestStatus": "queued",
        "isPending": true,
        "source": "event_registration_request",
        "event": {
          "documentId": "{{EVENT_DOCUMENT_ID}}",
          "title": "Tên sự kiện",
          "slug": "ten-su-kien",
          "description": "<p>Mô tả</p>",
          "thumbnail": {},
          "startDate": "2026-08-01",
          "endDate": "2026-08-03",
          "statusRegistration": "open",
          "clause": "<p>Điều khoản</p>",
          "backgroundTicket": {}
        }
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 10,
      "total": 1,
      "pageCount": 1
    }
  }
}
```

Với phiếu hàng đợi, API query event hiện tại để trả cùng cấu trúc event với phiếu chính thức;
snapshot chỉ là fallback.

---

## 14. Nhật ký hoạt động và tổng hợp dữ liệu

Lấy lịch sử điểm, kết nối, zone, quà và các số liệu tổng hợp của user trong sự kiện.

- **Method:** `GET`
- **Endpoint:** `/user/me/activities`
- **Bearer token:** Bắt buộc dùng `JWT_TOKEN` của user.

```bash
curl --location '{{BASE_URL}}/user/me/activities?page=1&pageSize=10&eventDocumentId={{EVENT_DOCUMENT_ID}}' --header 'Authorization: Bearer {{JWT_TOKEN}}'
```

### Response rút gọn

```json
{
  "data": {
    "success": true,
    "code": "MY_ACTIVITY_HISTORY",
    "summary": {
      "connectionCount": 4,
      "zoneParticipationCount": 3,
      "zoneCompletedCount": 3,
      "giftRedeemCount": 2
    },
    "connections": [],
    "completedZones": [],
    "dailyPointSummary": [],
    "items": [],
    "pagination": {
      "page": 1,
      "pageSize": 10,
      "total": 12,
      "pageCount": 2
    },
    "filters": {
      "eventDocumentId": "{{EVENT_DOCUMENT_ID}}"
    }
  }
}
```

---

## 15. Lấy điểm kết nối và level

Level hiện được tính theo số zone đã hoàn thành trong event.

- **Method:** `GET`
- **Endpoint:** `/user/me/journey-summary`
- **Bearer token:** Bắt buộc dùng `JWT_TOKEN` của user.

```bash
curl --location '{{BASE_URL}}/user/me/journey-summary?eventDocumentId={{EVENT_DOCUMENT_ID}}' --header 'Authorization: Bearer {{JWT_TOKEN}}'
```

### Response

```json
{
  "data": {
    "success": true,
    "code": "MY_JOURNEY_SUMMARY",
    "message": "Lấy thông tin hành trình thành công.",
    "user": {
      "documentId": "user-document-id",
      "username": "Nguyễn Văn A"
    },
    "event": {
      "documentId": "{{EVENT_DOCUMENT_ID}}",
      "externalId": "HE"
    },
    "summary": {
      "connectionPoint": 200,
      "connectionCount": 4,
      "level": 3
    }
  }
}
```

---

## 16. Danh sách zone đã active

Zone được active khi hệ thống ghi nhận hoạt động hoàn thành zone của user trong event.

- **Method:** `GET`
- **Endpoint:** `/user/me/active-zones`
- **Bearer token:** Bắt buộc dùng `JWT_TOKEN` của user.

```bash
curl --location '{{BASE_URL}}/user/me/active-zones?eventDocumentId={{EVENT_DOCUMENT_ID}}' --header 'Authorization: Bearer {{JWT_TOKEN}}'
```

### Response

```json
{
  "data": {
    "success": true,
    "code": "MY_ACTIVE_ZONES",
    "event": {
      "documentId": "{{EVENT_DOCUMENT_ID}}",
      "externalId": "HE"
    },
    "items": [
      {
        "externalId": "zone1",
        "documentId": "zone-document-id",
        "name": "Zone 1",
        "active": true,
        "completedAt": "2026-07-30T08:00:00.000Z"
      }
    ]
  }
}
```

---

## 17. Danh sách quà đã đổi

Lấy toàn bộ lượt đổi quà của user trong event, bao gồm dữ liệu ảnh nếu quà có media trên CMS.

- **Method:** `GET`
- **Endpoint:** `/user/me/redeemed-gifts`
- **Bearer token:** Bắt buộc dùng `JWT_TOKEN` của user.

```bash
curl --location '{{BASE_URL}}/user/me/redeemed-gifts?eventDocumentId={{EVENT_DOCUMENT_ID}}' --header 'Authorization: Bearer {{JWT_TOKEN}}'
```

### Response

```json
{
  "data": {
    "success": true,
    "code": "MY_REDEEMED_GIFTS",
    "event": {
      "documentId": "{{EVENT_DOCUMENT_ID}}",
      "externalId": "HE"
    },
    "items": [
      {
        "transactionCode": "transaction-code",
        "quantity": 1,
        "coinChange": -200,
        "redeemedAt": "2026-07-30T08:00:00.000Z",
        "gift": {
          "externalId": "gift1",
          "name": "Bình giữ nhiệt",
          "image": {
            "url": "/uploads/gift.png"
          }
        },
        "zone": {
          "externalId": "zone1"
        }
      }
    ]
  }
}
```

---

## 18. Refresh token

Cấp access token và refresh token mới. Refresh token cũ chỉ dùng được một lần.

- **Method:** `POST`
- **Endpoint:** `/auth/token/refresh`
- **Bearer token:** Bắt buộc dùng `STRAPI_API_TOKEN`.
- **Thời hạn refresh token:** 7 ngày, tương đương `604800` giây.

```bash
curl --location '{{BASE_URL}}/auth/token/refresh' --header 'Content-Type: application/json' --data '{
 \
--header 'Authorization: Bearer {{STRAPI_API_TOKEN}}' \
  "data": {
    "refreshToken": "REFRESH_TOKEN"
  }
}'
```

### Response

```json
{
  "data": {
    "success": true,
    "code": "TOKEN_REFRESHED",
    "message": "Làm mới token thành công.",
    "jwt": "NEW_ACCESS_TOKEN",
    "refreshToken": "NEW_REFRESH_TOKEN",
    "refreshTokenExpiresIn": 604800,
    "user": {}
  }
}
```

FE phải thay cả access token và refresh token cũ bằng giá trị mới.

---

## 19. Tổng số kết nối của sự kiện

Tính tổng số activity kết nối của toàn bộ người dùng trong một event.

- **Method:** `GET`
- **Endpoint:** `/events/:eventDocumentId/connection-summary`
- **Bearer token:** Không yêu cầu.

```bash
curl --location '{{BASE_URL}}/events/{{EVENT_DOCUMENT_ID}}/connection-summary'
```

### Response

```json
{
  "data": {
    "success": true,
    "code": "EVENT_CONNECTION_SUMMARY",
    "message": "Lấy tổng số kết nối của sự kiện thành công.",
    "event": {
      "documentId": "{{EVENT_DOCUMENT_ID}}",
      "externalId": "HE",
      "title": "The World of Heineken"
    },
    "totalConnections": 80000
  }
}
```

API dùng `COUNT DISTINCT transaction_code` trực tiếp trên PostgreSQL, không tải toàn bộ lịch sử lên
Node.js.

---

## 20. Bảng xác thực API LD

| API                                               | Bearer token | Loại token                                     |
| ------------------------------------------------- | -----------: | ---------------------------------------------- |
| `GET /header`                                     |           Có | `STRAPI_API_TOKEN`                             |
| `GET /footer`                                     |           Có | `STRAPI_API_TOKEN`                             |
| `GET /pages`                                      |           Có | `STRAPI_API_TOKEN`                             |
| `POST /auth/register`                             |           Có | `STRAPI_API_TOKEN`                             |
| `POST /auth/login/otp`                            |           Có | `STRAPI_API_TOKEN`                             |
| `POST /auth/otp/resend`                           |           Có | `STRAPI_API_TOKEN`                             |
| `POST /auth/otp/verify`                           |           Có | `STRAPI_API_TOKEN`                             |
| `POST /auth/token/refresh`                        |           Có | `STRAPI_API_TOKEN` và refresh token trong body |
| `GET /user/me`                                    |           Có | `JWT_TOKEN`                                    |
| `PUT /user/me`                                    |           Có | `JWT_TOKEN`                                    |
| `POST /events/register`                           |           Có | `JWT_TOKEN`                                    |
| `GET /user/me/event-registrations/history`        |           Có | `JWT_TOKEN`                                    |
| `GET /user/me/activities`                         |           Có | `JWT_TOKEN`                                    |
| `GET /user/me/journey-summary`                    |           Có | `JWT_TOKEN`                                    |
| `GET /user/me/active-zones`                       |           Có | `JWT_TOKEN`                                    |
| `GET /user/me/redeemed-gifts`                     |           Có | `JWT_TOKEN`                                    |
| `GET /events/:eventDocumentId/connection-summary` |        Không | Route cấu hình `auth: false`                   |

> Các route OTP/auth hiện không cấu hình `auth: false`, vì vậy Strapi yêu cầu `STRAPI_API_TOKEN`.
> Tất cả API `/user/me...` đọc `ctx.state.user`, do đó bắt buộc dùng JWT được cấp cho user sau khi
> verify OTP.

## 21. Mã lỗi thường gặp

| HTTP | Code                                | Ý nghĩa                                     |
| ---: | ----------------------------------- | ------------------------------------------- |
|  400 | `OTP_REQUIRED`                      | Chưa truyền OTP.                            |
|  400 | `OTP_INVALID`                       | OTP không đúng.                             |
|  400 | `OTP_EXPIRED_OR_NOT_FOUND`          | OTP hết hạn hoặc state không tồn tại.       |
|  400 | `REFRESH_TOKEN_REQUIRED`            | Chưa truyền refresh token.                  |
|  401 | `REFRESH_TOKEN_INVALID`             | Refresh token sai, hết hạn hoặc đã sử dụng. |
|  401 | `UNAUTHORIZED`                      | Thiếu hoặc sai JWT.                         |
|  404 | `USER_NOT_FOUND`                    | Không tìm thấy user.                        |
|  404 | `EVENT_NOT_FOUND`                   | Không tìm thấy event.                       |
|  409 | `USER_ALREADY_EXISTS`               | Số điện thoại đã đăng ký.                   |
|  409 | `OTP_CHANNEL_MISMATCH`              | Kênh OTP không đúng với kênh đã xác nhận.   |
|  409 | `EVENT_REGISTRATION_REQUEST_EXISTS` | Yêu cầu đăng ký event đang nằm trong queue. |
|  429 | `OTP_VERIFY_BLOCKED`                | Nhập sai OTP quá số lần cho phép.           |

## 22. Luồng sử dụng chính

### Đăng ký

```text
POST /auth/register
  → Chờ worker gửi SMS
  → Nếu cần: POST /auth/otp/resend
  → POST /auth/otp/verify
  → Nhận jwt + refreshToken
  → PUT /user/me
```

### Đăng nhập

```text
POST /auth/login/otp
  → Chờ worker gửi OTP theo otpChannel của tài khoản
  → Nếu cần: POST /auth/otp/resend
  → POST /auth/otp/verify
  → Nhận jwt + refreshToken
```

### Đăng ký và sử dụng sự kiện

```text
POST /events/register
  → GET /user/me/event-registrations/history
  → GET /user/me/journey-summary
  → GET /user/me/active-zones
  → GET /user/me/redeemed-gifts
  → GET /user/me/activities
```
