# Database Design

## 1. Design principles

- PostgreSQL là nguồn lưu trữ chính.
- Dữ liệu raw bất biến hoặc có version.
- Dữ liệu chuẩn hóa có khóa và ràng buộc rõ ràng.
- Dùng `DATE` cho ngày quay (chuẩn hóa theo lịch mở thưởng `Asia/Ho_Chi_Minh` dưới dạng `YYYY-MM-DD`); mọi timestamp hệ thống lưu `TIMESTAMPTZ` (UTC).
- Kết quả dạng số phải lưu `VARCHAR/CHAR` để giữ nguyên các chữ số `0` ở đầu (`00`, `00412`).
- Lưu sẵn các cột dẫn xuất chuẩn hóa (`last_2_digits`, `last_3_digits`, `digit_length`) ngay khi ghi để tối ưu tốc độ truy vấn phân tích mà không cần cắt chuỗi lúc runtime.
- Có source lineage xuyên suốt từ `raw_draw_payloads` sang `draws` và từ `analysis_runs` sang `reports`.

## 2. Core entities

### `data_sources`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| code | VARCHAR(50) | Unique |
| name | VARCHAR(150) | Tên nguồn |
| source_type | VARCHAR(30) | website, manual, file |
| reference_url | TEXT | URL tham chiếu |
| is_active | BOOLEAN | Trạng thái |
| created_at | TIMESTAMPTZ | |

### `ingestion_runs`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| source_id | UUID | FK data_sources |
| started_at | TIMESTAMPTZ | |
| completed_at | TIMESTAMPTZ | Nullable |
| status | VARCHAR(20) | pending/running/succeeded/failed |
| parser_version | VARCHAR(40) | Phiên bản parser sử dụng trong lần chạy |
| records_seen | INTEGER | |
| records_created | INTEGER | |
| records_rejected | INTEGER | |
| error_summary | TEXT | Nullable |

### `raw_draw_payloads`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| ingestion_run_id | UUID | FK ingestion_runs |
| draw_date | DATE | Ngày quay nếu xác định được |
| payload | JSONB | Dữ liệu gốc |
| payload_hash | VARCHAR(128) | Phát hiện trùng |
| collected_at | TIMESTAMPTZ | |

### `draws`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| draw_date | DATE | Unique — Ngày mở thưởng (`YYYY-MM-DD`) |
| station_code | VARCHAR(30) | Nullable — Đài mở thưởng (vd: `HANOI`, `QUANGNINH`...) |
| prize_schema_version | VARCHAR(30) | Phiên bản cơ cấu giải (vd: `MODERN_27_PRIZES`) |
| special_codes | JSONB | Nullable — Danh sách mã/ký hiệu Giải Đặc Biệt nếu nguồn có |
| status | VARCHAR(20) | draft/verified/corrected |
| revision_no | SMALLINT | Mặc định `1`, tăng khi có đính chính dữ liệu |
| source_id | UUID | FK data_sources |
| raw_payload_id | UUID | Nullable FK raw_draw_payloads (truy xuất bản ghi raw gốc) |
| source_reference | TEXT | Tham chiếu nguồn |
| verified_at | TIMESTAMPTZ | Nullable |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | |

### `draw_results`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| draw_id | UUID | FK draws (ON DELETE CASCADE) |
| prize_code | VARCHAR(30) | Mã giải (`DB`, `G1`, `G2`, `G3`, `G4`, `G5`, `G6`, `G7`) |
| sequence_no | SMALLINT | Thứ tự kết quả trong giải (bắt đầu từ `1`) |
| result_value | VARCHAR(20) | Chuỗi số đầy đủ, giữ nguyên leading zero |
| digit_length | SMALLINT | Độ dài chuỗi chữ số (2, 3, 4 hoặc 5) |
| last_2_digits | CHAR(2) | 2 chữ số cuối (`00`–`99`), phục vụ thống kê tần suất/chuỗi |
| last_3_digits | CHAR(3) | Nullable (do `G7` chỉ có 2 chữ số), 3 chữ số cuối (`000`–`999`) |
| created_at | TIMESTAMPTZ | |

Unique constraint đề xuất: `(draw_id, prize_code, sequence_no)`.

### `draw_calendar_exceptions`
Bảng tra cứu các ngày không mở thưởng hợp lệ (nghỉ Tết Nguyên Đán hằng năm, giai đoạn tạm dừng quay tháng 04/2020 do COVID-19...) để tránh cảnh báo thiếu dữ liệu giả (false positive) và tránh tính sai độ trễ thời gian:

| Column | Type | Notes |
|---|---|---|
| exception_date | DATE | PK — Ngày không mở thưởng |
| reason_code | VARCHAR(50) | `TET_HOLIDAY`, `COVID_SUSPENSION`, `OTHER` |
| description | TEXT | Ghi chú chi tiết |
| created_at | TIMESTAMPTZ | |

### `data_quality_issues`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| ingestion_run_id | UUID | FK |
| draw_id | UUID | Nullable FK |
| issue_code | VARCHAR(50) | |
| severity | VARCHAR(20) | info/warning/error |
| details | JSONB | |
| resolved_at | TIMESTAMPTZ | Nullable |

### `analysis_runs`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| analysis_type | VARCHAR(80) | |
| dataset_snapshot | JSONB | Phạm vi dữ liệu/version |
| parameters | JSONB | Tham số |
| algorithm_version | VARCHAR(40) | |
| status | VARCHAR(20) | |
| started_at | TIMESTAMPTZ | |
| completed_at | TIMESTAMPTZ | Nullable |

### `analysis_results`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| analysis_run_id | UUID | FK analysis_runs |
| result_payload | JSONB | Kết quả có cấu trúc |
| summary | TEXT | Mô tả |
| limitations | JSONB | Giới hạn |

### `agent_sessions`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | Nullable ở MVP |
| status | VARCHAR(20) | active/completed/refused/failed |
| model_name | VARCHAR(80) | Nullable — Model chính sử dụng trong phiên |
| total_prompt_tokens | INTEGER | Mặc định `0` — Theo dõi chi phí |
| total_completion_tokens | INTEGER | Mặc định `0` — Theo dõi chi phí |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | |

### `agent_messages`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| session_id | UUID | FK agent_sessions |
| role | VARCHAR(20) | user/assistant/tool |
| content | TEXT | |
| metadata | JSONB | |
| created_at | TIMESTAMPTZ | |

### `tool_executions`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| session_id | UUID | FK agent_sessions |
| tool_name | VARCHAR(100) | |
| tool_version | VARCHAR(40) | |
| input_payload | JSONB | |
| output_payload | JSONB | |
| status | VARCHAR(20) | |
| duration_ms | INTEGER | |
| error | TEXT | Nullable |
| created_at | TIMESTAMPTZ | |

### `reports`
| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| analysis_run_id | UUID | Nullable FK |
| session_id | UUID | Nullable FK |
| title | VARCHAR(200) | |
| report_markdown | TEXT | |
| created_at | TIMESTAMPTZ | |

## 3. Relationships

```text
data_sources 1---N ingestion_runs
ingestion_runs 1---N raw_draw_payloads
data_sources 1---N draws
draws 1---N draw_results
ingestion_runs 1---N data_quality_issues
draws 1---N data_quality_issues
analysis_runs 1---N analysis_results
agent_sessions 1---N agent_messages
agent_sessions 1---N tool_executions
agent_sessions 1---N reports
analysis_runs 1---N reports
```

## 4. Indexes

- `draws(draw_date)` unique.
- `draws(station_code, draw_date)`.
- `draw_results(draw_id, prize_code, sequence_no)` unique.
- `draw_results(prize_code, last_2_digits)`.
- `draw_results(last_2_digits, draw_id)`.
- `draw_results(prize_code, result_value)`.
- `raw_draw_payloads(draw_date, payload_hash)`.
- `ingestion_runs(source_id, started_at)`.
- `analysis_runs(analysis_type, started_at)`.
- `tool_executions(session_id, created_at)`.

## 5. Đánh giá quy mô & Giải đáp câu hỏi thiết kế (Design Decisions)

> **Ước tính dung lượng thực tế:** XSMB mở thưởng ~361 ngày/năm × 27 kết quả/ngày ≈ **9.750 bản ghi `draw_results`/năm**. Ngay cả khi lưu trữ **20 năm lịch sử**, bảng `draws` chỉ khoảng **7.200 dòng** và `draw_results` khoảng **195.000 dòng** (< 50 MB cả index). Với quy mô này, PostgreSQL xử lý truy vấn tổng hợp trong vài mili-giây.

1. **Có cần bảng revision riêng cho đính chính kết quả không?**
   - *Đề xuất MVP:* **Chưa cần bảng `draw_revisions` riêng** nếu chỉ thu thập sau giờ chốt giải (sau 19:00 UTC+7). Sử dụng cột `revision_no`, `raw_payload_id` trên `draws` kết hợp tính bất biến của `raw_draw_payloads` là đủ để truy vết lịch sử thay đổi.
2. **Có cần lưu checksum và phiên bản parser?**
   - *Đề xuất MVP:* **Có, nên có ngay từ đầu.** Đã bổ sung `payload_hash` trên `raw_draw_payloads` và `parser_version` trên `ingestion_runs`. Chi phí lưu trữ gần như bằng 0 nhưng cho phép chạy lại parser trên dữ liệu raw sẵn có khi sửa lỗi bóc tách dữ liệu.
3. **Có cần partition bảng `raw_draw_payloads` theo tháng/năm?**
   - *Đề xuất MVP:* **Không cần.** Với ~361 bản ghi JSON/năm (~7.200 dòng cho 20 năm), việc chia partition làm phức tạp migration của Prisma mà không mang lại lợi ích hiệu năng đáng kể.
4. **Có cần multi-source reconciliation (đối soát chéo nhiều nguồn) ngay từ MVP?**
   - *Đề xuất MVP:* **Hoãn sang Phase 4.** Ở MVP chỉ cần 1 nguồn lịch sử chuẩn (CSV/JSON đã kiểm duyệt) + 1 nguồn đồng bộ hàng ngày kèm bộ `DataQualityModule` kiểm tra chặt cấu trúc 27 giải. Schema hiện tại đã hỗ trợ nhiều `raw_draw_payloads` cho cùng một `draw_date` nên sẵn sàng mở rộng đối soát chéo về sau mà không phá vỡ cấu trúc bảng.

Schema này là baseline `0.2.0`; cần review lần cuối trước khi khởi tạo Prisma schema và migrations.
