# BRI Online · Business Renewal Index

Bộ công cụ chẩn đoán mức độ trưởng thành trong quản trị và vận hành doanh nghiệp của Business Renew: 30 câu hỏi, 3 nhóm chỉ số FDI, OCI, TCI, có kết quả ngay; dữ liệu về Google Sheet qua Google Apps Script.

Phiên bản hiện tại: **BRI 2.2**.

## Cấu trúc

```
index.html            toàn bộ app (HTML, CSS, JS thuần, không cần build)
apps-script/Code.gs   dán vào Apps Script của Google Sheet nhận dữ liệu
README.md
```

## Chạy

1. Settings → Pages → Deploy from a branch → `main` / `(root)`.
2. Cài `apps-script/Code.gs` thành Web App (Thực thi: Tôi · Truy cập: Bất kỳ ai), dán URL vào `CONFIG.endpoint` trong `index.html`.
3. Điền `CONFIG.bookingUrl` nếu có trang đặt lịch 1:1; để trống thì nút đăng ký ghi nhận vào Sheet. Điền `CONFIG.contact` nếu muốn hiện hotline/email.
4. Gắn tên miền riêng ở Settings → Pages → Custom domain.

`endpoint` để trống = chế độ xem thử: không gửi dữ liệu, thanh vàng phía trên có liên kết "Xem kết quả mẫu". Kết quả mẫu luôn mở được bằng đường dẫn `…/#demo`.

## Logic điểm

- Mỗi chỉ số 10 câu × 1–5 → tổng 10–50; kèm trung bình mỗi câu (tổng ÷ 10).
- 5 mức theo tổng điểm: 10–18 · 19–26 · 27–34 · 35–42 · 43–50 (`CONFIG.rankCuts`).
- FDI, OCI: điểm cao = đáng lo (mức 5 màu đỏ). TCI: điểm cao = tốt (mức 5 màu xanh).
- Mỗi mức có diễn giải (Hiện trạng, Nhận định quản trị, Rủi ro, Định hướng, Thông điệp) và một hành động 90 ngày.
- Điểm trung bình theo nhóm câu hỏi; màu nhóm theo cùng 5 mức (trung bình × 10).
- Điểm nóng: câu FDI/OCI chấm 4–5, câu TCI chấm 1–2; tối đa 3 câu.

Nội dung diễn giải nằm trong hằng `CONTENT` (một dòng JSON dài trong `index.html`). Sửa câu chữ ở đó; giữ nguyên các khóa.

Đổi câu hỏi: tăng `CONFIG.version` và đổi `CONFIG.storageKey`; không đổi thứ tự câu trong một phiên bản đang chạy.

Tài liệu đầy đủ cho IT & core team: doc "BRI Online – Hướng dẫn cho IT & Core".
