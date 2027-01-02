import Link from "next/link";
import LegalPageShell from "@/components/legal/LegalPageShell";
import { AGE_REQUIREMENT_NOTICE, SUPPORT_EMAIL } from "@/lib/legal/trust-ui";
import CookieSettingsButton from "@/components/legal/CookieSettingsButton";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Privacy Policy",
  description:
    "KosEdge Analytics privacy policy — what we collect, how we use it, and your choices.",
  path: "/privacy",
});

/** DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH */

export default function PrivacyPage() {
  return (
    <LegalPageShell title="Privacy Policy" updated="December 31, 2026">
      <p className="mt-4 text-base leading-7 text-white/80">
        KosEdge Analytics (&quot;KosEdge,&quot; &quot;we,&quot; &quot;us&quot;)
        respects your privacy. This policy explains what we collect, how we use
        it, and the choices you have.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">
        Information we collect
      </h2>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
        <li>
          <span className="font-semibold text-kos-text">Account data</span> —
          email, name/display name, password or auth tokens if you create an
          account
        </li>
        <li>
          <span className="font-semibold text-kos-text">
            Subscription / billing data
          </span>{" "}
          — if paid plans launch, handled by our payment processor; we do not
          store full card numbers
        </li>
        <li>
          <span className="font-semibold text-kos-text">Usage data</span> —
          pages viewed, feature use, device/browser basics, approximate location
          from IP
        </li>
        <li>
          <span className="font-semibold text-kos-text">Communications</span> —
          messages you send us (support, feedback)
        </li>
        <li>
          <span className="font-semibold text-kos-text">
            Cookies / similar tech
          </span>{" "}
          — session and preference cookies needed to run the site, plus
          analytics cookies (including Google Analytics) used to understand
          usage. A cookie notice appears on first visit.
        </li>
      </ul>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">
        How we use information
      </h2>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
        <li>Provide and improve the product</li>
        <li>Authenticate accounts and protect security</li>
        <li>Process subscriptions and communicate about your account</li>
        <li>Measure performance and fix issues</li>
        <li>Comply with law</li>
      </ul>
      <p className="mt-4 text-base leading-7 text-white/75">
        We do not sell your personal information.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Sharing</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        We share data only with service providers who help us operate (hosting,
        analytics, auth, payments), or when required by law. Providers process
        data under their own terms. We do not name sportsbooks as partners on
        this site.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Retention</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        We keep information only as long as needed for the purposes above,
        account life, legal obligations, or dispute resolution.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Your choices</h2>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
        <li>
          Access, correct, or delete account data (where available in-product or
          by request)
        </li>
        <li>Opt out of non-essential marketing email</li>
        <li>
          Control cookies via browser settings. The cookie notice lets you
          accept or decline Google Analytics cookies. Google Analytics and
          analytics events do not load unless you choose Accept. Choosing
          Decline prevents Google Analytics from loading and stops further
          Google Analytics events; it does not delete Google Analytics cookies
          already set. Your analytics choice and your last odds calculator
          inputs are stored in this browser&apos;s local storage, and Decline
          does not remove the calculator inputs. When enabled, Sentry collects
          error reports and performance data regardless of your choice. When
          enabled, Sentry records masked session replays only if you choose
          Accept. You can change your choice at any time with{" "}
          <CookieSettingsButton className="font-semibold text-kos-gold hover:underline" />
          .
        </li>
      </ul>
      <p className="mt-4 text-base leading-7 text-white/75">
        Depending on where you live, you may have additional rights under
        applicable privacy law. Contact us to exercise them.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Children and age</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        {AGE_REQUIREMENT_NOTICE} KosEdge is not directed at anyone under 21. We
        do not knowingly collect personal information from children.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Changes</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        We may update this policy. Material changes will be posted here with an
        updated date.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Contact</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        Privacy questions: use the{" "}
        <Link
          href="/contact"
          className="font-semibold text-kos-gold hover:underline"
        >
          Contact
        </Link>{" "}
        page or email{" "}
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="font-semibold text-kos-gold hover:underline"
        >
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </LegalPageShell>
  );
}
