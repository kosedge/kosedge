"use client";

import { SessionProvider } from "next-auth/react";
import UserMenu from "@/components/auth/UserMenu";

/**
 * Isolated session island so marketing pages can show Sign In / account
 * without wrapping the whole document in SessionProvider.
 */
export default function PublicAccountNav({
  className,
}: {
  className?: string;
}) {
  return (
    <div className={className}>
      <SessionProvider>
        <UserMenu />
      </SessionProvider>
    </div>
  );
}
