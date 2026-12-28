"use client";

import { useEffect } from "react";

const IDLE_TIMEOUT_MS = 3000;

/**
 * Bootstrap CSS is loaded in the root layout; interactive components (accordion,
 * collapse, dropdowns, etc.) need the JS bundle. It loads once the page itself
 * has loaded. A menu or FAQ clicked before that loads it at once, and the click
 * is repeated when it is ready, so an early click still works.
 */
export function BootstrapInit() {
  useEffect(() => {
    let loading = false;
    let earlyClick: HTMLElement | null = null;

    const onEarlyClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const toggle = target?.closest<HTMLElement>("[data-bs-toggle]");
      if (!toggle) return;
      event.preventDefault();
      earlyClick = toggle;
      load();
    };

    const load = () => {
      if (loading) return;
      loading = true;
      import("bootstrap/dist/js/bootstrap.bundle.min.js")
        .then(() => {
          document.removeEventListener("click", onEarlyClick, true);
          earlyClick?.click();
        })
        .catch(() => {
          loading = false;
        });
    };

    const loadWhenIdle = () => {
      if ("requestIdleCallback" in window) {
        window.requestIdleCallback(load, { timeout: IDLE_TIMEOUT_MS });
      } else {
        setTimeout(load, 200);
      }
    };

    document.addEventListener("click", onEarlyClick, true);
    if (document.readyState === "complete") loadWhenIdle();
    else window.addEventListener("load", loadWhenIdle, { once: true });

    return () => {
      document.removeEventListener("click", onEarlyClick, true);
      window.removeEventListener("load", loadWhenIdle);
    };
  }, []);
  return null;
}
