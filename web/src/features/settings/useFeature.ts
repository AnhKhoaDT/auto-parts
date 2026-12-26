"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// useFeature is false until settings load, so a switched-off feature never flashes on screen.
export function useFeature(key: "b2b_garage" | "ai_search") {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    api
      .getSettings()
      .then((res) => setEnabled(res.settings?.feature_flags?.[key] === true))
      .catch(() => {});
  }, [key]);
  return enabled;
}
