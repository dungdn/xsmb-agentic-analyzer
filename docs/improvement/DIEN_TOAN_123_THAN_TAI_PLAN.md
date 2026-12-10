# Kế hoạch mở rộng: Xổ số Điện toán 1-2-3 & Thần Tài 4 (XSKT Miền Bắc)

> **Trạng thái:** Proposal / Planning (`v0.9.0` candidate)  
> **Phạm vi:** Mở rộng mô hình nghiên cứu local (**ADR-012**) sang nhóm sản phẩm Xổ số Điện toán quay hằng ngày của Công ty TNHH MTV Xổ số Kiến thiết Thủ Đô (Miền Bắc). Chỉ phục vụ học tập, kiểm định tính ngẫu nhiên, backtesting và tham khảo nghiên cứu — không khuyến nghị cá cược.

---

## 1. Làm rõ miền nghiệp vụ (Domain Clarification)

Trong thực tế, Xổ số Kiến thiết Thủ Đô (Miền Bắc) phát hành **2 sản phẩm điện toán quay hằng ngày riêng biệt** (thường hay bị gọi gộp là *"Thần tài 1-2-3"*):

### 1.1. Xổ số Điện toán 1-2-3 (`DIEN_TOAN_123`)
Mỗi kỳ quay gồm **3 bộ số độc lập**:
- **Bộ 1 (`part_1`):** 1 chữ số (`0` – `9`) — không gian $10$.
- **Bộ 2 (`part_2`):** 2 chữ số (`00` – `99`) — không gian $100$.
- **Bộ 3 (`part_3`):** 3 chữ số (`000` – `999`) — không gian $1.000$.
- **Tổng không gian tổ hợp:** $10 \times 100 \times 1.000 = 1.000.000$.
- **Cơ cấu giải thưởng (theo lần mệnh giá vé):**
  - Giải Nhất (trúng cả 3 bộ): **40.000×** ($p = 10^{-6}$)
  - Giải Nhì (trúng Bộ 2 & Bộ 3): **6.000×** ($p \approx 9 \times 10^{-6}$)
  - Giải Ba (trúng Bộ 1 & Bộ 3): **500×** ($p \approx 9.9 \times 10^{-5}$)
  - Giải Tư (trúng riêng Bộ 3): **100×** ($p \approx 8.91 \times 10^{-4}$)
  - Giải Năm (trúng Bộ 1 & Bộ 2): **100×** ($p \approx 9.99 \times 10^{-4}$)
  - Giải Sáu (trúng riêng Bộ 2): **5×** ($p \approx 8.991 \times 10^{-3}$)
  - Giải Bảy (trúng riêng Bộ 1): **1×** (hoàn vé, $p \approx 0.08901$)

### 1.2. Xổ số Điện toán Thần Tài 4 (`THAN_TAI_4`)
Mỗi kỳ quay gồm **1 chuỗi 4 chữ số** (`0000` – `9999`, không gian $10.000$):
- Trúng cả 4 số đúng thứ tự: **1.220×** ($p = 10^{-4}$)
- Trúng 3 số đầu hoặc 3 số cuối: **110×**
- Trúng 2 số đầu hoặc 2 số cuối: **10×**

> **Khuyến nghị thiết kế:** Xây dựng schema và module dùng chung cho **cả 2 loại hình** (`DIEN_TOAN_123` và `THAN_TAI_4`), phân tách bằng `game_type`, để dễ dàng mở rộng và nghiên cứu song song.

---

## 2. Đánh giá tính khả thi & Khác biệt toán học so với XSMB 27 giải

| Khía cạnh | XSMB 27 giải (hiện tại) | Điện toán 1-2-3 & Thần Tài 4 |
|---|---|---|
| **Quy mô dữ liệu** | ~361 kỳ/năm × 27 giải | ~361 kỳ/năm × 1 kết quả/loại hình (rất gọn) |
| **Nguồn dữ liệu lịch sử** | Có sẵn CSV 21 năm trên GitHub | Ít dataset CSV mở sẵn → cần viết **HTML/RSS Archive Crawler** (từ `xosothudo.com.vn`, `xskt.com.vn`, `minhngoc.net.vn`) + hỗ trợ import CSV/JSON |
| **Độ thưa không gian (Sparsity)** | Tập trung ở 100 số `00–99` | Bộ 3 của 123 có **1.000 số** (`000–999`), Thần Tài 4 có **10.000 số** (`0000–9999`) → **không thể chỉ đếm tần suất nguyên khối**, bắt buộc **phân rã theo vị trí chữ số** |
| **Rủi ro toán học** | Độc lập i.i.d. (đã chứng minh trên 21 năm) | Tương tự: máy quay/lồng cầu điện toán độc lập, mọi thuật toán gợi ý đều phải đi kèm **Walk-Forward Backtest vs Random Baseline** |

---

## 3. Thiết kế Kỹ thuật đề xuất

### 3.1. Database Schema (Tách riêng khỏi bảng `draws` 27 giải)
Không trộn dữ liệu vào `draws`/`draw_results` để giữ nguyên tính toàn vẹn của XSMB 27 giải. Bổ sung bảng mới `computerized_draws` và `computerized_forward_tests`:

```sql
-- Bảng lưu kết quả chuẩn hóa cho Điện toán 1-2-3 và Thần Tài 4
computerized_draws (
  id              UUID PRIMARY KEY,
  game_type       VARCHAR(30) NOT NULL, -- 'DIEN_TOAN_123' | 'THAN_TAI_4'
  draw_date       DATE NOT NULL,
  part_1          VARCHAR(4) NOT NULL,  -- '0'-'9' (123) hoặc '0000'-'9999' (Thần Tài 4)
  part_2          CHAR(2) NULL,         -- '00'-'99' (123)
  part_3          CHAR(3) NULL,         -- '000'-'999' (123)
  full_code       VARCHAR(16) NOT NULL, -- vd '5-42-819' hoặc '4829'
  status          VARCHAR(20) NOT NULL DEFAULT 'verified',
  source_id       UUID REFERENCES data_sources(id),
  raw_payload     JSONB NOT NULL,
  payload_hash    VARCHAR(128) NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (game_type, draw_date)
);
```

### 3.2. Chiến lược Phân tích & Gợi ý Bộ số (Factorized Statistical & Heuristic Engine)

#### A. Cho **Điện toán 1-2-3** (Phân rã 3 bộ số độc lập)
1. **Bộ 1 (`0–9`, 10 trạng thái):**
   - Kiểm định $\chi^2$ Goodness-of-Fit (chỉ cần $N \ge 50$ kỳ là đạt $E_i \ge 5$).
   - **Ma trận chuyển trạng thái Markov bậc 1 (`10×10`)** + Laplace Smoothing + Runs test chẵn/lẻ.
   - Xuất Top 2–3 chữ số tham khảo theo Weighted Score.
2. **Bộ 2 (`00–99`, 100 trạng thái):**
   - Tần suất thực nghiệm, Wilson 95% CI, Inter-arrival Gap ($\text{Geometric}(0.01)$), Heatmap 10×10.
   - Phân rã hàng chục (`0–9`) × hàng đơn vị (`0–9`) + Tổng/Chạm + Markov bậc 1.
   - Xuất Top 3–5 cặp 2 chữ số tham khảo.
3. **Bộ 3 (`000–999`, 1.000 trạng thái — không gian thưa):**
   - **Không đếm nguyên khối 1.000 số** (do kỳ vọng mỗi số chỉ ~1 lần/3 năm).
   - **Phân rã theo 3 vị trí chữ số độc lập:** `Hàng trăm (0–9)` × `Hàng chục (0–9)` × `Hàng đơn vị (0–9)` (mỗi vị trí dùng $\chi^2$ + Markov bậc 1 + Gap), kết hợp kiểm tra phân phối **Tổng 3 chữ số (`0–27`)** (hình chuông tập trung quanh 13–14) và tỷ lệ Chẵn/Lẻ (2C-1L / 1C-2L chiếm 75%).
   - Ghép Top chữ số từng hàng → chọn **Top 3–5 bộ 3 chữ số** tinh gọn.
4. **Kiểm định tương quan chéo (Cross-Part Independence Test):**
   - Kiểm định $\chi^2$ bảng chéo (*Contingency Table*) giữa Bộ 1 ↔ Bộ 2 và Bộ 2 ↔ Bộ 3 xem các bộ số trong cùng kỳ có độc lập hoàn toàn hay không.

#### B. Cho **Thần Tài 4** (`0000–9999`)
- Phân rã thành 4 vị trí chữ số (`d1, d2, d3, d4`) + 2 số đầu (`first_2`) + 2 số cuối (`last_2`) + 3 số đầu/cuối, chấm điểm đồng thuận vị trí để sinh **Top 3–5 bộ 4 chữ số** tham khảo.

#### C. Walk-Forward Backtest & Expected Value (EV)
- Backtest mô phỏng tiến theo thời gian cho từng bộ số (Bộ 1, Bộ 2, Bộ 3 của 123; 2 số đầu/cuối & 4 số của Thần Tài 4).
- So sánh trực tiếp:
  - Tỷ lệ trúng thực tế vs Xác suất ngẫu nhiên lý thuyết ($p$-value).
  - Mô phỏng **Return-on-Ticket (ROI lý thuyết)** theo đúng bảng nhân thưởng chính thức (`40.000×`, `6.000×`, `500×`, `100×`, `5×`, `1×`) để người dùng thấy rõ bản chất kỳ vọng toán học!

---

## 4. Lộ trình triển khai (4 bước gọn nhẹ)

| Mã | Hạng mục | Mô tả |
|---|---|---|
| **DT-001** | Schema & Migration | Thêm bảng `computerized_draws` vào Prisma schema + migration PostgreSQL |
| **DT-002** | Ingestion & Crawler | Xây dựng `ComputerizedLotteryModule`: RSS/HTML crawler (rate-limit, post-draw sau 18:45 UTC+7) + CSV/JSON Importer để nạp lịch sử 2–5 năm |
| **DT-003** | Analytics, Factorized Scorer & Backtest | Cài đặt thống kê từng bộ, Markov phân rã theo vị trí chữ số, kiểm định độc lập chéo, sinh gợi ý tham khảo + Walk-Forward Backtest (kèm tính EV theo cơ cấu giải) |
| **DT-004** | Tool Registry & Frontend Tab | Thêm tools cho Gemini Research Agent và tạo tab **"Điện toán 1-2-3 & Thần Tài 4"** trên `frontend/` (tra cứu lịch sử, gợi ý bộ số, biểu đồ phân phối vị trí & Backtest) |
