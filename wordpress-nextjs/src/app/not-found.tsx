import Link from "next/link";

export const metadata = {
  title: "Page not found | Car Sales Brisbane",
  robots: { index: false, follow: true },
};

const DEALER_PHONE = process.env.NEXT_PUBLIC_DEALER_PHONE || "07 3390 3057";

/**
 * Site-wide 404. Without this, a missing page or blog post fell back to the
 * homepage <title>, so a 404 looked like a duplicate homepage in search tools.
 * (Missing car pages have their own not-found under /cars.)
 */
export default function NotFound() {
  return (
    <section className="py-5">
      <div className="container py-lg-4">
        <div className="row justify-content-center text-center">
          <div className="col-lg-8">
            <h1 className="display-6 fw-bold cs-title-tight mb-3">
              Page not found
            </h1>
            <p className="lead cs-muted mb-4">
              The page you were looking for has moved or no longer exists.
            </p>
            <div className="d-flex flex-wrap gap-3 justify-content-center">
              <Link className="btn btn-primary cs-pill px-4" href="/search">
                Browse cars for sale
              </Link>
              <Link className="btn btn-outline-primary cs-pill px-4" href="/">
                Go to the homepage
              </Link>
              <a
                className="btn btn-outline-primary cs-pill px-4"
                href={`tel:${DEALER_PHONE.replace(/\s/g, "")}`}
              >
                Call {DEALER_PHONE}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
