---
name: fe-test
description: Viết test FE với Vitest + Testing Library (React + TypeScript). Dùng khi user muốn viết unit test / component test, tăng coverage, test component/hook, "viết test cho cái này".
---

# fe-test — Viết test FE (Vitest)

Không cần Plan-first.

## Ưu tiên

Test **hành vi người dùng**, không test chi tiết cài đặt (implementation detail).

## Nguyên tắc

- Góc nhìn user: render → tương tác (`user-event`) → assert cái nhìn thấy được.
- **Không** assert state nội bộ, không gọi hàm private, không kiểm tra số lần render.
- Query ưu tiên: `getByRole` / `getByLabelText` / `getByText` > `getByTestId` (chỉ khi bí).
- Phủ nhánh: happy path / error / empty / loading / boundary.
- Mock ở ranh giới: API, module ngoài, timer. Không mock component con của chính mình, không mock quá sâu.
- Mỗi test 1 ý. Tên test mô tả hành vi ("hiển thị lỗi khi submit form trống").
- Tránh test giòn: không phụ thuộc thứ tự chạy, không chờ timing thật → dùng `vi.useFakeTimers()`, `findBy*` cho async.

## Quy trình

1. Đọc `package.json` xác nhận có `vitest`; có `@testing-library/react` + `jest-dom` + `user-event` thì dùng đầy đủ.
2. Xác định các hành vi / nhánh cần phủ của component/hook.
3. Viết test: mỗi nhánh 1 `it(...)`, arrange → act → assert.
4. Test hook riêng bằng `renderHook` khi hook có logic đáng kể.
5. Chạy test, đảm bảo pass và không có warning `act(...)`.

## Simplify-first cho test code

- Dùng helper `renderWithProviders` nếu repo đã có; không dựng lại wrapper mỗi file.
- Không viết abstraction test phức tạp — test nên đọc là hiểu.
- Factory data gọn (`makeUser({...})`) thay vì lặp object dài.

## Checklist

- [ ] Test theo hành vi, không chạm implementation detail
- [ ] Phủ happy / error / empty / loading / boundary
- [ ] Query theo role/label/text trước testId
- [ ] Async dùng `findBy*`; timer dùng fake timer
- [ ] Mock ở ranh giới, không quá sâu
- [ ] Tên test mô tả hành vi rõ ràng
- [ ] Chạy pass, không warning `act`
