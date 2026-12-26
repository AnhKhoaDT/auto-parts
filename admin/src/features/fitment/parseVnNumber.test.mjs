import test from "node:test";
import assert from "node:assert/strict";
import { parseVnNumber } from "./parseVnNumber.ts";

test("parses Vietnamese number formats", () => {
  for (const [raw, want] of [["180.000", 180000], ["180,000", 180000], ["1.250.000 đ", 1250000], ["180000", 180000], ["0", 0]]) {
    assert.equal(parseVnNumber(raw), want, raw);
  }
  assert.equal(parseVnNumber("  "), undefined);
  for (const raw of ["1,5", "18.00", "1.000,000", "-5", "abc"]) assert.equal(parseVnNumber(raw), -1, raw);
});
