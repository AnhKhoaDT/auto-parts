"use client";

import { useEffect, useState } from "react";
import { catalogApi } from "@/lib/api";

// useForumEnabled is null while loading; a missing flag or an unreachable API means closed.
export function useForumEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    catalogApi
      .getSettings()
      .then((res) => setEnabled(res.settings?.feature_flags?.forum === true))
      .catch(() => setEnabled(false));
  }, []);
  return enabled;
}
