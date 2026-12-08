# Changelog

Các thay đổi đáng chú ý của dự án được ghi tại đây.

Định dạng dựa trên Keep a Changelog; version theo Semantic Versioning khi dự án có release.

## [0.6.0] - 2026-12-08

### Added (Phase 4 — Standalone ReactJS Research Dashboard)
- Khởi tạo ứng dụng độc lập `frontend/` bằng **React 19 + Vite + TypeScript + Recharts + `pnpm`** (ADR-011), cấu hình Vite dev proxy `/api` → `http://localhost:3000`.
- Bật CORS trên `backend/src/main.ts` cho `http://localhost:5173`.
- Xây dựng 4 màn hình nghiên cứu trong `frontend/src/components/`:
  - `OverviewTab`: Tổng quan dữ liệu, kiểm tra độ phủ Data Quality (trừ ngày lễ/Tết) và tra cứu 27 giải theo ngày.
  - `AnalyticsTab`: Biểu đồ tần suất `0–9`/`00–99` (Recharts BarChart + đường kỳ vọng đều) và phân tích khoảng cách xuất hiện đối chiếu phân phối Hình học ($1 - 0.99^{27} \approx 23.77\%$).
  - `StatisticalLabTab`: Chạy đồng thời 4 kiểm định ($\chi^2$, Runs Test, ACF + Ljung–Box kèm biểu đồ Bartlett 95%, Multi-Number Scan 100 số + Benjamini–Hochberg FDR).
  - `ResearchAgentTab`: Giao diện đặt câu hỏi nghiên cứu cho Gemini Research Agent, thử nghiệm Red-team Refusal và duyệt danh sách báo cáo đã lưu.

## [0.5.0] - 2026-12-08

### Added (Phase 3 — Basic Research Agent / MVP Backend Completed)
- Cài đặt SDK chính thức `@google/genai` (v3.8.0) và triển khai `GeminiLlmAdapter` dùng **Interactions API** với model mặc định **`gemini-4-hydrogen`** (ADR-010).
- Triển khai `ToolRegistryModule` (`AGT-001`) đăng ký **7 deterministic tools** (`get_dataset_summary`, `audit_date_coverage`, `get_draw_by_date`, `calculate_frequency_distribution`, `analyze_inter_arrival_gaps`, `run_uniformity_chisquare_test`, `run_independence_diagnostics`) có Zod validation, timeout và lưu log vào `tool_executions`.
- Triển khai `ResearchAgentModule` (`AGT-002` → `AGT-004`) với Hybrid Bounded Loop, Fast Refusal `PolicyGuard` (0 token cho prompt soi cầu/cá cược), Execution Budgets, `ResultVerifier` tự động gắn audit trail và lưu lịch sử vào `agent_sessions`, `agent_messages`.
- Triển khai `ReportsModule` (`GET /api/v1/reports`, `/reports/:id`) lưu báo cáo Markdown gắn `analysisRunId` & `sessionId`.
- Bổ sung Red-team Refusal & Bounded Loop Evaluation Suite (`AGT-005`) với 100% pass rate.

## [0.4.0] - 2026-12-08

### Added (Phase 2 — Statistical Analysis Completed)
- Sinh bộ Golden Test Vectors chuẩn toán học (`backend/scripts/generate_golden_stats.py` → `backend/test/fixtures/golden-stats.json`, độ chính xác 60 chữ số bằng Python Decimal).
- Xây dựng lõi toán thống kê xác định pure TypeScript (`special-functions.ts`, `statistical-tests.engine.ts`) đạt sai số $\le 10^{-9}$ so với bộ Golden Vectors.
- Triển khai `AnalyticsModule` (`ANA-001`, `ANA-002`): thống kê tần suất `0–9`/`00–99` (Wilson 95% CI), phân tích khoảng cách xuất hiện (đối chiếu phân phối Geometric & xác suất $1 - 0.99^{27} \approx 23.77\%$ cho 27 giải, kèm cảnh báo *Gambler's Fallacy*) và tổng hợp trượt theo cửa sổ thời gian.
- Triển khai `StatisticalTestsModule` (`ANA-003`, `ANA-004`): kiểm định $\chi^2$ Goodness-of-Fit (kiểm tra điều kiện Cochran $E_i \ge 5$), Wald–Wolfowitz Runs test, ACF + Ljung–Box Q test và quét đa kiểm định 100 bộ số kèm hiệu chỉnh Benjamini–Hochberg FDR & Bonferroni; lưu vết đầy đủ vào `analysis_runs` & `analysis_results`.
- Unit tests đạt 6/6 suites (19/19 tests passed) và đã chạy kiểm chứng trực tiếp trên toàn bộ 7.634 kỳ XSMB (2005–2026).

## [0.3.0] - 2026-12-05

### Added (Phase 1 — Basic Data Platform Completed)
- Triển khai `SourcesModule` (`DAT-001`) quản lý nguồn dữ liệu và bảng ngày nghỉ quay `draw_calendar_exceptions` (seed sẵn COVID-04/2020 & Tết Nguyên Đán).
- Triển khai `DataQualityModule` (`DAT-005`) kiểm tra cấu trúc 27 giải, độ dài chữ số, phát hiện trùng và kiểm tra độ phủ ngày quay.
- Triển khai `IngestionModule` (`DAT-002` → `DAT-004`, `DAT-007`) với:
  - **CSV Historical Importer (`pnpm import:csv`)**: đã nạp thành công **7.634 kỳ quay (2005-10-01 → 2026-12-04, 206.118 kết quả giải)** vào PostgreSQL `xsmb_research` trong ~7s, tự động khôi phục **20.475 giá trị leading zero**.
  - **RSS Daily Sync Adapter (`pnpm sync:rss` & `POST /api/v1/ingestion/sync-rss`)**: đồng bộ tự động từ RSS feed công khai kèm chốt chặn sau 19:00 UTC+7.
- Triển khai `ResultsModule` (`DAT-006`) cung cấp API truy vấn lịch sử kỳ quay, tổng quan dữ liệu và sinh `dataset_snapshot` có SHA-256 checksum.
- Bổ sung unit tests cho CSV Parser, RSS Parser và DataQualityValidator (4/4 test suites, 9/9 tests pass).

## [0.2.2] - 2026-12-05

### Added
- Bổ sung **ADR-011 (`Accepted`)**: Chốt cấu trúc **2 thư mục độc lập `backend/` và `frontend/`**, mỗi bên cài đặt, start/stop và triển khai riêng bằng `pnpm`, đồng bộ API contract qua OpenAPI Spec.
- Khởi tạo khung dự án Phase 0 (`FND-003`, `FND-004`): `backend/` (NestJS + Prisma schema v0.2 + Zod + Jest + Swagger) và `frontend/` placeholder; sử dụng trực tiếp PostgreSQL Docker local có sẵn qua `backend/.env` (không tạo `docker-compose.yml`).

## [0.2.1] - 2026-12-05

### Changed
- Chuyển trạng thái ADR-001 đến ADR-009 sang `Accepted` trong `DECISIONS.md`.
- Bổ sung **ADR-010 (Accepted)**: Chọn **Google Gemini API (`@google/genai`)** làm LLM provider mặc định qua lớp Adapter.
- Chốt stack **Prisma + Zod + TypeScript Statistical Engine (kèm SciPy Golden Vectors)** trong `TECH_STACK.md`, `docs/README.md`, `ROADMAP.md` và đánh dấu hoàn thành `FND-001`, `FND-002` trong `IMPLEMENTATION_PLAN.md`.

## [0.2.0] - 2026-12-05

### Added
- Bổ sung phân tích đặc thù miền dữ liệu XSMB (quy mô ~9.750 kết quả/năm, cơ cấu 27 giải, lịch nghỉ Tết/dịch, đài mở thưởng, bẫy xác suất $1 - 0.99^{27} \approx 23.77\%$).
- Bổ sung bảng `draw_calendar_exceptions`, các cột dẫn xuất `last_2_digits`, `last_3_digits`, `digit_length`, `parser_version`, `raw_payload_id` và token tracking trong `DATABASE_DESIGN.md`.
- Bổ sung ADR-007 (Zod unified validation), ADR-008 (Import-first ingestion strategy), ADR-009 (Multiple testing correction & sample size checks) và cập nhật khuyến nghị ADR-006 trong `DECISIONS.md`.
- Bổ sung chiến lược **SciPy Golden Test Vectors** và **Red-team Refusal Evaluation** trong `TESTING_STRATEGY.md`.
- Mở rộng thuật ngữ thống kê cốt lõi trong `GLOSSARY.md` và liên kết tài liệu từ `README.md` gốc.

### Changed
- Tối ưu hóa `AGENT_DESIGN.md` sang mô hình **Hybrid Agent Loop** (gộp Policy Guard + Structured Planner, tách lớp Deterministic Code Verifier, thêm Execution Budgets) nhằm giảm độ trễ và chi phí token.
- Giải đáp 4 câu hỏi thiết kế mở trong `DATABASE_DESIGN.md` dựa trên ước tính dung lượng thực tế (< 200.000 dòng cho 20 năm).
- Cụ thể hóa danh sách công việc trong `ROADMAP.md` và `IMPLEMENTATION_PLAN.md`.

## [0.1.0] - 2026-12-05

### Added
- Khởi tạo bộ tài liệu nền tảng.
- Xác định mục tiêu XSMB Research Agent.
- Đề xuất stack Node.js, NestJS, TypeScript và PostgreSQL.
- Đề xuất Modular Monolith.
- Phác thảo module design và database baseline.
- Định nghĩa Agent loop, tool registry và evaluation.
- Xây dựng roadmap và implementation plan.

### Scope
- Dự án nghiên cứu dữ liệu và thống kê.
- Không bao gồm chức năng tạo khuyến nghị đánh cược.
