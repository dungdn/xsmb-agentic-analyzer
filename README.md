# XSMB Agentic Analyzer (`XSMB Research Agent`)

Hệ thống nghiên cứu dữ liệu lịch sử kết quả xổ số miền Bắc (XSMB) theo hướng **Data Engineering, Statistical Auditing và AI Research Agent**.

> **Phạm vi an toàn:** Dự án phục vụ học tập kiến trúc phần mềm, kỹ thuật dữ liệu, kiểm định giả thuyết thống kê và đánh giá tính ngẫu nhiên. Không xây dựng chức năng soi cầu, tạo số đánh cược, khuyến nghị đặt cược hoặc cam kết dự đoán kết quả tương lai.

## Cấu trúc dự án

- `backend/` — NestJS Modular Monolith + Prisma + Zod + Gemini API (`pnpm`, chạy độc lập).
- `frontend/` — ReactJS Dashboard (`pnpm`, chạy độc lập, triển khai ở Phase 4).
- `docs/` — Bộ tài liệu kiến trúc, database, agent design và kế hoạch triển khai.

## Tài liệu dự án

Toàn bộ tài liệu kiến trúc, thiết kế dữ liệu, thiết kế Agent và lộ trình triển khai được quản lý tại thư mục [`/docs`](docs/README.md):

- [Tổng quan bộ tài liệu (`docs/README.md`)](docs/README.md)
- [Mô tả dự án (`docs/PROJECT_DESCRIPTION.md`)](docs/PROJECT_DESCRIPTION.md)
- [Kiến trúc hệ thống (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)
- [Thiết kế Database (`docs/DATABASE_DESIGN.md`)](docs/DATABASE_DESIGN.md)
- [Thiết kế AI Agent (`docs/AGENT_DESIGN.md`)](docs/AGENT_DESIGN.md)
- [Lộ trình & Kế hoạch triển khai (`docs/ROADMAP.md`)](docs/ROADMAP.md)
