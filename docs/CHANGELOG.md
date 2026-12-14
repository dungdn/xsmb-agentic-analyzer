# Changelog

Các thay đổi đáng chú ý của dự án được ghi tại đây.

Định dạng dựa trên Keep a Changelog; version theo Semantic Versioning khi dự án có release.

## [0.13.0] - 2026-12-14

### Added (Cầu Pascal GĐB + G1 cho Lô / Đề / Đề 3 càng)
- Hàm lõi `buildPascalTriangle`, `pascalFromDbG1` (`rules/pascal.rule.ts`): nối GĐB + G1, cộng 2 số liền kề (mod 10) tới khi còn 2 chữ số; giữ số 0 đứng đầu, bỏ qua đầu vào sai định dạng.
- 4 rule mới (tổng **25 quy tắc**): `lo_pascal_db_g1`, `lo_pascal_g1_db` (Lô, khung 2 ngày), `de_pascal_db_g1` (Đề AB–BA, khung 3 ngày), `de_3cang_pascal` (càng = chữ số của hàng 3 số, ghép top Đề).
- `getRuleDamper`: gom hệ số giảm trọng số (Markov Đề 0.8, Pascal 0.6) vì ứng viên chỉ 1–2 số; áp dụng cả Lô/Đề, đa ngày và Đề 3 càng. Engine `heuristics-zscore-station-v1.5.0`.
- UI: nhãn Pascal trong `RULE_LABELS`; tests `pascal.rule.spec.ts` (ví dụ `28649+58553 → 73`).
- **Kết quả backtest (7.634 kỳ, non-overlapping, BH-FDR):** không rule Pascal nào vượt ngẫu nhiên (`de_pascal_db_g1` Z=−2.15, BH=0.198). Ablation ensemble 3.000 kỳ: bật/tắt Pascal không khác biệt có ý nghĩa (Top 2 Đề/1 ngày 2.10% vs 2.00%; Top 3 Lô/2 ngày 78.90% vs 79.30%).

## [0.12.0] - 2026-12-14

### Fixed & Improved (Độ đúng thống kê Lô–Đề & Điện toán — theo `improvement/cp_danh_gia_goi_y_lo_de_va_dien_toan.md`)
- **Sửa EV Điện toán 1-2-3:** kỳ vọng hoàn trả lý thuyết đúng là `47.64%` (xác suất hạng "chỉ trúng Bộ 1" = `0.098901`, trước đây dùng nhầm `0.08901` → `46.65%`). EV của cả DT123 và Thần Tài 4 nay được tính từ bảng giải `DT123_PRIZE_TABLE` / `TT4_PRIZE_TABLE` và kiểm chứng bằng liệt kê toàn bộ 1.000.000 / 10.000 kết quả trong test. Hệ số các hạng `500×…1×` của DT123 vẫn cần đối chiếu nguồn chính thức.
- **Backtest Lô–Đề không chồng lấn khung (`runWalkForwardBacktest`, `nonOverlapping=true` mặc định):** trigger của mỗi rule cách nhau ≥ `frameDays + 1` kỳ. Trước đó phương sai bị đánh thấp (sdZ rule Đề tới `1.89`, dương tính giả `10–30%`); nay hiệu chuẩn null cho sdZ ≈ 1.
- **Hiệu chỉnh đa kiểm định:** thêm `pValueAdjBH`, `pValueAdjBonferroni`, `fdrSignificant` cho từng rule; `statisticallyBetterThanRandom` nay bằng `fdrSignificant` (BH-FDR, Z > 0).
- **Kiểm định nhị thức chính xác** (`statistical-tests/math/exact-tests.ts`) thay xấp xỉ chuẩn cho ensemble buckets, DT123 (Bộ 1/2/3 — thêm `part2PValue`, `part3PValue`) và TT4. Null-sim 1.000 lần: FPR `4.1%` (Bộ 1), `1.6%` (Bộ 2), `5.2%` (TT4).
- **Ensemble backtest:** thêm Wilson CI 95% (`hitRateCi95`) và `minDetectableDiff`; `evalDraws` tối đa `7.000` (toàn lịch sử).
- **ROI Điện toán:** thêm `roiNullBand95`, `roiWithinNullBand`, `roiNote` (dải 95% của vé ngẫu nhiên theo phương sai chính xác của bảng giải).
- **Forward Journal:** `summary.statistics` gồm CI95, p-value chính xác, ngưỡng cỡ mẫu tối thiểu (`100` kỳ).
- **UI:** đổi nhãn "Score" → "Điểm xếp hạng (không phải xác suất)", thêm cột p hiệu chỉnh FDR, CI/MDE, banner EV cố định.
- **Tests:** `heuristics.null-calibration.spec.ts` (hiệu chuẩn null i.i.d.), `exact-tests.spec.ts` (EV brute-force, nhị thức chính xác). Engine: `heuristics-zscore-station-v1.4.0`, `dt123/tt4-ensemble-mmr-v1.2.0`.
- **Kết quả sau sửa (dữ liệu thật 7.634 kỳ):** không rule nào vượt ngẫu nhiên sau FDR; ensemble 7.000 kỳ: Top 2 Đề/1 ngày `2.04%` vs baseline `2.00%` (p=0.80).

## [0.11.3] - 2026-12-12

### Added & Improved (Cửa sổ DateRange cho Điện toán 1-2-3 & Thần Tài 4 + Preset 30 ngày cho Lô–Đề)
- **Điện toán 1-2-3 & Thần Tài 4 (`computerized-lottery.service.ts`, `computerized-lottery.controller.ts`):**
  - Mở rộng `GET /api/v1/computerized/dt123/suggestions` và `GET /api/v1/computerized/tt4/suggestions` hỗ trợ cửa sổ thống kê `startDate` → `endDate` (tương thích ngược `asOfDate`, kiểm tra tối thiểu 15 kỳ & tự động cảnh báo cỡ mẫu nhỏ khi `< 50` kỳ).
  - Cập nhật [DienToan123Tab.tsx](file:///Users/daniel/projects/ai-agent/xsmb-agentic-analyzer/frontend/src/components/DienToan123Tab.tsx) và [ThanTai4Tab.tsx](file:///Users/daniel/projects/ai-agent/xsmb-agentic-analyzer/frontend/src/components/ThanTai4Tab.tsx) với 2 date picker `start_date` / `end_date` và 5 mốc chọn nhanh (**Toàn bộ (Mặc định)**, **30 ngày**, **60 ngày**, **90 ngày**, **180 ngày**).
- **Lô–Đề (`HeuristicsTab.tsx`, `lo-rules.ts`):** Bổ sung nút chọn nhanh **30 ngày** vào DateRange; tạm comment out `lo_roi_tu_lo` để thử nghiệm A/B.

## [0.11.2] - 2026-12-12

### Fixed & Improved (Sửa lỗi Đề bệt Self-Momentum & Cân bằng Confluence Bonus — `v1.3.1`)
- **Đề Recency Cooldown & Loại bỏ Self-Momentum Leak (`backtest.engine.ts`, `markov-dynamic.rule.ts`):** Bổ sung `computeCurrentDeGapMap` áp dụng phạt mạnh cho con Đề vừa nổ ở kỳ `endDate` (`gap = 0 → 0.35×`, không cộng điểm `recentDeFreq`/`stationDeFreq`), phạt nhẹ Đề mới về `1–3` kỳ gần nhất (`0.70×`), và giảm tự lặp `label === currentState` (`0.55×`) trong `de_markov_dynamic`.
- **Confluence Bonus & Cân bằng Markov Đề:** Bổ sung hệ số thưởng đồng thuận đa cầu (`1 + 0.18 × (confluenceCount - 1)`) cho cả Lô và Đề, cùng hệ số giảm mềm (`0.80×`) cho `de_markov_dynamic` để số đồng thuận 2–3 cầu luôn xếp trên số chỉ có 1 cầu Markov đơn lẻ; bổ sung regression test (`52/52 tests passed`).

## [0.11.1] - 2026-12-12

### Added & Improved (Chọn khoảng ngày `start_date` → `end_date` & Preset 1 / 7 / 14 / 21 ngày)
- **Time-Decayed Multi-Day Rule Confluence (`buildRangeAggregatedSuggestions`):** Nâng cấp mục *"1. Tổng hợp số tham khảo theo ngày quay"* hỗ trợ cả chế độ 1 ngày (`startDate = endDate`, giữ nguyên 100% logic `SINGLE_DAY`) lẫn khoảng nhiều ngày (`MULTI_DAY_DECAY`, tối đa 60 ngày) với trọng số suy giảm hàm mũ theo thời gian (`half-life = max(3, W/2)`), cơ chế **Post-Hit Cooldown** (`0.35×` cho tín hiệu cũ đã nổ trong khung), và bổ sung 2 chỉ số `activeDaysCount` (số kỳ hội tụ) & `windowHits` (số lần đã về trong khung).
- **API `GET /api/v1/heuristics/suggestions` & `POST /journal/snapshot`:** Bổ sung tham số `startDate`, `endDate` (tương thích ngược hoàn toàn với `asOfDate`).
- **UI `HeuristicsTab.tsx`:** Thay ô 1 ngày bằng bộ chọn `start_date` / `end_date` kèm 4 nút chọn nhanh (**1 ngày mặc định**, **7 ngày**, **14 ngày**, **21 ngày**), hiển thị số kỳ hội tụ & số lần về trong khung trên bảng Thống kê nhanh; cập nhật unit tests (**51/51 tests passed**).

## [0.11.0] - 2026-12-11

### Added & Improved (Nâng cấp độ chính xác Lô–Đề–3 Càng `v1.3.0` + End-to-End Top-K Ensemble Backtester)
- **Dual-Window Z-Score Shrinkage (`computeDualWindowZScoreWeights`):** Thay trọng số `diffVsBaseline` thô bằng trọng số chuẩn hóa theo Z-score kết hợp dài hạn 365 ngày (`60%`) và ngắn hạn 60 ngày (`40%`), hỗ trợ tùy chọn loại cứng cầu đang âm sâu (`excludeWeakRules`, mặc định `false` theo kết quả A/B thực nghiệm).
- **Station-Aware Momentum (`getNextDrawStation` / `computeStationMomentumMaps`):** Bổ sung tín hiệu tần suất theo đúng **Đài mở thưởng kỳ kế tiếp** (Hà Nội T2/T5, Quảng Ninh T3, Bắc Ninh T4, Hải Phòng T6, Nam Định T7, Thái Bình CN) không rò rỉ dữ liệu tương lai.
- **End-to-End Top-K Ensemble Backtester (`POST /api/v1/heuristics/backtest-ensemble`):** Đánh giá Walk-Forward Out-of-Sample trực tiếp cho bộ số tổng hợp cuối cùng (**Top 3 Lô khung 1 & 2 ngày**, **Top 2 Đề khung 1 & 3 ngày**, **Top 2 Đề 3 càng**) so với Random Baseline, Z-score và p-value.
- **UI `HeuristicsTab.tsx`:** Hiển thị nhãn **Đài kỳ tới**, thanh **Sức khỏe cầu (Dual-Window Z)**, công tắc lọc cầu âm (`Z < -1.0`), và khối **Kiểm định độ chính xác Bộ Top-K (Ensemble Backtest)**; hoàn thiện unit tests (**50/50 tests passed**).

## [0.10.2] - 2026-12-10

### Improved (Nâng cấp thuật toán Lô–Đề–3 Càng `heuristics-ensemble-mmr-v1.2.0`)
- **Đề 3 Càng tích hợp điểm Đề 2 số nền & MMR Diversity (`rankDe3CangCandidates`):** Kết hợp trực tiếp `cangScore` với `weightedScore` của từng số Đề 2 số nền thay vì đồng điểm, kèm MMR phạt trùng càng (`0.62×`) và trùng đuôi (`0.52×`) để Top 2–3 phủ đa dạng cả càng lẫn đuôi.
- **Factorized Digit Markov (`markov-dynamic.rule.ts`):** Phân rã `de_markov_dynamic` theo chữ số hàng chục × hàng đơn vị (`alpha = 15`) kết hợp trạng thái toàn phần (`alpha = 20`) và momentum 60 kỳ (tăng mật độ mẫu gấp ~10×, loại bỏ thiên lệch số nhỏ `00–14` do tie-break `localeCompare`); nâng Laplace `alpha = 12` cho `lo_markov_dynamic`.
- **Chống double-counting, phạt mềm Lô Gan & đa dạng cặp đảo (`backtest.engine.ts`):** Giảm hệ số cầu sinh ra tập số giống hệt 100% xuống `0.35×`; phạt mềm Lô gan (`gap >= 15 → 0.75×`, `gap >= 12 → 0.88×`), tách đồng điểm bằng tần suất gần đây + nhịp gap `1–6` kỳ, và MMR nhẹ (`0.78×`) cho cặp số đảo `AB–BA` ở Lô.
- **Đối chiếu kỳ kế tiếp trực quan (`nextActualDraw`):** `GET /api/v1/heuristics/suggestions?asOfDate=...` tự động trả kèm kết quả thực tế kỳ quay sau để đối chiếu trực tiếp Top 2 Đề, Top 2 Ba càng, Top 3 Lô trên `HeuristicsTab.tsx` (đồng thời cập nhật đúng nhãn `22 quy tắc`).

## [0.10.1] - 2026-12-10

### Added & Improved (Xem gợi ý theo ngày + Nâng cấp Multi-Signal Ensemble & MMR Diversity)
- **Xem gợi ý theo ngày (`asOfDate`) cho Điện toán 1-2-3 & Thần Tài 4:**
  - Mở rộng `GET /api/v1/computerized/dt123/suggestions?asOfDate=YYYY-MM-DD` và `GET /api/v1/computerized/tt4/suggestions?asOfDate=YYYY-MM-DD`, chỉ sử dụng dữ liệu `<= asOfDate` (chống data leakage) và trả kèm kết quả thực tế kỳ quay kế tiếp (`nextActualDraw`) để tự động đối chiếu trực quan ngay trên UI (`DienToan123Tab.tsx`, `ThanTai4Tab.tsx`).
- **Nâng cấp thuật toán gợi ý (`tt4-ensemble-mmr-v1.1.0` & `dt123-ensemble-mmr-v1.1.0`):**
  - **Multi-Signal Ensemble:** Kết hợp 4 tín hiệu cho từng vị trí chữ số: Markov làm trơn Laplace (`alpha = 20`, `40%`), Momentum 30 kỳ gần nhất (`30%`), Tần suất dài hạn (`15%`) và Gap có giới hạn trần (`15%`), chống overfit khi mẫu ~200 kỳ.
  - **Bell-Curve Sum & Parity Balance:** Ưu tiên các bộ số có tổng chữ số nằm vùng trung tâm phân phối chuông (Thần Tài 4 quanh `18`, Bộ 3 Điện toán 1-2-3 quanh `13.5`) và cân bằng chẵn/lẻ (`2C/2L`, `1C/3L`, `3C/1L`), loại bỏ hiện tượng tụm cực đoan (như `0303`, `1302`).
  - **MMR Diversity Reranking:** Chống trùng lặp `first2`/`last2` ở Thần Tài 4 (Top 5 phủ 5 đầu 2 số và 5 đuôi 2 số hoàn toàn khác nhau, tăng xác suất phủ giải bất kỳ của 5 vé từ ~2–4% lên ~9.6%/kỳ) và đa dạng hóa Bộ 2 / Bộ 3 của Điện toán 1-2-3.

## [0.10.0] - 2026-12-10

### Added (Xổ số Thần Tài 4 — THAN_TAI_4)
- Mở rộng `ComputerizedLotteryModule` hỗ trợ đầy đủ **Xổ số Thần Tài 4 (`0000–9999`)** dùng chung bảng `computerized_draws` (`game_type = 'THAN_TAI_4'`):
  - **Parser (`xskt-tt4.parser.ts`):** Đồng bộ 30/90/200 kỳ từ `xskt.com.vn/xstt4`, hỗ trợ Backfill tự động theo khoảng ngày (`POST /computerized/tt4/backfill`, CLI `backfill-tt4.ts`) và nhập thủ công (`POST /manual`), bảo toàn leading zero (`0632`, `0044`).
  - **Factorized 4-Position Analytics & EV Backtest (`tt4-analytics.engine.ts`):** Phân rã 4 vị trí chữ số (`d1..d4`), Top 2 số đầu/cuối, Top 5 bộ 4 số, phân phối tổng 4 số (`0–36`) và Walk-Forward Backtest chấm đủ 5 hạng giải thưởng (`1.220×`, `110×`, `110×`, `10×`, `10×` — EV lý thuyết `50.00%`).
- Thêm tab **"Thần Tài 4"** (`ThanTai4Tab.tsx`) trên `frontend/` và unit tests (`11/11` test suites, **48/48 tests passed**).

## [0.9.1] - 2026-12-10

### Added
- Bổ sung **4 quy tắc soi cầu khi Giải Đặc Biệt về Kép** (nâng tổng số quy tắc Backtest trong `HeuristicsModule` lên **22 quy tắc**):
  - `lo_gdb_kep_ghep` (Ghép Lô GĐB về kép đuôi `ABCXX` → `AB-BA, AX-XA, BX-XB`; đầu/giữa `XXCDE` → `DE-ED, d0d4`).
  - `lo_gdb_kep_roi_bong` (Lô rơi Kép Đuôi & Bóng Âm/Dương chuẩn).
  - `de_gdb_kep_cham_ke` (Chạm Đề từ số kề trước kép đuôi — 19 số).
  - `de_gdb_kep_cham_bong` (Chạm Đề Kép & Bóng Dương — 36 số).
- Cập nhật nhãn hiển thị tiếng Việt trên `HeuristicsTab.tsx` và unit tests (10/10 suites, 45/45 tests passed).

## [0.9.0] - 2026-12-10

### Added (Xổ số Điện toán 1-2-3 — DT-001 → DT-004)
- Bổ sung bảng `computerized_draws` (hỗ trợ `DIEN_TOAN_123` và sẵn sàng mở rộng `THAN_TAI_4`) kèm migration `20261210015449_add_computerized_draws`.
- Xây dựng `ComputerizedLotteryModule` (`GET /computerized/dt123/summary`, `POST /sync`, `GET /analytics`, `GET /suggestions`, `POST /backtest`):
  - **HTML Sync & Backfill Parser (`xskt-dt123.parser.ts`):** Đồng bộ 30/90/200 kỳ gần nhất, hỗ trợ **Backfill tự động theo khoảng ngày** (`POST /backfill` + CLI `backfill-dt123.ts`) và **Nhập thủ công** (`POST /manual`), bảo toàn 100% leading zero (`0`, `08`, `013`).
  - **Factorized Positional Analytics & Markov Scorer:** Phân rã độc lập từng vị trí chữ số (`Bộ 1`, `Bộ 2 chục/đơn vị`, `Bộ 3 trăm/chục/đơn vị`), phân phối tổng Bộ 3 (`0–27`), kiểm định độc lập chéo (`Cross-Part Independence`) và sinh Top 3 bộ vé 1-2-3 tham khảo.
  - **Walk-Forward Backtest & EV Simulator:** Chấm điểm đúng 7 hạng giải thưởng (`40.000×` → `1×`) so sánh trực tiếp với kỳ vọng hoàn trả lý thuyết `46.65%`.
- Thêm tab **"Điện toán 1-2-3"** (`DienToan123Tab.tsx`) trên `frontend/` và unit tests (10/10 suites, 44/44 tests passed).

## [0.8.0] - 2026-12-09

### Added
- **Forward-Testing Journal (`forward_test_entries`):** Thêm bảng mới trong PostgreSQL (`migration 20261209123607_add_forward_test_journal`) cùng bộ API `GET /api/v1/heuristics/journal`, `POST /journal/snapshot`, `POST /journal/reconcile` theo chuẩn **Top 2 Đề, Top 2 Đề 3 càng, Top 3 Lô** (tự động chấm điểm khi có kỳ quay mới).
- **1-Click RSS Sync trên UI:** Thêm nút **"Đồng bộ RSS ngay"** trên `OverviewTab` tự động kéo kỳ quay mới nhất (sau 19:00 UTC+7) và tự động đối soát các bản ghi Forward-Test đang chờ.
- **Heatmap 10×10 (`00–99`) & Lọc theo Đài mở thưởng:** Thêm API `GET /api/v1/analytics/heatmap` và bảng nhiệt 10×10 trực quan trên `AnalyticsTab` hỗ trợ 3 chế độ màu (**Lô gan**, **Tần suất**, **Z-score**) và lọc riêng từng đài (`HANOI`, `QUANGNINH`, `BACNINH`, `HAIPHONG`, `NAMDINH`, `THAIBINH`).
- **UI HeuristicsTab:** Bổ sung cột & khung Note phương pháp soi cầu liên quan trong cả 2 bảng Lô & Đề, cập nhật Quick Picks sang **Top 2 Đề / Top 2 Ba càng / Top 3 Lô**.

## [0.7.1] - 2026-12-08

### Added & Improved
- Nâng cấp thuật toán xếp hạng gợi ý trong `HeuristicsModule` (`heuristics-weighted-markov-v1.1.0`):
  - **Weighted Scoring (`1/√|C| × Rolling 365-day Lift Weight`):** Ưu tiên cầu có mật độ thông tin tập trung cao hơn dàn rộng và tự động điều chỉnh trọng số theo hiệu suất trượt 365 ngày quá khứ (không look-ahead bias).
  - **Bạc Nhớ Động Markov (`lo_markov_dynamic`, `de_markov_dynamic`):** Tính trực tiếp ma trận xác suất chuyển tiếp $P(Y_{t+1} \mid X_t)$ từ dữ liệu lịch sử thật với Laplace Smoothing (nâng tổng số quy tắc backtest lên **18 quy tắc**).
- Thêm bảng **Thống kê nhanh — Bộ số tham khảo nổi bật** (Top 2 Đề, Top 3 Đề 3 càng, Top 2 Lô đã lọc lô gan kèm `Weighted Score`) ngay đầu tab **"Soi cầu & Backtest"** trên `frontend/`.

## [0.7.0] - 2026-12-08

### Added (Local Heuristic & Backtesting Lab — ADR-012)
- Bổ sung **ADR-012 (`Local Heuristic Signal & Historical Backtesting Mode`)** kèm cờ `ENABLE_LOCAL_HEURISTICS=true` cho môi trường nghiên cứu local.
- Xây dựng `HeuristicsModule` (`HEU-001` → `HEU-004`) gồm **16 quy tắc xác định**:
  - **8 cầu Lô 2 số:** Lô rơi từ Đề, Lô rơi từ Lô, Quả Trám (G3/G4/G5), Lô Kẹp (G4/G5), Ghép đầu G7.1 – đuôi G7.4, Hình Tam Giác, Bạc Nhớ cặp & Bạc Nhớ Đầu câm.
  - **4 cầu Đề 2 số:** Chạm Thứ 4, Tổng Thứ 2, Chạm tổng Chủ Nhật, Cầu Đề Kẹp → Kép bằng.
  - **4 phương pháp ghép Đề 3 càng:** Ghép càng theo Thứ, Tổng Đề + Bóng Dương, Số giữa GĐB + Đầu G1, Đầu G7.1 + Đuôi G7.4 (kèm **Càng Confluence Scorer**).
- Xây dựng **Walk-Forward Historical Backtester** (không look-ahead bias) đối chiếu trực tiếp tỷ lệ trúng thực tế với xác suất ngẫu nhiên lý thuyết (Poisson–Binomial) và $p$-value, lưu vết vào `analysis_runs`.
- Đăng ký thêm 2 deterministic tools (`get_heuristic_suggestions`, `run_heuristic_backtest`) cho Gemini Research Agent và thêm tab **"Soi cầu & Backtest (Local)"** (`HeuristicsTab.tsx`) trên `frontend/`.
- Backend đạt **9/9 test suites (40/40 tests passed)**; Frontend build production thành công.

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
