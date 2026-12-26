"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// useHotline returns the admin-configured hotline, empty until it loads, so no placeholder number is ever shown.
export function useHotline() {
  const [hotline, setHotline] = useState("");
  useEffect(() => {
    api
      .getSettings()
      .then((res) => setHotline(res.settings?.hotline ?? ""))
      .catch(() => {});
  }, []);
  return hotline;
}
