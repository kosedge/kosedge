// apps/web/app/providers.tsx
"use client";

import { SessionProvider } from "next-auth/react";
import { ReactNode } from "react";
import AgeGate from "@/components/legal/AgeGate";
import CookieNotice from "@/components/legal/CookieNotice";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      {children}
      <AgeGate />
      <CookieNotice />
    </SessionProvider>
  );
}
