// The server charges each shop's parcel separately, each with its own free-shipping threshold.
/**
 * @param {{ seller_id?: string, retail_price: number, quantity: number }[]} items
 * @param {number} freeThreshold
 * @param {number} fee
 * @returns {number}
 */
export function shippingTotal(items, freeThreshold, fee) {
  const bySeller = new Map();
  for (const i of items) {
    const key = i.seller_id ?? "";
    bySeller.set(key, (bySeller.get(key) ?? 0) + i.retail_price * i.quantity);
  }
  return [...bySeller.values()].filter((subtotal) => subtotal < freeThreshold).length * fee;
}
