"use client";

import { useCallback, useId, useState, type FormEvent } from "react";
import FormSubmissionModal from "@/components/forms/FormSubmissionModal";
import RecaptchaField from "@/components/forms/RecaptchaField";
import FormPrivacyNote from "@/components/forms/FormPrivacyNote";
import { submitLead } from "@/lib/leads/submit-lead-client";
import {
  digitsOnly,
  isValidName,
  sanitizeNameInput,
  sanitizePhoneInput,
} from "@/lib/forms/validation";
import "@/app/contact/contact.css";

/** Lead type the team sees on the email and the WordPress record. */
export const SRP_SOURCING_FORM_TYPE = "SRP sourcing";

const BUDGETS = [
  "Under $10,000",
  "$10,000 – $20,000",
  "$20,000 – $30,000",
  "$30,000 – $50,000",
  "$50,000 – $80,000",
  "$80,000+",
];

/**
 * "Can't find the right car?" card inside search results (after the 6th car,
 * and on 0-result pages). Four short fields so a buyer who is about to leave
 * becomes a sourcing lead instead. Goes through /api/leads (reCAPTCHA, email,
 * then WordPress `custom/v1/submit-lead`) with the page URL.
 */
export default function SrpSourcingCard({
  defaultCarWanted = "",
}: {
  /** Pre-filled "car wanted", e.g. from the filters of a 0-result search. */
  defaultCarWanted?: string;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [carWanted, setCarWanted] = useState(defaultCarWanted);
  const [budget, setBudget] = useState("");
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalPhase, setModalPhase] = useState<"loading" | "success">("loading");
  const [submittedName, setSubmittedName] = useState("");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    const parts = name.trim().split(/\s+/).filter(Boolean);
    const firstName = parts[0] ?? "";
    const lastName = parts.slice(1).join(" ");
    const phoneDigits = digitsOnly(phone);
    if (!isValidName(firstName)) return setError("Please enter your name.");
    if (phoneDigits.length !== 10) {
      return setError("Please enter a valid 10-digit Australian mobile number.");
    }
    if (!carWanted.trim()) return setError("Please tell us what car you are after.");
    if (!recaptchaToken) return setError("Please complete reCAPTCHA.");

    const pageUrl = window.location.href;
    setLoading(true);
    setSubmittedName(firstName);
    setModalPhase("loading");
    setModalOpen(true);

    try {
      const data = await submitLead({
        firstName,
        lastName,
        phone: phoneDigits,
        email: "",
        message: [
          `Car wanted: ${carWanted.trim()}`,
          budget ? `Budget: ${budget}` : "",
          `Page: ${pageUrl}`,
        ]
          .filter(Boolean)
          .join("\n"),
        form_type: SRP_SOURCING_FORM_TYPE,
        source: SRP_SOURCING_FORM_TYPE,
        car_wanted: carWanted.trim(),
        budget,
        page_url: pageUrl,
        date: new Date().toISOString(),
        recaptchaToken,
        item: { url: pageUrl, tag: "Car Sales Brisbane", status: "Sourcing request" },
      });
      if (data.success) {
        setModalPhase("success");
        setName("");
        setPhone("");
        setCarWanted(defaultCarWanted);
        setBudget("");
        setRecaptchaToken(null);
      } else {
        setModalOpen(false);
        setError(data.message || "Something went wrong. Please try again.");
      }
    } catch {
      setModalOpen(false);
      setError("We could not send your request. Check your connection and try again.");
    }
    setLoading(false);
  };

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setModalPhase("loading");
  }, []);

  return (
    <section className="srp-sourcing cs-card" aria-labelledby={`${id}-title`}>
      <div className="srp-sourcing__intro">
        <h2 id={`${id}-title`} className="srp-sourcing__title">
          Can&apos;t find the right car? We&apos;ll find it for you.
        </h2>
        <p className="srp-sourcing__lead cs-muted mb-0">
          Tell us what you&apos;re after and your budget. Our team sources cars
          every week and will call you when we find a match.
        </p>
      </div>

      {error ? (
        <div className="cs-contact-form__alert cs-contact-form__alert--error mb-3" role="alert">
          <i className="bi bi-exclamation-triangle-fill" aria-hidden />
          <span>{error}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="srp-sourcing__form" noValidate>
        <div className="row g-3">
          <div className="col-md-6">
            <label className="cs-contact-form__label" htmlFor={`${id}-name`}>
              Name<span className="cs-contact-form__req" aria-hidden>*</span>
            </label>
            <input
              id={`${id}-name`}
              type="text"
              className="form-control cs-contact-form__control"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(sanitizeNameInput(e.target.value))}
            />
          </div>
          <div className="col-md-6">
            <label className="cs-contact-form__label" htmlFor={`${id}-phone`}>
              Phone<span className="cs-contact-form__req" aria-hidden>*</span>
            </label>
            <input
              id={`${id}-phone`}
              type="tel"
              inputMode="tel"
              className="form-control cs-contact-form__control"
              autoComplete="tel"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
            />
          </div>
          <div className="col-md-6">
            <label className="cs-contact-form__label" htmlFor={`${id}-car`}>
              Car wanted<span className="cs-contact-form__req" aria-hidden>*</span>
            </label>
            <input
              id={`${id}-car`}
              type="text"
              className="form-control cs-contact-form__control"
              placeholder="e.g. 2018+ Toyota HiLux 4x4"
              required
              maxLength={200}
              value={carWanted}
              onChange={(e) => setCarWanted(e.target.value)}
            />
          </div>
          <div className="col-md-6">
            <label className="cs-contact-form__label" htmlFor={`${id}-budget`}>
              Budget
            </label>
            <select
              id={`${id}-budget`}
              className="form-select cs-contact-form__control"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            >
              <option value="">Select a budget</option>
              {BUDGETS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="srp-sourcing__submit">
          <RecaptchaField token={recaptchaToken} onTokenChange={setRecaptchaToken} />
          <button type="submit" className="btn cs-contact-form__submit cs-pill" disabled={loading}>
            {loading ? "Sending…" : "Find my car"}
          </button>
        </div>
        <FormPrivacyNote purpose="find a car for you and call you back" />
      </form>

      <FormSubmissionModal
        open={modalOpen}
        phase={modalPhase}
        firstName={submittedName}
        onClose={closeModal}
      />
    </section>
  );
}
