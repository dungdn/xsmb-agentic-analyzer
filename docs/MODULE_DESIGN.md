# Module Design

## 1. Module map

| Module | Trách nhiệm | MVP |
|---|---|---|
| Sources | Quản lý nguồn dữ liệu | Yes |
| Ingestion | Thu thập/import dữ liệu | Yes |
| Results | Lưu và truy vấn kết quả chuẩn hóa | Yes |
| Data Quality | Kiểm tra dữ liệu | Yes |
| Analytics | Thống kê mô tả và chuỗi thời gian | Yes |
| Statistical Tests | Kiểm định giả thuyết | Basic |
| Research Agent | Điều phối nghiên cứu bằng AI | Basic |
| Tool Registry | Đăng ký và thực thi tools | Yes |
| Reports | Lưu và xuất báo cáo | Yes |
| Audit | Lịch sử thao tác và chạy Agent | Yes |
| Identity | Người dùng và quyền truy cập | Later |
| Notifications | Thông báo đồng bộ/báo cáo | Later |

## 2. Module responsibilities

### SourcesModule
- Quản lý tên nguồn, loại nguồn, URL tham chiếu và trạng thái.
- Không chứa parser cụ thể của từng nguồn.

### IngestionModule
- Có adapter riêng cho từng nguồn: ưu tiên `FileImportAdapter` (CSV/JSON chuẩn hóa cho dữ liệu lịch sử) trước, sau đó đến `HttpScraperAdapter` (chạy sau khung giờ chốt giải 19:00 UTC+7).
- Lưu raw payload, `payload_hash` và `parser_version` gắn với `ingestion_run`.
- Hỗ trợ cơ chế **Re-parse từ Raw Payload** khi nâng cấp logic parser mà không cần thu thập lại từ nguồn ngoài.
- Có retry có giới hạn và idempotency chống nhập trùng.

### ResultsModule
- Quản lý kỳ/ngày quay (`draws`), đài mở thưởng, mã ký hiệu đặc biệt (nếu có) và 27 kết quả giải (`draw_results`).
- Cung cấp API truy vấn lịch sử theo ngày, khoảng ngày, loại giải và hậu tố chữ số (`last_2_digits`, `last_3_digits`).
- Bảo toàn định dạng chuỗi của kết quả (giữ nguyên số `0` ở đầu).
- Tạo `dataset_snapshot` có checksum phục vụ truy xuất tái lập cho các module phân tích.

### DataQualityModule
- Kiểm tra trường bắt buộc, số lượng giải trên mỗi kỳ (mặc định 27 giải cho cấu trúc XSMB hiện đại: 1 ĐB, 1 G1, 2 G2, 6 G3, 4 G4, 6 G5, 3 G6, 4 G7) và độ dài chữ số từng giải (5 chữ số cho ĐB–G3, 4 chữ số cho G4–G5, 3 chữ số cho G6, 2 chữ số cho G7).
- Đối chiếu lịch nghỉ mở thưởng hợp lệ (`draw_calendar_exceptions`: Tết Nguyên Đán, giai đoạn nghỉ dịch 04/2020) để phân biệt chính xác giữa **ngày không quay thưởng** và **ngày bị khuyết dữ liệu**.
- Phát hiện duplicate và xung đột dữ liệu giữa các nguồn.
- Ghi nhận lỗi vào `data_quality_issues`, không âm thầm loại bỏ hoặc tự ý sửa dữ liệu gốc.

### AnalyticsModule
- Thống kê mô tả tần suất chữ số (0–9 theo từng vị trí hàng) và bộ 2 số cuối (`00–99`) trên Giải Đặc Biệt hoặc toàn bộ 27 giải.
- Phân phối khoảng cách xuất hiện (*inter-arrival / gap analysis*): tính toán xác suất lý thuyết đúng bản chất toán học — ví dụ khi xét 2 số cuối trên toàn bộ 27 giải của một kỳ quay độc lập, số lần xuất hiện của một bộ số tuân theo $\text{Binomial}(27, 0.01)$ nên xác suất xuất hiện ít nhất 1 lần trong kỳ là $1 - 0.99^{27} \approx 23.77\%$ (không phải $27\%$).
- Phân phối thực nghiệm và tổng hợp trượt theo cửa sổ thời gian (*rolling/time-window summaries*).
- Xuất kết quả kèm đầy đủ metadata về `dataset_snapshot` và tham số chạy.

### StatisticalTestsModule
- Chạy các phép kiểm định tính ngẫu nhiên xác định:
  - **Chi-Square Goodness-of-Fit ($\chi^2$):** Kiểm định tính đồng đều trên chữ số đơn (`0–9`) hoặc cặp số cuối (`00–99`).
  - **Binomial / Proportion Test:** Kiểm định tần suất của một nhóm thuộc tính (chẵn/lẻ, tài/xỉu chia đều 00–49 vs 50–99, hoặc một bộ số cụ thể).
  - **Wald–Wolfowitz Runs Test:** Kiểm định tính độc lập theo trình tự thời gian.
  - **Autocorrelation (ACF) & Ljung–Box Test:** Kiểm định tự tương quan chuỗi theo độ trễ $k$.
  - **Markov 1st-Order Transition Test:** Kiểm định tính độc lập giữa kết quả kỳ $t-1$ và kỳ $t$.
- **Kiểm tra điều kiện tiên quyết (Pre-condition Checks):** Tự động từ chối hoặc gắn cờ cảnh báo khi cỡ mẫu không đạt ngưỡng (ví dụ kiểm định $\chi^2$ đòi hỏi tần suất kỳ vọng mỗi ô $E_i \ge 5$, tức cần tối thiểu $N \ge 500$ quan sát khi chia 100 ô `00–99`).
- **Hiệu chỉnh đa kiểm định (Multiple Testing Correction):** Bắt buộc áp dụng hiệu chỉnh **Bonferroni** hoặc **Benjamini–Hochberg (FDR)** khi quét kiểm định đồng thời trên nhiều con số (ví dụ quét cả 100 số `00–99`) để chống hiện tượng *Data Snooping / False Discovery*.
- Lưu test name, version, null hypothesis ($H_0$), test statistic, degrees of freedom, raw p-value, adjusted p-value và kết luận chuẩn mực (không bao giờ diễn giải p-value như xác suất $H_0$ đúng).

### ResearchAgentModule
- Tiếp nhận câu hỏi nghiên cứu.
- Phân loại ý định.
- Lập kế hoạch.
- Chọn tool được phép.
- Tổng hợp kết quả đã thực thi.
- Nêu giới hạn và nguồn.

### ToolRegistryModule
- Đăng ký tool theo tên và version.
- Validate input/output.
- Áp timeout và execution limit.
- Ghi execution log.

### ReportsModule
- Tạo báo cáo có cấu trúc.
- Liên kết report với dataset snapshot và tool executions.
- Cho phép tái lập báo cáo.

## 3. Dependency rules

- API → Application services.
- Application → Domain contracts.
- Infrastructure implements repository/source/LLM contracts.
- Agent → Tool Registry; không gọi repository trực tiếp.
- Analytics và Statistical Tests không phụ thuộc LLM.
- Reports tổng hợp output đã được kiểm chứng, không tự tính lại số liệu.
