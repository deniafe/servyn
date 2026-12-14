/**
 * Integer-pence money formatting for client and server surfaces (U24).
 * Money is stored and summed as integer pence; conversion to pounds happens
 * exactly once, here, at display time — never as float arithmetic.
 */
export function formatPence(amountMinor: number): string {
  const safe = Number.isFinite(amountMinor) ? Math.trunc(amountMinor) : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const pounds = Math.floor(abs / 100);
  const pence = abs % 100;
  return `${sign}£${pounds.toLocaleString("en-GB")}.${String(pence).padStart(2, "0")}`;
}

export function penceFromGBPInput(raw: string): number {
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed * 100);
}
