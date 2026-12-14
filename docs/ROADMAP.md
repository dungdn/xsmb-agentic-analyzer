# Roadmap

## Phase 0 — Foundation
**Goal:** Chốt baseline và môi trường.

- [x] Review project scope & domain invariants (XSMB 27 giải, lịch nghỉ Tết, timezone `YYYY-MM-DD`).
- [x] Chốt PostgreSQL schema v0.2 (`draws`, `draw_results` với `last_2_digits`, `draw_calendar_exceptions`).
- [x] Chốt ORM (Prisma), validation thống nhất (Zod) & LLM mặc định (Gemini API).
- [x] Khởi tạo NestJS repository (`backend/` độc lập bằng `pnpm`).
- [x] Thiết lập typecheck, build, test (`Jest`).
- [x] Cấu hình kết nối PostgreSQL local có sẵn (`backend/.env`) và chạy migration khởi tạo.

**Exit criteria:** App chạy local, CI cơ bản pass, kiến trúc module được thống nhất.

## Phase 1 — Basic Data Platform
**Goal:** Có dữ liệu sạch và API truy vấn.

- [x] Sources module & `draw_calendar_exceptions` (lịch nghỉ lễ/Tết).
- [x] Ingestion run tracking & raw payload storage (kèm `payload_hash`, `parser_version`).
- [x] Historical CSV/JSON Importer (ưu tiên trước để nạp nhanh 3–5 năm dữ liệu sạch).
- [x] Parser và normalization (bảo toàn leading zero, tách `last_2_digits` / `last_3_digits`).
- [x] Data quality validation (kiểm tra đủ 27 giải, độ dài từng giải, phát hiện khuyết ngày).
- [x] Draws và draw results persistence + `dataset_snapshot` generator.
- [x] Post-draw HTTP/RSS sync adapter (chỉ chạy sau 19:00 UTC+7).
- [x] History query API.
- [x] Unit/integration tests.

**Exit criteria:** Có thể nhập dữ liệu, kiểm tra, truy vấn và truy xuất nguồn.

## Phase 2 — Statistical Analysis
**Goal:** Công cụ thống kê xác định.

- [x] Sinh bộ **Golden Test Vectors** (JSON fixtures) làm chuẩn kiểm thử toán học.
- [x] Descriptive statistics & frequency distribution (`0–9`, `00–99`).
- [x] Inter-arrival gap analysis (đối chiếu phân phối lý thuyết Geometric / Binomial $1 - 0.99^{27}$).
- [x] Time-window rolling summaries.
- [x] Autocorrelation (ACF + Ljung–Box) & Wald–Wolfowitz Runs test.
- [x] Hypothesis test framework ($\chi^2$ Goodness-of-Fit + kiểm tra $E_i \ge 5$ + hiệu chỉnh Benjamini–Hochberg FDR).
- [x] Analysis run/result persistence & reproducibility metadata.

**Exit criteria:** Kết quả phân tích có test, version và có thể tái lập.

## Phase 3 — Basic Research Agent
**Goal:** Agent biết chọn và gọi tool.

- [x] Tool registry + Zod input/output schemas.
- [x] Agent state model & execution budgets (`maxIterations`, `maxTokens`, timeout).
- [x] Combined Policy Guard & Structured Planner (kèm Fast Refusal cho câu hỏi soi cầu/cá cược).
- [x] Iterative/parallel tool execution loop.
- [x] Deterministic Result & Numerical Verifier.
- [x] Grounded report generation (kèm trích dẫn `tool_execution_id` & `dataset_snapshot`).
- [x] Agent integration tests & Red-team refusal evaluation set.

**Exit criteria:** Agent xử lý được câu hỏi nghiên cứu từ đầu đến cuối trong giới hạn đã định.

## Phase 4 — Advanced
- [ ] Multi-step research.
- [ ] Human approval cho thao tác nhạy cảm.
- [ ] Prompt/version management.
- [ ] Evaluation dataset.
- [ ] Tracing và observability.
- [ ] Background jobs.
- [x] Dashboard (`frontend/` React 19 + Vite + TypeScript + Recharts độc lập với `pnpm`).

## Phase 5 — Production Readiness
- [ ] Authentication và authorization.
- [ ] Rate limiting.
- [ ] Secrets management.
- [ ] Backup/restore.
- [ ] Monitoring và alerting.
- [ ] Security review.
- [ ] Load testing.
- [ ] Deployment pipeline.
- [ ] Operational runbooks.

## Improvement Track — Heuristics & Điện toán validity (kế hoạch)

Chi tiết tại [improvement/cp_danh_gia_goi_y_lo_de_va_dien_toan.md](improvement/cp_danh_gia_goi_y_lo_de_va_dien_toan.md) §6:
- ✅ **P0** Sửa EV DT123, BH-FDR, giảm chồng lấn khung, trung thực hóa UI/docs.
- ✅ **P1** Null-calibration test, p-value chính xác, CI cho ROI & ensemble full-history.
- **P2** Train/holdout, Forward Journal có CI, EV Lô/Đề.
- **P3** Ablation, Randomness Audit, Quick Pick ngẫu nhiên, refactor engine.

## Improvement Track — Cầu Pascal (ĐB + G1) cho Lô / Đề / Đề 3 càng (kế hoạch)

Chi tiết tại [improvement/cp_pascal_cau_plan.md](improvement/cp_pascal_cau_plan.md): 4 rule mới (`lo_pascal_db_g1`, `lo_pascal_g1_db`, `de_pascal_db_g1`, `de_3cang_pascal`), tích hợp qua `*_META`, kiểm định bằng null-calibration + ablation ensemble.
