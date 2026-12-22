# PROGRESS — Marketplace + Multi-party Chat + AI Smart Search

- Branch: `feat/marketplace-ai-search` (branched from `fix-bug-for-project` commit `ac05f95`)
- Source plan: `docs/marketplace-ai-plan.md` (confirmed by user on 2026-12-22)

## Waves
- [x] Đợt 0 — An toàn nền tảng (`ratelimit` Redis, upload magic bytes, `authz.RequireRole`, feature flags) + migration chuẩn hóa dữ liệu xe (`REQ-01`..`REQ-05`) — `go test ./...` PASS, `go build` PASS
- [x] Đợt 1 — Schema Marketplace (`sellers`, Gara sàn, `seller_id` backfill, `payment_transactions`), role `SELLER`, ẩn B2B bằng flag (`REQ-05`..`REQ-07`) — `go test ./...`, `go build`, `admin` & `web` `tsc --noEmit` PASS
- [x] Đợt 2 — Module `seller/` (apply, me, public shop, admin approve), `authz.RequireApprovedSeller`, Seller Portal (`web/`) + test chống IDOR (`REQ-08`, `REQ-09`) — `go test`, `web tsc/lint` PASS
- [x] Đợt 3 (backend transaction + split) — `order/split.go` + nối vào `order/repository.go::CreateOrder` (tạo `checkout_groups` + N `orders`, phân bổ discount `big.Int`, tính ship/hoa hồng, bắn `ORDER_CARD` cho từng đơn con qua `order/service.go`)
- [x] Đợt 4 (backend full + migration) — migration `00034` (đã áp DB dev), `chat/hub.go` seller streams + full endpoints (`/chat/conversations`, `/chat/seller/{id}/open`, `/seller/chat/*`) đã test live API
- [x] Đợt 5 (backend + UI) — migration `00035` (đã áp DB dev), module `aisearch/` + `AISearchResultsPanel.tsx` + `SearchAutocomplete.tsx` + i18n `vi.json`/`en.json`
- [x] Review độc lập backend (`249f4070`): đã sửa toàn bộ HIGH & MEDIUM findings
- [x] Kiểm thử live API (PostgreSQL + Redis) & Playwright E2E + chụp màn hình (`/shop/gara-cua-san` 1440px & 360px, `/ban-hang/dang-ky`, `/seller`, `/` AI Search) — 0 page error, 0 tràn ngang mobile
- [ ] Còn lại (nhỏ, nâng cấp UI tiếp theo): UI nhóm giỏ hàng & VietQR nhiều shop trong `gio-hang`/`thanh-toan`, tab "Tin nhắn Shop" trong `SupportChatWidget.tsx`, tab Chat Seller trong `/seller`, và thêm `GEMINI_API_KEY` để bật LLM thật (hiện chạy fallback `unaccent` DB).

## Baseline (2026-12-22)
- `backend`: `go test ./... -count=1` PASS; `go build ./cmd/api` PASS
- `web`: `npx tsc --noEmit && npm run lint` PASS
- `admin`: `npm run typecheck` PASS
