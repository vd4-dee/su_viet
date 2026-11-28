# Sử Việt song song

Trang web đặt lịch sử Việt Nam cạnh lịch sử các vùng khác trên cùng một trục thời gian, để thấy "cùng lúc đó" nơi khác đang xảy ra chuyện gì. Bản thử nghiệm này có một giai đoạn: **thời Trần (1200–1400)**, với 5 làn song song: Đại Việt, Đông Nam Á (Champa, Chân Lạp, Xiêm, Pagan, Java…), Trung Quốc & Mông Cổ, châu Âu, châu Mỹ.

> **Bản nháp do AI biên soạn, chưa được nhà sử học thẩm định.**
> Toàn bộ sự kiện, tóm tắt, liên kết "Cùng lúc đó", câu đố và sơ đồ đều do AI viết dựa trên các sách và sử liệu được dẫn. Năm tháng, con số và cách diễn giải có thể sai. Cần một người có chuyên môn sử học đọc lại trước khi dùng để dạy học hay trích dẫn. Những chỗ giới nghiên cứu còn bất đồng được ghi trong trường `disputed` và hiện trên trang với nhãn "Còn tranh luận".

## Cấu trúc

```
content/            NỘI DUNG, chỉ là JSON, không có mã giao diện
  validate.mjs      kiểm tra hợp đồng dữ liệu (định dạng, id, tham chiếu, liên kết hai chiều)
  tran/             một thư mục cho mỗi giai đoạn
    events.<làn>.json   sự kiện từng làn: vn, sea, cn, eu, am
    people.<làn>.json   nhân vật từng làn
    synchronic.json     các khoảnh khắc "Cùng lúc đó"
    quiz.json           đố vui
    overview.json       tiêu đề, lời dẫn, con số chính, giới thiệu từng làn
web/                TRANG WEB (Astro + TypeScript, trang tĩnh, không backend)
  src/lib/          đọc và kiểm tra nội dung, chia dải thời gian
  src/components/   giao diện; diagrams/ chứa các sơ đồ
  fixtures/         dữ liệu mẫu, chỉ dùng khi một tệp nội dung thật còn thiếu
qa/                 ảnh chụp kiểm thử
```

Người viết nội dung chỉ sửa trong `content/`; người làm giao diện chỉ sửa trong `web/`. Trang web đọc JSON lúc build, không chép nội dung vào mã.

## Chạy và dựng trang

Cần Node.js 22 trở lên.

```bash
node content/validate.mjs          # kiểm tra nội dung (mặc định content/tran)

cd web
npm install
npm run dev                        # http://localhost:4321/tran/
npm run build                      # kiểm tra nội dung rồi dựng ra web/dist/
npm run preview                    # xem bản đã dựng
STRICT_CONTENT=1 npm run build     # bản phát hành: cấm dùng dữ liệu mẫu
```

Khi build, log in ra từng tệp đang lấy từ đâu (`NỘI DUNG THẬT` hay `FIXTURE`). Tệp thật luôn được ưu tiên; dữ liệu mẫu chỉ thế chỗ tệp còn thiếu. Nội dung sai hợp đồng làm build dừng, kèm tên tệp, id và trường bị lỗi. Chi tiết hơn ở `web/README.md`.

## Thêm một giai đoạn mới

1. Tạo `content/<tên>/` (ví dụ `content/le-so/`) với đủ 13 tệp như `content/tran/`. Giữ nguyên cấu trúc trường; `links` chỉ trỏ sang làn khác và phải có hai chiều.
2. Chạy `node content/validate.mjs content/<tên>` cho tới khi hết lỗi.
3. Phần web hiện còn gắn cứng với `tran`, cần sửa ba chỗ:
   - `web/src/lib/data.ts`: cho `loadPeriod()` nhận tên thư mục thay vì dùng mặc định `../content/tran`;
   - `web/src/lib/lanes.ts`: mốc năm `PERIOD` (1200–1400) phải theo từng giai đoạn;
   - chép `web/src/pages/tran/` thành `web/src/pages/<tên>/` và thêm đường dẫn ở trang chủ.
4. Sơ đồ trong `web/src/components/diagrams/` là của riêng thời Trần; giai đoạn mới cần bộ sơ đồ riêng.
5. Giữ thông báo "bản nháp do AI" cho tới khi có người thẩm định.

Xem thử một thư mục nội dung khác mà chưa sửa mã: `CONTENT_DIR=../content/<tên> npm run build` (vẫn dùng trục 1200–1400).

## Việc cần người thẩm định

- Mọi sự kiện có `disputed` (68 trên 77) và mọi liên kết "Cùng lúc đó": nhiều liên kết chỉ là trùng thời điểm, không phải quan hệ nhân quả.
- Ba sơ đồ (phả hệ vua Trần, ba lần kháng chiến, các cuộc viễn chinh của Mông Cổ) là sơ đồ giản lược, không theo tỉ lệ.
- Năm ghi theo dương lịch; các mốc rơi vào tháng Chạp âm lịch có thể lệch một năm so với sách phổ thông (ví dụ lễ nhường ngôi năm 1225/1226).
