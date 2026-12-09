---
name: fe-review
description: Review code FE (React + TypeScript) — correctness, rò rỉ state/effect, re-render thừa, type, bundle, a11y. Dùng khi user muốn review code FE, xem lại PR frontend, kiểm tra chất lượng component/hook.
---

# fe-review — Review code FE

Chỉ review và báo cáo. **Không tự sửa code trừ khi user yêu cầu.** Không cần Plan-first.

## Ưu tiên

Correctness + rò rỉ state/effect + a11y + không phình bundle.

## Checklist

### Correctness & logic
- Logic đúng chưa; edge case xử lý chưa: loading / error / empty.
- Không đổi behavior ngầm so với code cũ.

### State & effect
- `useEffect` có dependency đúng chưa, có cleanup chưa.
- Có gọi API thừa / lặp không.
- Race condition khi đổi param nhanh, unmount giữa chừng, stale closure.

### Re-render
- Re-render không cần thiết: key sai, tạo object/function/array mới ngay trong render, context quá rộng.

### Type
- Có `any` trốn không; props optional/required hợp lý; kiểu response API khớp thực tế.

### Bundle
- Import nặng (moment, lodash full, icon set full) → có tree-shake / import lẻ được không.
- Component nặng có nên lazy load / code split.

### Accessibility
- Label, aria-*, focus order, điều hướng bàn phím, contrast cơ bản.

### Simplify-first (tiêu chí review)
- Có abstraction / layer / boilerplate thừa không → gợi ý bỏ.
- File có bị nhồi quá nhiều thứ không → gợi ý tách UI / hook / util.
- Có đoạn trùng lặp với code có sẵn trong repo không → gợi ý tái dùng.
- Code có ngắn gọn mà vẫn rõ ràng, dễ maintain không.

## Cách báo cáo

- Nhóm theo mức: **Critical / Nên sửa / Gợi ý**.
- Mỗi mục: vị trí (file:line) + vấn đề + cách sửa ngắn gọn (kèm ví dụ code nếu cần).
- Trình bày dạng list, bullet, gọn. Không viết đoạn văn dài.
- Không có vấn đề ở nhóm nào thì ghi "OK", không bịa lỗi.
