"use client";
import { useEffect } from "react";

function labelTable(table: HTMLTableElement) {
  const headers = Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent?.trim() ?? "");
  if (headers.length === 0 || table.hasAttribute("data-no-cards")) return;
  table.setAttribute("data-cards", "");
  table.querySelectorAll("tbody > tr").forEach((row) => {
    Array.from(row.children).forEach((cell, i) => {
      const el = cell as HTMLElement;
      if (el.hasAttribute("colspan")) return;
      const label = headers[i] ?? "";
      if (el.dataset.label !== label) el.dataset.label = label;
    });
  });
}

// Mirrors header text into cells so CSS can render rows as cards on phones.
export default function ResponsiveTables() {
  useEffect(() => {
    const run = () => document.querySelectorAll("table").forEach(labelTable);
    run();
    const observer = new MutationObserver(run);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return null;
}
