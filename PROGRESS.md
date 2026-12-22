# PROGRESS — Marketplace + Multi-party Chat + AI Smart Search

- Branch: `feat/marketplace-ai-search` (branched from `fix-bug-for-project` commit `ac05f95`)
- Source plan: `docs/marketplace-ai-plan.md` (confirmed by user on 2026-12-22)

## Waves
- [x] Đợt 0 — An toàn nền tảng (`ratelimit` Redis, upload magic bytes, `authz.RequireRole`, feature flags) + migration chuẩn hóa dữ liệu xe (`REQ-01`..`REQ-05`) — `go test ./...` PASS, `go build` PASS
- [x] Đợt 1 — Schema Marketplace (`sellers`, Gara sàn, `seller_id` backfill, `payment_transactions`), role `SELLER`, ẩn B2B bằng flag (`REQ-05`..`REQ-07`) — `go test ./...`, `go build`, `admin` & `web` `tsc --noEmit` PASS
- [x] Đợt 2 — Module `seller/` (apply, me, public shop, admin approve), `authz.RequireApprovedSeller`, Seller Portal (`web/`) + test chống IDOR (`REQ-08`, `REQ-09`) — `go test`, `web tsc/lint` PASS
- [x] Đợt 3 (core backend) — `order/split.go` (`GroupItemsBySeller`, `AllocateDiscount` overflow-safe, `ComputeCommission`) + `model.go` seller/commission/parent fields (`REQ-10`); **còn lại:** tích hợp multi-order tx vào `order/repository.go::CreateOrder` và UI nhóm giỏ hàng/VietQR từng shop
- [x] Đợt 4 (core backend) — migration `00034_multi_party_chat.sql` (kèm CHECK nullability), `chat/hub.go` (`SubscribeSeller`, `PublishToSeller`) + test tách stream SSE (`REQ-11`); **còn lại:** endpoints `/chat/seller/{id}/open`, `/seller/chat/*` và UI 2 vùng trong `SupportChatWidget.tsx`
- [x] Đợt 5 (backend) — migration `00035_ai_search_logs_and_fts.sql`, module `aisearch/` (Hybrid + Gemini `x-goog-api-key` + Redis Lua quota/budget + sanitizer chống tag breakout + DB fallback) + `web/src/lib/aiSearchApi.ts` (`REQ-12`); **còn lại:** UI AI Smart Search panel trong `SearchAutocomplete.tsx`
- [x] Review độc lập backend (`249f4070`): đã sửa toàn bộ HIGH & MEDIUM findings (IP port bypass, HTML XSS mail, swallowed tx errors, tag breakout, UTF-8 rune truncation, rightmost XFF, atomic Lua Redis, MIME extension allowlist, `x-goog-api-key`, LIKE escape, `rows.Err()`, `GARAGE` role preservation, CHECK constraint, `big.Int` discount allocation)
- [ ] Kiểm thử tổng thể E2E (Playwright) + áp migration DB dev + hoàn thiện UI Đợt 3/4/5 + báo cáo cuối

## Baseline (2026-12-22)
- `backend`: `go test ./... -count=1` PASS; `go build ./cmd/api` PASS
- `web`: `npx tsc --noEmit && npm run lint` PASS
- `admin`: `npm run typecheck` PASS
