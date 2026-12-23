const fs = require("fs");
const path = require("path");

function getKeys(obj, prefix = "") {
  let keys = [];
  for (const k in obj) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof obj[k] === "object" && obj[k] !== null && !Array.isArray(obj[k])) {
      keys = keys.concat(getKeys(obj[k], full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

function verifyApp(name, dir) {
  const viPath = path.join(dir, "src/locales/vi.json");
  const enPath = path.join(dir, "src/locales/en.json");

  const vi = JSON.parse(fs.readFileSync(viPath, "utf-8"));
  const en = JSON.parse(fs.readFileSync(enPath, "utf-8"));

  const viKeys = new Set(getKeys(vi));
  const enKeys = new Set(getKeys(en));

  const missingInEn = [...viKeys].filter((k) => !enKeys.has(k));
  const missingInVi = [...enKeys].filter((k) => !viKeys.has(k));

  console.log(`=== ${name} Locale Check ===`);
  console.log(`Total vi keys: ${viKeys.size}, Total en keys: ${enKeys.size}`);
  if (missingInEn.length > 0) {
    console.warn(`[WARN] Missing in en.json (${missingInEn.length}):`, missingInEn.slice(0, 5));
  }
  if (missingInVi.length > 0) {
    console.warn(`[WARN] Missing in vi.json (${missingInVi.length}):`, missingInVi.slice(0, 5));
  }
  if (missingInEn.length === 0 && missingInVi.length === 0) {
    console.log(`[PASS] 100% key parity between vi.json and en.json in ${name}`);
  }
  return missingInEn.length === 0 && missingInVi.length === 0;
}

const root = path.resolve(__dirname, "..");
const adminOk = verifyApp("Admin", path.join(root, "admin"));
const webOk = verifyApp("Web", path.join(root, "web"));

if (!adminOk || !webOk) {
  console.log("Some locale keys need synchronization.");
} else {
  console.log("All locale dictionary keys are perfectly synchronized!");
}
