# Sơ đồ (dành cho hoạ sĩ)

Mọi tệp trong thư mục này tự động hiện ở mục **Sơ đồ** của trang `/tran/`, không cần sửa mã nào khác.

- `ten-so-do.astro` — component Astro chứa một `<svg>` nội tuyến. Tuỳ chọn, khai báo trong frontmatter:

  ```astro
  ---
  export const meta = { title: 'Ba lần kháng chiến', caption: 'Hướng tiến quân năm 1258, 1285, 1288.', order: 1 };
  ---
  <svg viewBox="0 0 800 500" role="img" aria-label="…">…</svg>
  ```

- `ten-so-do.svg` — SVG thuần, được chèn thẳng vào trang. Tiêu đề lấy từ `<title>`, chú thích lấy từ `<desc>`.
- Tệp bắt đầu bằng `_` bị bỏ qua (dùng cho bản nháp).

Quy ước hình:

- Dùng `viewBox`, không đặt `width`/`height` cố định; khung hiển thị rộng tối đa khoảng 560px (hai cột trên màn hình lớn, một cột trên điện thoại 390px).
- Dùng biến màu của trang để hợp cả giao diện sáng và tối: `var(--ink)`, `var(--muted)`, `var(--line)`, `var(--surface)`, `var(--accent)`, và màu làn `var(--lane-vn|sea|cn|eu|am)`. Tránh mã màu cứng.
- Chữ trong SVG tối thiểu tương đương 13px khi hiển thị ở 390px; phông: `font-family: inherit`.
- Chỉ hình vẽ gốc, không nhúng ảnh chụp.

Sơ đồ nhiều ô (xem `01-…`, `02-…`, `03-…`):

- Bọc trong `<div class="dg">`; các ô (SVG hoặc `<div class="dg-cell">` chứa SVG + chữ HTML) đặt trong `<div class="dg-cols">`. Trên điện thoại các ô xếp dọc, trên màn hình lớn xếp ngang, mỗi ô rộng tối đa 440px, và khung sơ đồ chiếm cả hàng.
- Mỗi SVG dùng `viewBox` rộng 340; chữ trong SVG từ 14.2px trở lên để còn khoảng 13px ở màn hình 390px.
- Lớp dùng chung nằm ở cuối `src/styles/global.css` (`.dg`, `.dg-cols`, `.dg-cell`, `.dg-note`, `.dg-key`, `.dg-tag`, `.dg-text`).
