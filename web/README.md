# Sử Việt song song — web (bản thử nghiệm nhà Trần, 1225–1400)

Trang tĩnh Astro + TypeScript, không backend, không framework giao diện. Nội dung là JSON nằm ngoài ứng dụng.

## Chạy

```bash
npm install
npm run dev            # http://localhost:4321/tran/
npm run build          # kiểm tra nội dung + dựng ra dist/
npm run preview        # xem bản dist/
npm run check:content  # chỉ kiểm tra nội dung, không dựng trang
```

Biến môi trường:

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `CONTENT_DIR` | `../content/tran` | Thư mục JSON của nhóm nội dung |
| `FIXTURE_DIR` | `fixtures/tran` | Dữ liệu mẫu, dùng thay cho từng tệp còn thiếu |
| `STRICT_CONTENT=1` | tắt | Không dùng fixtures; mọi tham chiếu hỏng đều làm build thất bại (dùng khi phát hành) |

## Nội dung và kiểm tra

`src/lib/data.ts` đọc 13 tệp (`events.<làn>.json`, `people.<làn>.json`, `synchronic.json`, `quiz.json`, `overview.json`), kiểm tra bằng zod theo hợp đồng dữ liệu và in lỗi kèm tên tệp, id và trường.

- **Làm build thất bại:** JSON hỏng, id sai mẫu, làn lạ, id trùng, năm không phải số nguyên, `yearEnd < yearStart`, `yearStart` ngoài 1200–1400, thiếu nguồn, tag lạ, `links` trỏ cùng làn, và mọi tham chiếu không tồn tại (`links`, `people`, `eventIds`, `eventId`).
- **Chỉ cảnh báo:** giới hạn độ dài (title ≤ 60 ký tự, summary ≤ 45 từ, detail 90–160 từ), `yearEnd` > 1400 (trục cắt ở 1400), năm trong id nằm ngoài khoảng năm, cùng một nhân vật xuất hiện ở hai tệp `people.*` (giữ bản ghi đầu).
- **Ngoại lệ khi còn trộn fixtures:** tham chiếu hỏng mà một đầu đang là dữ liệu mẫu thì bị bỏ qua kèm cảnh báo. `STRICT_CONTENT=1` tắt ngoại lệ này.

Khi một phần trang đang dùng dữ liệu mẫu, mục "Nguồn và giới thiệu" tự ghi rõ điều đó.

## Cấu trúc

```
src/lib/lanes.ts        làn, thứ tự hiển thị (vn, sea, cn, eu, am), định dạng năm
src/lib/data.ts         đọc + kiểm tra nội dung, kiểu dữ liệu
src/lib/timeline.ts     chia dải 10 năm / 5 năm, vị trí chấm trên thanh ray, gợi ý "cùng lúc đó", thanh tuổi đời
src/pages/tran/         trang giai đoạn (một trang dài, có neo)
src/pages/index.astro   chuyển hướng tới /tran/
src/components/         Hero, Timeline, EventCard, EventDetail, Dialogs, Synchronic, People, Diagrams, Quiz, Sources…
src/components/diagrams sơ đồ của hoạ sĩ, tự động hiện (xem README trong thư mục)
src/scripts/app.ts      lọc làn, bảng chi tiết, nhảy "Cùng lúc đó", viên "Đang xem", bảng "Đi tới năm", giao diện
src/scripts/quiz.ts     đố vui
src/styles/global.css   toàn bộ CSS, biến màu sáng/tối
fixtures/tran/          dữ liệu mẫu (5 sự kiện mỗi làn)
```

## URL

- `#e=<id sự kiện>` (hoặc `#<id sự kiện>`) mở trang với bảng chi tiết của sự kiện đó; khi tắt JavaScript nó là neo tới thẻ sự kiện.
- `?lan=vn,sea&muc=3` giữ các làn đang bật và bộ lọc "Chỉ bước ngoặt".

## Thêm một giai đoạn

Hiện loader và trang gắn với thư mục `tran`. Để thêm giai đoạn thứ hai: tham số hoá `loadPeriod()` theo tên thư mục, đưa `PERIOD` trong `lanes.ts` vào `overview.json`, và chép `src/pages/tran/` thành trang mới.
