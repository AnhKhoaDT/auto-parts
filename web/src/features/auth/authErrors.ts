import type { getDictionary } from "@/lib/i18n";
type AuthErrors = ReturnType<typeof getDictionary>["auth"]["errors"];
const VN_PHONE = /^(0|\+84)[0-9]{9,10}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Mirrors the backend rules so users see the problem before the request.
export function validateRegister(
  v: { fullName: string; email: string; phone: string; password: string },
  e: AuthErrors,
): string | null {
  const nameLen = Array.from(v.fullName.trim()).length;
  if (nameLen < 2 || nameLen > 100) return e.invalidName;
  if (v.email.length > 254 || !EMAIL.test(v.email)) return e.invalidEmail;
  const phone = v.phone.replace(/\s/g, "");
  if (phone && !VN_PHONE.test(phone)) return e.invalidPhone;
  if (v.password.length < 8) return e.weakPassword;
  if (new TextEncoder().encode(v.password).length > 72) return e.passwordTooLong;
  return null;
}
// authErrorMessage maps an API error code to a localized message.
export function authErrorMessage(err: unknown, e: AuthErrors): string {
  const code = (err as { code?: string } | null)?.code;
  switch (code) {
    case "INVALID_CREDENTIALS":
      return e.invalidCredentials;
    case "EMAIL_NOT_VERIFIED":
      return e.emailNotVerified;
    case "EMAIL_EXISTS":
      return e.emailExists;
    case "WEAK_PASSWORD":
      return e.weakPassword;
    case "INVALID_INPUT":
      return e.invalidInput;
    case "ERR_RATE_LIMIT":
      return e.tooManyRequests;
    default:
      return e.networkError;
  }
}
