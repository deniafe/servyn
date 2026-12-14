const memoryCooldowns = new Map<string, number>();

export function resetProfileCoachCooldowns(): void {
  memoryCooldowns.clear();
}

/**
 * Checks an in-memory cooldown key. Returns remaining whole seconds (>= 1)
 * if the cooldown is still active, or sets the new expiry and returns null.
 */
export function checkAndSetMemoryCooldown(
  key: string,
  cooldownSeconds: number,
  nowMs: number = Date.now(),
): number | null {
  const expiresAt = memoryCooldowns.get(key);
  if (expiresAt !== undefined && expiresAt > nowMs) {
    return Math.max(1, Math.ceil((expiresAt - nowMs) / 1000));
  }

  if (memoryCooldowns.size > 500) {
    for (const [k, exp] of memoryCooldowns.entries()) {
      if (exp <= nowMs) memoryCooldowns.delete(k);
    }
  }

  memoryCooldowns.set(key, nowMs + cooldownSeconds * 1000);
  return null;
}
