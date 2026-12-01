import Link from "next/link";

/** Slim "Check your finance options" strip above search results. */
export default function SrpFinanceBanner() {
  return (
    <Link href="/finance-centre" className="srp-finance-banner">
      <i className="bi bi-calculator" aria-hidden />
      <span className="srp-finance-banner__text">
        <strong>Check your finance options</strong>
        <span className="srp-finance-banner__sub"> — quick pre-approval, no impact to browse</span>
      </span>
      <span className="srp-finance-banner__cta" aria-hidden>
        →
      </span>
    </Link>
  );
}
