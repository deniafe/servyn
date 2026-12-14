"use client";
import { useUser } from "@clerk/nextjs";
import { NotificationsMenu } from "./NotificationsMenu";

/**
 * Renders the notifications bell only when the user is signed in.
 * Client component so we can call useUser() without server/client boundary issues.
 */
export function ClientNotificationsBell() {
  const { isSignedIn } = useUser();
  if (!isSignedIn) return null;
  return <NotificationsMenu />;
}
