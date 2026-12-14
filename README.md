# BRI Online · Business Renewal Index

Bộ công cụ chẩn đoán mức độ trưởng thành trong quản trị và vận hành doanh nghiệp của Business Renew: 30 câu hỏi, 3 nhóm chỉ số FDI, OCI (Hỗn loạn), TCI, có kết quả ngay; dữ liệu về Google Sheet và lịch hẹn 1:1 trên Google Calendar qua Google Apps Script.

Phiên bản hiện tại: **BRI 2.3**.

## Cấu trúc

```
index.html            toàn bộ app (HTML, CSS, JS thuần, không cần build)
apps-script/Code.gs   dán vào Apps Script của Google Sheet nhận dữ liệu
README.md
```

## Chạy

1. Settings → Pages → Deploy from a branch → `main` / `(root)`.
2. Cài `apps-script/Code.gs` thành Web App (Thực thi: Tôi · Truy cập: Bất kỳ ai) bằng tài khoản Google có lịch làm việc của chuyên gia. Bật dịch vụ Google Calendar API trong Apps Script để tự tạo link Google Meet. Dán URL Web App vào `CONFIG.endpoint` trong `index.html`.
3. Đặt lịch 1:1 (`CONFIG.bookingMode`):
   - `"slots"` (mặc định): khách chọn giờ trống ngay trong app; Apps Script đọc lịch, tạo sự kiện, gửi lời mời Google Meet tới email khách đã khai. Khung giờ, ngày làm việc, thời lượng chỉnh trong `BOOKING` của `Code.gs`. Mỗi lịch hẹn mời kèm các email trong `TEAM_GUESTS`; giờ bận trên các lịch trong `BUSY_CALENDARS` (chủ lịch đã chia sẻ rảnh/bận) cũng được ẩn.
   - `"link"`: mở trang đặt lịch hẹn của Google Calendar (`CONFIG.bookingUrl`); khách phải nhập lại tên, email.
   - `"request"`: chỉ ghi nhận đăng ký, chuyên gia gọi lại.
4. Điền `CONFIG.contact` nếu muốn hiện hotline/email. Gắn tên miền riêng ở Settings → Pages → Custom domain.

`endpoint` để trống = chế độ xem thử: không gửi dữ liệu, lịch trống là lịch mẫu, thanh vàng phía trên có liên kết "Xem kết quả mẫu". Kết quả mẫu luôn mở được bằng đường dẫn `…/#demo`.

## Logic điểm

- Mỗi chỉ số 10 câu × 1–5 → tổng 10–50; kèm trung bình mỗi câu (tổng ÷ 10).
- 5 mức theo tổng điểm: 10–18 · 19–26 · 27–34 · 35–42 · 43–50 (`CONFIG.rankCuts`).
- FDI, OCI: điểm cao = đáng lo. TCI: điểm cao = tốt.
- Chẩn đoán của Business Renew dựa trên điểm tự đánh giá: mỗi điểm từ 10 đến 50 có một đoạn riêng và 2–3 câu Lưu ý quan trọng; thêm một câu về nhóm câu hỏi đáng lưu ý nhất và ổn nhất của chính người làm bài.
- Hành động 90 ngày: mỗi chỉ số chọn nhóm câu hỏi đáng lưu ý nhất (TB cao nhất với FDI/OCI, thấp nhất với TCI). Nhóm đó ở mức 3 trở lên (FDI/OCI) hoặc mức 3 trở xuống (TCI) thì gợi ý hành động Khắc phục, ngược lại là Nâng tầm. Mỗi hành động có 4 giai đoạn: ngày 1–15, 16–30, 31–75, 76–90.
- Điểm nóng: câu FDI/OCI chấm 4–5, câu TCI chấm 1–2; tối đa 3 câu.

Nội dung nằm trong hằng `CONTENT` (một dòng JSON dài trong `index.html`): `CONTENT.indices` là diễn giải 5 mức của chị Nga, `CONTENT.library` là thư viện chẩn đoán Business Renew. Bản gốc để duyệt câu chữ: Google Sheet "BRI · Thư viện chẩn đoán Business Renew".

Đổi câu hỏi: tăng `CONFIG.version` và đổi `CONFIG.storageKey`; không đổi thứ tự câu trong một phiên bản đang chạy.

Tài liệu đầy đủ cho IT & core team: doc "BRI Online – Hướng dẫn cho IT & Core".
