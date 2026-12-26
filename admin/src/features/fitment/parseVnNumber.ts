// Returns undefined for a blank cell and -1 for anything unreadable, which the API rejects.
export function parseVnNumber(raw: string): number | undefined {
  const text = raw.replace(/\s|đ|₫|vnd/gi, "");
  if (!text) return undefined;
  if (/^\d+$/.test(text)) return Number(text);
  return /^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(text) ? Number(text.replace(/[.,]/g, "")) : -1;
}
