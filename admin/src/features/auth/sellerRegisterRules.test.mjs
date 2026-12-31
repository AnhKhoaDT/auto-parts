import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY, toPayload, validateStep } from "./sellerRegisterRules.ts";

test("empty steps report every required field", () => {
  assert.deepEqual(Object.values(validateStep(0, EMPTY)), Array(5).fill("required"));
  assert.equal(validateStep(2, EMPTY).legal_type, "required");
});

test("phone, identity and tax formats", () => {
  assert.equal(validateStep(0, { ...EMPTY, phone: "39595864" }).phone, "phone");
  assert.equal(validateStep(0, { ...EMPTY, phone: "0395958640" }).phone, undefined);
  assert.equal(validateStep(2, { ...EMPTY, legal_type: "INDIVIDUAL", id_number: "123" }).id_number, "citizenId");
  assert.equal(validateStep(2, { ...EMPTY, legal_type: "COMPANY", id_number: "0312345678" }).id_number, undefined);
  assert.equal(validateStep(3, { ...EMPTY, tax_code: "0312345678-001" }).tax_code, undefined);
  assert.equal(validateStep(3, { ...EMPTY, tax_code: "12" }).tax_code, "taxCode");
});

test("payload nests identity and keeps the pickup address", () => {
  const body = toPayload({ ...EMPTY, address: "kho", legal_address: "nha", tax_code: "1" }, true);
  assert.equal(body.address, "kho");
  assert.deepEqual([body.verification.address, body.verification.tax_code, body.accept_terms], ["nha", "1", true]);
  assert.equal("legal_address" in body, false);
});
