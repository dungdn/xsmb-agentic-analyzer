# Tech Stack

## 1. Nguyên tắc lựa chọn

Ưu tiên TypeScript/NestJS cho backend và kiến trúc module rõ ràng. Những phép tính thống kê cần độ tin cậy cao được đóng gói thành service/tool xác định; có thể dùng Python ở giai đoạn sau nếu thư viện thống kê cần thiết vượt quá hệ sinh thái Node.js.

## 2. Stack đề xuất

| Layer | Technology | Vai trò |
|---|---|---|
| Runtime | Node.js LTS (v20+) | Runtime backend |
| Package Manager | pnpm | Quản lý dependency độc lập trong từng thư mục `backend/` và `frontend/` (ADR-011) |
| Language | TypeScript | Ngôn ngữ chính |
| Backend | NestJS | API và module architecture |
| API | REST + OpenAPI | Giao tiếp frontend/client |
| Database | PostgreSQL | Dữ liệu nghiệp vụ và lịch sử |
| ORM | Prisma | Truy cập dữ liệu, type-safety và migrations (ADR-004) |
| AI / LLM | Google Gemini API (`@google/genai`) | Provider mặc định cho Agent qua LLM Adapter (ADR-010) |
| Cache | Redis (phase sau) | Cache và job coordination |
| Background jobs | BullMQ (phase sau) | Đồng bộ dữ liệu bất đồng bộ |
| Validation & Schema | Zod (`nestjs-zod`) | Dùng chung một nguồn schema cho REST DTO, Tool Input/Output và LLM Structured Outputs |
| Math / Stats (MVP) | `simple-statistics` + `@stdlib/stats` / `jstat` | Thực thi thống kê xác định trên TypeScript, đối chiếu bằng Golden Vectors từ SciPy |
| Testing | Jest | Unit và integration tests |
| Frontend | ReactJS (phase sau) | Dashboard |
| Charts | Recharts hoặc Chart.js | Trực quan hóa |
| Observability | Pino + OpenTelemetry (phase sau) | Logging và tracing |
| Local Database | Existing Local PostgreSQL (Docker có sẵn) | Kết nối trực tiếp qua `DATABASE_URL` trong `backend/.env` |

## 3. Statistical execution

### Giai đoạn đầu (Khuyến nghị cho MVP — Phase 1 đến Phase 3)
Triển khai trực tiếp các phép thống kê và kiểm định rời rạc bằng **TypeScript** để giữ nguyên kiến trúc **Single-Runtime Modular Monolith**, tránh chi phí vận hành 2 ngôn ngữ ngay từ đầu:
- Các bài toán cốt lõi của XSMB ($\chi^2$ Goodness-of-Fit, Binomial test, Wald–Wolfowitz Runs test, Sample Autocorrelation + Ljung–Box, khoảng cách xuất hiện Geometric/Binomial, hiệu chỉnh Benjamini–Hochberg FDR) đều có công thức tường minh và chạy trong vài mili-giây với quy mô < 200.000 dòng.
- **Đảm bảo độ chính xác toán học:** Dùng script Python (`scipy.stats`, `statsmodels`) chạy offline một lần trong quá trình phát triển để xuất bộ **Golden Test Vectors (JSON)** làm chuẩn đối chiếu cho unit tests trên TypeScript (sai số cho phép $\le 10^{-9}$).

### Giai đoạn mở rộng (Phase 4+)
Chỉ bổ sung Python statistical worker (FastAPI / Queue Worker) khi phát sinh nhu cầu vượt quá hệ sinh thái TypeScript:
- Kiểm định phi tham số phức tạp hoặc mô phỏng Monte Carlo quy mô lớn ($> 10^6$ phép lặp).
- Phân tích chuỗi thời gian chuyên sâu (`statsmodels`, `arch`) hoặc phân tích cấu trúc nâng cao.

Giao tiếp giữa NestJS và worker qua HTTP nội bộ hoặc queue; request/response phải có version và schema.

## 4. AI / LLM layer

- LLM provider: **Google Gemini API** (`@google/genai` SDK chính thức) làm provider mặc định ở MVP, được tích hợp qua `LlmProviderPort` adapter để không khóa cứng kiến trúc vào một nhà cung cấp.
- Structured Outputs & Tool calling: định nghĩa bằng **Zod schema** rồi tự động biên dịch sang JSON Schema cho LLM, loại bỏ rủi ro lệch schema giữa code và prompt.
- Prompt/versioning: quản lý phiên bản system prompt và rubric đánh giá trong code/config có kiểm soát version.
- Agent orchestration: dùng **Custom Bounded Agent Loop** kết hợp lớp kiểm tra xác định (Deterministic Guard & Verifier) thay vì phụ thuộc vào framework nặng nề (như LangChain), giúp dễ debug và nắm vững bản chất Agent.
- Evaluation: bộ câu hỏi chuẩn (golden dataset), bộ câu hỏi gài bẫy soi cầu (red-team refusal set), expected tool selection và kiểm tra tính trung thực số liệu của báo cáo.

## 5. Các quyết định công nghệ đã chốt cho MVP (xem `DECISIONS.md`)

- **ORM:** **Prisma** (Accepted — ADR-004).
- **Validation:** **Zod xuyên suốt** cho REST DTO, Tool Registry và Gemini Structured Outputs (Accepted — ADR-007).
- **Statistical Engine:** **TypeScript thuần + SciPy Golden Test Vectors** ở Phase 1–3; hoãn Python worker sang Phase 4+ (Accepted — ADR-006).
- **LLM Provider mặc định:** **Google Gemini API (`@google/genai`)** qua Adapter layer (Accepted — ADR-010).
- **Background Queue ở MVP:** Chưa dùng Redis/BullMQ ở Phase 1–3; chạy đồng bộ/cron đơn giản.

### Quyết định để dành cho Phase sau
- Hosting, container registry và CI/CD production (chốt ở Phase 5).

Các quyết định này phải được ghi trong `DECISIONS.md` trước khi triển khai diện rộng.
