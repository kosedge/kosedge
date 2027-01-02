import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Inter } from "next/font/google";
import { ErrorBoundary } from "@/components/error/ErrorBoundary";
import { DeploymentRecovery } from "@/components/DeploymentRecovery";
import SkipToContent from "@/components/layout/SkipToContent";
import LegalNotices from "@/components/layout/LegalNotices";
import JsonLd from "@/components/seo/JsonLd";
import DeferredGoogleAnalytics from "@/lib/analytics/DeferredGoogleAnalytics";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  DEFAULT_TITLE,
  SITE_NAME,
  SITE_ORIGIN,
  organizationJsonLd,
} from "@/lib/seo";

const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  preload: false,
  adjustFontFallback: true,
});

const display = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  preload: true,
  adjustFontFallback: true,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#070a0f",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: {
    default: DEFAULT_TITLE,
    template: `%s • ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  metadataBase: new URL(SITE_ORIGIN),
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_ORIGIN,
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        alt: SITE_NAME,
      },
    ],
  },
  twitter: {
    card: "summary",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Marketing pages stay server-rendered. Legal notices are client-only.
  // Account chrome mounts its own session island (PublicAccountNav).
  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable}`}
      suppressHydrationWarning
    >
      <body
        className={`${sans.className} overflow-x-hidden`}
        style={{ backgroundColor: "#070a0f", color: "#e9eef5" }}
      >
        <SkipToContent />
        <JsonLd data={organizationJsonLd()} />
        <noscript>
          <div
            style={{
              minHeight: "100vh",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "2rem",
              background: "#070a0f",
              color: "#e9eef5",
              fontFamily: "system-ui, sans-serif",
              textAlign: "center",
            }}
          >
            <div>
              <strong style={{ color: "#f5b942" }}>Kos Edge Analytics</strong>
              <p>JavaScript is required to use the interactive desk.</p>
            </div>
          </div>
        </noscript>
        <DeploymentRecovery />
        <ErrorBoundary>{children}</ErrorBoundary>
        <LegalNotices />
        <DeferredGoogleAnalytics />
      </body>
    </html>
  );
}
