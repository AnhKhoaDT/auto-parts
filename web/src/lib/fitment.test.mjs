import test from "node:test";
import assert from "node:assert/strict";
import { fitsCar } from "./carFilter.ts";
import { decodeVin, SAMPLE_VINS } from "../features/vin/vinDecoder.ts";

test("fitment respects year and engine", () => {
  const list = [{ make: "Toyota", model: "Vios", year_from: 2018, year_to: 2022, engine: "1.5L 2NR-FE" }];
  assert.equal(fitsCar(list, "Toyota Vios (2021) 1.5L Xăng"), true);
  assert.equal(fitsCar(list, "Toyota Vios (2015) 1.5L"), false);
  assert.equal(fitsCar(list, "Toyota Vios (2021) 1.8L"), false);
  assert.equal(fitsCar(list, "Toyota Vios"), true);
});

test("unknown VIN is not guessed", () => {
  assert.equal(decodeVin("WBA12345678901234"), null);
  assert.equal(decodeVin("RL4ZZ12E0M1234567"), null);
  for (const sample of SAMPLE_VINS) assert.ok(sample.label.endsWith(String(decodeVin(sample.vin)?.year)), sample.label);
});
