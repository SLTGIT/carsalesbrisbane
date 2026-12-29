import WpRenderedHtml from "@/components/cms/WpRenderedHtml";
import type { CmsSrpFaq } from "@/lib/cms-srp/cms-srp-page";

/**
 * Custom SRP page copy below the car listing: a card with the "SEO Content"
 * field, then a card with the FAQ repeater. FAQs use <details>, so every answer
 * is in the HTML (for Google and the FAQPage JSON-LD) while staying collapsed
 * for buyers.
 */
export default function SrpSeoContent({
  html,
  faqs,
}: {
  html?: string | null;
  faqs?: CmsSrpFaq[] | null;
}) {
  const hasHtml = Boolean(html?.trim());
  const items = faqs ?? [];
  if (!hasHtml && items.length === 0) return null;

  return (
    <section className="srp-seo" aria-label="About these cars">
      {hasHtml ? <WpRenderedHtml html={html!} className="srp-seo__content" /> : null}

      {items.length > 0 ? (
        <div className="srp-seo__faqs">
          <h2 className="srp-seo__faqs-title">Frequently asked questions</h2>
          {items.map((faq, i) => (
            <details className="srp-seo__faq" key={`${i}-${faq.question}`}>
              <summary className="srp-seo__faq-q">{faq.question}</summary>
              <WpRenderedHtml html={faq.answer} className="srp-seo__faq-a" />
            </details>
          ))}
        </div>
      ) : null}
    </section>
  );
}
