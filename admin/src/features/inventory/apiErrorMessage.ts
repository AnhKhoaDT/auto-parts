// apiErrorMessage turns an API error code into the localized reason, falling back to a generic one.
export function apiErrorMessage(err: unknown, messages: Record<string, string>, fallback: string): string {
  const code = (err as { code?: string } | null)?.code;
  return (code && messages[code]) || fallback;
}
