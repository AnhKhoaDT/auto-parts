# PROGRESS — Marketplace + Multi-party Chat + AI Smart Search

- Branch: `feat/marketplace-ai-search` (branched from `fix-bug-for-project` commit `ac05f95`)
- Source plan: `docs/marketplace-ai-plan.md` (confirmed by user on 2026-12-22)

## Waves
- [x] Đợt 0 — An toàn nền tảng (`ratelimit` Redis, upload magic bytes, `authz.RequireRole`, feature flags) + migration chuẩn hóa dữ liệu xe (`REQ-01`..`REQ-05`) — `go test ./...` PASS, `go build` PASS
- [x] Đợt 1 — Schema Marketplace (`sellers`, Gara sàn, `seller_id` backfill, `payment_transactions`), role `SELLER`, ẩn B2B bằng flag (`REQ-05`..`REQ-07`) — `go test ./...`, `go build`, `admin` & `web` `tsc --noEmit` PASS
- [ ] Đợt 2 — Module `seller/` (apply, me, public shop, admin approve), `authz.RequireApprovedSeller`, Seller Portal + test chống IDOR (`REQ-08`, `REQ-09`)
- [ ] Đợt 3 — Tách đơn Multi-vendor (`checkout_groups`), VietQR từng shop (Hướng A), cập nhật giỏ hàng/checkout/đơn hàng (`REQ-10`)
- [ ] Đợt 4 — Chat đa đối tượng (`ADMIN` + `SELLER`), cập nhật `Hub` SSE, `ORDER_CARD` đúng shop, UI tab chat + nút "Chat với Shop" (`REQ-11`)
- [ ] Đợt 5 — AI Smart Search (`unaccent`/`pg_trgm` + `ai_search_logs`, module `aisearch/`, Redis quota & circuit breaker, UI `SearchAutocomplete`) (`REQ-12`)
- [ ] Kiểm thử tổng thể E2E + chụp màn hình + báo cáo cuối

## Baseline (2026-12-22)
- `backend`: `go test ./... -count=1` PASS; `go build ./cmd/api` PASS
- `web`: `npx tsc --noEmit && npm run lint` PASS
- `admin`: `npm run typecheck` PASS
