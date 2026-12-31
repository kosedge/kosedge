"use client";

import AgeGate from "@/components/legal/AgeGate";
import CookieNotice from "@/components/legal/CookieNotice";

/** Site-wide 21+ gate and cookie acknowledgement. No session fetch. */
export default function LegalNotices() {
  return (
    <>
      <AgeGate />
      <CookieNotice />
    </>
  );
}
