import type { getDictionary } from "@/lib/i18n";

type CommunityDict = ReturnType<typeof getDictionary>["communityPage"];

export function postCategoryLabel(code: string, c: CommunityDict): string {
  const labels: Record<string, string> = {
    KY_THUAT: c.catTech,
    BAO_DUONG: c.catMaintenance,
    XE_DIEN: c.catEv,
    KHUYEN_MAI: c.catPromo,
  };
  return labels[code] ?? code;
}
