---
trigger: always_on
---

# Quy tắc Auto-QA Browser Verification — Deutsch Studio (Das Leben A1-A2)

Mỗi khi thực hiện chỉnh sửa mã nguồn (`index.html`, `style.css`, `data.js`, hoặc các module trong `js/`) hay nâng cấp tính năng cho dự án **"Deutsch Studio - Das Leben A1-A2"**, Agent **BẮT BUỘC** tự động chạy quy trình kiểm thử trình duyệt khép kín sau trước khi báo cáo hoàn thành (không áp dụng cho yêu cầu chỉ đọc/review code):

## 1. Khởi chạy Local Server & Kiểm tra 2 kích thước màn hình
- Khởi chạy local server tĩnh tại cổng `8080` ở thư mục gốc dự án (ưu tiên `python -m http.server 8080` hoặc `npx serve . -l 8080`; nếu môi trường Windows không có sẵn Python/Node thì dùng fallback PowerShell `.NET HttpListener` phục vụ file tĩnh tại `http://localhost:8080`).
- Mở `http://localhost:8080` bằng Browser Subagent và kiểm tra trên cả 2 kích thước màn hình:
  - **Desktop:** `1280x800`
  - **Mobile:** `390x844`

## 2. Tự động click kiểm tra các luồng & Responsive
- Ưu tiên test kỹ các luồng/tính năng vừa chỉnh sửa hoặc mới thêm, đồng thời rà soát nhanh qua đủ **5 tab chính**:
  1. **Kho Từ Vựng:** Form lưới 2×4, tự reset mạo từ theo loại từ, bộ lọc `Einheit 1`–`Einheit 16`, tô màu badge `der / die / das / Plural`.
  2. **Ôn Tập Từ Vựng:** Rà soát đủ 5 chế độ (`Flashcard lật thẻ`, `Trắc nghiệm 4 đáp án`, `Speed Test der/die/das`, `Tự luận` gồm nút `Tôi làm đúng` & `Thoát phiên`, `Nghe điền` gồm `Nghe lại`, `Nghe chậm`, `Gợi ý` & `Thoát phiên`).
  3. **Luyện Điền Bảng:** Chuyển qua lại `Bảng Biến Cách (Deklination)` và `Bảng Chia Động Từ (Konjugation)`, kiểm tra tự chuyển `ae/oe/ue/ss`, bấm `Kiểm tra đáp án` và `Làm lại các ô sai`.
  4. **Kho Ngữ Pháp:** Thẻ cấu trúc, ẩn/hiện công thức, nút phát âm ví dụ, lọc `Einheit 1`–`16`.
  5. **Ôn Tập Ngữ Pháp:** Nhớ lại công thức, chuyển qua lại giữa `Tự gõ câu` và `Ghép từ thành câu`.
- Mở/đóng kiểm tra các **Modal** (API Key OpenRouter, Đồng bộ GitHub Gist, Nhập hàng loạt định dạng `|` + Xem trước Preview, AI nhập từ đoạn văn, Quản lý Chủ đề, Tạo bảng động từ mới) và bật/tắt **Dark / Light Mode**.
- Xác nhận bố cục **Responsive** trên Mobile (`390x844`) không bị tràn ngang, không chồng lấn nút, bảng cuộn ngang mượt và độ tương phản chữ rõ ràng ở cả Sáng/Tối.

## 3. Kiểm tra Console & Network (0 lỗi)
- Rà soát Console của trình duyệt: đảm bảo **0 lỗi JS** (`Uncaught Error`, `TypeError`, `ReferenceError`, `undefined`).
- Rà soát Network: đảm bảo **0 lỗi tải tài nguyên** (`index.html`, `style.css`, `data.js`, và 7 module trong `js/`: `storage.js`, `ai.js`, `vocab.js`, `review.js`, `tables.js`, `grammar.js`, `main.js`).
- Nếu phát hiện lỗi logic, runtime hoặc vỡ giao diện: tự động phân tích nguyên nhân, sửa code và tải lại trang để kiểm tra lại cho đến khi sạch lỗi.

## 4. Tắt Local Server & Báo cáo ngắn gọn
- **Bắt buộc** tắt tiến trình local server đang chạy sau khi kiểm thử xong để giải phóng cổng `8080`.
- Báo cáo ngắn gọn kết quả kiểm thử trong câu trả lời cuối gồm:
  - Các tab và luồng đã test.
  - Trạng thái hiển thị **Desktop (`1280x800`)** và **Mobile (`390x844`)**.
  - Số lỗi **Console / Network** (và các lỗi đã tự phát hiện/sửa nếu có).
