"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type RobloxConnection =
  | "developer"
  | "player"
  | "content_creator"
  | "parent_guardian"
  | "educator"
  | "other"
  | "";

type BanPosition =
  | "ban"
  | "no_ban"
  | "restrict"
  | "unsure"
  | "";

type SafetyAnswer =
  | "yes"
  | "no"
  | "unsure"
  | "";

type SurveyFormState = {
  name: string;
  robloxConnection: RobloxConnection;
  robloxConnectionOther: string;
  banPosition: BanPosition;
  mainReason: string;
  robloxNeedsMoreSafety: SafetyAnswer;
  safetyImprovement: string;
  companyWebsite: string;
};

type TurnstileWidgetId =
  | string
  | number;

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "dark" | "light" | "auto";
      size?: "normal" | "compact" | "flexible";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    }
  ) => TurnstileWidgetId;

  reset: (
    widgetId?: TurnstileWidgetId
  ) => void;

  remove: (
    widgetId: TurnstileWidgetId
  ) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SITE_KEY =
  process.env
    .NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
  "";

const INITIAL_FORM: SurveyFormState = {
  name: "",
  robloxConnection: "",
  robloxConnectionOther: "",
  banPosition: "",
  mainReason: "",
  robloxNeedsMoreSafety: "",
  safetyImprovement: "",
  companyWebsite: "",
};

const CONNECTION_OPTIONS = [
  ["developer", "Roblox developer"],
  ["player", "Roblox player"],
  ["content_creator", "Content creator"],
  ["parent_guardian", "Parent or guardian"],
  ["educator", "Educator"],
  ["other", "Other"],
] as const;

const BAN_OPTIONS = [
  {
    value: "ban",
    label: "Ban Roblox in the Philippines",
    description:
      "I support a total nationwide ban.",
  },
  {
    value: "no_ban",
    label:
      "Do not ban Roblox in the Philippines",
    description:
      "I do not support a total nationwide ban.",
  },
  {
    value: "restrict",
    label:
      "Restrict lang with stricter measures, not ban",
    description:
      "I prefer stronger safeguards or restrictions while keeping Roblox accessible.",
  },
  {
    value: "unsure",
    label:
      "I’m unsure / I need more information",
    description:
      "I don’t have a firm position yet.",
  },
] as const;

const SAFETY_OPTIONS = [
  ["yes", "Yes"],
  ["no", "No"],
  ["unsure", "Unsure"],
] as const;

function ChoiceCard({
  checked,
  label,
  description,
  onClick,
}: {
  checked: boolean;
  label: string;
  description?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={checked}
      className={`w-full cursor-pointer border p-4 text-left transition ${checked
        ? "border-blue-400/60 bg-blue-500/12 shadow-[0_0_20px_rgba(59,130,246,0.08)]"
        : "border-zinc-700/80 bg-zinc-950/30 hover:border-zinc-600 hover:bg-zinc-900/60"
        }`}
      style={{ borderRadius: 8 }}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${checked
            ? "border-blue-400 bg-blue-500/20"
            : "border-zinc-600 bg-zinc-900"
            }`}
        >
          {checked ? (
            <span className="h-2.5 w-2.5 rounded-full bg-blue-400" />
          ) : null}
        </span>

        <div>
          <p
            className={`text-sm font-medium leading-6 ${checked
              ? "text-white"
              : "text-zinc-200"
              }`}
          >
            {label}
          </p>

          {description ? (
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              {description}
            </p>
          ) : null}
        </div>
      </div>
    </button>
  );
}

function QuestionHeading({
  number,
  children,
  optional = false,
}: {
  number: string;
  children: React.ReactNode;
  optional?: boolean;
}) {
  return (
    <div className="mb-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-xs font-semibold text-blue-300">
          {number}
        </span>

        <div>
          <h2 className="text-base font-semibold leading-6 text-white sm:text-lg">
            {children}
          </h2>

          {optional ? (
            <p className="mt-1 text-xs text-zinc-500">
              Optional
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function RobloxBanSurveyPage() {
  const [form, setForm] =
    useState<SurveyFormState>(
      INITIAL_FORM
    );

  const [
    turnstileToken,
    setTurnstileToken,
  ] = useState("");

  const [
    isSubmitting,
    setIsSubmitting,
  ] = useState(false);

  const [
    submitted,
    setSubmitted,
  ] = useState(false);

  const [
    pollOpen,
    setPollOpen,
  ] = useState<boolean | null>(
    null
  );

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const formStartedAtRef =
    useRef(Date.now());

  useEffect(() => {
    let cancelled = false;

    async function checkPollStatus() {
      try {
        const response =
          await fetch(
            "/api/survey/submit",
            {
              method: "GET",
              cache: "no-store",
            }
          );

        const result =
          await response
            .json()
            .catch(() => null);

        if (
          !cancelled &&
          response.ok &&
          result?.success
        ) {
          setPollOpen(
            result.pollOpen !== false
          );
        }
      } catch (error) {
        console.error(
          "Survey status check error:",
          error
        );

        if (!cancelled) {
          setPollOpen(true);
        }
      }
    }

    checkPollStatus();

    return () => {
      cancelled = true;
    };
  }, []);

  const turnstileContainerRef =
    useRef<HTMLDivElement | null>(
      null
    );

  const turnstileWidgetIdRef =
    useRef<TurnstileWidgetId | null>(
      null
    );

  useEffect(() => {
    if (
      submitted ||
      !TURNSTILE_SITE_KEY
    ) {
      return;
    }

    let cancelled = false;

    const timer =
      window.setInterval(() => {
        if (
          cancelled ||
          !window.turnstile ||
          !turnstileContainerRef.current ||
          turnstileWidgetIdRef.current !==
          null
        ) {
          return;
        }

        turnstileWidgetIdRef.current =
          window.turnstile.render(
            turnstileContainerRef.current,
            {
              sitekey:
                TURNSTILE_SITE_KEY,
              theme: "dark",
              size: "flexible",

              callback: (
                token
              ) => {
                setTurnstileToken(
                  token
                );
                setErrorMessage(
                  ""
                );
              },

              "expired-callback":
                () =>
                  setTurnstileToken(
                    ""
                  ),

              "error-callback":
                () =>
                  setTurnstileToken(
                    ""
                  ),
            }
          );

        window.clearInterval(
          timer
        );
      }, 150);

    return () => {
      cancelled = true;

      window.clearInterval(
        timer
      );
    };
  }, [submitted]);

  function resetTurnstile() {
    setTurnstileToken("");

    if (
      window.turnstile &&
      turnstileWidgetIdRef.current !==
      null
    ) {
      window.turnstile.reset(
        turnstileWidgetIdRef.current
      );
    }
  }

  function updateField<
    K extends keyof SurveyFormState
  >(
    key: K,
    value: SurveyFormState[K]
  ) {
    setForm(
      (current) => ({
        ...current,
        [key]: value,
      })
    );

    setErrorMessage("");
  }

  async function submitSurvey() {
    if (isSubmitting) {
      return;
    }

    if (
      !form.robloxConnection
    ) {
      setErrorMessage(
        "Please tell us your connection to Roblox."
      );
      return;
    }

    if (
      form.robloxConnection ===
      "other" &&
      !form.robloxConnectionOther.trim()
    ) {
      setErrorMessage(
        "Please briefly describe your connection to Roblox."
      );
      return;
    }

    if (!form.banPosition) {
      setErrorMessage(
        "Please choose your current view on a possible total Roblox ban."
      );
      return;
    }

    if (
      !form.robloxNeedsMoreSafety
    ) {
      setErrorMessage(
        "Please answer whether Roblox needs to do more to improve safety."
      );
      return;
    }

    if (!turnstileToken) {
      setErrorMessage(
        "Please complete the security check before submitting."
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const response =
        await fetch(
          "/api/survey/submit",
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify({
              ...form,

              turnstileToken,

              formStartedAt:
                formStartedAtRef.current,
            }),
          }
        );

      const result =
        await response
          .json()
          .catch(() => null);

      if (
        !response.ok ||
        !result?.success
      ) {
        throw new Error(
          result?.error ||
          "Something went wrong while submitting your response."
        );
      }

      setSubmitted(true);

      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    } catch (error) {
      resetTurnstile();

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while submitting your response."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (pollOpen === null) {
    return (
      <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.16),transparent_32%),linear-gradient(180deg,#02040a_0%,#010309_45%,#000_100%)] px-5 pb-20 pt-36 text-white sm:px-6 sm:pt-40">
        <div className="mx-auto max-w-xl">
          <div
            className="border border-zinc-700/70 bg-zinc-900/75 p-8 text-center shadow-2xl backdrop-blur sm:p-10"
            style={{
              borderRadius: 12,
            }}
          >
            <p className="text-sm text-zinc-400">
              Checking survey status...
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (!pollOpen) {
    return (
      <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.16),transparent_32%),linear-gradient(180deg,#02040a_0%,#010309_45%,#000_100%)] px-5 pb-20 pt-36 text-white sm:px-6 sm:pt-40">
        <div className="mx-auto max-w-xl">
          <div
            className="border border-zinc-700/70 bg-zinc-900/75 p-8 text-center shadow-2xl backdrop-blur sm:p-10"
            style={{
              borderRadius: 12,
            }}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-zinc-600 bg-zinc-800 text-xl text-zinc-300">
              ✓
            </div>

            <h1 className="mt-6 text-3xl font-bold tracking-tight">
              This survey is now closed
            </h1>

            <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-zinc-300 sm:text-base">
              Thank you to everyone who shared their views.
              Responses gathered through this survey will help
              inform our upcoming FRDA Discussions conversation
              on the Roblox ban debate.
            </p>

            <a
              href="/"
              className="mt-7 inline-flex items-center justify-center bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
              style={{
                borderRadius: 7,
              }}
            >
              Return to FRDA
            </a>
          </div>
        </div>
      </main>
    );
  }

  if (submitted) {
    return (
      <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.16),transparent_32%),linear-gradient(180deg,#02040a_0%,#010309_45%,#000_100%)] px-5 pb-20 pt-36 text-white sm:px-6 sm:pt-40">
        <div className="mx-auto max-w-xl">
          <div
            className="border border-zinc-700/70 bg-zinc-900/75 p-8 text-center shadow-2xl backdrop-blur sm:p-10"
            style={{
              borderRadius: 12,
            }}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/15 text-2xl text-blue-300">
              ✓
            </div>

            <h1 className="mt-6 text-3xl font-bold tracking-tight">
              Thank you for sharing
              your view!
            </h1>

            <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-zinc-300 sm:text-base">
              Your response has been
              added to the FRDA
              Community Survey for
              our upcoming Roblox ban
              discussion.
            </p>

            <p className="mt-4 text-sm leading-6 text-zinc-500">
              We may highlight
              selected written
              responses during FRDA
              Discussions. If you
              left your name blank,
              your response will
              remain anonymous.
            </p>

            <a
              href="/"
              className="mt-7 inline-flex items-center justify-center bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
              style={{
                borderRadius: 7,
              }}
            >
              Return to FRDA
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
      />

      <style jsx global>{`
        .survey-field::placeholder {
          color: rgb(113 113 122);
        }

        .survey-field:focus {
          border-color: rgb(
            96 165 250
          ) !important;
          box-shadow: 0 0 0 1px
            rgb(
              96 165 250 / 0.35
            );
        }
      `}</style>

      <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.16),transparent_32%),radial-gradient(circle_at_right,rgba(168,85,247,0.06),transparent_23%),linear-gradient(180deg,#02040a_0%,#010309_42%,#000_100%)] px-5 pb-24 pt-32 text-white sm:px-6 sm:pt-40">
        <div className="mx-auto max-w-3xl">
          <header className="mb-8 text-center">
            <div className="mx-auto inline-flex items-center rounded-full border border-blue-400/20 bg-blue-500/10 px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-blue-200">
              FRDA Community Survey
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-5xl">
              What do you think about
              a possible Roblox ban?
              <span className="mx-auto mt-3 block max-w-2xl text-lg font-medium leading-7 text-blue-200 sm:text-xl">
                English, Filipino, or
                Taglish answers are
                welcome.
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-zinc-300 sm:text-base">
              We’re gathering
              different perspectives
              ahead of an upcoming
              FRDA Discussions
              livestream about the
              Roblox ban debate in the
              Philippines.
            </p>

            <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-zinc-400">
              This is open to
              developers, players,
              creators, parents,
              educators, and anyone
              else who wants to share
              their view.
            </p>

            <div className="mx-auto mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-zinc-400">
              <span>
                About 1 minute
              </span>

              <span className="text-zinc-700">
                •
              </span>

              <span>
                Name is optional
              </span>
            </div>
          </header>

          <section
            className="overflow-hidden border border-zinc-700/75 bg-zinc-900/80 shadow-[0_24px_70px_rgba(0,0,0,0.38)] backdrop-blur"
            style={{
              borderRadius: 14,
            }}
          >
            <div className="border-b border-zinc-800 px-5 py-5 sm:px-7">
              <p className="text-sm leading-6 text-zinc-400">
                There are no right or
                wrong answers. We’re
                interested in seeing
                where the community
                actually stands.
              </p>
            </div>

            <div className="space-y-9 px-5 py-7 sm:px-7 sm:py-8">
              <section>
                <QuestionHeading number="1">
                  What best describes
                  your connection to
                  Roblox?
                </QuestionHeading>

                <div className="grid gap-3 sm:grid-cols-2">
                  {CONNECTION_OPTIONS.map(
                    ([
                      value,
                      label,
                    ]) => (
                      <ChoiceCard
                        key={value}
                        checked={
                          form.robloxConnection ===
                          value
                        }
                        label={label}
                        onClick={() =>
                          updateField(
                            "robloxConnection",
                            value
                          )
                        }
                      />
                    )
                  )}
                </div>

                {form.robloxConnection ===
                  "other" ? (
                  <input
                    type="text"
                    value={
                      form.robloxConnectionOther
                    }
                    onChange={(
                      event
                    ) =>
                      updateField(
                        "robloxConnectionOther",
                        event.target
                          .value
                      )
                    }
                    maxLength={120}
                    placeholder="Tell us briefly"
                    className="survey-field mt-4 w-full border border-zinc-700 bg-zinc-950/55 px-4 py-3 text-sm text-white outline-none"
                    style={{
                      borderRadius: 8,
                    }}
                  />
                ) : null}
              </section>

              <section className="border-t border-zinc-800 pt-8">
                <QuestionHeading number="2">
                  What is your current
                  view on a possible
                  total Roblox ban in
                  the Philippines?
                </QuestionHeading>

                <div className="space-y-3">
                  {BAN_OPTIONS.map(
                    (option) => (
                      <ChoiceCard
                        key={
                          option.value
                        }
                        checked={
                          form.banPosition ===
                          option.value
                        }
                        label={
                          option.label
                        }
                        description={
                          option.description
                        }
                        onClick={() =>
                          updateField(
                            "banPosition",
                            option.value
                          )
                        }
                      />
                    )
                  )}
                </div>
              </section>

              <section className="border-t border-zinc-800 pt-8">
                <QuestionHeading
                  number="3"
                  optional
                >
                  What is the main
                  reason for your
                  answer?
                </QuestionHeading>

                <p className="mb-4 text-sm leading-6 text-zinc-500">
                  A short or casual
                  answer is completely
                  fine.
                </p>

                <textarea
                  value={
                    form.mainReason
                  }
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "mainReason",
                      event.target.value
                    )
                  }
                  maxLength={1200}
                  rows={4}
                  placeholder="Share what shaped your view..."
                  className="survey-field w-full resize-y border border-zinc-700 bg-zinc-950/55 px-4 py-3 text-sm leading-6 text-white outline-none"
                  style={{
                    borderRadius: 8,
                  }}
                />

                <p className="mt-2 text-right text-xs text-zinc-600">
                  {
                    form.mainReason
                      .length
                  }
                  /1200
                </p>
              </section>

              <section className="border-t border-zinc-800 pt-8">
                <QuestionHeading number="4">
                  Do you think Roblox
                  needs to do more to
                  improve safety on
                  the platform?
                </QuestionHeading>

                <div className="grid gap-3 sm:grid-cols-3">
                  {SAFETY_OPTIONS.map(
                    ([
                      value,
                      label,
                    ]) => (
                      <ChoiceCard
                        key={value}
                        checked={
                          form.robloxNeedsMoreSafety ===
                          value
                        }
                        label={label}
                        onClick={() =>
                          updateField(
                            "robloxNeedsMoreSafety",
                            value
                          )
                        }
                      />
                    )
                  )}
                </div>

                {form.robloxNeedsMoreSafety ===
                  "yes" ? (
                  <div className="mt-5">
                    <label
                      htmlFor="safetyImprovement"
                      className="mb-2 block text-xs font-medium uppercase tracking-wide text-zinc-400"
                    >
                      What do you think
                      Roblox should
                      improve?
                    </label>

                    <textarea
                      id="safetyImprovement"
                      value={
                        form.safetyImprovement
                      }
                      onChange={(
                        event
                      ) =>
                        updateField(
                          "safetyImprovement",
                          event.target
                            .value
                        )
                      }
                      maxLength={1200}
                      rows={4}
                      placeholder="Optional — a short suggestion is enough."
                      className="survey-field w-full resize-y border border-zinc-700 bg-zinc-950/55 px-4 py-3 text-sm leading-6 text-white outline-none"
                      style={{
                        borderRadius: 8,
                      }}
                    />
                  </div>
                ) : null}
              </section>

              <section className="border-t border-zinc-800 pt-8">
                <QuestionHeading
                  number="5"
                  optional
                >
                  Name or display name
                </QuestionHeading>

                <p className="mb-4 text-sm leading-6 text-zinc-500">
                  Leave this blank if
                  you’d prefer your
                  response to remain
                  anonymous.
                </p>

                <input
                  type="text"
                  value={form.name}
                  onChange={(
                    event
                  ) =>
                    updateField(
                      "name",
                      event.target.value
                    )
                  }
                  maxLength={100}
                  placeholder="Optional"
                  className="survey-field w-full border border-zinc-700 bg-zinc-950/55 px-4 py-3 text-sm text-white outline-none"
                  style={{
                    borderRadius: 8,
                  }}
                />
              </section>

              <div
                className="hidden"
                aria-hidden="true"
              >
                <label>
                  Company Website
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={
                      form.companyWebsite
                    }
                    onChange={(
                      event
                    ) =>
                      updateField(
                        "companyWebsite",
                        event.target
                          .value
                      )
                    }
                  />
                </label>
              </div>

              <section className="border-t border-zinc-800 pt-8">
                <p className="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-400">
                  Security Check
                </p>

                <div
                  className="overflow-hidden border border-zinc-700 bg-zinc-950/45 p-3"
                  style={{
                    borderRadius: 8,
                  }}
                >
                  {TURNSTILE_SITE_KEY ? (
                    <div
                      ref={
                        turnstileContainerRef
                      }
                    />
                  ) : (
                    <p className="text-sm text-amber-200">
                      The security
                      check is not
                      configured.
                    </p>
                  )}
                </div>
              </section>

              {errorMessage ? (
                <div
                  className="border border-red-500/25 bg-red-500/10 p-4 text-sm leading-6 text-red-200"
                  style={{
                    borderRadius: 8,
                  }}
                >
                  {errorMessage}
                </div>
              ) : null}

              <button
                type="button"
                onClick={
                  submitSurvey
                }
                disabled={
                  isSubmitting
                }
                className="flex w-full cursor-pointer items-center justify-center bg-blue-600 px-6 py-4 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-wait disabled:opacity-75"
                style={{
                  borderRadius: 8,
                }}
              >
                {isSubmitting ? (
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                      aria-hidden="true"
                    />

                    Submitting...
                  </span>
                ) : (
                  "Submit Response"
                )}
              </button>
            </div>
          </section>

          <div
            className="mt-6 border border-zinc-800 bg-zinc-950/35 p-4 text-xs leading-6 text-zinc-500"
            style={{
              borderRadius: 9,
            }}
          >
            To reduce spam and
            duplicate voting, FRDA
            uses automated security
            checks and a
            privacy-preserving
            connection fingerprint.
            Raw IP addresses are not
            stored with survey
            responses.
          </div>
        </div>
      </main>
    </>
  );
}