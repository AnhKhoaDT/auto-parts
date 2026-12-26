"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// useB2B is false until settings load, so a wholesale price never flashes while the feature is off.
export function useB2B() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    api
      .getSettings()
      .then((res) => setEnabled(res.settings?.b2b_available === true && res.settings.feature_flags?.b2b_garage !== false))
      .catch(() => {});
  }, []);
  return enabled;
}
