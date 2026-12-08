# Architecture

## 1. Architectural style

Modular Monolith cho backend (`backend/`), tách biệt hoàn toàn với frontend (`frontend/`) thành **2 project độc lập** (mỗi bên tự quản lý `package.json`, `pnpm-lock.yaml`, cấu hình build và vòng đời start/stop riêng):

```text
xsmb-agentic-analyzer/
├── backend/          # Standalone NestJS Modular Monolith + Prisma + Zod + Agent Runtime (pnpm)
├── frontend/         # Standalone ReactJS Dashboard (Phase 4, pnpm)
└── docs/             # Tài liệu kiến trúc, ADR, roadmap
```

Giao tiếp giữa `frontend/` và `backend/` đi qua REST API + OpenAPI contract (`/api/docs-json`). Bên trong `backend/`, tách module theo domain và trách nhiệm; chưa chia microservices khi chưa có yêu cầu tải hoặc triển khai độc lập.

## 2. High-level components

```text
[Client / Admin UI]
        |
     REST API
        |
[NestJS Application]
  |       |        |
Data   Analysis   Research Agent
  |       |        |
  +-------+--------+
          |
   Domain Services
          |
 Repositories / Prisma
          |
      PostgreSQL

External Data Sources ---> Ingestion Pipeline
LLM Provider <----------> Agent Orchestrator
Statistical Tools <-----> Tool Registry
```

## 3. Layer responsibilities

- **Presentation:** controllers, DTOs, API contracts.
- **Application:** use cases, orchestration, transaction boundaries.
- **Domain:** entities, value objects, domain rules.
- **Infrastructure:** Prisma repositories, external source adapters, LLM adapter, queue, logging.
- **Agent:** planning, state, tool selection, execution limits, evaluation.

## 4. Data & Agent flows

### 4.1. Ingestion flow (Ưu tiên File Import trước, Post-draw Sync sau)
1. Ingestion adapter nhận dữ liệu từ nguồn (ưu tiên **CSV/JSON Historical Importer** ở giai đoạn đầu để có ngay tập dữ liệu sạch nhiều năm; sau đó mới bổ sung **HTTP Crawler** chỉ chạy sau 19:00 `Asia/Ho_Chi_Minh` khi kết quả mở thưởng đã ổn định, tránh crawl lúc đang quay trực tiếp 18:15–18:35 dễ dính lỗi nhập liệu tạm thời).
2. Raw payload được lưu bất biến cùng `source_id`, `payload_hash`, `parser_version` và thời điểm thu thập.
3. Parser chuyển dữ liệu thành cấu trúc chuẩn (tách 27 giải, bảo toàn chuỗi số có số `0` đứng đầu, trích xuất sẵn hậu tố 2–3 chữ số).
4. Data Quality Validator kiểm tra quy tắc dữ liệu (đủ số lượng giải theo cấu hình thời kỳ, độ dài chữ số hợp lệ, đối chiếu lịch nghỉ lễ/Tết).
5. Repository lưu bản ghi chuẩn hóa (`draws` + `draw_results`) và ghi nhận `data_quality_issues` nếu có bất thường.

### 4.2. Research & Agent flow
1. Policy Guard + Planner phân loại câu hỏi: từ chối ngay (fast refusal) nếu câu hỏi yêu cầu soi cầu/dự đoán số đánh cược; ngược lại sinh kế hoạch nghiên cứu có cấu trúc.
2. Deterministic Plan Validator (bằng code) kiểm tra tool hợp lệ, cỡ mẫu tối thiểu và ngân sách thực thi.
3. Agent gọi các deterministic tools qua `ToolRegistry` (hỗ trợ gọi song song các tool độc lập).
4. Analysis/Statistical services tính toán trên một `dataset_snapshot` xác định và lưu lại `analysis_runs`.
5. Deterministic Result Verifier kiểm tra đầu ra, gắn cảnh báo nếu cỡ mẫu nhỏ hoặc kiểm định nhiều giả thuyết đồng thời.
6. Report service tổng hợp báo cáo kèm trích dẫn nguồn (`tool_execution_id`, `dataset_snapshot`) và trả kết quả.

## 5. Architectural constraints & Invariants

- Controller mỏng, không chứa business logic.
- Module không truy cập trực tiếp bảng dữ liệu của module khác nếu không qua contract/service phù hợp.
- LLM không được truy cập database tùy ý và không bao giờ tự thực thi phép tính thống kê bằng nhẩm số trong prompt.
- Mọi tool phải có Zod/JSON schema, version, timeout, giới hạn tài nguyên và execution log.
- Không cho phép Agent tự sinh SQL tùy ý để thực thi trên database.
- Tách bạch tuyệt đối dữ liệu `raw` (bất biến, có thể re-parse khi nâng cấp parser) và `normalized`.
- **Chuẩn hóa thời gian (Timezone Invariant):** Ngày mở thưởng (`draw_date`) luôn được biểu diễn và truyền qua API/Tool dưới dạng chuỗi ngày lịch `YYYY-MM-DD` theo múi giờ mở thưởng `Asia/Ho_Chi_Minh`, tuyệt đối tránh tự động ép kiểu qua local timezone của server gây lệch ngày. Timestamps hệ thống (`created_at`, `started_at`) luôn lưu ở `TIMESTAMPTZ` (UTC).
- **Reproducibility Contract:** Mọi kết quả phân tích phải gắn với `dataset_snapshot` (khoảng ngày, danh sách giải, tổng số kỳ quay, checksum dữ liệu) và `algorithm_version`.
