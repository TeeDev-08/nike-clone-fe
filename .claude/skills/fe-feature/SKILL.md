---
name: fe-feature
description: Xây dựng UI/component/tính năng FE mới (React + TypeScript). Dùng khi user muốn tạo component, làm màn hình mới, dựng tính năng FE, implement từ link Figma, hoặc nói "làm giao diện", "code UI", "tạo page".
---

# fe-feature — Dựng tính năng / component FE

## Nguyên tắc (bắt buộc)

### 1. Simplify-first
- Trước khi thêm class/function/abstraction mới: tự hỏi có cần không, mục đích gì, có cách đơn giản hơn hoặc tái dùng code cũ được không.
- Code ngắn gọn nhưng rõ ràng, dễ đọc, dễ maintain.
- Tách thành phần nhỏ liên quan, không nhồi tất cả vào 1 file:
  - UI → `components/`
  - Logic/state → `hooks/`
  - Hàm phụ → `utils/` (hoặc `helpers.ts`)
  - File `index` chỉ lắp ráp, giữ ngắn gọn dễ đọc
- Tránh over-engineering, thừa layer/boilerplate.
- Trình bày chat/comment: ưu tiên list, bullet, format gọn.

### 2. Conflict → confirm trước
- Nếu gặp mâu thuẫn / thiếu thông tin / yêu cầu chưa hợp lý → **hỏi lại trước khi code**, không tự suy đoán.
- Có link Figma: bám **giống 100%** (spacing, màu, font, size, state). Phần nào Figma thiếu, mờ, hoặc lệch so với repo → **dừng lại hỏi**, không tự chế.

### 3. Plan-first → chờ confirm mới code
Trước khi viết code, đưa plan ngắn gồm:
- File nào tạo mới / sửa (đường dẫn cụ thể)
- Thay đổi cốt lõi ở mỗi file (1 bullet/file, không mô tả dài)
- Dùng thư viện nào, UI dùng component nào nếu có
- Component/hook/util tách ra sao
- Điểm cần user xác nhận (nếu có)

Chờ user confirm. Không code trước khi được duyệt.

## Quy trình

1. **Đọc ngữ cảnh**
   - Kiểm tra repo đã có component tương tự chưa (button, modal, input, form...) → tái dùng / mở rộng thay vì viết mới.
   - Có thư viện UI (antd, MUI, shadcn...) → ưu tiên dùng component của lib, không tự dựng lại.
   - Đọc design token của dự án (màu, spacing, font, radius) — dùng token, **không hard-code màu**.
   - Đọc `package.json` để biết stack test (xem mục Test).
2. **Ra plan** (theo Nguyên tắc 3) → chờ confirm.
3. **Implement**
   - Tách UI / hook / util theo Simplify-first.
   - Props khai báo kiểu TS rõ ràng, giá trị mặc định hợp lý, không `any`.
   - Component chỉ lo render; logic tái dùng đưa vào hook.
4. **Xử lý đủ trạng thái**: default / hover / focus / disabled / loading / error / empty.
5. **Responsive**: liệt kê breakpoint hỗ trợ và xử lý từng mức.
6. **Accessibility**: label, aria-*, focus order, điều hướng bàn phím, contrast đạt chuẩn.
7. **Test** (xem mục Test).

## Test (đọc package.json để quyết định)

- Có `vitest` → viết test cơ bản: render OK + 1–2 nhánh chính (happy path + 1 state quan trọng).
- Có thêm `@testing-library/react` + `@testing-library/jest-dom` + `@testing-library/user-event` → viết test đầy đủ:
  - Góc nhìn user: render → tương tác → assert cái nhìn thấy được.
  - Phủ nhánh: happy / error / empty / loading / boundary.
  - Mock ở ranh giới (API, module ngoài), không mock quá sâu.
  - Mỗi test 1 ý, tên test mô tả hành vi.
- Không có gì → bỏ qua, ghi 1 dòng: "repo chưa setup test".

## Checklist trước khi báo xong

- [ ] Đã ra plan và được confirm
- [ ] Tái dùng component/lib có sẵn khi có thể
- [ ] Dùng design token, không hard-code màu
- [ ] Đủ state: default/hover/focus/disabled/loading/error/empty
- [ ] Responsive theo breakpoint đã nêu
- [ ] A11y: label, aria, focus, keyboard, contrast
- [ ] Props có kiểu TS rõ ràng, không `any`
- [ ] UI / hook / util tách hợp lý, file index gọn
- [ ] Test theo mức stack repo hỗ trợ
- [ ] Nếu có Figma: đối chiếu giống 100%, phần lệch đã hỏi
