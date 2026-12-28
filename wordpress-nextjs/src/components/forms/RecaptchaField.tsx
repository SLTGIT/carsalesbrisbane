"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type RefObject } from "react";
import type ReCAPTCHAType from "react-google-recaptcha";

const importWidget = () => import("react-google-recaptcha");

const ReCAPTCHA = dynamic(importWidget, { ssr: false }) as typeof ReCAPTCHAType;

/** Height of Google's checkbox, kept free so the form does not move when it appears. */
const WIDGET_HEIGHT = 78;
/** Start loading this far before the checkbox scrolls into view. */
const LOAD_AHEAD = "600px 0px";

type RecaptchaFieldProps = {
  token: string | null;
  onTokenChange: (token: string | null) => void;
  errorMessage?: string;
  className?: string;
};

const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim() ?? "";

/**
 * True once the visitor is about to need the checkbox. Google's script is about
 * 360 KB and a vehicle page has four forms, so loading it with the page froze
 * phones for something far below the fold. It loads when the form comes near
 * the screen, when any field in the form gets focus, or at once inside a
 * dialog, which only opens because the visitor asked for the form.
 */
function useNeeded(ref: RefObject<HTMLElement | null>): boolean {
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || needed) return;

    // Our own small wrapper still loads with the page, so a form left open
    // across a deploy never asks for a file that is no longer there.
    void importWidget().catch(() => {});

    const load = () => setNeeded(true);
    if (!("IntersectionObserver" in window) || el.closest('[role="dialog"]')) {
      load();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) load();
      },
      { rootMargin: LOAD_AHEAD },
    );
    observer.observe(el);
    const form = el.closest("form");
    form?.addEventListener("focusin", load);

    return () => {
      observer.disconnect();
      form?.removeEventListener("focusin", load);
    };
  }, [ref, needed]);

  return needed;
}

export default function RecaptchaField({
  token,
  onTokenChange,
  errorMessage,
  className,
}: RecaptchaFieldProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  const needed = useNeeded(slotRef);
  const captchaRef = useRef<ReCAPTCHAType>(null);
  const previousTokenRef = useRef<string | null>(token);

  useEffect(() => {
    // Reset the widget only when token transitions from set -> null (e.g. post-submit).
    if (previousTokenRef.current && !token) {
      captchaRef.current?.reset();
    }
    previousTokenRef.current = token;
  }, [token]);

  if (!SITE_KEY) {
    return (
      <p className="text-danger small mb-0" role="alert">
        reCAPTCHA is not configured. Add NEXT_PUBLIC_RECAPTCHA_SITE_KEY.
      </p>
    );
  }

  return (
    <div className={className}>
      <div ref={slotRef} style={{ minHeight: WIDGET_HEIGHT }}>
        {needed ? (
          <ReCAPTCHA
            ref={captchaRef}
            sitekey={SITE_KEY}
            onChange={(value) => onTokenChange(value)}
            onExpired={() => onTokenChange(null)}
            onErrored={() => onTokenChange(null)}
          />
        ) : null}
      </div>
      {errorMessage ? (
        <p className="text-danger small mb-0 mt-2" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
