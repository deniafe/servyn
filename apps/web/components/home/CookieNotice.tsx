"use client";

import * as React from "react";
import { useAuth } from "@clerk/nextjs";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  OPEN_CONSENT_EVENT,
  parseConsent,
  readStoredConsentRaw,
  subscribeConsent,
  writeStoredConsent,
} from "@/lib/consent";

function getServerConsentSnapshot(): string | null {
  return "ssr-hidden";
}

export function CookieNotice() {
  const shouldReduceMotion = useReducedMotion();
  const { isSignedIn } = useAuth();

  const storedConsentRaw = React.useSyncExternalStore(
    subscribeConsent,
    readStoredConsentRaw,
    getServerConsentSnapshot,
  );
  const storedConsent = parseConsent(storedConsentRaw);

  const [prefsOpen, setPrefsOpen] = React.useState(false);
  const [analytics, setAnalytics] = React.useState(false);
  const [maps, setMaps] = React.useState(false);

  // Sync from DB when signed in if local storage has no decision yet.
  React.useEffect(() => {
    if (!isSignedIn || storedConsent !== null) return;
    let active = true;

    void fetch("/api/v1/me/consent")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            consent?: {
              analytics: boolean;
              maps?: boolean;
              marketing?: boolean;
              updatedAt?: string;
            } | null;
          } | null,
        ) => {
          if (!active || !data?.ok || !data.consent) return;
          writeStoredConsent({
            analytics: data.consent.analytics,
            maps: data.consent.maps ?? false,
            marketing: data.consent.marketing ?? false,
            updatedAt: data.consent.updatedAt,
          });
        },
      )
      .catch(() => {
        // Non-blocking: fall back to banner prompt if consent fetch fails.
      });

    return () => {
      active = false;
    };
  }, [isSignedIn, storedConsent]);

  // Listen for programmatic open events (Footer, /account).
  React.useEffect(() => {
    const handleOpen = () => {
      const current = parseConsent(readStoredConsentRaw());
      if (current) {
        setAnalytics(current.analytics);
        setMaps(current.maps);
      } else {
        setAnalytics(false);
        setMaps(false);
      }
      setPrefsOpen(true);
    };
    window.addEventListener(OPEN_CONSENT_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, handleOpen);
  }, []);

  function persistConsent(next: { analytics: boolean; maps: boolean }) {
    const payload = { analytics: next.analytics, maps: next.maps, marketing: false };
    writeStoredConsent(payload);
    if (isSignedIn) {
      void fetch("/api/v1/me/consent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => {
        // Local consent is already saved; DB sync is best-effort.
      });
    }
  }

  const isVisible = storedConsentRaw === null;

  return (
    <>
      <AnimatePresence>
        {isVisible && (
          <motion.aside
            role="region"
            aria-label="Cookie notice"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={
              shouldReduceMotion ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.34 }
            }
            className="apple-glass-dock fixed right-4 bottom-4 left-4 z-[120] rounded-[12px] border border-cream/10 px-4 py-3 text-cream shadow-[0_12px_32px_rgba(7,30,22,0.4)] min-[721px]:right-auto min-[721px]:bottom-4 min-[721px]:left-6 min-[721px]:w-auto"
          >
            <div className="flex flex-col gap-3 min-[721px]:flex-row min-[721px]:items-center min-[721px]:gap-4">
              <p className="text-[12px] text-cream-75">
                Essential cookies keep Servyn working; analytics are optional.
              </p>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => persistConsent({ analytics: true, maps: true })}
                  className="h-8 cursor-pointer rounded-[8px] border border-cream/25 bg-leaf-900 px-3 text-[12px] font-medium text-cream transition-colors duration-150 ease-standard hover:bg-leaf-800"
                >
                  Accept
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => persistConsent({ analytics: false, maps: false })}
                  className="h-8 cursor-pointer rounded-[8px] border border-cream/25 bg-leaf-900 px-3 text-[12px] font-medium text-cream transition-colors duration-150 ease-standard hover:bg-leaf-800"
                >
                  Essential only
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    if (storedConsent) {
                      setAnalytics(storedConsent.analytics);
                      setMaps(storedConsent.maps);
                    } else {
                      setAnalytics(false);
                      setMaps(false);
                    }
                    setPrefsOpen(true);
                  }}
                  className="h-8 cursor-pointer rounded-[8px] border border-cream/25 bg-leaf-900 px-3 text-[12px] font-medium text-cream transition-colors duration-150 ease-standard hover:bg-leaf-800"
                >
                  Preferences
                </motion.button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <Dialog open={prefsOpen} onOpenChange={setPrefsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cookie preferences</DialogTitle>
            <DialogDescription>
              Essential cookies keep your session and basket working. Optional analytics and
              interactive map tiles only load with your consent.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-md border border-line bg-surface-2 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">Essential cookies</p>
                <p className="text-xs text-mut">
                  Always on for security, sign-in, and booking state.
                </p>
              </div>
              <span className="rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-mint-d">
                Always on
              </span>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-md border border-line bg-surface px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">Analytics (PostHog EU)</p>
                <p className="text-xs text-mut">
                  Helps us improve search accuracy and Manchester coverage.
                </p>
              </div>
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="size-4 accent-leaf-600"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-md border border-line bg-surface px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">Maps (service area map tiles)</p>
                <p className="text-xs text-mut">
                  Loads interactive OpenStreetMap tiles on provider pages.
                </p>
              </div>
              <input
                type="checkbox"
                checked={maps}
                onChange={(e) => setMaps(e.target.checked)}
                className="size-4 accent-leaf-600"
              />
            </label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPrefsOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                persistConsent({ analytics, maps });
                setPrefsOpen(false);
              }}
            >
              Save preferences
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
