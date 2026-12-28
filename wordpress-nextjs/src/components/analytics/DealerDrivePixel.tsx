"use client";

import { useEffect } from "react";
import { onFirstInteraction } from "@/lib/first-interaction";

const PIXEL_SRC = "https://dealerdrive.us/static/pixel/dd-pixel.js?v=3";
/** The Facebook file the pixel adds by itself. Only downloaded ahead here. */
const FACEBOOK_SRC = "https://connect.facebook.net/en_US/fbevents.js";

/** A visitor who only reads, without touching the page, is counted after this long. */
const WAIT_FOR_VISITOR_MS = 10_000;

/** A visit that came from an ad or a campaign link. */
const AD_VISIT = /[?&](fbclid|gclid|gbraid|wbraid|msclkid|ttclid|utm_[a-z]+)=/i;

/**
 * Starts the DealerDrive pixel, which also starts the Facebook pixel. It needs
 * `window._DD`, set by the small inline script in the root layout.
 *
 * It used to start straight after every page. Now, once the page has loaded:
 *
 * - A visit from an ad or campaign link (fbclid, gclid, utm_...) starts the
 *   pixel at once, as before, so ad reports do not change.
 * - Any other visit only downloads the two files. The pixel starts when the
 *   visitor first touches, clicks, types or moves the mouse, or after 10
 *   seconds. The files are already there, so it runs before that first tap is
 *   over and a tap on "Call" or a link is still tracked.
 *
 * Why wait:
 *
 * 1. PageSpeed reported a console error on every page. The pixel sends its
 *    events with `navigator.sendBeacon` as JSON, and PageSpeed's test browser
 *    blocks that request (net::ERR_BLOCKED_BY_CLIENT). A normal browser does
 *    not. PageSpeed never touches the page, so the pixel no longer runs there.
 * 2. Facebook's code kept phones busy while the page was still opening.
 *
 * Cost: a visitor who did not come from an ad and leaves within 10 seconds
 * without touching the page is not counted by this pixel. A lower
 * WAIT_FOR_VISITOR_MS counts more of them, but much lower and the PageSpeed
 * error can come back.
 */
export default function DealerDrivePixel() {
  useEffect(() => {
    if (pixelIsOnPage()) return;

    let timer: number | undefined;
    let visitorIsHere = false;

    const start = () => {
      stopWaiting();
      if (pixelIsOnPage()) return;
      const script = document.createElement("script");
      script.src = PIXEL_SRC;
      script.async = true;
      document.body.appendChild(script);
    };

    const onPageLoaded = () => {
      if (visitorIsHere || AD_VISIT.test(window.location.search)) {
        start();
        return;
      }
      downloadAhead();
      timer = window.setTimeout(start, WAIT_FOR_VISITOR_MS);
    };

    const stopWaitingForVisitor = onFirstInteraction(() => {
      visitorIsHere = true;
      if (document.readyState === "complete") start();
    });

    function stopWaiting() {
      stopWaitingForVisitor();
      window.clearTimeout(timer);
      window.removeEventListener("load", onPageLoaded);
    }

    if (document.readyState === "complete") onPageLoaded();
    else window.addEventListener("load", onPageLoaded, { once: true });

    return stopWaiting;
  }, []);

  return null;
}

function pixelIsOnPage(): boolean {
  return document.querySelector(`script[src="${PIXEL_SRC}"]`) !== null;
}

/** Puts both files in the browser's cache without running them. */
function downloadAhead(): void {
  for (const url of [PIXEL_SRC, FACEBOOK_SRC]) {
    // Asked for the same way a <script> tag asks, so the tag finds it in the cache.
    fetch(url, { mode: "no-cors", credentials: "include" }).catch(() => {});
  }
}
