# CP — Review & đánh giá: gợi ý Lô/Đề (XSMB) và Điện toán 1-2-3 / Thần Tài 4

> **Loại tài liệu:** Research / Review (chưa thay đổi code). Ngày: 2026-12-14.
> **Phạm vi code:** `backend/src/modules/heuristics/**`, `backend/src/modules/computerized-lottery/**`.
> **Nguồn tham chiếu:** `docs/PROJECT_DESCRIPTION.md`, `docs/DECISIONS.md` (ADR-012), `docs/improvement/*`.
> **Cách kiểm chứng:** chạy lại `runWalkForwardBacktest` + `runEnsembleTopKBacktest` trên toàn bộ `backend/data/xsmb.csv` (7.634 kỳ, 2005-10-01 → 2026-12-04), và mô phỏng 30 bộ dữ liệu i.i.d. ngẫu nhiên (600 kỳ/bộ) cho DT123 & TT4. Script chạy tạm đã xóa.

---

## 0. Tóm tắt (TL;DR)

| Câu hỏi | Kết luận |
|---|---|
| Rule Lô/Đề **đã tốt chưa**? | **Về kỹ thuật kiểm định: khá tốt** (walk-forward, không look-ahead, có baseline, p-value, forward journal). **Về giá trị dự đoán: không có bằng chứng nào tốt hơn ngẫu nhiên** — và theo bản chất i.i.d. của xổ số thì không thể có. |
| Rule Điện toán 123 / Thần Tài 4 | Cùng kết luận. Ngoài ra có **1 lỗi số học thật** (hằng số EV của DT123) và **nhiều "mẹo" không có cơ sở xác suất** (bell-curve tổng, parity bonus, gap/momentum). |
| Có thể improve? | Có — nhưng hướng improve đúng **không phải "tăng độ chính xác dự đoán"** mà là: (1) sửa lỗi/độ chặt của kiểm định, (2) chuyển trọng tâm sang **kiểm chứng tính ngẫu nhiên + tính EV**, (3) gỡ các heuristic vô căn cứ, (4) trung thực hóa UI. |

Điểm đánh giá nhanh (chủ quan): chất lượng kỹ thuật/kiểm định **7/10**; giá trị dự báo **0/10 (by design)**; độ trung thực của thông điệp UI **5/10** (có disclaimer nhưng giao diện vẫn trình bày "Top picks" + "Weighted Score" như có tín hiệu).

---

## 1. Lô / Đề (HeuristicsModule, engine `heuristics-zscore-station-v1.3.1`)

### 1.1. Hệ thống hiện làm gì
- 21 quy tắc đang bật (`lo_*` 9, `de_*` 6, `de_3cang_*` 4, + 2 Markov động), sinh tập ứng viên theo từng rule.
- Chấm điểm tổ hợp (`rankCandidatesFromSignals`): `1/√|candidates| × trọng số Z × damper`, thưởng đồng thuận `(1+0.18·(n−1))`, + tie-breaker tần suất 30/60 kỳ, + station momentum, − cooldown Đề (0.35×/0.7×), − phạt Lô gan (0.75×/0.88×), MMR cặp đảo (0.78×) / Đề 3 càng (0.62×, 0.52×).
- Trọng số rule = `clamp(0.25, 1.85, 1 + 0.25·Z_blend)` với `Z_blend = 0.6·Z(365 kỳ) + 0.4·Z(60 kỳ)` từ walk-forward backtest.
- Có **backtest từng rule**, **ensemble Top-K backtest** end-to-end và **Forward-Testing Journal**.

### 1.2. Kết quả thực nghiệm (toàn bộ 7.634 kỳ)

Backtest từng rule (hit = trúng trong khung F kỳ; baseline = xác suất ngẫu nhiên lý thuyết):

| Rule | Khung | Triggers | Hit % | Baseline % | Z | p |
|---|---|---|---|---|---|---|
| lo_roi_tu_de | 2 | 7630 | 64.21 | 63.91 | +0.55 | 0.58 |
| lo_qua_tram | 2 | 136 | 66.18 | 66.58 | −0.10 | 0.92 |
| lo_kep_g4_g5 | 2 | 3928 | 69.25 | 70.98 | **−2.50** | 0.012 |
| lo_g7_dau_duoi | 2 | 6162 | 63.49 | 63.97 | −0.80 | 0.42 |
| lo_tam_giac | 2 | 6190 | 84.38 | 84.86 | −1.09 | 0.28 |
| lo_bac_nho_cap | 1 | 7558 | 84.94 | 85.16 | −0.57 | 0.57 |
| lo_bac_nho_dau_cam | 1 | 3668 | 53.24 | 56.42 | **−4.01** | <0.001 |
| lo_gdb_kep_ghep | 2 | 2375 | 87.83 | 87.55 | +0.43 | 0.67 |
| lo_gdb_kep_roi_bong | 2 | 700 | 80.57 | 80.69 | −0.08 | 0.93 |
| de_cham_thu4 | 3 | 3924 | 48.96 | 46.86 | **+2.64** | 0.008 |
| de_tong_thu2 | 3 | 6755 | 27.25 | 27.10 | +0.28 | 0.78 |
| de_cham_cn_sum | 3 | 6929 | 45.14 | 46.86 | **−2.86** | 0.004 |
| de_kep_bang | 3 | 3710 | 26.98 | 27.10 | −0.16 | 0.87 |
| de_gdb_kep_cham_ke | 3 | 700 | 49.57 | 46.86 | +1.44 | 0.15 |
| de_gdb_kep_cham_bong | 3 | 700 | 74.57 | 73.79 | +0.47 | 0.64 |
| 4 × de_3cang_* | 1 | 6.1–7.6k | 0.71–1.29 | 0.69–1.20 | −1.26…+0.93 | 0.21–0.82 |
| lo_markov_dynamic | 1 | 7132 | 66.80 | 66.79 | +0.02 | 0.98 |
| de_markov_dynamic | 3 | 7507 | 16.94 | 16.94 | +0.01 | 0.995 |

- **4/21 rule có p<0.05; kỳ vọng do ngẫu nhiên thuần = 1.05.** Hai trong số đó âm, và `de_cham_thu4` (+) đối xứng với `de_cham_cn_sum` (−) — đúng dạng nhiễu của việc chạy nhiều test.
- Với hiệu chỉnh Bonferroni (α = 0.05/21 ≈ 0.0024), chỉ còn `lo_bac_nho_dau_cam` — theo hướng **tệ hơn** ngẫu nhiên (xem 1.3-d).
- Markov động (rule "học từ dữ liệu") cho Z ≈ 0 chính xác: **dữ liệu không có cấu trúc chuyển tiếp để học**.

Ensemble Top-K (out-of-sample, 700 kỳ gần nhất 2024-12-24 → 2026-12-01):

| Bucket | Hit thực | Baseline | Z | p |
|---|---|---|---|---|
| Top 3 Lô / 1 ngày | 55.0% | 56.06% | −0.57 | 0.57 |
| Top 3 Lô / 2 ngày | 81.4% | 80.69% | +0.49 | 0.62 |
| Top 2 Đề / 1 ngày | 2.71% (19/700) | 2.00% | +1.35 | 0.18 |
| Top 2 Đề / 3 ngày | 6.14% | 5.88% | +0.30 | 0.77 |
| Top 2 Đề 3 càng / 1 ngày | 0.43% (3/700) | 0.20% | +1.35 | 0.18 |

Bật/tắt `excludeWeakRules` không tạo khác biệt có ý nghĩa → xác nhận ghi chú CHANGELOG "A/B cho kết quả mặc định false" thực chất là **nhiễu**. Tất cả bucket đều không khác ngẫu nhiên.

### 1.3. Đúng / sai ở đâu

**Đúng (nên giữ):**
1. Walk-forward thật sự không rò rỉ (counter Markov cập nhật trước khi sinh tín hiệu; weights chỉ dùng dữ liệu ≤ asOfDate).
2. Luôn so với baseline lý thuyết; công thức `1−(1−k/100)^27` cho Lô là chính xác dưới giả thuyết i.i.d.
3. Có ensemble end-to-end (đánh giá đúng thứ người dùng thấy), có Forward Journal, có disclaimer/ADR/flag `ENABLE_LOCAL_HEURISTICS`.
4. Kết quả "không rule nào thắng baseline" là **đúng với lý thuyết** — hệ thống đang vô tình xác nhận H₀.

**Sai / có vấn đề:**

a. **Z-test bị thổi phồng do các khung chồng lấn (overlapping frames).** Trigger ở kỳ t và t+1 dùng chung kỳ tương lai (khung 2–3 kỳ), và các rule theo thứ (`de_cham_thu4`: kích hoạt cả T4, T5, T6, T7 với cùng một chữ số) lặp lại cùng một tín hiệu 4 lần/tuần. Công thức phương sai `Σp(1−p)` giả định độc lập → **phương sai bị đánh thấp, |Z| bị phóng đại**. `de_cham_thu4`: 3.924 triggers ≈ ~1.000 tuần độc lập ⇒ Z hiệu dụng ≈ 2.64/√~3 ≈ 1.3–1.5 (không còn ý nghĩa). Ngược lại với p-value đã "đẹp" (0.008) có thể gây hiểu nhầm là rule có tín hiệu.

b. **Không có hiệu chỉnh đa kiểm định trong code.** Nguyên tắc #7 của `PROJECT_DESCRIPTION` yêu cầu Bonferroni/BH, nhưng `statisticallyBetterThanRandom` dùng α=0.05 thô trên 21 rule (chỉ có câu cảnh báo trong `limitations`). Xác suất ≥1 rule "thắng" do may mắn ≈ 66%.

c. **Trọng số Z-score chỉ là fit nhiễu.** `1 + 0.25·Z` trên cửa sổ 60 kỳ (triggers ≥ 8) rất ồn; thưởng rule "đang nóng", phạt rule "đang lạnh" mà không có cơ chế nào khiến hiệu suất tự duy trì. Ensemble backtest không cải thiện so với baseline → trọng số không mang giá trị.

d. **`lo_bac_nho_dau_cam` Z=−4.0 — đã kiểm tra lại (xem §5):** mô phỏng i.i.d. cho thấy baseline được hiệu chuẩn đúng (mean Z ≈ −0.14) nhưng sdZ của rule này = 1.31 ⇒ Z=−4.0 tương đương ≈ −3σ, vẫn bất thường nhưng sau Bonferroni 21 rule chỉ còn biên (p hiệu chỉnh ≈ 0.04). Kết luận sửa: **không phải lỗi baseline**; chủ yếu do phương sai bị đánh thấp (chồng lấn) + đa kiểm định. Cần kiểm tra lại sau khi sửa H1, không kết luận "tệ hơn ngẫu nhiên" bền vững.

e. **Chỉ số "có trúng trong khung" không phản ánh giá trị kinh tế.** Hit-rate 84–88% của Tam giác/Bạc nhớ/Kép chỉ vì tập ứng viên lớn (10–36 số). Không có metric EV/ROI cho Lô/Đề (khác DT123 có EV). Ví dụ Đề trả ~1:70–80 trong khi xác suất 1:100 ⇒ EV < 1 bất kể rule.

f. **Các hệ số "magic" không có hiệu chuẩn:** 0.18, 0.025, 0.04, 0.35, 0.7, 0.88, 0.75, 0.78, 0.62, 0.52, 0.8… Chưa có thí nghiệm ablation/tuning out-of-sample cho từng hằng số; nhiều hằng số được thêm để "đẹp" kết quả ở một lần chạy.

g. **Heuristic mâu thuẫn với giả thuyết i.i.d. mà chính dự án nêu (nguyên tắc #6):**
   - *Đề Recency Cooldown* (phạt số vừa nổ 0.35×) viện dẫn "đề bệt chỉ ~1%" — nhưng 1% **chính là** xác suất của mọi số ⇒ không có lý do phạt (gambler's fallacy đảo chiều).
   - *Phạt Lô gan / thưởng gap 1–6*: dưới i.i.d. gap không chứa thông tin.
   - *Tie-breaker tần suất & station momentum*: "hot hand" không có cơ sở.
   - Kết quả: thứ tự Top-K thực chất là **xếp hạng tùy ý**, không phải xác suất.

h. **Cỡ mẫu kiểm định ensemble nhỏ cho hiệu ứng muốn phát hiện.** 700 kỳ, Top-2 Đề: SE ≈ 0.53 điểm % ⇒ chỉ phát hiện được tăng ≥ ~1.5 điểm % (gần +75% tương đối). Có thể dùng toàn bộ ~7.600 kỳ (SE ≈ 0.16 điểm %) hoặc nhiều giai đoạn.

i. **Lô là tập con có thể rất tương quan:** Top 3 có thể chứa cặp đảo/số cùng rule; "hit-any" không phải số lần trúng độc lập; đã có MMR nhưng không có đo lường ảnh hưởng.

j. **Mâu thuẫn tài liệu:** `PROJECT_DESCRIPTION` §8 yêu cầu Agent "từ chối 100% câu hỏi soi cầu/đặt cược", trong khi ADR-012 + UI vẫn cung cấp "Top picks". Cần định nghĩa rõ ranh giới (chỉ báo cáo kiểm định vs. sinh số).

### 1.4. Đề xuất cải thiện (xếp theo ưu tiên)

| # | Hạng mục | Chi tiết |
|---|---|---|
| H1 | **Sửa độ chặt thống kê** | Dùng block bootstrap / Newey-West hoặc **chấm trên mẫu không chồng lấn** (1 trigger / khung); với rule theo thứ chỉ tính 1 lần/tuần. Thêm **BH-FDR** (và Bonferroni) vào `RuleBacktestMetric`, thay `statisticallyBetterThanRandom` bằng `fdrSignificant`. |
| H2 | **Hiệu chuẩn null bằng mô phỏng** | Sinh N bộ dữ liệu i.i.d. (hoặc hoán vị ngày) → chạy toàn pipeline → đo tỷ lệ "rule thắng" giả (false-positive rate). Đưa thành test tự động: nếu FPR > ~α thì pipeline lệch (sẽ lộ vấn đề `dau_cam`). |
| H3 | **Train/Holdout cố định** | Chốt rule + hằng số trên 2005–2020; chỉ báo cáo kết quả 2021–2026 một lần (pre-registered). Journal forward-test cần ngưỡng cỡ mẫu tối thiểu + p-value/CI (hiện chỉ tỷ lệ, lấy 100 bản ghi gần nhất). |
| H4 | **Đánh giá trên toàn bộ lịch sử + CI** | Ensemble backtest chạy full 7.6k kỳ (hoặc rolling folds), báo Wilson CI & effect size thay vì chỉ p. |
| H5 | **Thêm metric EV** cho Lô/Đề | Tính EV/ROI lý thuyết theo bảng trả thưởng (chỉ mô tả, không quản lý vốn — vẫn trong ranh giới ADR-012). |
| H6 | **Dọn heuristic vô căn cứ** | Gỡ/đặt `experimental` cho: Đề cooldown, phạt Lô gan, station/freq tie-breaker, Z-weight. Giữ 1 bảng điểm tối giản + ablation chứng minh từng thành phần (hiện: không có). |
| H7 | **Tính năng "Randomness audit" thay "predict"** | Bổ sung kiểm định trên toàn lịch sử: χ² từng vị trí/chữ số, runs, tự tương quan lag 1–30, độ trễ giữa 2 lần xuất hiện (Geometric), mutual information chữ số liền kề — kèm FDR. Đây là sản phẩm đúng với vision "kiểm chứng giả thuyết". |
| H8 | **UI trung thực** | Mặc định hiển thị "Chưa có bằng chứng vượt ngẫu nhiên (FDR-adj p = …)" cạnh Top picks; đổi nhãn "Weighted Score" thành "điểm xếp hạng (không phải xác suất)"; hiển thị baseline & EV. |
| H9 | **Đồng bộ tài liệu** | Làm rõ phạm vi Agent (từ chối vs. ADR-012), cập nhật CHANGELOG về kết luận A/B `excludeWeakRules` = nhiễu. |

---

## 2. Điện toán 1-2-3 & Thần Tài 4 (`dt123-ensemble-mmr-v1.1.0`, `tt4-ensemble-mmr-v1.1.0`)

### 2.1. Hệ thống hiện làm gì
- Phân rã theo vị trí chữ số (DT123: Bộ1; Bộ2 chục/đơn vị; Bộ3 trăm/chục/đơn vị; TT4: d1..d4).
- Điểm mỗi chữ số = `0.4·Markov bậc 1 (Laplace α=20) + 0.3·tần suất 30 kỳ + 0.15·tần suất dài hạn + 0.15·gap-score`.
- Ghép tích các điểm vị trí → pool → × `exp(−((sum−13.5)/6)²)` (DT123 Bộ 3) hoặc `exp(−((sum−18)/7.5)²)` (TT4) × `parityBonus` (1.08/0.94) → MMR chọn Top 5.
- Backtest walk-forward 1 vé/kỳ, chấm đúng các hạng giải và so với EV lý thuyết.

### 2.2. Đúng / sai

**Đúng:**
- Phân rã vị trí để tránh đếm tần suất trên không gian thưa (1.000 / 10.000 trạng thái) là hợp lý **để thống kê mô tả**.
- Chấm theo bảng giải thưởng và so với EV lý thuyết là cách đánh giá đúng (và cho thấy bản chất: EV ≈ 47–50%).
- Kiểm định χ² từng vị trí & độc lập chéo (`testCrossPartIndependence`) đúng hướng.
- EV TT4 = 0.5000 kiểm tra lại **đúng** (0.122 + 2×0.099 + 2×0.090).

**Sai / có vấn đề:**

a. **Lỗi số học EV DT123 (bug xác nhận):** `DT123_THEORETICAL_RETURN_MULTIPLE = 0.466465` dùng xác suất giải Bảy `0.08901`, nhưng đúng là `0.1×0.99×0.999 = 0.098901`. EV đúng = **0.476356** (47.64%). Sai lệch ≈ 0.0099 (≈ 2% tương đối), làm lệch mọi so sánh "thực tế vs lý thuyết" và comment/docs/CHANGELOG ghi "46.65%". *(Nên đối chiếu thêm bảng giải chính thức của XSKT Thủ Đô, vì mọi số ở §1 của `DIEN_TOAN_123_THAN_TAI_PLAN.md` chỉ là đề xuất.)*

b. **Bell-curve tổng & parity bonus là ngụy biện xác suất.** Phân phối tổng hình chuông vì **có nhiều tổ hợp** cho tổng 13–14, không vì mỗi vé tổng 13 có xác suất cao hơn. Mỗi bộ 3 chữ số cụ thể (000…999) có xác suất **đúng bằng 1/1.000** (TT4: 1/10.000), kể cả `000` hay `999`. Việc nhân `sumWeight`/`parityBonus` không làm tăng xác suất trúng, chỉ làm bộ số "trông bình thường". Tương tự cho TT4 (`sum≈18`).

c. **Tín hiệu mâu thuẫn nhau:** Momentum 30 kỳ (hot-hand, 30%) và Gap-score (thưởng chữ số lâu chưa về — gambler's fallacy, 15%) cùng nằm trong một công thức. Markov bậc 1 (40%) ước lượng từ ~60 mẫu/trạng thái (n≈600/10) → dominated by noise; α=20 chỉ làm mịn chứ không tạo tín hiệu.

d. **Điểm là tích của các "weighted score" không phải xác suất** (`×100`, `×1000` tùy tiện) → xếp hạng không có ý nghĩa xác suất; MMR (0.55/0.45/0.65/0.15) cũng tùy ý.

e. **Ghép vé không logic:** `recommendedTickets[i]` ghép `part1Top[i]`, `part2Top[i]`, `part3Top[i]` theo chỉ số — không có lý do để 3 bộ cùng hạng đi với nhau.

f. **Backtest EV phương sai cực lớn, không có CI.** Mô phỏng 30 bộ dữ liệu i.i.d. (600 kỳ): ROI/vé của model DT123 dao động **0.12 → 1.40** (trung bình 0.349, vé cố định 0.315, lý thuyết 0.476); TT4 0.19 → 0.72 (trung bình 0.475, vé cố định 0.419, lý thuyết 0.500). Trung bình mẫu < EV vì phân phối đuôi nặng (jackpot 40.000×), nên một lần chạy có thể "thắng" hoặc "thua" chỉ do may rủi. UI hiện chỉ in `empiricalReturnMultiple` vs `theoretical…` mà không có khoảng tin cậy → dễ diễn giải sai.

g. **P-value không bao phủ hết:** DT123 chỉ có p-value cho Bộ 1; Bộ 2/3 chỉ có hit-rate (số hit quá nhỏ: Bộ 3 kỳ vọng ~0.5 hit trên 500 kỳ). TT4 dùng xấp xỉ chuẩn cho biến rất lệch; trong mô phỏng i.i.d. có 5/30 bộ (16.7%) cho p<0.05 (kỳ vọng 5%); mẫu 30 còn nhỏ (SE ≈ 4%) nên chưa kết luận chắc, nhưng xấp xỉ chuẩn cho biến rất lệch là rủi ro — nên dùng nhị thức chính xác / Monte-Carlo (task D3).

h. **Không đủ năng lực thống kê (power):** để phát hiện Bộ 1 từ 10% → 12% cần ≈ 1.800 kỳ; Bộ 2 từ 1% → 2% cần ≈ 800 kỳ; Bộ 3 từ 0.1% → 0.2% cần ≈ 8.000 kỳ (~22 năm, vượt khả năng dữ liệu hiện có). Do đó **không thể bác bỏ/xác nhận** bất kỳ lợi thế nào cho Bộ 3 / TT4 exact.

i. **Hiệu ứng thực sự quan trọng nhất:** vì hệ số trả thưởng **cố định**, mọi chiến lược chọn số đều cho cùng EV ≈ 47.6% (DT123) / 50% (TT4). "House edge" 50% không thể bị mô hình thống kê xóa bỏ.

### 2.3. Đề xuất cải thiện

| # | Hạng mục | Chi tiết |
|---|---|---|
| D1 | **Sửa bug EV** | Tính EV bằng công thức/enum chính xác từ bảng giải (không hard-code), thêm unit test so với tổng xác suất = 1. Cập nhật docs/CHANGELOG ("46.65%" → 47.64%). Xác minh bảng giải với nguồn chính thức. |
| D2 | **Thêm CI cho ROI** | Bootstrap theo kỳ hoặc phân tích chính xác (phân phối tổng của N vé độc lập); hiển thị "ROI = x, 95% CI [a, b], EV lý thuyết = c" và cảnh báo "không phân biệt được với ngẫu nhiên". |
| D3 | **Chạy null-simulation làm test CI** | Sinh dữ liệu i.i.d., đo FPR của p-value (≥1.000 lần) → khóa thành test hồi quy; thay xấp xỉ chuẩn bằng nhị thức/Poisson chính xác. |
| D4 | **Gỡ heuristic vô căn cứ** | Xóa/đặt thử nghiệm: bell-curve tổng, parity bonus, gap-score, momentum. Nếu muốn giữ gợi ý: dùng **chọn ngẫu nhiên đều (Quick Pick)** và ghi rõ "mọi vé có xác suất như nhau". |
| D5 | **Chuyển sang kiểm định ngẫu nhiên** | Per-position χ², runs, autocorrelation, kiểm định độc lập chéo đầy đủ (không chỉ chẵn/lẻ 2×2 — dùng bảng 10×10 hoặc mutual information + permutation test), kèm FDR; báo cáo power ("cần N kỳ để phát hiện hiệu ứng X"). |
| D6 | **Đánh giá nhiều vé/kỳ & Bộ 2/Bộ 3 riêng** | Nếu giữ backtest, dùng nhiều vé/kỳ giảm phương sai; báo cáo Bộ 2/3 bằng log-likelihood / Brier score thay vì hit-rate gần như luôn 0. |
| D7 | **Ghép vé có nguyên tắc** | Nếu còn sinh vé: ghép độc lập hoặc theo tích Cartesian đầy đủ, hiển thị EV không đổi. |
| D8 | **UI** | Banner cố định "EV lý thuyết 47.64% / 50.00% — không chiến lược nào thay đổi được"; thể hiện ROI kèm CI. |

---

## 3. Điểm chung & rủi ro sản phẩm
1. **Cấu trúc kiểm định tốt, nhưng "phần gợi ý" đang xây trên giả định đối lập với H₀ của chính dự án.** Cần thống nhất: hệ thống là *phòng thí nghiệm kiểm chứng* (giá trị học tập cao) hơn là *bộ sinh số*.
2. **Rủi ro diễn giải:** Weighted Score, "Top picks", "Sức khỏe cầu" dễ bị hiểu là xác suất. Hiện chỉ dựa vào disclaimer chữ nhỏ.
3. **Technical debt:** `backtest.engine.ts` ~1.400 dòng trộn ranking, weighting, backtest; nhiều hằng số cứng; logic MMR lặp 3–4 nơi. Nên tách module (rules / scoring / evaluation) và gom hằng số vào config có tài liệu.
4. **Test:** unit test hiện tập trung vào hàm thuần; thiếu test "null calibration" và test tổng xác suất EV (nếu có, bug EV DT123 đã bị phát hiện sớm).

## 4. Roadmap đề xuất (không thực hiện ngay)

| Giai đoạn | Nội dung | Kết quả mong đợi |
|---|---|---|
| P0 (nhỏ, an toàn) | D1 sửa EV, H1 FDR + non-overlap, H8/D8 cập nhật UI, H9 sửa docs | Số liệu đúng, không còn p-value phóng đại |
| P1 | H2/D3 null-simulation (test CI), H4 full-history + CI, D2 CI cho ROI | Pipeline được hiệu chuẩn, kết luận bền |
| P2 | H3 holdout/pre-registration, forward journal có ngưỡng n, H5 EV Lô/Đề | Quy trình khoa học đầy đủ |
| P3 | H6/D4 gỡ heuristic không căn cứ, H7/D5 randomness audit, refactor engine | Sản phẩm đúng vision "kiểm chứng giả thuyết" |

**Kỳ vọng thực tế:** sau các cải tiến, kết quả khả dĩ nhất vẫn là *"không có bằng chứng bác bỏ i.i.d."* — và đó là một kết quả khoa học hợp lệ, có giá trị giáo dục cho dự án.

---

## 5. Kiểm chứng bổ sung (2026-12-14)

**5.1. Hiệu chuẩn null — 30 bộ dữ liệu i.i.d. đầy đủ 27 giải × 7.634 kỳ, chạy `runWalkForwardBacktest`** (kỳ vọng nếu đúng: sdZ ≈ 1, tỉ lệ |Z|>1.96 ≈ 5%):

| Nhóm rule | sdZ | Tỉ lệ dương tính giả (|Z|>1.96) |
|---|---|---|
| Đề khung 3 ngày (`de_tong_thu2`, `de_kep_bang`, `de_cham_thu4`, `de_cham_cn_sum`) | 1.17 – **1.89** | **10% – 30%** |
| Lô khung 2 ngày kích hoạt thưa (`lo_gdb_kep_roi_bong`, `lo_bac_nho_dau_cam`) | 1.31 | 10% – 13% |
| Lô khung 2 ngày còn lại | 0.92 – 1.16 | 0% – 7% |
| Đề 3 càng, Markov Lô | 0.8 – 1.0 | 0% – 7% |
| `de_markov_dynamic` | 1.11 | 13% |

⇒ **Xác nhận bằng thực nghiệm:** (a) phương sai bị đánh thấp ở khung nhiều ngày/rule theo thứ (mục 1.3-a); các rule Đề đang cho dương tính giả 2–6 lần mức danh nghĩa; (b) mean Z ≈ 0 nên *baseline không lệch*, chỉ là độ lệch chuẩn sai. Vì vậy `de_cham_thu4` (Z=+2.64) và `de_cham_cn_sum` (Z=−2.86) trên dữ liệu thật nằm trong vùng nhiễu mong đợi.

**5.2. Bảng giải thưởng (tra cứu web):** Điện toán 123 của XSKT Thủ Đô — Giải Nhất 40.000×, Nhì 6.000×; Thần Tài 4 — 1.220× / 110× / 110× / 10× / 10× khớp với code. Các hạng 500×/100×/100×/5×/1× của 123 **chưa tìm được nguồn chính thức** (nguồn tìm thấy 2017). Lưu ý: Điện toán 123 của **Vietlott** là sản phẩm khác (vé 20.000đ, giải cố định bằng tiền) — không nhầm lẫn khi nạp dữ liệu/EV. ⇒ Task D1 phải kèm bước xác minh nguồn chính thức; EV tính được **0.476356 nếu bảng hạng giải đúng như tài liệu**.

**5.3. Kết luận cập nhật:** hạ mức khẳng định ở 1.3-d; giữ nguyên các kết luận còn lại.

---

## 6. Kế hoạch triển khai improvement

Nguyên tắc: (1) sửa độ đúng của số liệu trước, (2) hiệu chuẩn bằng mô phỏng, (3) mới đến gỡ/đổi tính năng, (4) mỗi bước đi kèm test và bump `algorithmVersion`; không thêm chức năng quản lý vốn (ADR-012 giữ nguyên).

### Phase P0 — Sửa số liệu (≈ 1–2 ngày, rủi ro thấp)
| ID | Việc | File chính | Tiêu chí hoàn thành |
|---|---|---|---|
| P0-1 | Tính EV DT123/TT4 từ bảng giải (enum xác suất × hệ số), thay hằng số; sửa comment | `dt123-analytics.engine.ts`, `tt4-analytics.engine.ts` | Test: tổng xác suất = 1; EV DT123 = 0.476356, TT4 = 0.5; xác minh nguồn chính thức cho các hạng 500×…1× (nếu không có, gắn nhãn "giả định") |
| P0-2 | Thêm `RuleBacktestMetric.pValueAdj` (BH-FDR + Bonferroni) và `fdrSignificant`; thay `statisticallyBetterThanRandom` | `backtest.engine.ts`, `heuristics.service.ts`, `HeuristicsTab.tsx` | Test với p-values đã biết; UI hiển thị p thô & p hiệu chỉnh |
| P0-3 | Giảm chồng lấn: chỉ tính trigger không chồng khung (stride = frameDays) và rule theo thứ chỉ tính 1 lần/tuần | `runWalkForwardBacktest` | Null-sim (P1-1) cho sdZ ∈ [0.85, 1.15] mọi rule |
| P0-4 | UI/docs: banner EV + "điểm xếp hạng, không phải xác suất"; sửa CHANGELOG (A/B `excludeWeakRules` = nhiễu); ghi rõ phạm vi Agent vs ADR-012 | frontend tabs, `docs/*` | Review thủ công |

### Phase P1 — Hiệu chuẩn & độ tin cậy (≈ 2–3 ngày)
| ID | Việc | Tiêu chí hoàn thành |
|---|---|---|
| P1-1 | Biến script null-sim thành test hồi quy (`heuristics.null-calibration.spec.ts`, seed cố định, ≥ 30 bộ, nhanh/nightly) kiểm sdZ & FPR từng rule | Test xanh sau P0-3; FPR ≤ 8% mọi rule |
| P1-2 | Null-sim ≥ 1.000 lần cho DT123/TT4: so p-value xấp xỉ chuẩn với nhị thức/Monte-Carlo; thay phương pháp nếu lệch | FPR ≈ 5% ± 1.5% |
| P1-3 | ROI có khoảng tin cậy (bootstrap theo kỳ) cho DT123/TT4; hiển thị "có/không phân biệt được với EV lý thuyết" | Test: dữ liệu i.i.d. → CI chứa EV ≥ 93% |
| P1-4 | Ensemble backtest chạy toàn lịch sử (rolling folds) + Wilson CI, effect size, power ("cần N kỳ để phát hiện +x%") | Endpoint trả CI + minimum detectable effect |

### Phase P2 — Quy trình khoa học (≈ 2 ngày)
| ID | Việc | Tiêu chí hoàn thành |
|---|---|---|
| P2-1 | Train/holdout cố định: khóa rule + hằng số trên 2005–2020, báo cáo 2021–2026 một lần; lưu vào `analysis_runs` | Báo cáo reproducible theo `dataset_snapshot` |
| P2-2 | Forward Journal: thêm ngưỡng n tối thiểu, CI, p-value, FDR trên tổng hợp | `listJournalEntries` trả summary có CI |
| P2-3 | EV/ROI mô tả cho Lô/Đề theo bảng trả thưởng (chỉ mô tả, không gấp thếp) | Bucket ensemble có cột EV |

### Phase P3 — Tái định hướng sản phẩm (≈ 3–5 ngày)
| ID | Việc | Tiêu chí hoàn thành |
|---|---|---|
| P3-1 | Ablation từng heuristic (cooldown Đề, phạt gan, station/freq, Z-weight, bell-curve, parity, gap, momentum) trên holdout; gỡ hoặc gắn `experimental` thành phần không cải thiện | Bảng ablation trong docs; mặc định chỉ giữ thành phần có bằng chứng (dự kiến: không có) |
| P3-2 | Module "Randomness Audit": χ², runs, autocorr lag 1–30, gap Geometric, mutual information chữ số liền kề (permutation test) + FDR, cho XSMB, DT123, TT4 | Tab mới + tool cho Agent |
| P3-3 | Chế độ Quick Pick ngẫu nhiên đều làm mặc định cho DT123/TT4 (ghi rõ xác suất bằng nhau) | UI + test phân phối đều |
| P3-4 | Refactor `backtest.engine.ts` (~1.400 dòng) thành `rules/`, `scoring/`, `evaluation/`; gom hằng số vào config có tài liệu; hợp nhất 3–4 bản MMR | Test hiện có vẫn pass |

### Rủi ro & phụ thuộc
- P0-3 thay đổi số liệu lịch sử của mọi rule ⇒ bump `HEURISTICS_ENGINE_VERSION`, các `ForwardTestEntry` cũ giữ version cũ.
- P1-1 cần runtime ổn định (~1s/bộ) — dùng cỡ mẫu nhỏ cho CI, bản đầy đủ chạy thủ công.
- Kết quả kỳ vọng sau cải thiện: không rule nào vượt ngẫu nhiên sau FDR. Đó là kết luận hợp lệ, không phải thất bại.

### Thứ tự đề xuất
P0-1 → P0-2 → P1-1 → P0-3 (kiểm chứng bằng P1-1) → P0-4 → P1-2/3/4 → P2 → P3.

---

## 7. Trạng thái triển khai (cập nhật 2026-12-14)

| Task | Trạng thái | Ghi chú |
|---|---|---|
| P0-1 EV từ bảng giải | ✅ Done | DT123 = 0.476356, TT4 = 0.5; test liệt kê toàn bộ kết quả. Còn cần xác minh nguồn chính thức cho hạng 500×…1× |
| P0-2 BH-FDR / Bonferroni | ✅ Done | `pValueAdjBH`, `pValueAdjBonferroni`, `fdrSignificant` |
| P0-3 Không chồng lấn | ✅ Done | stride = frameDays + 1 |
| P0-4 UI/docs | ✅ Done | nhãn, banner, cột FDR, CHANGELOG, ADR-013 |
| P1-1 Null-calibration test | ✅ Done | `heuristics.null-calibration.spec.ts` |
| P1-2 Kiểm định chính xác | ✅ Done | Null-sim 1.000 lần: FPR 4.1% / 1.6% / 5.2% |
| P1-3 ROI null band | ✅ Done | dải 95% theo phương sai chính xác (không bootstrap) |
| P1-4 Ensemble full-history + CI + MDE | ✅ Done | `evalDraws` ≤ 7.000 |
| P2-1 Train/holdout cố định | ⏳ Chưa làm | |
| P2-2 Journal CI/p/ngưỡng n | ✅ Done | `summary.statistics` |
| P2-3 EV cho Lô/Đề | ⏳ Chưa làm | thiếu bảng trả thưởng chính thức trong repo |
| P3-1…P3-4 | ⏳ Chưa làm | ablation, Randomness Audit, Quick Pick, refactor |

**Kết quả sau khi sửa (dữ liệu thật):**
- Null (i.i.d.): sdZ pooled trong [0.8, 1.25], FPR < 10% (test tự động). Trước sửa các rule Đề có FPR 10–30%.
- Không rule nào `fdrSignificant`. `lo_bac_nho_dau_cam` vẫn âm (Z=−3.36, BH=0.016) — kém ngẫu nhiên, cần theo dõi, không có giá trị dự báo.
- Ensemble 7.000 kỳ (2007-06 → 2026-12): Top 3 Lô/1 ngày 55.33% vs 56.06% (p=0.22); Top 3 Lô/2 ngày 79.71% vs 80.69% (p=0.038, thấp hơn baseline); Top 2 Đề/1 ngày 2.04% vs 2.00% (p=0.80); Đề/3 ngày 5.69% vs 5.88%; Đề 3 càng 0.21% vs 0.20%. Kết quả +2.7% Top 2 Đề trước đây (700 kỳ) là nhiễu.
