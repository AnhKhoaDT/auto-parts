// Mirrors the server rules in seller/validation.go and verification.go, so errors show under their field.
export type LegalType = "" | "INDIVIDUAL" | "HOUSEHOLD" | "COMPANY";

export const EMPTY = {
  email: "",
  password: "",
  full_name: "",
  phone: "",
  shop_name: "",
  description: "",
  address: "",
  province: "",
  supports_cod: true,
  legal_type: "" as LegalType,
  legal_name: "",
  id_number: "",
  legal_address: "",
  tax_code: "",
  bank_code: "",
  bank_name: "",
  bank_account_number: "",
  bank_account_name: "",
};

export type SellerApplication = typeof EMPTY;
export type FieldName = Exclude<keyof SellerApplication, "supports_cod">;
export type ErrorKey =
  | "required" | "email" | "password" | "fullName" | "phone" | "shopName" | "citizenId" | "regNumber" | "taxCode" | "tooLong";

export const STEP_FIELDS: FieldName[][] = [
  ["email", "password", "full_name", "phone", "shop_name"],
  ["address"],
  ["legal_type", "legal_name", "id_number", "legal_address"],
  ["tax_code"],
];

const between = (v: string, min: number, max: number) => Array.from(v).length >= min && Array.from(v).length <= max;

const RULES: Partial<Record<FieldName, (v: string, form: SellerApplication) => ErrorKey | null>> = {
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : "email"),
  password: (v) => {
    const bytes = new TextEncoder().encode(v).length;
    return bytes >= 8 && bytes <= 72 ? null : "password";
  },
  full_name: (v) => (between(v, 2, 100) ? null : "fullName"),
  phone: (v) => (/^(0|\+84)\d{9}$/.test(v) ? null : "phone"),
  shop_name: (v) => (between(v, 2, 120) ? null : "shopName"),
  legal_name: (v) => (between(v, 1, 255) ? null : "tooLong"),
  legal_address: (v) => (between(v, 1, 500) ? null : "tooLong"),
  id_number: (v, form) => {
    if (form.legal_type === "INDIVIDUAL") return /^\d{12}$/.test(v) ? null : "citizenId";
    return /^[0-9A-Za-z./-]{5,20}$/.test(v) ? null : "regNumber";
  },
  tax_code: (v) => (/^(\d{10}(-\d{3})?|\d{12})$/.test(v) ? null : "taxCode"),
};

export function validateStep(step: number, form: SellerApplication): Partial<Record<FieldName, ErrorKey>> {
  const errors: Partial<Record<FieldName, ErrorKey>> = {};
  for (const name of STEP_FIELDS[step] ?? []) {
    const value = name === "password" ? form[name] : form[name].trim();
    const error = value ? (RULES[name]?.(value, form) ?? null) : "required";
    if (error) errors[name] = error;
  }
  return errors;
}

// The API takes identity and tax data as one nested object.
export function toPayload(form: SellerApplication, acceptTerms: boolean) {
  const { legal_type, legal_name, id_number, legal_address, tax_code, ...shop } = form;
  return {
    ...shop,
    accept_terms: acceptTerms,
    verification: { legal_type, legal_name, id_number, tax_code, address: legal_address },
  };
}
