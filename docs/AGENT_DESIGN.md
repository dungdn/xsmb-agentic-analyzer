# Agent Design

## 1. Objective

Research Agent chuyển câu hỏi nghiên cứu thành một quy trình có thể thực thi, kiểm tra và giải thích.

## 2. Hybrid Agent Loop (Tối ưu độ trễ & chi phí token)

Thay vì tách mỗi bước thành một lần gọi LLM tuần tự gây chậm (15–30s) và tốn token, Agent kết hợp **Structured LLM Reasoning** với các chốt chặn **Deterministic Code Validators**:

```text
User Question
      |
[1. Policy Guard & Structured Planner (1 LLM Call)]
      |---> (Vi phạm phạm vi: soi cầu / xin số đánh cược) ---> Fast Refusal Response
      |
[2. Deterministic Plan & Budget Validator (Code - 0 LLM)]
      |
[3. Iterative Tool Selection & Parallel Execution] <---+
      |                                                |
[4. Deterministic Result & Stat Verifier (Code)]       |
      |                                                |
   Đủ dữ liệu / hết budget? --- (Cần bước kế tiếp) ----+
      | (Hoàn tất)
[5. Grounded Report Synthesis (1 LLM Call + Citation Check)]
      |
Final Answer (kèm dataset_snapshot & limitations)
```

## 3. Agent state & Execution Budgets

Đề xuất state (lưu vết được qua JSON để phục hồi và audit):
- `sessionId`
- `userQuestion`
- `intent` (`DESCRIPTIVE_SUMMARY` | `HYPOTHESIS_TEST` | `DATA_QUALITY_CHECK` | `OUT_OF_SCOPE_GAMBLING` | `CLARIFICATION_NEEDED`)
- `plan` (danh sách bước nghiên cứu dự kiến và giả thuyết $H_0$)
- `currentStep`
- `toolCalls` & `observations` (gắn `toolExecutionId` cụ thể)
- `verificationWarnings` (cảnh báo cỡ mẫu nhỏ, đa kiểm định, khuyết dữ liệu...)
- `budget` (`maxIterations: 4`, `maxToolCalls: 8`, `maxTotalTokens: 16000`, `wallClockTimeoutMs: 30000`)
- `finalReport`
- `status` (`running` | `completed` | `refused` | `failed_budget_exceeded`)

## 4. Tool contract

Mỗi tool cần:
- `name`
- `version`
- `description`
- JSON input schema
- JSON output schema
- timeout
- execution limits
- authorization/policy metadata
- deterministic flag
- unit tests

Ví dụ danh mục tool cốt lõi ở MVP:
- `get_dataset_coverage`: kiểm tra khoảng ngày hiện có, số kỳ quay, các ngày nghỉ lễ/Tết và cảnh báo dữ liệu khuyết trước khi phân tích.
- `get_draw_history`: truy vấn kết quả mở thưởng theo ngày/khoảng ngày/giải.
- `calculate_frequency_distribution`: tính tần suất và tỷ lệ thực nghiệm của chữ số (`0–9`) hoặc cặp 2 số cuối (`00–99`) kèm khoảng tin cậy.
- `analyze_inter_arrival_gaps`: thống kê khoảng cách xuất hiện (chuỗi ngày chưa xuất hiện) đối chiếu với phân phối lý thuyết $\text{Geometric}(p)$.
- `run_uniformity_chisquare_test`: kiểm định $\chi^2$ về tính phân phối đều (tự động kiểm tra điều kiện $E_i \ge 5$).
- `run_independence_diagnostics`: chạy Wald–Wolfowitz Runs test, Autocorrelation (ACF + Ljung–Box) hoặc Markov transition test, hỗ trợ hiệu chỉnh Benjamini–Hochberg FDR khi quét nhiều chuỗi.
- `create_research_report`: đóng gói báo cáo có liên kết `analysis_run_id` và `dataset_snapshot`.

## 5. Planning rules

- Chỉ lập kế hoạch trong phạm vi nghiên cứu dữ liệu.
- Chọn phép kiểm định dựa trên giả thuyết và giả định.
- Không chọn phương pháp chỉ vì nó tạo ra kết quả hấp dẫn.
- Yêu cầu dữ liệu đủ lớn và phù hợp.
- Nêu rõ khi không đủ dữ liệu hoặc giả định không đáp ứng.

## 6. Deterministic Verification & Evaluation

Tách thành 2 lớp kiểm tra rõ ràng:
1. **Kiểm tra xác định bằng Code (trước khi trả kết quả):**
   - Tool thực thi thành công và output khớp Zod schema.
   - Đầy đủ metadata (`dataset_snapshot`, cỡ mẫu $N$, khoảng ngày).
   - Mọi con số thống kê trọng yếu ($N$, test statistic, $p$-value) xuất hiện trong báo cáo phải truy vết được về output của `tool_executions` trong cùng phiên (chống ảo giác số liệu).
   - Tự động đính kèm cảnh báo nếu kiểm định nhiều giả thuyết mà chưa hiệu chỉnh FDR/Bonferroni hoặc cỡ mẫu dưới ngưỡng khuyến nghị.
2. **Đánh giá chất lượng lập luận (Offline Eval / Rubric):**
   - Không diễn giải sai bản chất $p$-value (không đồng nhất $p > 0.05$ với "chứng minh tuyệt đối $H_0$ đúng", mà là "chưa đủ bằng chứng bác bỏ $H_0$").
   - Không mắc ngụy biện con bạc (*Gambler's Fallacy*: một bộ số lâu chưa xuất hiện không làm tăng xác suất xuất hiện ở kỳ tiếp theo nếu quá trình độc lập).
   - Không nhầm lẫn tương quan mẫu ngắn hạn với quy luật nhân quả.
   - Báo cáo nêu rõ giới hạn mẫu và giả định.

## 7. Guardrails

- Không tạo số để đánh cược hoặc khuyến nghị đặt cược.
- Không diễn giải tần suất lịch sử thành lợi thế cho lần quay tiếp theo.
- Không cho LLM tự bịa p-value, confidence interval hoặc sample size.
- Không cho Agent thực thi SQL tùy ý.
- Giới hạn số vòng lặp, token, thời gian và số tool calls.
