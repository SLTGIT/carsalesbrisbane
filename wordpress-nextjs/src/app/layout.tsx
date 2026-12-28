import type { Metadata } from "next";
import Script from "next/script";
import "bootstrap/dist/css/bootstrap.min.css";
import "@/styles/icons/icons.css";
import "@/styles/globals.scss";
import { Manrope } from "next/font/google";
import { Layout } from "@/components/layout";
import { ClientImports } from "@/components/ClientImports";
import DealerDrivePixel from "@/components/analytics/DealerDrivePixel";
import GtmNoscript from "@/components/analytics/GtmNoscript";
import {
  FAVICON_PATH,
  OG_SHARE_IMAGE_ALT,
  OG_SHARE_IMAGE_DIMENSIONS,
  absoluteOgLogoUrl,
  normalizePublicSiteBase,
} from "@/lib/site-url";
import { getCustomSettings } from "@/lib/wordpress/api/settings";
import { iconFontClassName } from "@/styles/icons/icon-fonts";

// export const dynamic = 'force-dynamic';

// export const revalidate = 86400; // 1 day

const manrope = Manrope({ subsets: ["latin"] });

const rawSite =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "";
const siteOrigin = rawSite
  ? normalizePublicSiteBase(rawSite)
  : "http://localhost:3000";

const title = "Quality Used Cars Brisbane | Expert Finance & Sourcing";
const description =
  // "$0 deposit finance" stays (the business lists it as a strength) but is
  // now qualified: an unconditional credit promise in every search result and
  // social preview is a representation only the lender can make.
  "Quality used 4x4s, SUVs and work vehicles from Ormiston, with $0 deposit finance for approved applicants and delivery across Queensland.";
const FALLBACK_GTM_ID = "GTM-W397LKXC";
const FALLBACK_GA_MEASUREMENT_ID = "G-JYCTQ8RYJQ";
const ADDITIONAL_GA_MEASUREMENT_IDS = "G-L5D4TXEDEM";

const ogLogoAbsolute = absoluteOgLogoUrl(siteOrigin);

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title,
  description,
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: FAVICON_PATH,
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: title,
    title,
    description,
    images: [
      {
        url: ogLogoAbsolute,
        type: "image/png",
        width: OG_SHARE_IMAGE_DIMENSIONS.width,
        height: OG_SHARE_IMAGE_DIMENSIONS.height,
        alt: OG_SHARE_IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [
      {
        url: ogLogoAbsolute,
        alt: OG_SHARE_IMAGE_ALT,
        width: OG_SHARE_IMAGE_DIMENSIONS.width,
        height: OG_SHARE_IMAGE_DIMENSIONS.height,
      },
    ],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const customSettings = await getCustomSettings();

  const gtmId = customSettings?.google_tag_manager_id || FALLBACK_GTM_ID;
  const gaMeasurementId =
    customSettings?.google_analytics_id || FALLBACK_GA_MEASUREMENT_ID;

  return (
    <html lang="en-AU">
      <body className={`${manrope.className} ${iconFontClassName}`}>
        {/*
          Tracking runs in two steps. The small inline scripts run early and only
          queue: page views and events (e.g. vdp_view) wait in dataLayer. The
          large files load after the page (lazyOnload) and send what is queued,
          so they do not compete with the page while it opens. Do not delay the
          inline scripts: without gtag() those early events never reach GA4.
          async={false} keeps the three Google files running in this order. If
          Tag Manager runs before gtag.js, the queued vdp_view is lost for the
          Analytics ID that is also in the container.
        */}
        {gaMeasurementId ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`}
              strategy="lazyOnload"
              async={false}
            />
            <Script id="ga4-script" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${gaMeasurementId}');
              `}
            </Script>

            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${ADDITIONAL_GA_MEASUREMENT_IDS}`}
              strategy="lazyOnload"
              async={false}
            />
            <Script id="additional-ga4-script" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${ADDITIONAL_GA_MEASUREMENT_IDS}');
              `}
            </Script>
          </>
        ) : null}
        {gtmId ? (
          <>
            <Script id="gtm-script" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                window.dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
              `}
            </Script>
            <Script
              src={`https://www.googletagmanager.com/gtm.js?id=${gtmId}`}
              strategy="lazyOnload"
              async={false}
            />
            <GtmNoscript gtmId={gtmId} />
          </>
        ) : null}
        <Script id="dealerdrive-config" strategy="afterInteractive">
          {`
            window._DD = {
              pixelId: '1317945379966893',
              dealerId: 'c1aea647-961c-4746-84ea-24ca30f04e35'
            };
          `}
        </Script>
        {/* Starts the pixel when the visitor first does something (at once for an ad visit). The reasons are in the component. */}
        <DealerDrivePixel />
        {/* DealerDrive website chat (same assistant as Drive Engage). Loaded last so it never slows the page. */}
        <Script
          src="https://dealerdrive.us/api/v1/chatbot/embed.js?key=8TM0gXYI-L35ilujfs9PrrDAeaAQta8s"
          strategy="lazyOnload"
          data-dd-tag="dealerdrive-chat"
        />
        <ClientImports />
        <Layout>{children}</Layout>
      </body>
    </html>
  );
}
