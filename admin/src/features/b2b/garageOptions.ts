export const GARAGE_TIERS = [
  { key: "SILVER", discount: 10, creditLimit: 30_000_000 },
  { key: "GOLD", discount: 15, creditLimit: 50_000_000 },
  { key: "VIP", discount: 22, creditLimit: 100_000_000 },
] as const;
export const GARAGE_STATUSES = ["ACTIVE", "PENDING", "SUSPENDED"] as const;
