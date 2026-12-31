import ProAppChrome from "@/components/pro/nav/ProAppChrome";
import ProOnboardingFlow from "@/components/pro/dashboard/ProOnboardingFlow";
import { auth } from "@/lib/auth";
import { getPreferenceStore } from "@/lib/preferences";

export const dynamic = "force-dynamic";

export default async function ProOnboardingPage() {
  const session = await auth();
  const userId = session?.user?.id ?? "pro-preview";
  const initial = await getPreferenceStore().get(userId);

  return (
    <ProAppChrome>
      <ProOnboardingFlow initial={initial} />
    </ProAppChrome>
  );
}
