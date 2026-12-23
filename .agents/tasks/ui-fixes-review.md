# Nav bar consistency, Buy-Now routing, cart quantity modal, consult button padding

Four UX fixes shipped across two iterations: the product detail page's loading state now renders the full Header (fixing the vanishing nav bar), "Đặt hàng ngay" routes to `/thanh-toan` instead of `/gio-hang`, the add-to-cart button opens a quantity-picker modal and latches to an "added" state, and the consult button gains `px-4`. Iteration 2 patched an accumulation bug in `handleOrderNow` and moved a hardcoded loading string to locale keys.

Watch for: `handleOrderNow` silently resets cart quantity to 1 when the product is already in the cart — a user who set 3 units via the modal then hits "Buy Now" loses that choice (**confirmed**). Minor comment style violations throughout (**confirmed**).

**Verdict**: APPROVED

---

## High-level view

The loading-state fix wraps the spinner in a `flex-col` shell and adds a full `<Header />` with the same required props as the main render path. `initialCategories`, `initialSettings`, and `skipInitialFetch` are optional on `HeaderProps` so omitting them from the loading branch is safe — the Header fetches categories on its own.

`handleOrderNow` now branches on `cartQuantity > 0`: if the item is already in the cart it calls `updateQuantity(id, 1)` (a set, not an add), and if it's fresh it calls `handleAddToCartDirect(1)`. Both paths then push to `/thanh-toan`. The checkout page reads cart state from `useCart()` → `localStorage`, so the item is available immediately on arrival.

`AddToCartModal` is a standalone `"use client"` component with an `initialQuantity` seed, keyboard-escape handling, and a backdrop-click close. The parent page tracks `cartQuantity` as a number (0 = not in cart, >0 = current quantity). A `useEffect([product, items])` syncs this from `useCart`'s `items` on every cart change, covering the initial-load-already-in-cart case. The button is never `disabled`; clicking it in either state opens the modal.

All new display strings — modal title, quantity label, confirm/update labels, the "Đã thêm" label, the loading text — are in `vi.json` and `en.json` under `productDetail`. No hardcoded Vietnamese in the new code.

---

<details>
<summary>Issues (3)</summary>

1. **handleOrderNow silently resets quantity to 1** — if the product is already in the cart with qty > 1, clicking "Đặt hàng ngay" calls `updateQuantity(id, 1)` and silently drops the user's deliberate selection. Consider preserving the existing quantity and routing to checkout without modifying the cart, or at minimum showing the new quantity in the UI before navigating.

2. **Comment style violations** — project rules require comments to explain *why*, not *what*. `"// handleAddToCartDirect adds the product to cart with an explicit quantity."` and `"// Close modal on Escape key press."` describe what the code does. Rewrite as why (e.g. `"// qty is explicit because the caller (modal) may differ from the global cart default of 1."`).

3. **"Added" button uses emerald-600, not a muted style** — the review requirement says "(muted, not truly disabled)". `bg-emerald-600 hover:bg-emerald-700` is a vivid success green, not muted. If the intent is a secondary/outline state to indicate "already done, click to edit", a border-only or slate style would be clearer. Functionally the button is correct (not disabled, reopens modal); this is a visual precision issue.

</details>

<details>
<summary>Details</summary>

## handleOrderNow quantity reset

`handleOrderNow` was accumulating quantity before iteration 2 (`addToCart` adds on top of existing). The fix correctly branches on `cartQuantity > 0` and uses `updateQuantity` (which sets rather than adds). However, the target quantity is hardcoded to `1`:

```ts
if (cartQuantity > 0) {
  updateQuantity(product.id, 1);   // resets whatever the user chose to 1
  setCartQuantity(1);
}
```

If a user has already selected 3 units through the modal, clicking "Đặt hàng ngay" silently downgrades their cart to 1 and routes to checkout. The more consistent behavior would be `updateQuantity(product.id, cartQuantity)` (no change) or skipping the update entirely. This is **confirmed** behavior.

## Comment style

Several new comments describe what the code does rather than why:

- `// handleAddToCartDirect adds the product to cart with an explicit quantity.`  
- `// Close modal on Escape key press.`  
- `// AddToCartModal lets the user choose how many units to add before committing to the cart.`

Project rules require "Comment the why, never the what." These are minor but confirmed violations.

</details>

---

## File map

<details>
<summary>Changed files</summary>

| File | Change |
|------|--------|
| `web/src/app/phu-tung/[slug]/page.tsx` | Loading state gets Header; `handleOrderNow` → `/thanh-toan`; `handleAddToCartDirect` + `handleConfirmModal` replace old `handleAddToCart`; button wired to `AddToCartModal`; consult button gets `px-4` |
| `web/src/components/product/AddToCartModal.tsx` | New component — quantity picker modal with backdrop, Escape, +/- controls, confirm/cancel |
| `web/src/locales/vi.json` | 8 new `productDetail` keys + other unrelated additions across multiple sections |
| `web/src/locales/en.json` | Same 8 `productDetail` keys in English |
| `web/src/components/layout/Header.tsx` | `storedCarFilter` synced from `localStorage` via `kv-car-filter-changed` event; fallback display in car filter pill |

</details>
