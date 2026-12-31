import { ACCOUNT_UNAVAILABLE_COPY } from "@/lib/auth/account-unavailable";

export default function AccountUnavailableBanner({
  testId = "account-unavailable",
}: {
  testId?: string;
}) {
  return (
    <div
      role="status"
      data-testid={testId}
      className="rounded-xl border border-amber-200/35 bg-amber-200/10 px-4 py-3 text-sm leading-6 text-amber-100/90"
    >
      {ACCOUNT_UNAVAILABLE_COPY}
    </div>
  );
}
