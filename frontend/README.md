# XSMB Research Dashboard (`frontend/`)

Ứng dụng Frontend độc lập (React 19 + Vite + TypeScript + Recharts + `pnpm`) kết nối tới `backend/` thông qua REST API (`/api/v1`).

## Tính năng chính (Phase 4)
1. **Tổng quan & Data Quality:** Xem phạm vi dữ liệu, kiểm tra độ phủ ngày quay (đã loại trừ ngày nghỉ Tết/COVID) và tra cứu 27 giải theo ngày.
2. **Phân phối & Khoảng cách (Recharts):** Biểu đồ tần suất `0–9` / `00–99` kèm đường kỳ vọng đều, và phân tích khoảng cách xuất hiện đối chiếu phân phối Hình học ($1 - 0.99^{27} \approx 23.77\%$ cho 27 giải).
3. **Phòng thí nghiệm Kiểm định Giả thuyết:** Chạy trực tiếp $\chi^2$ Goodness-of-Fit, Wald–Wolfowitz Runs Test, ACF + Ljung–Box (biểu đồ ACF + dải Bartlett 95%) và Multi-Number Scan 100 số kèm hiệu chỉnh Benjamini–Hochberg FDR.
4. **AI Research Agent Console:** Đặt câu hỏi nghiên cứu cho Gemini Research Agent, xem tool executions, token usage, thử Red-team refusal và duyệt lịch sử báo cáo đã lưu.

## Chạy local độc lập
```bash
cd frontend
pnpm install
pnpm dev
# Mở trình duyệt tại http://localhost:5173 (Vite tự proxy /api -> http://localhost:3000)
```
