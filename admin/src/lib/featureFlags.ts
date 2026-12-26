export const FEATURE_FLAGS = {
  sellerMarketplace: process.env.NEXT_PUBLIC_ENABLE_SELLER_MARKETPLACE !== "false",
  multiPartyChat: process.env.NEXT_PUBLIC_ENABLE_MULTI_PARTY_CHAT !== "false",
  aiSearch: process.env.NEXT_PUBLIC_ENABLE_AI_SEARCH !== "false",
} as const;
