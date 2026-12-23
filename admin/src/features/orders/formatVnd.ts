const vndNumber = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });

// formatVnd renders whole dong amounts such as 180.000đ.
export const formatVnd = (amount: number) => `${vndNumber.format(Math.round(amount))}đ`;
