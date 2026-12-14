/**
 * Safely extract a human-readable error message from a Servyn API JSON response.
 * Routes return `{ ok: false, error: { code, message } }` or `{ error: string }`.
 */
export function extractApiError(data: unknown, fallback = "Request failed"): string {
  if (typeof data !== "object" || data === null) return fallback;
  if ("error" in data) {
    const err = (data as { error: unknown }).error;
    if (typeof err === "string" && err.trim().length > 0) return err;
    if (typeof err === "object" && err !== null && "message" in err) {
      const msg = (err as { message: unknown }).message;
      if (typeof msg === "string" && msg.trim().length > 0) return msg;
    }
  }
  if ("message" in data) {
    const msg = (data as { message: unknown }).message;
    if (typeof msg === "string" && msg.trim().length > 0) return msg;
  }
  return fallback;
}
