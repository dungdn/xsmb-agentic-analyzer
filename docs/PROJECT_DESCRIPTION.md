# Project Description

## 1. Tổng quan

**Tên dự án:** XSMB Research Agent (`xsmb-agentic-analyzer`)  
**Loại sản phẩm:** Ứng dụng nghiên cứu dữ liệu, kiểm định thống kê và AI Agent  
**Trạng thái:** Phase 0 — Foundation (Tech Stack Locked)  
**Phiên bản baseline:** 0.2.1

XSMB Research Agent là hệ thống thu thập, quản lý và phân tích dữ liệu lịch sử kết quả xổ số miền Bắc. Hệ thống kết hợp Data Engineering, thống kê và AI Agent để người dùng đặt câu hỏi nghiên cứu, lựa chọn phép phân tích, thực thi công cụ và nhận báo cáo có thể kiểm chứng.

## 2. Vision

Xây dựng một nền tảng thực hành có kiến trúc đủ rõ ràng để học sâu cách một AI Agent:
- Hiểu mục tiêu và phân rã yêu cầu.
- Lập kế hoạch nghiên cứu.
- Chọn tool phù hợp.
- Thực thi và quan sát kết quả.
- Đánh giá độ tin cậy.
- Giải thích kết quả và giới hạn.

## 3. Mục tiêu

### 3.1. Mục tiêu sản phẩm
- Thu thập dữ liệu XSMB từ nguồn được xác định.
- Lưu dữ liệu gốc, dữ liệu chuẩn hóa và lịch sử đồng bộ.
- Cung cấp thống kê mô tả và phân tích chuỗi thời gian.
- Hỗ trợ kiểm định giả thuyết thống kê.
- Cho phép AI Agent điều phối các công cụ phân tích.
- Sinh báo cáo có nguồn dữ liệu, phương pháp và thông số chạy.

### 3.2. Mục tiêu học tập
- NestJS modular architecture.
- Data ingestion và data quality.
- Thiết kế schema dữ liệu lịch sử.
- Statistics và hypothesis testing.
- Agent loop, planning, tool calling và state management.
- Evaluation, observability và testing.

## 4. Đặc thù miền dữ liệu XSMB (Domain Context)

Việc chọn dữ liệu XSMB làm môi trường nghiên cứu (testbed) mang lại nhiều bài toán thực tế nhưng có quy mô dữ liệu rất gọn nhẹ:
- **Quy mô lưu trữ nhỏ, giàu cấu trúc:** Mỗi ngày có tối đa 1 kỳ mở thưởng với 27 kết quả giải (từ Giải Đặc Biệt đến Giải Bảy, độ dài từ 2 đến 5 chữ số, kèm mã/ký hiệu ĐB ở giai đoạn hiện đại). Dữ liệu 20 năm chỉ tương đương ~7.200 kỳ quay (~195.000 bản ghi kết quả), rất lý tưởng cho PostgreSQL mà chưa cần hạ tầng Big Data phức tạp.
- **Nhiều edge cases thực tế cho Data Engineering:** Số có chữ số `0` đứng đầu (`00`, `00125`), ngày nghỉ mở thưởng hợp lệ (Tết Nguyên Đán, giai đoạn giãn cách xã hội tháng 04/2020), sự thay đổi cơ cấu giải/ký hiệu theo lịch sử, đài mở thưởng luân phiên theo ngày trong tuần, và lỗi nhập liệu tạm thời từ các trang web bên thứ ba trong khung giờ quay trực tiếp (18:15–18:35 UTC+7).
- **Bài toán chuẩn mực cho Thống kê & AI Agent:** Dễ kiểm chứng các giả thuyết về phân phối đều rời rạc, tính độc lập theo thời gian, bẫy kiểm định đa giả thuyết (*Multiple Testing / Data Snooping*) và rèn luyện cơ chế chống ảo giác số liệu cho LLM.

## 5. Đối tượng sử dụng

- Developer đang học xây dựng AI Agent.
- Người nghiên cứu dữ liệu và thống kê.
- Người cần xem báo cáo mô tả dữ liệu lịch sử.

## 6. Phạm vi chức năng

### In scope
- Quản lý nguồn dữ liệu.
- Thu thập và nhập dữ liệu.
- Chuẩn hóa và kiểm tra dữ liệu.
- Truy vấn lịch sử.
- Thống kê mô tả, phân phối và chuỗi thời gian.
- Kiểm định giả thuyết và kiểm tra tính ngẫu nhiên.
- AI Research Agent điều phối các phân tích đã được cho phép.
- Báo cáo, lịch sử chạy và audit log.

### Out of scope
- Cam kết chắc trúng hoặc tuyên bố có thể dự đoán chắc chắn kết quả xổ số.
- Tính toán chiến thuật quản lý vốn cá cược / chia tiền gấp thếp (Martingale).
- Tích hợp nạp tiền, thanh toán cược hoặc nền tảng cá cược.

> **Chế độ nghiên cứu Local (`ENABLE_LOCAL_HEURISTICS=true`, ADR-012):** Cho phép mô phỏng xác định các quy tắc soi cầu truyền thống (Đề 2 số, Đề 3 càng, Lô 2 số) để sinh bộ số tham khảo **kèm bắt buộc kết quả Backtest lịch sử và đối chiếu xác suất ngẫu nhiên lý thuyết** phục vụ học tập và tự đánh giá.

## 7. Nguyên tắc sản phẩm

1. Kết quả thống kê phải có thể tái lập.
2. Dữ liệu đầu vào phải truy xuất được nguồn.
3. Agent chỉ được gọi tools nằm trong registry và có schema rõ ràng.
4. LLM không được tự tạo số liệu hoặc tự khẳng định kết quả kiểm định.
5. Báo cáo phải nêu giả định, giới hạn và mức độ bất định.
6. Dữ liệu lịch sử không mặc nhiên cung cấp thông tin dự báo về lần quay tiếp theo; giả thuyết mặc định ($H_0$) luôn là các kỳ quay độc lập và phân phối đều.
7. Mọi phép quét trên nhiều con số/nhóm giải cùng lúc phải áp dụng hiệu chỉnh đa kiểm định (Bonferroni hoặc Benjamini–Hochberg FDR) để tránh kết luận nhầm do nhiễu ngẫu nhiên.

## 8. Tiêu chí thành công MVP

- Nhập và lưu được tối thiểu 3–5 năm dữ liệu lịch sử theo schema thống nhất (ưu tiên từ nguồn file CSV/JSON chuẩn trước khi tự động hóa crawler), bảo toàn 100% leading zeros.
- Có kiểm tra dữ liệu thiếu, trùng, sai định dạng số lượng giải/chữ số và phân biệt được ngày nghỉ quay hợp lệ (lễ/Tết) với ngày bị khuyết dữ liệu.
- Có API truy vấn dữ liệu theo ngày, khoảng ngày, giải thưởng và hậu tố 2–3 chữ số.
- Các công cụ thống kê mô tả và kiểm định cơ bản ($\chi^2$ Goodness-of-Fit, Runs test, Autocorrelation) khớp với bộ test chuẩn (Golden Test Vectors sinh từ SciPy).
- Một câu hỏi nghiên cứu đi qua trọn vẹn luồng `Agent → Tool → Verification → Report` với độ trễ hợp lý, trích dẫn đúng ID thực thi tool và từ chối 100% các câu hỏi mang tính soi cầu/đặt cược.
- Kết quả có test tự động và có thể tái lập chính xác trên cùng `dataset_snapshot` và bộ tham số.
