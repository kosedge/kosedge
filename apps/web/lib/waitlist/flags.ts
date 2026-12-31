/**
 * Waitlist / founding-member capture — fail-closed kill switch.
 *
 * Both must be true to enable:
 *   1. This module constant (code review / ship gate)
 *   2. Server env WAITLIST_CAPTURE_ENABLED exactly "true" (trim, case-insensitive)
 *
 * Unset, invalid, aliases (1/yes/on), and NEXT_PUBLIC_WAITLIST_CAPTURE_ENABLED
 * never enable the API. Client env is UI-only and must not grant capture.
 *
 * Default is off. Do not flip without owner CLEAR + counsel on privacy copy.
 */

export const WAITLIST_CAPTURE_ENABLED = false;

const TRUE = "true";

export function isWaitlistCaptureEnabled(): boolean {
  if (!WAITLIST_CAPTURE_ENABLED) return false;
  const raw = process.env.WAITLIST_CAPTURE_ENABLED;
  if (typeof raw !== "string") return false;
  return raw.trim().toLowerCase() === TRUE;
}
