---
name: fe-refactor
description: Refactor component/hook/logic FE (React + TypeScript) mà không đổi hành vi. Dùng khi user muốn refactor, cải thiện cấu trúc code, tách file, giảm technical debt, dọn code FE, xử lý code smell.
---

# fe-refactor — Refactor FE an toàn

Dựa trên nguyên tắc của Martin Fowler: đổi cấu trúc bên trong, **giữ nguyên hành vi bên ngoài**, đi từng bước nhỏ có test đỡ lưng.

## Nguyên tắc (bắt buộc)

### 1. Giữ nguyên hành vi
- UI, props in/out, event emit, side effect, kết quả render **không được đổi**.
- Trước khi sửa: xác định "hợp đồng" của phần cần refactor — props vào/ra, event phát ra, side effect, kết quả render.
- Có test → chạy test trước + sau, phải cùng kết quả.
- Không có test → mô tả bằng lời các trạng thái phải giữ (loading / empty / error / data) và đối chiếu sau khi sửa.

### 2. Simplify-first
- Trước khi thêm class/function/abstraction mới: tự hỏi có cần không, mục đích gì, có cách đơn giản hơn hoặc tái dùng code cũ được không.
- Tách phần nhỏ liên quan thay vì nhồi 1 file: UI → `components/`, logic → `hooks/`, hàm phụ → `utils/`, file index chỉ lắp ráp, giữ gọn.
- Tránh over-engineering, thừa layer/boilerplate. Không thêm abstraction "phòng xa".
- Chat/comment: list, bullet, gọn.

### 3. Conflict → confirm trước
- Mâu thuẫn / thiếu thông tin / yêu cầu chưa hợp lý → **hỏi lại trước khi code**, không tự suy đoán.
- Buộc phải đổi public API → dừng, báo rõ breaking change, chờ xác nhận.

### 4. Plan-first → chờ confirm mới code
Plan ngắn gồm:
- File nào sửa (đường dẫn cụ thể)
- Thay đổi cốt lõi mỗi file (1 bullet/file)
- Chia theo giai đoạn A / B / C (xem mục Plan theo giai đoạn)
- Điểm rủi ro / cần user xác nhận

Chờ confirm mới bắt đầu. Confirm theo từng giai đoạn, không làm A→C một mạch.

## Câu hỏi làm rõ trước khi bắt đầu

Nếu chưa rõ, hỏi user:
1. Phạm vi: file/component/hook nào?
2. Mục tiêu thật: readability / performance / dễ maintain / giảm trùng lặp?
3. Vùng **KHÔNG được đụng** (ràng buộc)?
4. Có đang chặn việc khác không (áp lực thời gian)?
5. Test: có không, có đang pass không?

## Trạng thái test trước khi refactor

- Test pass → tiến hành.
- Test thiếu/không đủ → đề xuất: (a) viết test trước [khuyến nghị], (b) thêm test dần khi refactor, (c) làm không test (rủi ro — cần user chấp nhận rõ).
- **Test đang FAIL → DỪNG.** Không refactor trên nền test hỏng. Hỏi user có sửa test trước không.

## Nhận diện code smell (FE)

| Smell | Dấu hiệu | Cách xử lý |
|---|---|---|
| Long component/function | > 50–80 dòng, làm nhiều việc | tách sub-component / custom hook / util |
| Duplicated logic | copy logic ở nhiều component | extract hook / helper dùng chung |
| Prop drilling | truyền prop qua 3+ tầng | context / composition / state lib |
| Fat component | vừa fetch, vừa transform, vừa render | tách data (hook) khỏi view |
| Nhiều useState liên quan | 5–6 useState update cùng nhau | gộp `useReducer` / object state |
| Điều kiện render lồng nhau | `? :` lồng, `&&` chồng | tách biến/hàm render, early return |
| God hook | 1 hook làm mọi thứ | chẻ theo trách nhiệm |
| Dead code | component / prop / branch không ai dùng | xóa |

Ghi mỗi smell kèm vị trí + mức độ (cao/vừa/thấp), ưu tiên chỗ đang chặn việc / hay sửa nhất.

## Plan theo giai đoạn

- **A — Quick win** (rủi ro thấp): đổi tên cho rõ, xóa dead code, tách helper rõ ràng, early return.
- **B — Cấu trúc** (rủi ro vừa): tách hook, tách sub-component, gộp state, bỏ prop drilling gần.
- **C — Kiến trúc** (rủi ro cao): đổi data flow, đổi/bỏ context, đổi state management, đổi cách chia module.

Trình bày plan → xin confirm giai đoạn A → làm xong báo cáo → xin confirm B → ...

## Nhịp triển khai

Mỗi bước: **Đổi → Test → Xanh? → Commit → bước tiếp**.

1. Trước bước: test xanh + code build được.
2. Làm **1** thay đổi nhỏ (không gộp 10 thay đổi).
3. Chạy test ngay.
4. Xanh → commit atomic, message mô tả rõ. Ví dụ:
   - `refactor: tách UserList thành UserList + UserRow`
   - `refactor: đưa logic filter vào useUserFilter`
   - `refactor: xóa prop legacyMode không dùng`
5. Đỏ → **hoàn tác ngay**, phân tích nguyên nhân, hỏi user nếu không rõ.
6. **Không tối ưu ngoài phạm vi** (không nhân tiện đổi logic, đổi lib, thêm feature).
7. Public API: giữ nguyên; nếu bắt buộc đổi → tách bước riêng + báo breaking change.

## Khi nào DỪNG và hỏi

- Không chắc business logic.
- Thay đổi đụng public API / component dùng ở nhiều nơi.
- Test coverage không đủ.
- Gặp độ phức tạp bất ngờ.
- Mức rủi ro tăng lên giữa chừng.

## Không làm

- Không gộp refactor với thêm feature.
- Không refactor code mình chưa hiểu.
- Không refactor lúc đang hotfix production.
- Không over-engineer.
- Không refactor tất cả 1 lần.

## Test (đọc package.json để quyết định)

- Có `vitest` → viết/bổ sung test cơ bản cho phần vừa refactor (happy path + 1–2 nhánh chính).
- Có thêm `@testing-library/react` + `@testing-library/jest-dom` + `@testing-library/user-event` → test đầy đủ:
  - Góc nhìn user: render → tương tác → assert cái nhìn thấy.
  - Phủ nhánh: happy / error / empty / loading / boundary.
  - Mock ở ranh giới, không mock quá sâu; mỗi test 1 ý.
- Không có gì → bỏ qua, ghi 1 dòng "repo chưa setup test".

## Checklist kết thúc

- [ ] Đã ra plan và được confirm theo từng giai đoạn
- [ ] Hợp đồng component không đổi (props/event/side effect/render)
- [ ] Test trước + sau cùng kết quả (hoặc đã đối chiếu state thủ công)
- [ ] Sửa theo bước nhỏ, commit atomic
- [ ] Không tối ưu ngoài phạm vi
- [ ] Public API giữ nguyên (hoặc breaking change đã báo + confirm)
- [ ] Bundle size, số lần re-render, a11y không tệ đi
- [ ] File tách hợp lý (UI/hook/util), index gọn
- [ ] Test bổ sung theo mức stack repo
- [ ] Báo số liệu cải thiện: số dòng, số file, số prop, độ sâu lồng nhau, bundle size
