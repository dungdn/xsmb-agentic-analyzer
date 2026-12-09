# Implementation Plan

Cập nhật trạng thái bằng: `TODO`, `IN_PROGRESS`, `BLOCKED`, `DONE`.

| ID | Work item | Phase | Status | Notes |
|---|---|---|---|---|
| FND-001 | Chốt project scope & XSMB domain rules | 0 | DONE | Đã chốt ở ADR-001, ADR-008, ADR-009 |
| FND-002 | Chốt ORM (Prisma), Zod & LLM (Gemini API) | 0 | DONE | Đã chốt ở ADR-004, ADR-006, ADR-007, ADR-010 |
| FND-003 | Khởi tạo cấu trúc độc lập `backend/` (NestJS + `pnpm`) & `frontend/` | 0 | DONE | `pnpm test`, `typecheck`, `build` đã pass |
| FND-004 | Kết nối PostgreSQL local có sẵn & Prisma schema v0.2 | 0 | DONE | Đã migrate đủ 13 bảng vào DB `xsmb_research` (`20261205105238_init_xsmb_schema`) |
| DAT-001 | Thiết kế data source & calendar exceptions | 1 | DONE | `SourcesModule` + seed COVID-2020 & Tết |
| DAT-002 | Ingestion run tracking & raw payload storage | 1 | DONE | Lưu `payload_hash` & `parser_version` |
| DAT-003 | Historical File Importer (CSV/JSON) | 1 | DONE | Đã nạp 7.634 kỳ (2005–2026, 206.118 kết quả) |
| DAT-004 | Parser & normalization (`last_2_digits`, leading zero) | 1 | DONE | Khôi phục 20.475 giá trị leading zero |
| DAT-005 | Data quality validation (cấu trúc 27 giải) | 1 | DONE | `DataQualityModule` + coverage audit |
| DAT-006 | Draw history & `dataset_snapshot` API | 1 | DONE | `ResultsModule` + SHA-256 snapshot |
| DAT-007 | Post-draw HTTP/RSS sync adapter (sau 19:00 UTC+7) | 1 | DONE | `XsktRssParser` + `pnpm sync:rss` + REST endpoint |
| ANA-000 | Sinh bộ Golden Test Vectors (JSON) | 2 | DONE | `scripts/generate_golden_stats.py` → `test/fixtures/golden-stats.json` (60-digit Decimal) |
| ANA-001 | Descriptive & frequency tools (`0–9`, `00–99`) | 2 | DONE | `AnalyticsModule` + Wilson 95% CI |
| ANA-002 | Gap / Inter-arrival & Binomial diagnostics | 2 | DONE | Xác suất kỳ $1 - 0.99^{27} \approx 23.77\%$ + cảnh báo Gambler's Fallacy |
| ANA-003 | Time-series diagnostics (Runs test, ACF, Ljung–Box) | 2 | DONE | `StatisticalTestsModule` + rolling window summary |
| ANA-004 | $\chi^2$ test framework + FDR/Bonferroni correction | 2 | DONE | Kiểm tra $E_i \ge 5$ + Benjamini–Hochberg FDR + lưu `analysis_runs` |
| AGT-001 | Tool registry với Zod schemas & execution limits | 3 | DONE | `ToolRegistryModule` (7 deterministic tools + log `tool_executions`) |
| AGT-002 | Agent state, budgets & bounded loop | 3 | DONE | `ResearchAgentService` (`maxIterations`, `maxToolCalls`, token & time budgets) |
| AGT-003 | Policy Guard (Fast Refusal) & Gemini Interactions Adapter | 3 | DONE | `PolicyGuard` (0-token refusal) + `GeminiLlmAdapter` (`@google/genai` `gemini-4-hydrogen`) |
| AGT-004 | Deterministic Verifier & Grounded Report | 3 | DONE | `ResultVerifier` + `ReportsModule` (`reports` table) |
| AGT-005 | Golden Eval & Red-team Refusal test suite | 3 | DONE | `policy-guard.spec.ts` (14 cases) & `research-agent.service.spec.ts` |
| OPS-001 | Logging, token tracking & tracing | 4 | TODO | Token tracking đã có trong `agent_sessions`; chờ OpenTelemetry |
| WEB-001 | ReactJS Research Dashboard (`frontend/` độc lập bằng `pnpm`) | 4 | DONE | 4 màn hình: Overview, Frequency/Gap Charts, Statistical Lab & AI Agent Console |
| HEU-001 | ADR-012 & cấu hình `ENABLE_LOCAL_HEURISTICS` | 4 | DONE | Cập nhật governance cho chế độ nghiên cứu local |
| HEU-002 | Bộ quy tắc xác định Đề 2 số, Đề 3 càng (4 phương pháp ghép) & Lô 2 số | 4 | DONE | 16 quy tắc xác định (`de-rules`, `de-3cang-rules`, `lo-rules`) |
| HEU-003 | Candidate Aggregator & Walk-Forward Backtester + REST API | 4 | DONE | `HeuristicsModule` + Poisson–Binomial random baseline + `pValue` |
| HEU-004 | Tích hợp ToolRegistry & cập nhật PolicyGuard (local mode) | 4 | DONE | Thêm `get_heuristic_suggestions`, `run_heuristic_backtest` |
| HEU-005 | Frontend Tab `"Soi cầu & Backtest"` (`HeuristicsTab.tsx`) | 4 | DONE | Gợi ý tham khảo + biểu đồ Recharts Backtest Leaderboard |
| OPS-002 | CI/CD and deployment | 5 | TODO | |

## Definition of Done

Một work item chỉ được đánh dấu `DONE` khi:
- Code đã được review.
- Có test phù hợp.
- Validation và error handling đầy đủ.
- Tài liệu liên quan được cập nhật.
- Không vi phạm architectural constraints hoặc project scope.
