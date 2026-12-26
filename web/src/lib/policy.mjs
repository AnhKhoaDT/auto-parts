// Fills {key} placeholders; returns null when any is empty so unknown owner facts never show.
export function fillTemplate(text, values) {
  let missing = false;
  const out = text.replace(/\{(\w+)\}/g, (_, key) => {
    const value = String(values[key] ?? "").trim();
    if (!value) missing = true;
    return value;
  });
  return missing ? null : out;
}
