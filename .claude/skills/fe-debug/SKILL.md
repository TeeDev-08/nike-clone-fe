---
name: fe-debug
description: Debug bug FE (React + TypeScript) — lỗi UI, lỗi runtime, state sai, effect sai, render sai. Dùng khi user báo bug frontend, nhờ tìm nguyên nhân lỗi, "sao chỗ này không chạy", "fix bug UI".
---

# fe-debug — Debug FE

Không cần Plan-first. Nhưng nếu **root cause đòi thay đổi lớn** (đổi API, đổi cấu trúc state, sửa nhiều file) → **dừng lại, báo hướng fix, chờ confirm** rồi mới code.

## Ưu tiên

Tìm root cause, tái hiện được, **không vá triệu chứng**.

## Quy trình

1. **Tái hiện lỗi ổn định**
   - Input nào, route nào, state nào, thao tác nào thì lỗi xuất hiện.
   - Nếu chưa tái hiện được → hỏi thêm thông tin, không đoán.

2. **Khoanh vùng**
   - Network (request sai, response sai, timing) / State (giá trị sai, update sai) / Render (điều kiện render, key, list) / CSS (layout, z-index, overflow) / Race condition (gọi 2 lần, unmount giữa chừng, stale closure trong `useEffect`).

3. **Tìm nguyên nhân gốc**
   - Không chỉ thêm `?.`, `try/catch`, `if check` cho hết đỏ.
   - Giải thích được **tại sao** lỗi xảy ra.

4. **Kiểm tra edge case liên quan**
   - null/undefined data, list rỗng, gọi API 2 lần, unmount giữa chừng, stale closure, dependency `useEffect` thiếu/thừa.

5. **Fix** (theo Simplify-first: sửa nhỏ gọn, đúng chỗ, không thêm layer thừa).

6. **Chống tái phát**
   - Viết 1 test tái hiện bug (nếu repo có Vitest), hoặc ghi rõ cách verify thủ công.

7. **Đánh giá blast radius**
   - Chỗ khác dùng chung logic / component / hook đó có bị ảnh hưởng không → liệt kê.

## Báo cáo

- **Nguyên nhân gốc**: 1–2 câu.
- **Fix**: file nào, sửa gì.
- **Verify**: cách kiểm tra lỗi đã hết.
- **Ảnh hưởng lan**: nơi khác cần để ý (nếu có).
- Trình bày list, bullet, gọn.
