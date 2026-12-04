# UI Fixes Implementation Plan

## Codebase findings

- **Framework**: Next.js 14 App Router, TypeScript strict, Tailwind CSS. No test runner configured — verification uses `next build` (TypeScript compilation + static analysis) and `next lint`.
- **Build commands**: `cd web && npm run build` (builds), `cd web && npm run lint` (lints).
- **Locale pattern**: All UI strings go in `web/src/locales/vi.json` and `web/src/locales/en.json`. Components call `const pd = dict.productDetail` and reference keys — never hardcode strings.
- **Cart state**: `useCart` hook in `web/src/features/cart/useCart.ts` persists to `localStorage` key `kv_cart_items`. The checkout page reads items via `useCart()`. Adding to cart then navigating directly to `/thanh-toan` works without any extra plumbing.
- **Header structure**: `web/src/components/layout/Header.tsx` renders three layers: top utility bar, main header row, and the dark `MegaCategoryNav` (second bar with Góc Kỹ Thuật / Phụ Tùng Theo Hệ Thống / Tra Cứu Theo Hãng Xe / Thương Hiệu & OEM / Gói Bảo Dưỡng). `MegaCategoryNav` is wrapped in a `Suspense` boundary and carries `hidden md:block` — invisible on screens narrower than `md` (768 px).
- **Navigation consistency root cause**: All main storefront pages import and render `<Header />`, so the second nav IS present on desktop across pages. Two known gaps: (1) the loading fallback in `app/phu-tung/[slug]/page.tsx` returns a full-screen spinner **without** `<Header />`, so the nav vanishes while the product page loads; (2) on mobile viewports the `hidden md:block` class hides the entire second bar. If the user observed the nav missing on the homepage specifically, it needs browser verification — the homepage code always renders `<Header />` unconditionally. Auth pages (`dang-nhap`, `dang-ky`) intentionally have no Header.
- **Product detail CTA buttons**: Three buttons in a flex row — "Thêm vào giỏ hàng", "Đặt hàng ngay", "Tư vấn kỹ thuật". The first two have full padding; the contact/consult button uses `min-h-[48px]` with `flex items-center justify-center` but no explicit `px-*` padding, making it visually narrow on desktop (`sm:w-auto`).

---

## Implementation Plan

- [ ] 1. Add new locale strings to `vi.json` and `en.json` for the quantity-picker modal.

      Add the following keys inside the existing `"productDetail"` object:

      **vi.json** additions inside `"productDetail"`:
      ```json
      "selectQuantity": "Chọn số lượng",
      "quantityLabel": "Số lượng",
      "confirmAddToCart": "Thêm vào giỏ",
      "updateCartQuantity": "Cập nhật số lượng",
      "alreadyInCart": "Đã thêm vào giỏ hàng",
      "clickToChangeQty": "Nhấn để thay đổi số lượng"
      ```

      **en.json** additions inside `"productDetail"`:
      ```json
      "selectQuantity": "Select Quantity",
      "quantityLabel": "Quantity",
      "confirmAddToCart": "Add to Cart",
      "updateCartQuantity": "Update Quantity",
      "alreadyInCart": "Added to Cart",
      "clickToChangeQty": "Click to change quantity"
      ```

      Files: `web/src/locales/vi.json`, `web/src/locales/en.json`

      Verify: `cd web && npm run build` — TypeScript compilation must pass with no errors referencing missing locale keys.

- [ ] 2. Create the `AddToCartModal` component.

      Create `web/src/components/product/AddToCartModal.tsx` as a fully client-side modal dialog:

      - Props (all required, no `any`):
        ```ts
        interface AddToCartModalProps {
          isOpen: boolean;
          onClose: () => void;
          onConfirm: (quantity: number) => void;
          productName: string;
          initialQuantity: number;   // 1 on first open; existing cart qty on re-open
          maxQuantity: number;       // from product.stock_quantity
          dict: ReturnType<typeof getDictionary>;
          isUpdate: boolean;         // true when product already in cart (changes confirm label)
        }
        ```
      - Renders a fixed-position backdrop + centered white card (`rounded-2xl`, `shadow-xl`).
      - Quantity row: `-` button (disabled at 1), numeric display, `+` button (disabled at `maxQuantity`). Use `useState` seeded from `initialQuantity`.
      - Confirm button: shows `dict.productDetail.confirmAddToCart` when `isUpdate === false`, `dict.productDetail.updateCartQuantity` when `isUpdate === true`. Calls `onConfirm(qty)` then `onClose()`.
      - Cancel button: calls `onClose()`.
      - Closes on backdrop click and on `Escape` key (`useEffect` keydown listener).
      - Follow the visual style already used in `web/src/features/quote/FastQuoteModal.tsx` (bg-white, rounded-2xl border, sky-600 primary button).
      - Import `getDictionary` from `@/lib/i18n`.

      Files: `web/src/components/product/AddToCartModal.tsx`

      Verify: `cd web && npm run build` — new file must compile without TypeScript errors.

- [ ] 3. Rewrite the product detail page CTA section — fix all four issues in one pass on the same file.

      File: `web/src/app/phu-tung/[slug]/page.tsx`

      **3a — Fix navigation bar: include `<Header />` in the loading state.**

      The current loading early-return renders a full-screen spinner with no `<Header />`. Change it to wrap the spinner in a full-page shell that includes `<Header />`:

      ```tsx
      if (loading) {
        return (
          <div className="min-h-screen bg-slate-50 flex flex-col">
            <Header
              dict={dict}
              user={user}
              isLoading={isLoading}
              logout={logout}
              activeCarFilter={activeCarFilter}
              onOpenProfile={() => { window.location.href = "/ho-so"; }}
              cartCount={cartCount}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              searchCategory={searchCategory}
              setSearchCategory={setSearchCategory}
            />
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center space-y-3">
                <div className="h-10 w-10 rounded-full border-4 border-sky-600 border-t-transparent animate-spin mx-auto" />
                <p className="text-sm text-slate-500 font-medium">Đang tải thông tin phụ tùng...</p>
              </div>
            </div>
          </div>
        );
      }
      ```

      Note: If the homepage is also confirmed to be missing the nav (needs browser verification), the most likely cause is the mobile `hidden md:block` class on `MegaCategoryNav`. That is a separate design decision (mobile nav is handled by `MobileBottomNav`). No code change needed unless the product owner decides to expose the category links on mobile too.

      **3b — Fix 'Đặt hàng ngay' routing.**

      Change `handleOrderNow` to push to `/thanh-toan`:

      ```ts
      const handleOrderNow = () => {
        handleAddToCartDirect(1);  // keep addToCart; checkout reads from useCart
        router.push("/thanh-toan");
      };
      ```

      (The helper `handleAddToCartDirect` is the internal add-without-modal function from 3c below.)

      **3c — Replace direct add-to-cart with quantity-picker modal.**

      Add the following state variables:
      ```ts
      const [isAddModalOpen, setIsAddModalOpen] = useState(false);
      const [cartQuantity, setCartQuantity] = useState(0);  // 0 = not in cart
      ```

      Seed `cartQuantity` from the existing cart on mount (after `useCart` items are loaded). Add a `useEffect` that calls `readCartQty()` once items are available:
      ```ts
      // Seed the "already in cart" state once cart is loaded
      useEffect(() => {
        if (!product) return;
        const existing = items.find((i) => i.id === product.id);
        setCartQuantity(existing?.quantity ?? 0);
      }, [product, items]);
      ```

      Add a pure helper (not exported) that actually calls `addToCart`:
      ```ts
      const handleAddToCartDirect = (qty: number) => {
        if (!product) return;
        addToCart({
          id: product.id,
          slug: product.slug,
          oem_number: product.oem_number,
          name: product.name,
          brand_name: product.brand_name || "OEM Parts",
          image_url: product.image_url,
          grade: product.grade,
          retail_price: product.retail_price,
          wholesale_price: product.wholesale_price,
          stock_quantity: product.stock_quantity,
          warranty_months: product.warranty_months,
          compatibilities: product.compatibilities?.map((c) => ({
            make: c.make, model: c.model,
            year_from: c.year_from, year_to: c.year_to, engine: c.engine,
          })),
        }, qty);
        setCartQuantity(qty);
      };
      ```

      Note: `addToCart` in `useCart.ts` already accepts a `quantity` parameter as its second argument (`addToCart(item, quantity = 1)`). Pass `qty` there. When the product is already in cart, re-calling `addToCart` **replaces** the quantity rather than adding; to get a true replace, use `updateQuantity(product.id, qty)` from `useCart` instead. Decide based on UX expectation: since the user is explicitly picking a quantity in the modal, **replacing** is correct. Use `updateQuantity` when `cartQuantity > 0`:

      ```ts
      const handleConfirmModal = (qty: number) => {
        if (!product) return;
        if (cartQuantity > 0) {
          updateQuantity(product.id, qty);
        } else {
          addToCart({ ...productPayload }, qty);
        }
        setCartQuantity(qty);
      };
      ```

      Replace the existing "Thêm vào giỏ hàng" button with:
      ```tsx
      <button
        type="button"
        onClick={() => setIsAddModalOpen(true)}
        title={cartQuantity > 0 ? pd.clickToChangeQty : pd.addToCart}
        className={`flex-1 min-h-[48px] flex items-center justify-center gap-2 rounded-xl text-sm font-black transition shadow-sm ${
          cartQuantity > 0
            ? "bg-emerald-600 hover:bg-emerald-700 text-white"
            : "bg-sky-600 hover:bg-sky-500 text-white"
        }`}
      >
        {cartQuantity > 0 ? (
          <>
            <CheckCircle2 className="h-5 w-5" />
            <span>{pd.alreadyInCart}</span>
          </>
        ) : (
          <>
            <ShoppingCart className="h-5 w-5" />
            <span>{pd.addToCart}</span>
          </>
        )}
      </button>
      ```

      Render `<AddToCartModal>` at the bottom of the JSX (before `<Footer />`):
      ```tsx
      <AddToCartModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onConfirm={handleConfirmModal}
        productName={product.name}
        initialQuantity={cartQuantity > 0 ? cartQuantity : 1}
        maxQuantity={product.stock_quantity}
        dict={dict}
        isUpdate={cartQuantity > 0}
      />
      ```

      Remove the now-unused `addedToCart` state and its `setTimeout` (the 2.5-second flash).
      Remove the old `handleAddToCart` function (replaced by `handleAddToCartDirect` and `handleConfirmModal`).

      **3d — Fix 'Tư vấn kỹ thuật' button padding.**

      Locate the `<a href="tel:...">` contact button in the CTA row. Add `px-4` to its `className` (the button already has `min-h-[48px]` for height; the gap is horizontal padding):

      Current:
      ```
      "sm:w-auto w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border-2 border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 text-sm font-black transition"
      ```
      After:
      ```
      "sm:w-auto w-full min-h-[48px] px-4 flex items-center justify-center gap-2 rounded-xl border-2 border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 text-sm font-black transition"
      ```

      Also add the `updateQuantity` import from `useCart` at the top of the file (it's already exported from `useCart.ts` but not currently destructured in the page).

      Add the import for `AddToCartModal`:
      ```ts
      import AddToCartModal from "@/components/product/AddToCartModal";
      ```

      Files: `web/src/app/phu-tung/[slug]/page.tsx`

      Verify: `cd web && npm run build` — full TypeScript build must pass. Then `npm run lint` — no lint errors. Visually confirm:
      - Loading state shows the dark second nav bar.
      - "Đặt hàng ngay" navigates to `/thanh-toan` (not `/gio-hang`).
      - "Thêm vào giỏ hàng" opens the modal; confirming sets the button to emerald "Đã thêm vào giỏ hàng"; clicking again reopens the modal with the existing quantity.
      - On page load where the product is already in the cart, the button starts in the emerald "Đã thêm" state.
      - "Tư vấn kỹ thuật" button has visible horizontal padding, visual weight matches the other buttons in the row.

---

## Assumptions & notes

- **No backend changes needed.** All four fixes are purely frontend. Cart state flows entirely through `localStorage` → `useCart` → checkout page.
- **`updateQuantity` from `useCart`** is already exported; just add it to the destructuring in `phu-tung/[slug]/page.tsx`.
- **Mobile nav for the second bar**: `MegaCategoryNav` is intentionally `hidden md:block`. The mobile nav (`MobileBottomNav`) covers Home / Search / Garage / Cart / Account. Category navigation on mobile is not in scope unless the product owner explicitly requests it.
- **`handleOrderNow` quantity**: "Đặt hàng ngay" should bypass the quantity modal and immediately add 1 unit then go to checkout — this matches the user's intent ("đặt hàng ngay" = order right now). If the product owner later wants a quantity step here too, that is a follow-up change.
- **`addedToCart` timeout removal**: The old 2500 ms flash state is fully replaced by the persistent `cartQuantity` state; remove it to avoid confusing dual state.
- **`handleAddTierToCart`** (used by PartTierComparison component) does not need a modal — it's a "select this tier" action from the comparison table, not a primary CTA. Leave it as-is.
