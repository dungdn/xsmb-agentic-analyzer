# XSMB Research Agent

Bộ tài liệu dự án cho hệ thống nghiên cứu dữ liệu kết quả xổ số miền Bắc (XSMB) theo hướng **Data Engineering, Statistics và AI Agent**.

> **Phạm vi an toàn:** Dự án phục vụ học tập, phân tích dữ liệu lịch sử, kiểm định giả thuyết và đánh giá tính ngẫu nhiên. Không xây dựng chức năng soi cầu, tạo số đánh cược, khuyến nghị đặt cược hoặc cam kết dự đoán kết quả tương lai.

## Tài liệu

| File | Nội dung |
|---|---|
| [PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md) | Mục tiêu, tầm nhìn, phạm vi và đối tượng sử dụng |
| [TECH_STACK.md](TECH_STACK.md) | Công nghệ và nguyên tắc lựa chọn |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Kiến trúc tổng thể và luồng xử lý |
| [MODULE_DESIGN.md](MODULE_DESIGN.md) | Ranh giới module và trách nhiệm |
| [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | Mô hình dữ liệu ban đầu |
| [AGENT_DESIGN.md](AGENT_DESIGN.md) | Agent loop, tools, state và guardrails |
| [ROADMAP.md](ROADMAP.md) | Lộ trình Basic → Advanced → Production |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Danh sách công việc và trạng thái |
| [TESTING_STRATEGY.md](TESTING_STRATEGY.md) | Chiến lược kiểm thử |
| [DECISIONS.md](DECISIONS.md) | Decision Register / ADR |
| [CHANGELOG.md](CHANGELOG.md) | Lịch sử thay đổi |
| [GLOSSARY.md](GLOSSARY.md) | Thuật ngữ thống kê và hệ thống |
| [improvement/DIEN_TOAN_123_THAN_TAI_PLAN.md](improvement/DIEN_TOAN_123_THAN_TAI_PLAN.md) | Kế hoạch mở rộng Xổ số Điện toán 1-2-3 & Thần Tài 4 |
| [improvement/cp_danh_gia_goi_y_lo_de_va_dien_toan.md](improvement/cp_danh_gia_goi_y_lo_de_va_dien_toan.md) | Kiểm định độ đúng thống kê Lô–Đề & Điện toán (`v0.12.0`) |
| [improvement/cp_pascal_cau_plan.md](improvement/cp_pascal_cau_plan.md) | Kế hoạch & ablation Cầu Pascal GĐB + G1 (`v0.13.0`) |

## Trạng thái hiện tại

- Project status: **Phase 4 — Research Dashboard Built (Backend MVP + Frontend Dashboard Ready)**
- Baseline version: **0.13.0**
- Repository: `xsmb-agentic-analyzer`
- Backend: **Node.js + NestJS + TypeScript**
- Schema & Tool Validation: **Zod**
- Database & ORM: **PostgreSQL + Prisma**
- Default LLM Provider: **Google Gemini API (`@google/genai`)**
- Phạm vi MVP: thu thập (ưu tiên import lịch sử trước, đồng bộ web sau), chuẩn hóa dữ liệu đặc thù XSMB, kiểm định thống kê xác định (TypeScript + SciPy Golden Vectors) và điều phối qua AI Research Agent có kiểm soát; không triển khai mô hình dự báo cá cược.

## Quy ước cập nhật

1. Thay đổi mục tiêu hoặc phạm vi: cập nhật `PROJECT_DESCRIPTION.md`.
2. Thay đổi công nghệ: cập nhật `TECH_STACK.md` và ghi ADR trong `DECISIONS.md`.
3. Thay đổi module/luồng: cập nhật `ARCHITECTURE.md` hoặc `MODULE_DESIGN.md`.
4. Thay đổi schema: cập nhật `DATABASE_DESIGN.md` và migration tương ứng.
5. Mỗi thay đổi đáng kể phải thêm mục vào `CHANGELOG.md`.
6. Công việc đang làm và trạng thái phải được cập nhật trong `IMPLEMENTATION_PLAN.md`.

## Nguyên tắc cốt lõi

- Lưu dữ liệu nguồn và metadata để truy xuất nguồn gốc.
- Phép tính thống kê phải được thực hiện bằng code/tool xác định, không để LLM tự tính hoặc bịa số liệu.
- Kết quả phải có thể tái lập và kiểm chứng.
- Phân biệt mô tả, tương quan, kiểm định và dự đoán.
- Luôn nêu giới hạn mẫu, giả định và độ bất định.
- Không diễn giải tần suất quá khứ thành xác suất chắc chắn cho kết quả tương lai (tránh ngụy biện con bạc — *Gambler's Fallacy*).
- Kiểm soát sai số khi kiểm định đồng thời nhiều giả thuyết (*Multiple Comparisons / Data Snooping*).
