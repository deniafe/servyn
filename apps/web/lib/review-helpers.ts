/**
 * Build a privacy-safe display name from a customer's display name string.
 * Returns "First L." — e.g. "Amara T." — never exposing the full surname.
 * Falls back to "Customer" when the name is absent.
 */
export function buildCustomerDisplayName(
  displayName: string | null | undefined,
): string {
  const trimmed = (displayName ?? "").trim();
  if (!trimmed) return "Customer";
  const parts = trimmed.split(/\s+/);
  const first = parts[0] ?? "";
  const last = parts[parts.length - 1];
  if (!first) return "Customer";
  if (parts.length === 1 || !last || last === first) return first;
  return `${first} ${last.charAt(0).toUpperCase()}.`;
}
