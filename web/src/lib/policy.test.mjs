import assert from "node:assert";
import { readFileSync } from "node:fs";
import { fillTemplate } from "./policy.mjs";

assert.equal(fillTemplate("MST: {tax_code}", { tax_code: "01" }), "MST: 01");
assert.equal(fillTemplate("MST: {tax_code}", { tax_code: " " }), null);
assert.equal(fillTemplate("plain", {}), "plain");

const read = (l) => JSON.parse(readFileSync(new URL(`../locales/policies.${l}.json`, import.meta.url)));
assert.deepEqual(Object.keys(read("en").pages), Object.keys(read("vi").pages));
console.log("ok");
