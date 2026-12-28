'use client';

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Scroll animations. The library loads only on a desktop page that has
 * `data-aos` elements; it used to load on every page and every phone.
 */
export default function AOSInit() {
  const pathname = usePathname();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !document.querySelector("[data-aos]")) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const isMobile = window.matchMedia("(max-width: 991.98px)").matches;

    if (prefersReducedMotion || isMobile) {
      return;
    }

    started.current = true;
    import("./startAos")
      .then(({ startAos }) => startAos())
      .catch(() => {
        started.current = false;
      });
  }, [pathname]);

  return null;
}
