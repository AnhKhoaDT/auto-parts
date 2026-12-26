import { test } from "node:test";
import assert from "node:assert/strict";
import { shippingTotal } from "./shipping.mjs";

const line = (seller_id, retail_price, quantity = 1) => ({ seller_id, retail_price, quantity });

test("each shop pays its own parcel", () => {
  const cart = [line("a", 450000), line("b", 220000, 2), line("c", 180000, 2)];
  assert.equal(shippingTotal(cart, 1000000, 45000), 135000);
});

test("a shop above the threshold ships free", () => {
  assert.equal(shippingTotal([line("a", 1000000), line("b", 100000)], 1000000, 45000), 45000);
  assert.equal(shippingTotal([], 1000000, 45000), 0);
});
