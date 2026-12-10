# Implementation Plan — Quote Request Form & Admin Order Fixes

This work decomposes into 3 ordered FEATs. See `features/FEAT-001.json` through `FEAT-003.json`
for the full per-step breakdown. The summary below follows the same ordering.

---

## FEAT-001 — Backend: Quote Request Module

- [ ] 1. Add DB migration `backend/db/migrations/00023_create_quote_requests.sql`.
      Create `quote_requests` table with `id` (UUID PK), `code` (VARCHAR UNIQUE), `garage_name`,
      `phone`, `vehicle_info`, `part_list` (TEXT), `is_urgent` (BOOL), `image_urls` (JSONB `[]`),
      `status` (VARCHAR default `'PENDING'`), `admin_reply` (TEXT nullable), `replied_at`
      (TIMESTAMPTZ nullable), `user_id` (UUID nullable FK → users), `created_at`, `updated_at`.
      Add indexes on `user_id`, `status`, `created_at DESC`.
      Goose format: `-- +goose Up` / `-- +goose Down`.
      Files: `backend/db/migrations/00023_create_quote_requests.sql`
      Verify: `cd backend && go build ./cmd/api` — compiles cleanly.

- [ ] 2. Create the quote domain model and service types.
      `model.go`: `QuoteRequest` struct (all DB columns, JSON tags matching frontend convention:
      camelCase `id`, `code`, `garageName`, `phone`, `vehicleInfo`, `partList`, `isUrgent`,
      `imageUrls []string`, `status`, `adminReply *string`, `repliedAt *time.Time`, `userID *uuid.UUID`,
      `createdAt`, `updatedAt`). Input types: `CreateQuoteInput` (garageName, phone, vehicleInfo,
      partList, isUrgent bool), `UpdateQuoteStatusInput` (status, adminReply string).
      `PaginatedQuotes` (Quotes []QuoteRequest, Total, Page, Limit, TotalPages int).
      Files: `backend/internal/modules/quote/model.go`
      Verify: `cd backend && go build ./...` — no compile error.

- [ ] 3. Create repository with 4 methods.
      `CreateQuoteRequest(ctx, CreateQuoteInput, imageURLs []string, userID *uuid.UUID, code string) (*QuoteRequest, error)`
      — INSERT into quote_requests, return full row.
      `ListUserQuotes(ctx, userID uuid.UUID) ([]QuoteRequest, error)`
      — SELECT WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50.
      `ListAdminQuotes(ctx, status, search string, page, limit int) (*PaginatedQuotes, error)`
      — paginated SELECT with optional WHERE status = $1 and iLIKE search on garage_name/phone.
      `UpdateQuoteStatus(ctx, id uuid.UUID, status, adminReply string) error`
      — UPDATE status, admin_reply, replied_at = NOW() WHERE id = $1.
      Use `pgxpool`, parameterized queries only, wrap errors with `%w`.
      Files: `backend/internal/modules/quote/repository.go`
      Verify: `cd backend && go build ./...` — compiles.

- [ ] 4. Create service layer.
      `NewService(repo *Repository, r2 *storage.R2Client, cloudinary *storage.CloudinaryClient) *Service`
      `CreateQuoteRequest(ctx, input CreateQuoteInput, files []multipart.File, headers []*multipart.FileHeader, userID *uuid.UUID) (*QuoteRequest, error)`
      — generate code `QUOTE-<YEAR>-<RAND4>`, upload each file to R2 or Cloudinary (reuse
      `r2.UploadObject` / `cloudinary.UploadImage` via the existing storage package), collect URLs,
      call repo.CreateQuoteRequest. If storage is not configured, skip upload silently and store
      empty slice.
      `ListUserQuotes`, `ListAdminQuotes`, `UpdateQuoteStatus` — thin delegates to repo.
      `var ErrEmptyQuoteFields = errors.New("garage name, phone and part list are required")`
      Files: `backend/internal/modules/quote/service.go`
      Verify: `cd backend && go build ./...` — compiles.

- [ ] 5. Create HTTP handler with 4 endpoints.
      `RegisterRoutes(r chi.Router, authMiddleware, optionalAuth)`:
        - `POST /quotes` (optionalAuth) — `CreateQuoteRequest`: parse multipart (max 15MB, field
          `images`, up to 3 files; fall back to JSON if Content-Type is not multipart); validate
          required fields; call service; return 201 `{"quote": ...}`.
        - `GET /quotes/my` (authMiddleware) — `ListMyQuotes`: return `{"quotes": [...]}`.
      `RegisterAdminRoutes(r chi.Router, authMiddleware)`:
        - `GET /quotes` (admin RBAC) — `AdminListQuotes`: query params `status`, `search`, `page`,
          `limit`; return PaginatedQuotes.
        - `PATCH /quotes/:id/status` (admin RBAC) — `AdminUpdateQuoteStatus`: decode body
          `{status, adminReply}`; validate status in `{PENDING, REPLIED, CLOSED}`; return
          `{"status":"updated"}`.
      Files: `backend/internal/modules/quote/handler.go`
      Verify: `cd backend && go build ./...` — compiles.

- [ ] 6. Wire quote module into `cmd/api/main.go`.
      Instantiate `quoteRepo := quote.NewRepository(pool)`, `quoteSvc := quote.NewService(quoteRepo,
      r2Client, cloudinaryClient)`, `quoteHandler := quote.NewHandler(quoteSvc)`.
      In `r.Route("/api/v1", ...)` add `quoteHandler.RegisterRoutes(api, authMiddleware, optionalAuth)`.
      In the `/api/v1/admin` block add `quoteHandler.RegisterAdminRoutes(admin, authMiddleware)`.
      Files: `backend/cmd/api/main.go`
      Verify: `cd backend && go build ./cmd/api && go test ./...` — build succeeds, all existing
      tests still pass.

---

## FEAT-002 — Web Frontend: Quote Form Upload + History Tab

Depends on FEAT-001 (API contract).

- [ ] 7. Add QuoteRequest type and quoteApi to `web/src/lib/api.ts`.
      `QuoteRequest` interface: `id, code, garageName, phone, vehicleInfo, partList, isUrgent,
      imageUrls: string[], status: "PENDING"|"REPLIED"|"CLOSED", adminReply: string|null,
      repliedAt: string|null, createdAt, updatedAt`.
      `quoteApi`:
        - `create(formData: FormData): Promise<{quote: QuoteRequest}>` — raw `fetch` (no
          Content-Type header override; browser sets multipart boundary) with `credentials:"include"`.
        - `getMyQuotes(): Promise<{quotes: QuoteRequest[]}>` — calls `request("/quotes/my")`.
      Files: `web/src/lib/api.ts`
      Verify: `cd web && npx tsc --noEmit` — no type errors.

- [ ] 8. Add locale keys to `web/src/locales/vi.json` and `en.json`.
      Under `fastQuote`: add `uploadImages` ("Đính kèm ảnh đăng kiểm hoặc phụ tùng cũ (tối đa 3
      ảnh)"), `selectedImages` ("{count} ảnh đã chọn"), `removeImage` ("Xóa"), `submitting`
      ("Đang gửi..."), `uploadError` ("Không thể tải ảnh lên, nhưng yêu cầu đã được ghi nhận.").
      Under `hoSoPage`: add `tabQuotes` ("Lịch Sử Báo Giá"), `quoteHistoryTitle` ("Lịch Sử Yêu
      Cầu Báo Giá Nhanh"), `noQuotes` ("Bạn chưa gửi yêu cầu báo giá nào."),
      `quoteStatusPending` ("Đang chờ phản hồi"), `quoteStatusReplied` ("Đã có báo giá"),
      `quoteStatusClosed` ("Đã đóng"), `quoteUrgentBadge` ("Hỏa tốc 2H"),
      `quoteReplyLabel` ("Phản hồi từ KV:").
      Files: `web/src/locales/vi.json`, `web/src/locales/en.json`
      Verify: `cd web && npx tsc --noEmit` — no type errors.

- [ ] 9. Rewrite `FastQuoteModal.tsx` with real upload and submission.
      Replace `attachedFile: string | null` state with `selectedFiles: File[]` state.
      Replace the fake upload button with `<input type="file" accept="image/*" multiple>` (hidden,
      triggered by a styled button); show up to 3 selected file names with individual remove
      buttons; preview count badge.
      In `handleSubmit`: build a `FormData` with fields `garage_name`, `phone`, `vehicle_info`,
      `part_list`, `is_urgent`; append each `File` under key `images`; call `quoteApi.create(fd)`;
      on success set `ticketCode` from `response.quote.code`; on error show inline error message
      (never expose a toast from inside the modal — keep error in local state). Remove the
      `localStorage` fallback.
      No hardcoded strings — use existing `qdict` keys and newly added keys from step 8.
      Files: `web/src/features/quote/FastQuoteModal.tsx`
      Verify: `cd web && npx tsc --noEmit` — no type errors.

- [ ] 10. Create `QuoteHistoryTab.tsx` component.
       Displays a list of `QuoteRequest` objects passed as a prop. Each row: date (localeDateString),
       garage name, vehicle info, parts list (truncated to 2 lines with expand toggle if >80 chars),
       image thumbnails (clickable links open in new tab), status badge (color-coded: slate=PENDING,
       emerald=REPLIED, sky=CLOSED), and an expandable reply section when `adminReply` is set.
       Empty state: `dict.hoSoPage.noQuotes`.
       Files: `web/src/features/garage/QuoteHistoryTab.tsx`
       Verify: `cd web && npx tsc --noEmit` — no type errors.

- [ ] 11. Add "Lịch Sử Báo Giá" tab to `/ho-so` page.
       In `HoSoContent`, extend `TabKey` to `"garage"|"profile"|"orders"|"maintenance"|"quotes"`.
       Add sidebar nav button for "quotes" tab (use `MessageSquare` icon) below the maintenance
       button, following the same pattern as the other buttons.
       Fetch quote history alongside orders on mount: `quoteApi.getMyQuotes().then(res =>
       setUserQuotes(res?.quotes ?? []))`.
       Add `{activeTab === "quotes" && <QuoteHistoryTab dict={dict} quotes={userQuotes} />}`.
       Files: `web/src/app/ho-so/page.tsx`
       Verify: `cd web && npm run build` — build succeeds with no type errors.

---

## FEAT-003 — Admin Frontend: Quote Management + Order Status Fixes

Depends on FEAT-001 (API contracts for quotes).

- [ ] 12. Add locale keys to `admin/src/locales/vi.json` and `en.json`.
       Under `orders`: add `tabPendingPayment` ("Chờ Thanh Toán"), `confirmVietQr` ("Xác Nhận
       VietQR"), `cancelOrder` ("Hủy đơn"), `cancelledBadge` ("Đã hủy").
       Add new top-level `quotes` namespace: `title` ("Yêu Cầu Báo Giá Nhanh B2B"),
       `subtitle` ("Danh sách yêu cầu báo giá từ gara đối tác và khách B2B"),
       `searchPlaceholder` ("Tìm theo tên gara, số điện thoại..."), `allStatuses` ("Mọi trạng
       thái"), `statusPending` ("Đang chờ"), `statusReplied` ("Đã phản hồi"), `statusClosed`
       ("Đã đóng"), `colDate` ("Ngày gửi"), `colGarage` ("Gara / Liên hệ"), `colVehicle`
       ("Thông tin xe"), `colParts` ("Danh sách phụ tùng"), `colImages` ("Ảnh đính kèm"),
       `colStatus` ("Trạng thái"), `colActions` ("Thao tác"), `replyBtn` ("Phản hồi"),
       `closeBtn` ("Đóng yêu cầu"), `replyModalTitle` ("Gửi Báo Giá / Phản Hồi"),
       `replyPlaceholder` ("Nhập nội dung báo giá hoặc phản hồi..."), `sendReply` ("Gửi phản
       hồi"), `urgentBadge` ("Hỏa tốc 2H"), `empty` ("Chưa có yêu cầu báo giá nào."),
       `viewImages` ("Xem ảnh").
       Files: `admin/src/locales/vi.json`, `admin/src/locales/en.json`
       Verify: `cd admin && npx tsc --noEmit` — no type errors.

- [ ] 13. Fix order status tab and action buttons in `OrdersTable.tsx`.
       Tab list change: insert `{ key: "CHO_THANH_TOAN", label: dict.orders.tabPendingPayment }`
       as the second tab (after ALL), keeping DANG_XU_LY, DANG_GIAO_2H, HOAN_THANH after it.
       Action column additions:
         - For `CHO_THANH_TOAN`: add "Xác Nhận VietQR" button → `onUpdateStatus(code, "DANG_XU_LY")`.
         - For `CHO_THANH_TOAN` and `DANG_XU_LY`: add "Hủy đơn" button → `onUpdateStatus(code, "DA_HUY")`.
       Status badge: add `DA_HUY` branch (rose-100 / rose-800) with `dict.orders.cancelledBadge` label
       before the final else clause; the existing `DANG_XU_LY` else-fallthrough remains for
       anything unrecognized.
       Files: `admin/src/features/orders/OrdersTable.tsx`
       Verify: `cd admin && npx tsc --noEmit` — no type errors.

- [ ] 14. Add QuoteRequest type and adminQuotesApi to `admin/src/lib/api.ts`.
       `AdminQuoteRequest` interface: `id, code, garageName, phone, vehicleInfo, partList,
       isUrgent, imageUrls: string[], status: "PENDING"|"REPLIED"|"CLOSED", adminReply:
       string|null, repliedAt: string|null, userID: string|null, createdAt, updatedAt`.
       `PaginatedQuotes` interface: `quotes: AdminQuoteRequest[], total, page, limit, totalPages`.
       `adminQuotesApi`:
         - `getQuotes(params?: {status?:string, search?:string, page?:number, limit?:number})`
           → `request<PaginatedQuotes>("/admin/quotes?...")`.
         - `updateStatus(id: string, status: string, adminReply: string)`
           → `request<{status:string}>("/admin/quotes/:id/status", PATCH)`.
       Files: `admin/src/lib/api.ts`
       Verify: `cd admin && npx tsc --noEmit` — no type errors.

- [ ] 15. Create `QuotesManager.tsx` component.
       Fetches quotes on mount via `adminQuotesApi.getQuotes()`. State: `quotes`, `loading`,
       `page`, `total`, `totalPages`, `statusFilter` (default "ALL"), `search`.
       Table columns: date/time, garage name + phone, vehicle info, parts list (truncated/expandable),
       image links (loop over `imageUrls`, each is a clickable `<a target="_blank">` with file
       name), status badge, action buttons.
       Reply modal: a `<dialog>`-equivalent overlay with a textarea and "Gửi phản hồi" button;
       on submit calls `adminQuotesApi.updateStatus(id, "REPLIED", replyText)` then
       refetches; on "Đóng yêu cầu" calls `updateStatus(id, "CLOSED", "")`.
       Status filter tabs at the top: ALL, PENDING, REPLIED, CLOSED.
       Search input debounced 300ms.
       All strings from `dict.quotes.*`.
       Files: `admin/src/features/quotes/QuotesManager.tsx`
       Verify: `cd admin && npx tsc --noEmit` — no type errors.

- [ ] 16. Add "quotes" to AdminSidebar type and nav.
       In `AdminSidebar.tsx`: extend `AdminTab` union to include `"quotes"`. Add an item in the
       `operations` group between `orders` and `chat`: `{ key: "quotes", label: dict.nav.quotes,
       icon: FileText, badge: null }`. Import `FileText` from lucide-react.
       Add `quotes: "Báo Giá Nhanh B2B"` to `nav` in both locale files (vi + en, already handled
       in step 12 — ensure `nav.quotes` key exists).
       Files: `admin/src/components/layout/AdminSidebar.tsx`
       Verify: `cd admin && npx tsc --noEmit` — no type errors.

- [ ] 17. Wire QuotesManager into the admin dashboard page.
       In `admin/src/app/page.tsx`:
         - Import `QuotesManager`.
         - Add `quotes: AdminQuoteRequest[]` and `quotesLoading` state.
         - In the `useEffect` for `activeTab`, add a branch for `"quotes"` that calls
           `adminQuotesApi.getQuotes({ page: 1, limit: 50 })` and sets state.
         - Add `{activeTab === "quotes" && <QuotesManager dict={dict} />}` in the main content
           area (QuotesManager manages its own data fetching — the page just needs to render it).
       Files: `admin/src/app/page.tsx`
       Verify: `cd admin && npm run build` — build succeeds with no type errors.

---

## Digest

| File | Block / Lines to change | Test coverage | Verified |
|---|---|---|---|
| `backend/db/migrations/00023_create_quote_requests.sql` | New file — full CREATE TABLE | None (migration DDL) | `go build ./cmd/api` |
| `backend/internal/modules/quote/model.go` | New file — QuoteRequest, inputs, PaginatedQuotes | None | `go build ./...` |
| `backend/internal/modules/quote/repository.go` | New file — 4 DB methods | None existing | `go build ./...` |
| `backend/internal/modules/quote/service.go` | New file — CreateQuoteRequest (with upload), 3 delegates | None | `go build ./...` |
| `backend/internal/modules/quote/handler.go` | New file — 4 HTTP handlers | None | `go build ./...` |
| `backend/cmd/api/main.go` | After `warrantyHandler` init block; after `warrantyHandler.RegisterRoutes` | None — integration only | `go build ./cmd/api && go test ./...` |
| `web/src/lib/api.ts` | Append QuoteRequest interface + quoteApi object after last existing api export | None | `npx tsc --noEmit` |
| `web/src/locales/vi.json` | `fastQuote` object (add 5 keys); `hoSoPage` object (add 7 keys) | None | `npx tsc --noEmit` |
| `web/src/locales/en.json` | Same keys as vi.json (English values) | None | `npx tsc --noEmit` |
| `web/src/features/quote/FastQuoteModal.tsx` | Full rewrite of state + handleSubmit + upload UI block (~lines 30-60 state, 60-90 submit, 185-205 upload section) | None | `npm run build` |
| `web/src/features/garage/QuoteHistoryTab.tsx` | New file | None | `npx tsc --noEmit` |
| `web/src/app/ho-so/page.tsx` | TabKey type, 5th tab button in sidebar nav, `userQuotes` state + fetch on mount, `{activeTab === "quotes" && ...}` render | None | `npm run build` |
| `admin/src/locales/vi.json` | `orders` object (add 4 keys); new `quotes` object (15 keys); `nav.quotes` key | None | `npx tsc --noEmit` |
| `admin/src/locales/en.json` | Same as vi.json | None | `npx tsc --noEmit` |
| `admin/src/features/orders/OrdersTable.tsx` | Tab list (add CHO_THANH_TOAN tab, line ~96); status badge className chain (add DA_HUY branch, line ~200); action column (add VietQR confirm + cancel buttons, line ~220) | None | `npx tsc --noEmit` |
| `admin/src/lib/api.ts` | Append AdminQuoteRequest, PaginatedQuotes interfaces + adminQuotesApi object | None | `npx tsc --noEmit` |
| `admin/src/features/quotes/QuotesManager.tsx` | New file | None | `npx tsc --noEmit` |
| `admin/src/components/layout/AdminSidebar.tsx` | AdminTab union type (add "quotes"); navGroups[0].items (insert quotes item after orders) | None | `npx tsc --noEmit` |
| `admin/src/app/page.tsx` | Import QuotesManager; add quotes tab data loading useEffect; add `{activeTab === "quotes" && ...}` render block | None | `npm run build` |

**Build commands verified today:**
- Backend: `cd backend && go test ./...` → 5 packages pass, 0 failures
- Web / Admin: Next.js `npm run build`; TypeScript `npx tsc --noEmit`
