import type { AdminOrder } from "./PackingSlipModal";
type Status = AdminOrder["status"];
const NEXT: Record<Status, Status[]> = {
  CHO_THANH_TOAN: ["DANG_XU_LY", "DA_HUY"],
  DANG_XU_LY: ["DANG_GIAO_2H", "DA_HUY"],
  DANG_GIAO_2H: ["HOAN_THANH", "DA_HUY"],
  HOAN_THANH: [],
  DA_HUY: [],
};
// statusChoices mirrors the backend transition rules: current status plus the allowed next ones.
export const statusChoices = (current: Status): Status[] => [current, ...NEXT[current]];
