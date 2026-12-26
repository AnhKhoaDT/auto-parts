"use client";

import { useEffect, useState } from "react";
import { getApiUrl } from "@/lib/api";

// useB2B reads the public settings, which sellers may see too; false until loaded.
export function useB2B() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    fetch(`${getApiUrl()}/settings`)
      .then((res) => res.json())
      .then(({ settings }) => setEnabled(settings?.feature_flags?.b2b_garage === true))
      .catch(() => {});
  }, []);
  return enabled;
}
