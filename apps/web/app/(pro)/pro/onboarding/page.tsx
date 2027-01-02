import ProAppChrome from "@/components/pro/nav/ProAppChrome";
import ProOnboardingFlow from "@/components/pro/dashboard/ProOnboardingFlow";
import { auth } from "@/lib/auth";
import {
  PREFERENCES_UNAVAILABLE_MESSAGE,
  getPreferenceStore,
  isPreferenceStoreUnavailable,
} from "@/lib/preferences";
import type { UserPreferenceRecord } from "@/lib/preferences";

export const dynamic = "force-dynamic";

export default async function ProOnboardingPage() {
  const session = await auth();
  const userId = session?.user?.id ?? "pro-preview";
  let initial: UserPreferenceRecord | null = null;
  let unavailable: string | null = null;
  try {
    initial = await getPreferenceStore().get(userId);
  } catch (err) {
    if (!isPreferenceStoreUnavailable(err)) throw err;
    unavailable = PREFERENCES_UNAVAILABLE_MESSAGE;
  }

  return (
    <ProAppChrome>
      {unavailable ? (
        <p
          role="alert"
          data-testid="preferences-unavailable"
          className="mx-auto mt-6 max-w-xl rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
        >
          {unavailable}
        </p>
      ) : null}
      <ProOnboardingFlow initial={initial} />
    </ProAppChrome>
  );
}
