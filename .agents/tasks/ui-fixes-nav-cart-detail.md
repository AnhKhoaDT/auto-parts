# UI Fixes — Navigation, Cart & Product Detail

## Status: COMPLETE (iteration 2)

---

## Changes Made

### 1. Navigation bar visible during product page loading (Fix #1)
**File:** `web/src/app/phu-tung/[slug]/page.tsx`

The loading early-return rendered a bare full-screen spinner with no `<Header />`, causing the entire header (including the second-nav MegaCategoryNav bar) to be absent while the product page loaded. Fixed by wrapping the spinner in a `flex flex-col` shell that includes `<Header />` with the same props as the main render path.

### 2. 'Đặt hàng ngay' goes to /thanh-toan (Fix #2)
**File:** `web/src/app/phu-tung/[slug]/page.tsx`

Changed `handleOrderNow` from pushing to `/gio-hang` to pushing to `/thanh-toan`. The function still calls `handleAddToCartDirect(1)` first, which persists 1 unit to `localStorage` via `useCart.addToCart()`. The checkout page at `/thanh-toan` reads items via `useCart()`, so the item is available immediately.

### 3. Quantity picker modal for 'Thêm vào giỏ hàng' (Fix #3)
**Files:** `web/src/components/product/AddToCartModal.tsx` (new), `web/src/app/phu-tung/[slug]/page.tsx`

- Created `AddToCartModal` — a fixed-position backdrop modal with `-`/`+` quantity controls, seeded from `initialQuantity`, capped at `maxQuantity` (stock). Closes on backdrop click and `Escape`. Confirm label changes between "Thêm vào giỏ" and "Cập nhật số lượng" based on `isUpdate` prop.
- Replaced the old direct-add `handleAddToCart` + `addedToCart` timeout state with:
  - `cartQuantity` state (0 = not in cart, >0 = in cart with that qty)
  - `isAddModalOpen` state
  - `handleConfirmModal(qty)` — calls `updateQuantity` if already in cart, `addToCart` otherwise
  - `useEffect` that seeds `cartQuantity` from `items` whenever product or cart changes (handles page-load-already-in-cart case)
- Button becomes emerald "Đã thêm vào giỏ hàng" with checkmark when `cartQuantity > 0`; clicking reopens the modal at the current quantity so users can update.

### 4. 'Tư vấn kỹ thuật' button padding (Fix #4)
**File:** `web/src/app/phu-tung/[slug]/page.tsx`

Added `px-4` to the contact/consult `<a>` button className. It already had `min-h-[48px]` for height but was missing horizontal padding, making it visually narrow on desktop.

### Locale strings added
**Files:** `web/src/locales/vi.json`, `web/src/locales/en.json`

Added inside `"productDetail"`:
- `selectQuantity`, `quantityLabel`, `confirmAddToCart`, `updateCartQuantity`, `alreadyInCart`, `clickToChangeQty`, `cancelModal`

---

---

## Iteration 2 — Review Findings Fixed

### Finding 1: handleOrderNow accumulation (blocking)
**File:** `web/src/app/phu-tung/[slug]/page.tsx`

`handleOrderNow` was calling `handleAddToCartDirect(1)` unconditionally. `addToCart` accumulates quantities (`existing.quantity + quantity`), so if the product was already in the cart it would add 1 on top of the existing count instead of setting it to 1.

Fixed by branching on `cartQuantity > 0`:
- If already in cart → `updateQuantity(product.id, 1)` + `setCartQuantity(1)` (sets to 1 exactly)
- If not in cart → `handleAddToCartDirect(1)` (original path)

### Finding 2: Hardcoded loading string (minor)
**File:** `web/src/app/phu-tung/[slug]/page.tsx`, `web/src/locales/vi.json`, `web/src/locales/en.json`

Loading spinner had hardcoded `"Đang tải thông tin phụ tùng..."`. Added `loadingText` key to both locale files and replaced the literal with `{pd.loadingText}`.

---

## Commands Run

```
# Iteration 2
cd /home/kai/Personal/auto-parts/auto-parts/web && npm run build
```

**Result:** ✅ Build successful — TypeScript compiled without errors, all 18 static pages generated. Commit: `954a32f`.

---



```
cd /home/kai/Personal/auto-parts/auto-parts/web && npm run build
```

**Result:** ✅ Build successful — TypeScript compiled without errors, all 18 static pages generated.

```
cd /home/kai/Personal/auto-parts/auto-parts/web && npm run lint
```

**Result:** ⚠️ Pre-existing failure — `next lint` has environment issue ("Invalid project directory: .../web/lint"). Not related to these changes. `npx eslint` also unavailable (not installed locally). TypeScript strict mode via `next build` is the effective type-check gate.

---

## Files Modified

| File | Change |
|------|--------|
| `web/src/app/phu-tung/[slug]/page.tsx` | All 4 fixes |
| `web/src/components/product/AddToCartModal.tsx` | New file |
| `web/src/locales/vi.json` | 7 new keys in productDetail |
| `web/src/locales/en.json` | 7 new keys in productDetail |
