export const CONSENT_COOKIE_NAME = "sv_consent";
export const CONSENT_CHANGE_EVENT = "servyn-cookie-consent-change";
export const OPEN_CONSENT_EVENT = "servyn-open-cookie-preferences";

export interface ConsentPreferences {
  essential: true;
  analytics: boolean;
  maps: boolean;
  marketing: boolean;
  ai_match?: boolean;
  updatedAt: string;
  version: 1;
}

export function parseConsent(raw: string | null): ConsentPreferences | null {
  if (!raw || raw === "ssr-hidden") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;

    // Compact sv_consent cookie format: { a: 0|1, mp?: 0|1, m?: 0|1, v: 1 }
    if (typeof obj["a"] === "number" && (obj["v"] === 1 || obj["v"] === undefined)) {
      return {
        essential: true,
        analytics: obj["a"] === 1,
        maps: obj["mp"] === 1,
        marketing: obj["m"] === 1,
        updatedAt: new Date().toISOString(),
        version: 1,
      };
    }

    if (obj["essential"] !== true) return null;
    if (typeof obj["analytics"] !== "boolean") return null;

    return {
      essential: true,
      analytics: obj["analytics"],
      maps: typeof obj["maps"] === "boolean" ? obj["maps"] : false,
      marketing: typeof obj["marketing"] === "boolean" ? obj["marketing"] : false,
      ...(typeof obj["ai_match"] === "boolean" ? { ai_match: obj["ai_match"] } : {}),
      updatedAt: typeof obj["updatedAt"] === "string" ? obj["updatedAt"] : new Date().toISOString(),
      version: 1,
    };
  } catch {
    return null;
  }
}

export function readStoredConsentRaw(): string | null {
  if (typeof window === "undefined") return "ssr-hidden";
  try {
    const prefix = `${CONSENT_COOKIE_NAME}=`;
    const match = document.cookie
      .split("; ")
      .find((row) => row.startsWith(prefix));
    if (!match) return null;
    return decodeURIComponent(match.slice(prefix.length));
  } catch {
    return null;
  }
}

export function readStoredConsent(): ConsentPreferences | null {
  return parseConsent(readStoredConsentRaw());
}

export function writeStoredConsent(input: {
  analytics: boolean;
  maps?: boolean;
  marketing?: boolean;
  ai_match?: boolean;
  updatedAt?: string;
}): ConsentPreferences {
  const prefs: ConsentPreferences = {
    essential: true,
    analytics: input.analytics,
    maps: input.maps ?? false,
    marketing: input.marketing ?? false,
    ...(input.ai_match !== undefined ? { ai_match: input.ai_match } : {}),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
    version: 1,
  };

  if (typeof window !== "undefined") {
    try {
      const cookieVal = encodeURIComponent(
        JSON.stringify({
          a: prefs.analytics ? 1 : 0,
          mp: prefs.maps ? 1 : 0,
          m: prefs.marketing ? 1 : 0,
          v: 1,
        }),
      );
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${CONSENT_COOKIE_NAME}=${cookieVal}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
      window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
    } catch {
      // Ignore storage write failures when cookies are restricted.
    }
  }

  return prefs;
}

export function subscribeConsent(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
  };
}

export function openCookiePreferences(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
}
