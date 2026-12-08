# XSMB Research Dashboard (`frontend/`)

Ứng dụng Frontend độc lập (ReactJS + TypeScript + `pnpm`), triển khai tại **Phase 4** theo [ROADMAP.md](../docs/ROADMAP.md).

## Nguyên tắc vận hành độc lập (ADR-011)
- Cài đặt, chạy dev (`pnpm dev`), build (`pnpm build`) và triển khai hoàn toàn độc lập với `backend/`.
- Giao tiếp với `backend/` qua REST API; đồng bộ TypeScript types trực tiếp từ OpenAPI Spec (`/api/docs-json`) do NestJS xuất ra.
