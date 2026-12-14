# Decision Register

Ghi lại quyết định kiến trúc quan trọng. Mỗi quyết định nên có ID, ngày, trạng thái, bối cảnh, lựa chọn và hệ quả.

## ADR-001 — Product scope

- **Date:** 2026-12-05
- **Status:** Accepted
- **Decision:** Xây dựng nền tảng nghiên cứu dữ liệu XSMB, thống kê và AI Agent.
- **Out of scope:** Soi cầu, tạo số đánh cược, khuyến nghị đặt cược hoặc cam kết dự đoán.
- **Reason:** Tập trung vào mục tiêu học Data Engineering, Statistics và Agent architecture.

## ADR-002 — Backend stack

- **Date:** 2026-12-05
- **Status:** Accepted
- **Decision:** Node.js + NestJS + TypeScript.
- **Reason:** Phù hợp định hướng học tập và hỗ trợ modular architecture.

## ADR-003 — Architecture style

- **Date:** 2026-12-05
- **Status:** Accepted
- **Decision:** Modular Monolith cho MVP.
- **Reason:** Giảm chi phí vận hành, giữ module boundaries rõ ràng; có thể tách service khi có nhu cầu thực tế.

## ADR-004 — Primary database & ORM

- **Date:** 2026-12-05
- **Status:** Accepted
- **Decision:** PostgreSQL kết hợp **Prisma ORM**.
- **Reason:** PostgreSQL đảm bảo relational integrity, JSONB và truy vấn phân tích nhanh; Prisma mang lại type-safety mạnh, schema trực quan và quản lý migration rõ ràng.

## ADR-005 — Deterministic statistical execution

- **Date:** 2026-12-05
- **Status:** Accepted
- **Decision:** Phép tính thống kê chạy bằng deterministic tools/services; LLM chỉ điều phối và giải thích.
- **Reason:** Tính đúng đắn, khả năng tái lập và kiểm thử.

## ADR-006 — Statistical engine ở MVP (TypeScript + SciPy Golden Vectors)

- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Cần độ chính xác toán học cao cho các phép kiểm định thống kê nhưng muốn tránh gánh nặng vận hành đa ngôn ngữ (Node.js + Python) ngay từ giai đoạn khởi đầu.
- **Decision:** Ở MVP (Phase 1–3), triển khai các hàm thống kê rời rạc trên TypeScript (`simple-statistics` + `@stdlib/stats` / `jstat`) và kiểm chứng độ chính xác bằng bộ **Golden Test Vectors** sinh offline từ Python `scipy.stats`. Chỉ tách Python worker ở Phase 4+ nếu phát sinh bài toán mô phỏng lớn hoặc mô hình hóa nâng cao.
- **Consequences:** Giữ kiến trúc đơn giản (1 container app + 1 PostgreSQL), tốc độ gọi tool nội bộ < 5ms, vẫn đảm bảo chuẩn xác toán học tương đương SciPy.

## ADR-007 — Unified Schema Validation bằng Zod

- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Hệ thống cần validate ở 3 nơi: REST API DTOs, Tool Registry input/output, và LLM Structured Outputs (JSON Schema). Nếu dùng `class-validator` cho API và viết JSON Schema thủ công cho Agent tools sẽ gây trùng lặp và dễ lệch schema.
- **Decision:** Sử dụng **Zod** (kết hợp `nestjs-zod`) làm nguồn định nghĩa schema duy nhất, tự động suy diễn TypeScript types và xuất JSON Schema cho LLM tool calling.
- **Consequences:** Đồng nhất type-safety từ API xuống Agent, giảm boilerplate và lỗi runtime khi LLM gọi tool.

## ADR-008 — Chiến lược thu thập dữ liệu (Import-first, Post-draw Sync)

- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Viết web scraper ngay từ đầu dễ bị chặn, lỗi HTML hoặc dính dữ liệu sai tạm thời trong khung giờ quay trực tiếp (18:15–18:35 UTC+7), làm chậm tiến độ xây dựng phần lõi Thống kê và Agent.
- **Decision:** Ưu tiên xây dựng `FileImportAdapter` (nhập CSV/JSON lịch sử đã kiểm duyệt) trước ở Phase 1 để có ngay tập dữ liệu nhiều năm phục vụ Phase 2–3; đồng bộ tự động qua HTTP chỉ chạy sau 19:00 `Asia/Ho_Chi_Minh` khi kết quả trong ngày đã chốt ổn định.
- **Consequences:** Giảm rủi ro phụ thuộc nguồn ngoài, đẩy nhanh tốc độ hoàn thiện MVP end-to-end.

## ADR-009 — Kiểm soát sai số thống kê & Đa kiểm định (Statistical Rigor)

- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Khi phân tích 100 cặp số (`00–99`) ở mức ý nghĩa $\alpha = 0.05$, trung bình luôn xuất hiện ~5 cặp số có $p < 0.05$ hoàn toàn do ngẫu nhiên (*Multiple Comparisons Problem*).
- **Decision:** Bắt buộc kiểm tra cỡ mẫu tối thiểu (ví dụ $E_i \ge 5$ cho $\chi^2$) và áp dụng hiệu chỉnh **Bonferroni** hoặc **Benjamini–Hochberg (FDR)** trong `StatisticalTestsModule` khi kiểm định đồng thời nhiều phần tử.
- **Consequences:** Ngăn chặn báo cáo kết luận sai lệch do nhiễu ngẫu nhiên, nâng cao giá trị khoa học của dự án.

## ADR-010 — Default LLM Provider (Google Gemini API)

- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Research Agent cần LLM hỗ trợ mạnh về Structured Outputs (JSON Schema), Function/Tool Calling chính xác, tốc độ phản hồi nhanh và chi phí hợp lý cho môi trường phát triển/nghiên cứu.
- **Decision:** Chọn **Google Gemini API** (thông qua SDK chính thức `@google/genai`) làm LLM provider mặc định cho MVP, được bọc đằng sau interface `LlmProviderPort` (Adapter pattern) để không khóa cứng business logic vào một nhà cung cấp duy nhất.
- **Consequences:** Tận dụng tốt khả năng native structured output và tool calling của dòng model Gemini mới nhất với chi phí tối ưu, đồng thời dễ mở rộng sang provider khác ở tương lai nếu cần đối chiếu evaluation.

## ADR-011 — Cấu trúc Repository (2 thư mục độc lập `backend/` & `frontend/`, dùng `pnpm`)

- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Dự án gồm NestJS backend (MVP Phase 0–3) và ReactJS frontend (Phase 4). Chủ dự án cần hai thành phần tách biệt hoàn toàn để cài đặt, chạy dev, start/stop, build và triển khai độc lập mà không chịu độ phức tạp của monorepo workspace hoisting.
- **Decision:** Tổ chức thành 2 project độc lập bên trong cùng repository, mỗi thư mục tự quản lý `package.json`, `pnpm-lock.yaml`, `.env` và toolchain bằng **`pnpm`**:
  - `backend/`: NestJS Modular Monolith + Prisma + Zod + Gemini API.
  - `frontend/`: ReactJS + TypeScript Dashboard (triển khai ở Phase 4).
  - Đồng bộ contract API giữa `backend/` và `frontend/` thông qua **OpenAPI Spec** (`/api/docs-json` do NestJS xuất ra, kết hợp `openapi-typescript` phía frontend ở Phase 4).
- **Consequences:** Tách biệt 100% vòng đời vận hành/triển khai giữa backend và frontend, tránh lỗi workspace resolution với Prisma/Jest, đồng thời vẫn giữ type-safety API contract qua OpenAPI.

## ADR-012 — Local Heuristic Signal & Historical Backtesting Mode

- **Date:** 2026-12-08
- **Status:** Accepted (Local Research Mode Only)
- **Context:** Chủ dự án muốn mở rộng hệ thống chạy local cho mục đích học tập & nghiên cứu chuyên sâu: mô phỏng các phương pháp soi cầu XSMB dân gian (`docs/improvement/cac_phuong_phap_soi_cau_lo_de.md`) để sinh số tham khảo (Đề 2 số, Đề 3 càng, Lô 2 số) và tự đánh giá hiệu quả thực tế của từng phương pháp.
- **Decision:** Bổ sung `HeuristicsModule` chạy sau cờ cấu hình `ENABLE_LOCAL_HEURISTICS=true` (môi trường local):
  - Cài đặt các quy tắc dân gian (Đề 2 số, 4 phương pháp ghép Đề 3 càng, Lô 2 số) dưới dạng pure deterministic functions.
  - **Bắt buộc** đi kèm **Walk-Forward Historical Backtester** (không look-ahead bias) đối chiếu tỷ lệ trúng thực tế với xác suất ngẫu nhiên lý thuyết và $p$-value (Binomial test) trên toàn bộ dữ liệu lịch sử.
  - **Giữ nguyên ranh giới an toàn:** Không xây dựng chức năng quản lý vốn cá cược/gấp thếp (Martingale `1:2:4`, `1:3:10`), không cam kết dự đoán tương lai, luôn gắn nhãn tham khảo nghiên cứu.
- **Consequences:** Biến các phương pháp soi cầu truyền thống thành một phòng thí nghiệm Backtesting định lượng minh bạch, cho phép người dùng và AI Research Agent kiểm chứng trực tiếp tính hiệu quả của từng quy tắc trên 21 năm dữ liệu thật.

## ADR-013 — Statistical rigor for heuristic & computerized-lottery evaluation

- **Date:** 2026-12-14
- **Status:** Accepted
- **Context:** Review (`docs/improvement/cp_danh_gia_goi_y_lo_de_va_dien_toan.md`) phát hiện Z-test bị thổi phồng do khung chồng lấn, thiếu hiệu chỉnh đa kiểm định, xấp xỉ chuẩn kém chính xác và hằng số EV DT123 sai.
- **Decision:** (1) backtest rule dùng trigger không chồng lấn; (2) mọi kết luận "vượt ngẫu nhiên" phải qua BH-FDR; (3) dùng kiểm định nhị thức chính xác cho tỷ lệ; (4) EV tính từ bảng giải và kiểm chứng bằng liệt kê; (5) pipeline phải qua test hiệu chuẩn null trên dữ liệu i.i.d.; (6) UI luôn nêu điểm xếp hạng không phải xác suất.
- **Alternatives:** giữ p thô + disclaimer (từ chối: dương tính giả 10–30%).
- **Consequences:** số liệu lịch sử của các rule thay đổi (bump version); kết luận mặc định là không có bằng chứng vượt ngẫu nhiên. Phạm vi gợi ý số giữ nguyên ADR-012 (nghiên cứu local, không quản lý vốn).

## ADR template

### ADR-XXX — Title
- **Date:**
- **Status:** Proposed / Accepted / Superseded / Rejected
- **Context:**
- **Decision:**
- **Alternatives:**
- **Consequences:**
