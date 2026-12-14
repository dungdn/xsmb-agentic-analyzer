# CP — Plan: thêm cầu Pascal (Giải Đặc Biệt + Giải Nhất) vào gợi ý Lô, Đề, Đề 3 càng

> **Loại tài liệu:** Research + Plan (chưa thay đổi code). Ngày: 2026-12-14.
> **Liên quan:** `cp_danh_gia_goi_y_lo_de_va_dien_toan.md`, ADR-012, ADR-013.
> **Nguồn tham khảo cách tính:** vmstyle.vn "Soi cầu Pascal là gì", nef.vn "Cầu Pascal XSMB" (các trang soi cầu dân gian; cách tính thống nhất ở các bước cốt lõi, khác nhau ở cách dùng kết quả).

---

## 1. Cầu Pascal là gì

Quy tắc dân gian dựa trên "tam giác Pascal" (cộng hai số liền kề, bỏ nhớ):

1. Lấy 5 chữ số **Giải Đặc Biệt** nối với 5 chữ số **Giải Nhất** của kỳ gần nhất → dãy 10 chữ số.
2. Mỗi hàng mới = tổng từng cặp số liền kề của hàng trên, **chỉ lấy chữ số hàng đơn vị** (mod 10) → mỗi hàng ngắn hơn 1 chữ số.
3. Lặp lại tới khi còn **2 chữ số** `AB` — đó là "con Pascal".
4. Dùng `AB` (và thường kèm số lộn `BA`) làm số tham khảo cho các kỳ kế tiếp (lô thường khung 1–2 ngày, đề khung 1–3 ngày).

Ví dụ (ĐB `28649`, G1 `58553` → `2864958553`):

```
2864958553
 040343308
  44377638
   8704391
    574720
     21192
      3201
       521
        73   → Pascal = 73 (lộn 37)
```

Hàng 3 chữ số (`521`) và hàng 4 chữ số (`3201`) cũng được một số nguồn dùng làm càng / dàn mở rộng.

### Các biến thể phổ biến
| Biến thể | Mô tả | Ghi chú |
|---|---|---|
| V1 (chuẩn) | `ĐB + G1` (thứ tự ĐB trước) → cặp 2 số cuối cùng | Dùng làm lõi |
| V2 | `G1 + ĐB` (đảo thứ tự) | Cho kết quả khác V1 |
| V3 | Dùng cả `AB` và `BA` (lộn) | Hầu hết nguồn khuyên đánh cặp lộn |
| V4 | Hàng 3 chữ số `XYZ` → mỗi chữ số làm **càng** (đầu số 3 càng) | Dùng cho Đề 3 càng |
| V5 | Hàng 3 chữ số ghép trực tiếp thành bộ ba `XYZ` làm Đề 3 càng ứng viên | Mật độ ứng viên rất thấp |
| V6 | Thêm Giải 7 / Giải Nhì vào dãy đầu vào | Ngoài phạm vi ban đầu |

Quyết định phạm vi: triển khai V1+V3 cho Lô/Đề, V4 cho Đề 3 càng; V2 làm rule riêng để A/B (mỗi rule chỉ khác `seed`), V5/V6 để sau.

## 2. Kiểm chứng sơ bộ trên dữ liệu thật (trước khi code)

Chạy thử trên 7.631 kỳ (`backend/data/xsmb.csv`), ứng viên = `{AB, BA}`, baseline lý thuyết theo cùng công thức engine (k=2):

| Biến thể | Lô 1 ngày | baseline | Lô 2 ngày | baseline | Đề 1 ngày | baseline | Đề 3 ngày | baseline |
|---|---|---|---|---|---|---|---|---|
| V1 `ĐB+G1` | 39.16% | 42.04% | 62.73% | 66.41% | 2.04% | 2.00% | 5.44% | 5.88% |
| V2 `G1+ĐB` | 40.13% | 42.04% | 63.37% | 66.41% | 2.16% | 2.00% | 5.57% | 5.88% |

Kết luận sơ bộ: **không có lợi thế so với ngẫu nhiên** (Đề ≈ baseline; Lô thấp hơn baseline phần lớn vì khi `A=B` tập chỉ có 1 số nhưng baseline tính cho 2 số — cần dùng baseline theo số ứng viên thực tế, engine đã làm điều này). Đây là phép tính nửa vời (chưa non-overlap, chưa FDR); sẽ được đánh giá chính thức bằng pipeline có sẵn sau khi thêm rule. Về lý thuyết: dãy Pascal mod 10 là **ánh xạ tất định** của 10 chữ số i.i.d. đều → `AB` phân phối đều trên 00–99 và độc lập với các kỳ sau, nên kỳ vọng thống kê không đổi (xem ADR-012/013, ranh giới "tham khảo nghiên cứu").

## 3. Thiết kế kỹ thuật

### 3.1. Hàm lõi thuần (pure, deterministic)
File mới `backend/src/modules/heuristics/rules/pascal.rule.ts`:

```ts
export function buildPascalTriangle(digits: number[]): number[][]   // hàng 0 = đầu vào, hàng cuối = 2 chữ số
export function pascalFromDbG1(db: string, g1: string, order: 'DB_G1' | 'G1_DB'): {
  rows: string[]; pair: [string, string]; threeDigits: string; // hàng 3 chữ số
}
```
- Validate: `db`, `g1` đúng 5 chữ số, chỉ gồm `0–9`; nếu không → không kích hoạt (không throw).
- Giữ leading zero (làm việc trên chuỗi/mảng chữ số, không parse số nguyên).
- `evidence` hiển thị đầy đủ các hàng của tam giác để người dùng tự kiểm tra.

### 3.2. Rule mới (id, danh mục, khung, ứng viên)

| Rule id | Danh mục | Khung | Ứng viên | Ghi chú |
|---|---|---|---|---|
| `lo_pascal_db_g1` | LO | 2 | `{AB, BA}` (1 số nếu `A=B`) | V1 + V3 |
| `lo_pascal_g1_db` | LO | 2 | `{AB, BA}` | V2, rule A/B |
| `de_pascal_db_g1` | DE | 3 | `{AB, BA}` | cùng seed với Lô, khung 3 ngày |
| `de_3cang_pascal` | DE_3_CANG | 1 | càng = các chữ số khác nhau của hàng 3 chữ số `XYZ`; ứng viên = `càng × top Đề 2 số` (như `combineCangWithDe`) | V4; cập nhật `cangDigits` để vào `cangDigitConfluence` |

Tích hợp:
- `lo-rules.ts`: thêm 2 meta vào `LO_RULES_META`, thêm khối trong `evaluateLoRules` (dùng `getPrizeValue(latest,'DB')`, `'G1'`).
- `de-rules.ts`: thêm 1 meta + khối trong `evaluateDeRules`.
- `de-3cang-rules.ts`: thêm 1 meta + khối trong `evaluateDe3CangRules(latest, topDe2)`.
- `ALL_HEURISTIC_RULES` tự động bao gồm (spread các `*_META`) → backtest từng rule, Z-score weights, ensemble, journal, API `listRules` tự nhận.
- Frontend `HeuristicsTab.tsx`: thêm nhãn vào `RULE_LABELS` (`Pascal ĐB+G1 (Lô/Đề/3 càng)`…), cập nhật số quy tắc hiển thị (22 → 26) ở UI/CHANGELOG/controller mô tả.
- Không đổi `rankCandidatesFromSignals`: dedupe `signature` (cùng tập `{AB,BA}` giữa `lo_pascal_*` và `de_pascal_*` thuộc **khác danh mục**, không double-count vì xếp hạng theo danh mục).

### 3.3. Điểm cần xử lý riêng
1. **Mật độ ứng viên thấp (1–2 số):** `densityWeight = 1/√|candidates|` cho Pascal rất cao (≈0.71–1.0) → dễ lấn át các rule dàn lớn. Giải pháp: trọng số cuối cùng vẫn qua `ruleLiftWeights` (Z-score) nhưng thêm **damper mặc định 0.6** cho 3 rule Pascal cho tới khi backtest chứng minh khác (đặt trong cấu hình, không hard-code rải rác); kiểm chứng bằng ablation (mục 4).
2. **Trùng ứng viên với `lo_roi_tu_de`/`lo_g7_dau_duoi`:** xác suất trùng tập thấp; dupFactor 0.35 hiện có đã bao phủ.
3. **`A = B`:** ứng viên 1 số; đã có handling `dedupeSorted`.
4. **Pascal trong ensemble backtest:** đảm bảo chỉ dùng dữ liệu ≤ t (rule chỉ đọc `latest`, không rò rỉ).
5. **Đề 3 càng:** `de_3cang_pascal` làm tăng số rule 3 càng 4 → 5; test hiện có `expect(signals).toHaveLength(4)` phải cập nhật.
6. **Phiên bản:** bump `HEURISTICS_ENGINE_VERSION` → `heuristics-zscore-station-v1.5.0`; `ForwardTestEntry` cũ giữ version cũ.

## 4. Kế hoạch triển khai

| Bước | Công việc | File | Tiêu chí hoàn thành |
|---|---|---|---|
| S1 | Hàm lõi `buildPascalTriangle` + `pascalFromDbG1` + unit test (ví dụ `2864958553 → 73`, leading zero, đầu vào sai, kép `A=B`) | `rules/pascal.rule.ts`, `rules/pascal.rule.spec.ts` | Test pass; khớp ví dụ 2 nguồn tham khảo |
| S2 | Thêm `lo_pascal_db_g1`, `lo_pascal_g1_db`, `de_pascal_db_g1` vào rules Lô/Đề | `lo-rules.ts`, `de-rules.ts` | `evaluateLoRules`/`evaluateDeRules` trả đúng candidates + evidence |
| S3 | Thêm `de_3cang_pascal` | `de-3cang-rules.ts` | `cangDigits` đúng; cập nhật test độ dài `signals` |
| S4 | Damper cấu hình + bump version | `backtest.engine.ts` | Thứ tự xếp hạng không thay đổi khi các rule Pascal không kích hoạt |
| S5 | Chạy walk-forward trên toàn lịch sử (non-overlapping, BH-FDR) cho 4 rule mới; thêm vào test null-calibration (sdZ, FPR) | `heuristics.null-calibration.spec.ts` | 4 rule mới có sdZ ∈ [0.8, 1.25] trên dữ liệu i.i.d. |
| S6 | Ablation ensemble 7.000 kỳ: bật vs tắt 4 rule Pascal (Top 3 Lô, Top 2 Đề, Top 2 Đề 3 càng, kèm CI & MDE) | script/tạm hoặc endpoint hiện có | Ghi kết quả vào tài liệu; nếu không cải thiện, giữ rule nhưng damper thấp / `experimental` |
| S7 | UI nhãn + số quy tắc; CHANGELOG `0.12.1`/`0.13.0`, cập nhật mô tả `heuristics.controller.ts`; cập nhật `cac_phuong_phap_soi_cau_lo_de.md` mục 3.6 "Cầu Pascal" | frontend, docs | Hiển thị đúng; docs đồng bộ |

Ước lượng: S1–S4 ≈ 0.5 ngày, S5–S7 ≈ 0.5 ngày.

## 5. Tiêu chí chấp nhận & rủi ro
- **Đúng cách tính:** tam giác tái hiện đúng ví dụ tham khảo; không rò rỉ dữ liệu tương lai; giữ leading zero.
- **Trung thực thống kê (ADR-013):** hiển thị Z/p-value thô và hiệu chỉnh FDR cho từng rule Pascal; kỳ vọng **không rule nào vượt ngẫu nhiên** (đã thấy ở §2). Nếu đúng như vậy, vẫn giữ rule như một phương pháp dân gian để người dùng đối chiếu, với nhãn "chưa có bằng chứng".
- **Rủi ro 1:** tăng số rule (22 → 26) làm tăng gánh nặng đa kiểm định (Bonferroni khắt khe hơn) — chấp nhận, đã có FDR.
- **Rủi ro 2:** thêm rule mật độ thấp có thể làm ranking Top-K "nhảy" nhiều hơn do `densityWeight` cao → xử lý bằng damper + ablation (S4, S6).
- **Ngoài phạm vi:** biến thể V5/V6, quản lý vốn/gấp thếp (ADR-012).

---

## 6. Trạng thái triển khai (2026-12-14)

| Bước | Trạng thái |
|---|---|
| S1 Hàm lõi + test | ✅ `rules/pascal.rule.ts`, `pascal.rule.spec.ts` |
| S2 Rule Lô/Đề | ✅ `lo_pascal_db_g1`, `lo_pascal_g1_db`, `de_pascal_db_g1` |
| S3 Đề 3 càng | ✅ `de_3cang_pascal`; test đếm tín hiệu 4 → 5 |
| S4 Damper + version | ✅ `getRuleDamper` (0.6), `v1.5.0` |
| S5 Walk-forward + null-calibration | ✅ rule mới nằm trong `heuristics.null-calibration.spec.ts` (pool toàn bộ rule) |
| S6 Ablation ensemble | ✅ xem dưới |
| S7 UI + docs | ✅ nhãn, CHANGELOG 0.13.0, mô tả controller (25 quy tắc) |

**Walk-forward chính thức (7.634 kỳ, non-overlapping):**

| Rule | Khung | Triggers | Hit % | Baseline % | Z | p | p BH |
|---|---|---|---|---|---|---|---|
| lo_pascal_db_g1 | 2 | 2.360 | 63.22 | 63.98 | −0.78 | 0.44 | 0.84 |
| lo_pascal_g1_db | 2 | 2.360 | 64.45 | 63.97 | +0.49 | 0.62 | 0.85 |
| de_pascal_db_g1 | 3 | 1.798 | 4.45 | 5.62 | −2.15 | 0.032 | 0.198 |
| de_3cang_pascal | 1 | 3.419 | 1.75 | 1.63 | +0.59 | 0.56 | 0.85 |

**Ablation ensemble (3.000 kỳ gần nhất, 2018-07 → 2026-12):**

| Bucket | Có Pascal | Không Pascal | Baseline |
|---|---|---|---|
| Top 3 Lô / 1 ngày | 54.40% | 54.77% | 56.06% |
| Top 3 Lô / 2 ngày | 78.90% | 79.30% | 80.69% |
| Top 2 Đề / 1 ngày | 2.10% | 2.00% | 2.00% |
| Top 2 Đề / 3 ngày | 5.27% | 5.13% | 5.88% |
| Top 2 Đề 3 càng / 1 ngày | 0.27% | 0.27% | 0.20% |

**Kết luận:** như dự đoán, Pascal không mang lợi thế thống kê; rule được giữ ở trạng thái tham khảo với damper 0.6.
**Phát hiện phụ cần theo dõi:** cả hai cấu hình đều có Top 3 Lô (khung 1–2 ngày) thấp hơn baseline (p = 0.013–0.157). Cần kiểm tra baseline cho Top-K Lô khi bộ chọn đã lọc Lô gan/ưu tiên số khác nhau (có thể là phụ thuộc giữa các số trong cùng bảng 27 giải hoặc sai lệch mô hình null) — đề xuất thêm vào P1 của `cp_danh_gia_...`.
