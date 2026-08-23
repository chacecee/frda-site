"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useRouter,
} from "next/navigation";

import {
  signOut,
} from "firebase/auth";

import {
  auth,
} from "@/lib/firebase";

import {
  useAuthUser,
} from "@/lib/useAuthUser";

import {
  setPresenceOffline,
} from "@/lib/usePresence";

import AdminSidebar from "@/components/admin/AdminSidebar";

type ReviewStatus =
  | "valid"
  | "excluded";

type TallyRow = {
  value: string;
  count: number;
};

type SurveyResponse = {
  id: string;

  name: string;

  connectionFingerprint: string;
  connectionAllowedResponses: number;
  connectionSubmittedResponses: number;

  robloxConnection: string;
  robloxConnectionOther: string;

  banPosition: string;
  mainReason: string;

  robloxNeedsMoreSafety: string;
  safetyImprovement: string;

  reviewStatus: ReviewStatus;
  reviewNote: string;

  reviewedByEmail: string;
  reviewedByName: string;
  reviewedAt: string | null;

  formCompletionTimeMs: number;

  createdAt: string | null;
  updatedAt: string | null;

  displayIdentity: string;
};

type SurveySummary = {
  statusCounts: {
    total: number;
    valid: number;
    excluded: number;
  };

  tallies: {
    robloxConnection: TallyRow[];
    banPosition: TallyRow[];
    robloxNeedsMoreSafety: TallyRow[];
    updatedAt?: string | null;
  };
};

type ApiResponse = {
  ok: boolean;
  responses?: SurveyResponse[];
  summary?: SurveySummary;
  pollOpen?: boolean;
  error?: string;
};

type MainTab =
  | "live"
  | "responses";

const CONNECTION_LABELS: Record<
  string,
  string
> = {
  developer:
    "Roblox developer",

  player:
    "Roblox player",

  content_creator:
    "Content creator",

  parent_guardian:
    "Parent or guardian",

  educator:
    "Educator",

  other:
    "Other",
};

const BAN_LABELS: Record<
  string,
  string
> = {
  no_ban:
    "Do not ban",

  restrict:
    "Restrict, not ban",

  ban:
    "Ban Roblox",

  unsure:
    "Unsure",
};

const SAFETY_LABELS: Record<
  string,
  string
> = {
  yes: "Yes",
  no: "No",
  unsure: "Unsure",
};

function formatDate(
  value: string | null
) {
  if (!value) {
    return "—";
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "—";
  }

  return new Intl.DateTimeFormat(
    "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }
  ).format(date);
}

function formatDuration(
  milliseconds: number
) {
  if (
    !milliseconds ||
    milliseconds <= 0
  ) {
    return "—";
  }

  const seconds =
    Math.round(
      milliseconds /
      1000
    );

  if (seconds < 60) {
    return `${seconds} sec`;
  }

  const minutes =
    Math.floor(
      seconds / 60
    );

  const remainder =
    seconds % 60;

  return remainder
    ? `${minutes} min ${remainder} sec`
    : `${minutes} min`;
}

function getCount(
  rows: TallyRow[],
  value: string
) {
  return (
    rows.find(
      (row) =>
        row.value ===
        value
    )?.count || 0
  );
}

function VerticalPollChart({
  rows,
}: {
  rows: TallyRow[];
}) {
  const total =
    rows.reduce(
      (sum, row) =>
        sum +
        row.count,
      0
    );

  const values = [
    "no_ban",
    "restrict",
    "ban",
    "unsure",
  ];

  return (
    <div
      className="border border-zinc-800 bg-[#080d18] p-5 sm:p-7"
      style={{
        borderRadius: 12,
      }}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-300">
            Current Community
            Response
          </p>

          <h2 className="mt-2 text-xl font-semibold text-white sm:text-2xl">
            Possible total
            Roblox ban
          </h2>
        </div>

        <div className="text-right">
          <p className="text-3xl font-semibold text-white">
            {total.toLocaleString()}
          </p>

          <p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">
            counted responses
          </p>
        </div>
      </div>

      <div className="mt-8 overflow-x-auto pb-2">
        <div className="grid min-w-[620px] grid-cols-4 gap-5">
          {values.map(
            (value) => {
              const count =
                getCount(
                  rows,
                  value
                );

              const percentage =
                total > 0
                  ? (count /
                    total) *
                  100
                  : 0;

              return (
                <div
                  key={value}
                  className="flex min-w-0 flex-col"
                >
                  <div className="mb-3 text-center">
                    <p className="text-2xl font-bold text-white sm:text-3xl">
                      {percentage.toFixed(
                        total
                          ? 1
                          : 0
                      )}
                      %
                    </p>

                    <p className="mt-1 text-xs text-zinc-500">
                      {count.toLocaleString()}{" "}
                      {count === 1
                        ? "response"
                        : "responses"}
                    </p>
                  </div>

                  <div className="relative flex h-[320px] items-end overflow-hidden border border-zinc-800 bg-zinc-950/65">
                    <div className="absolute inset-x-0 bottom-1/4 border-t border-dashed border-zinc-800" />
                    <div className="absolute inset-x-0 bottom-2/4 border-t border-dashed border-zinc-800" />
                    <div className="absolute inset-x-0 bottom-3/4 border-t border-dashed border-zinc-800" />

                    <div
                      className="relative z-10 mx-auto w-[42%] max-w-[54px] bg-[linear-gradient(180deg,rgba(96,165,250,1)_0%,rgba(37,99,235,0.78)_100%)] shadow-[0_0_24px_rgba(59,130,246,0.20)] transition-[height] duration-700 ease-out"
                      style={{
                        height:
                          total >
                            0
                            ? `${Math.max(
                              percentage,
                              count >
                                0
                                ? 2
                                : 0
                            )}%`
                            : "0%",

                        borderRadius:
                          "6px 6px 0 0",
                      }}
                    />
                  </div>

                  <div className="mt-4 min-h-[52px] text-center">
                    <p className="text-sm font-semibold leading-5 text-white">
                      {
                        BAN_LABELS[
                        value
                        ]
                      }
                    </p>

                    {value ===
                      "restrict" ? (
                      <p className="mt-1 text-xs leading-4 text-zinc-500">
                        Stricter
                        measures
                        instead
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            }
          )}
        </div>
      </div>
    </div>
  );
}

function SafetyChart({
  rows,
}: {
  rows: TallyRow[];
}) {
  const yesCount =
    getCount(rows, "yes");

  const noCount =
    getCount(rows, "no");

  const unsureCount =
    getCount(rows, "unsure");

  const total =
    yesCount +
    noCount +
    unsureCount;

  const yesPercentage =
    total > 0
      ? (yesCount / total) * 100
      : 0;

  const noPercentage =
    total > 0
      ? (noCount / total) * 100
      : 0;

  const unsurePercentage =
    total > 0
      ? (unsureCount / total) * 100
      : 0;

  const yesEnd =
    yesPercentage;

  const noEnd =
    yesPercentage +
    noPercentage;

  return (
    <div
      className="border border-zinc-800 bg-zinc-950/30 p-5 sm:p-6"
      style={{
        borderRadius: 10,
      }}
    >
      <h2 className="text-base font-semibold text-white">
        Should Roblox do more to improve safety?
      </h2>

      <div className="mt-7 grid items-center gap-8 sm:grid-cols-[220px_minmax(0,1fr)]">
        <div className="flex justify-center">
          <div
            className="relative h-[200px] w-[200px] rounded-full shadow-[0_0_30px_rgba(34,211,238,0.12)] transition-all duration-700"
            style={{
              background:
                total > 0
                  ? `conic-gradient(
                      rgb(34 211 238) 0% ${yesEnd}%,
                      rgb(168 85 247) ${yesEnd}% ${noEnd}%,
                      rgb(100 116 139) ${noEnd}% 100%
                    )`
                  : "rgb(39 39 42)",
            }}
          >
            <div className="absolute inset-[26%] flex flex-col items-center justify-center rounded-full bg-[#101116] shadow-[inset_0_0_20px_rgba(0,0,0,0.35)]">
              <span className="text-3xl font-semibold text-white">
                {total.toLocaleString()}
              </span>

              <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-500">
                Responses
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="h-3.5 w-3.5 rounded-full bg-cyan-400" />

              <span className="text-sm font-semibold text-zinc-200">
                Yes
              </span>
            </div>

            <div className="text-right">
              <span className="text-lg font-semibold text-white">
                {yesPercentage.toFixed(
                  total ? 1 : 0
                )}
                %
              </span>

              <span className="ml-2 text-xs text-zinc-500">
                {yesCount}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="h-3.5 w-3.5 rounded-full bg-purple-500" />

              <span className="text-sm font-semibold text-zinc-200">
                No
              </span>
            </div>

            <div className="text-right">
              <span className="text-lg font-semibold text-white">
                {noPercentage.toFixed(
                  total ? 1 : 0
                )}
                %
              </span>

              <span className="ml-2 text-xs text-zinc-500">
                {noCount}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="h-3.5 w-3.5 rounded-full bg-slate-500" />

              <span className="text-sm font-semibold text-zinc-200">
                Unsure
              </span>
            </div>

            <div className="text-right">
              <span className="text-lg font-semibold text-white">
                {unsurePercentage.toFixed(
                  total ? 1 : 0
                )}
                %
              </span>

              <span className="ml-2 text-xs text-zinc-500">
                {unsureCount}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ConnectionBreakdown({
  rows,
}: {
  rows: TallyRow[];
}) {
  const total =
    rows.reduce(
      (sum, row) =>
        sum +
        row.count,
      0
    );

  return (
    <div
      className="border border-zinc-800 bg-zinc-950/30 p-5 sm:p-6"
      style={{
        borderRadius: 10,
      }}
    >
      <h2 className="text-base font-semibold text-white">
        Who is answering?
      </h2>

      <div className="mt-5 space-y-4">
        {rows.length ===
          0 ? (
          <p className="text-sm text-zinc-500">
            No responses yet.
          </p>
        ) : (
          rows.map(
            (row) => {
              const percentage =
                total >
                  0
                  ? (row.count /
                    total) *
                  100
                  : 0;

              return (
                <div
                  key={
                    row.value
                  }
                >
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-zinc-200">
                      {CONNECTION_LABELS[
                        row.value
                      ] ||
                        row.value}
                    </span>

                    <span className="text-sm font-semibold text-white">
                      {
                        row.count
                      }
                    </span>
                  </div>

                  <div className="h-4 overflow-hidden rounded-full bg-zinc-900/90 ring-1 ring-zinc-800">
                    <div
                      className="h-full rounded-full bg-cyan-500 shadow-[0_0_14px_rgba(6,182,212,0.30)] transition-[width] duration-700 ease-out"
                      style={{
                        width:
                          `${percentage}%`,
                      }}
                    />
                  </div>
                </div>
              );
            }
          )
        )}
      </div>
    </div>
  );
}

export default function CommunitySurveyAdminPage() {
  const router =
    useRouter();

  const {
    user,
    authLoading,
  } = useAuthUser();

  const [
    sidebarOpen,
    setSidebarOpen,
  ] = useState(false);

  const [
    activeTab,
    setActiveTab,
  ] =
    useState<MainTab>(
      "live"
    );

  const [
    presentationMode,
    setPresentationMode,
  ] = useState(false);

  const [
    responses,
    setResponses,
  ] =
    useState<
      SurveyResponse[]
    >([]);

  const [
    summary,
    setSummary,
  ] =
    useState<
      SurveySummary | null
    >(null);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    loadingResponses,
    setLoadingResponses,
  ] = useState(false);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    lastUpdated,
    setLastUpdated,
  ] =
    useState<Date | null>(
      null
    );

  const [
    pollOpen,
    setPollOpen,
  ] = useState(true);

  const [
    changingPollState,
    setChangingPollState,
  ] = useState(false);

  const [
    selectedResponse,
    setSelectedResponse,
  ] =
    useState<
      SurveyResponse | null
    >(null);

  const [
    reviewStatus,
    setReviewStatus,
  ] =
    useState<ReviewStatus>(
      "valid"
    );

  const [
    reviewNote,
    setReviewNote,
  ] = useState("");

  const [
    savingReview,
    setSavingReview,
  ] = useState(false);

  const displayName =
    user?.displayName?.trim() ||
    (user?.email
      ? user.email.split(
        "@"
      )[0]
      : "Unknown User");

  useEffect(() => {
    if (
      !authLoading &&
      !user
    ) {
      router.replace(
        "/admin/login"
      );
    }
  }, [
    authLoading,
    user,
    router,
  ]);

  const loadStats =
    useCallback(
      async () => {
        if (!user) {
          return;
        }

        try {
          const idToken =
            await user.getIdToken();

          const response =
            await fetch(
              "/api/admin/community-survey?view=stats",
              {
                headers: {
                  Authorization:
                    `Bearer ${idToken}`,
                },

                cache:
                  "no-store",
              }
            );

          const result =
            (await response
              .json()
              .catch(
                () => null
              )) as
            | ApiResponse
            | null;

          if (
            !response.ok ||
            !result?.ok ||
            !result.summary
          ) {
            throw new Error(
              result?.error ||
              "Could not load survey statistics."
            );
          }

          setSummary(
            result.summary
          );

          if (
            typeof result.pollOpen ===
            "boolean"
          ) {
            setPollOpen(
              result.pollOpen
            );
          }

          setLastUpdated(
            new Date()
          );

          setErrorMessage(
            ""
          );
        } catch (error) {
          console.error(
            "Survey stats load error:",
            error
          );

          setErrorMessage(
            error instanceof
              Error
              ? error.message
              : "Could not load survey statistics."
          );
        }
      },
      [user]
    );

  const loadResponses =
    useCallback(
      async () => {
        if (!user) {
          return;
        }

        setLoadingResponses(
          true
        );

        try {
          const idToken =
            await user.getIdToken();

          const response =
            await fetch(
              "/api/admin/community-survey?view=responses",
              {
                headers: {
                  Authorization:
                    `Bearer ${idToken}`,
                },

                cache:
                  "no-store",
              }
            );

          const result =
            (await response
              .json()
              .catch(
                () => null
              )) as
            | ApiResponse
            | null;

          if (
            !response.ok ||
            !result?.ok
          ) {
            throw new Error(
              result?.error ||
              "Could not load survey responses."
            );
          }

          setResponses(
            result.responses ||
            []
          );

          if (
            result.summary
          ) {
            setSummary(
              result.summary
            );
          }

          if (
            typeof result.pollOpen ===
            "boolean"
          ) {
            setPollOpen(
              result.pollOpen
            );
          }

          setErrorMessage(
            ""
          );
        } catch (error) {
          console.error(
            "Survey responses load error:",
            error
          );

          setErrorMessage(
            error instanceof
              Error
              ? error.message
              : "Could not load survey responses."
          );
        } finally {
          setLoadingResponses(
            false
          );
        }
      },
      [user]
    );

  /*
    Initial load is just the tiny
    stats document.
  */
  useEffect(() => {
    if (!user) {
      return;
    }

    let cancelled =
      false;

    async function initialLoad() {
      setLoading(true);

      await loadStats();

      if (!cancelled) {
        setLoading(false);
      }
    }

    initialLoad();

    return () => {
      cancelled = true;
    };
  }, [
    user,
    loadStats,
  ]);

  /*
    Load individual responses only
    when the Responses tab is opened.
  */
  useEffect(() => {
    if (
      !user ||
      activeTab !==
      "responses"
    ) {
      return;
    }

    loadResponses();
  }, [
    user,
    activeTab,
    loadResponses,
  ]);

  /*
    Live polling:
    - only Live Results or
      Presentation Mode
    - only while tab is visible
    - one stats Firestore document
      per refresh
  */
  useEffect(() => {
    if (!user) {
      return;
    }

    const shouldPoll =
      presentationMode ||
      activeTab ===
      "live";

    if (!shouldPoll) {
      return;
    }

    let timer:
      | number
      | null = null;

    function startPolling() {
      if (
        document.hidden
      ) {
        return;
      }

      loadStats();

      if (
        timer !== null
      ) {
        window.clearInterval(
          timer
        );
      }

      timer =
        window.setInterval(
          () => {
            if (
              !document.hidden
            ) {
              loadStats();
            }
          },
          4000
        );
    }

    function stopPolling() {
      if (
        timer !== null
      ) {
        window.clearInterval(
          timer
        );

        timer = null;
      }
    }

    function handleVisibilityChange() {
      if (
        document.hidden
      ) {
        stopPolling();
      } else {
        startPolling();
      }
    }

    startPolling();

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      stopPolling();

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [
    user,
    activeTab,
    presentationMode,
    loadStats,
  ]);

  useEffect(() => {
    if (
      !presentationMode
    ) {
      return;
    }

    function handleKeyDown(
      event: KeyboardEvent
    ) {
      if (
        event.key ===
        "Escape"
      ) {
        setPresentationMode(
          false
        );
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () =>
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
  }, [
    presentationMode,
  ]);

  const writtenResponses =
    useMemo(
      () =>
        responses.filter(
          (response) =>
            response.reviewStatus !==
            "excluded" &&
            (
              response.mainReason ||
              response.safetyImprovement
            )
        ),
      [responses]
    );

  async function togglePollState() {
    if (
      !user ||
      changingPollState
    ) {
      return;
    }

    const nextOpen =
      !pollOpen;

    setChangingPollState(
      true
    );

    setErrorMessage("");

    try {
      const idToken =
        await user.getIdToken();

      const response =
        await fetch(
          "/api/admin/community-survey",
          {
            method: "PATCH",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${idToken}`,
            },

            body: JSON.stringify({
              action:
                "poll_state",

              isOpen:
                nextOpen,
            }),
          }
        );

      const result =
        await response
          .json()
          .catch(() => null);

      if (
        !response.ok ||
        !result?.ok
      ) {
        throw new Error(
          result?.error ||
          "Could not change the poll status."
        );
      }

      setPollOpen(
        result.pollOpen
      );
    } catch (error) {
      console.error(
        "Poll status update error:",
        error
      );

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not change the poll status."
      );
    } finally {
      setChangingPollState(
        false
      );
    }
  }

  async function updateConnectionAllowance(
    response: SurveyResponse,
    allowedResponses: number
  ) {
    if (!user) {
      return;
    }

    setErrorMessage("");

    try {
      const idToken =
        await user.getIdToken();

      const apiResponse =
        await fetch(
          "/api/admin/community-survey",
          {
            method: "PATCH",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${idToken}`,
            },

            body: JSON.stringify({
              action:
                "connection_allowance",

              connectionFingerprint:
                response.connectionFingerprint,

              allowedResponses,
            }),
          }
        );

      const result =
        await apiResponse
          .json()
          .catch(() => null);

      if (
        !apiResponse.ok ||
        !result?.ok
      ) {
        throw new Error(
          result?.error ||
          "Could not change the response allowance."
        );
      }

      await loadResponses();
    } catch (error) {
      console.error(
        "Connection allowance update error:",
        error
      );

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not change the response allowance."
      );
    }
  }

  async function handleSignOut() {
    try {
      await setPresenceOffline(
        user?.email
      );

      await signOut(auth);

      router.replace(
        "/admin/login"
      );
    } catch (error) {
      console.error(
        "Sign out error:",
        error
      );
    }
  }

  function openResponse(
    response: SurveyResponse
  ) {
    setSelectedResponse(
      response
    );

    setReviewStatus(
      response.reviewStatus
    );

    setReviewNote(
      response.reviewNote ||
      ""
    );
  }

  async function toggleResponseStatus(
    response: SurveyResponse
  ) {
    if (!user) return;

    const nextStatus: ReviewStatus =
      response.reviewStatus === "valid"
        ? "excluded"
        : "valid";

    try {
      const idToken =
        await user.getIdToken();

      const apiResponse =
        await fetch(
          "/api/admin/community-survey",
          {
            method: "PATCH",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${idToken}`,
            },

            body: JSON.stringify({
              responseId:
                response.id,

              reviewStatus:
                nextStatus,

              reviewNote:
                response.reviewNote ||
                "",
            }),
          }
        );

      const result =
        await apiResponse
          .json()
          .catch(() => null);

      if (
        !apiResponse.ok ||
        !result?.ok
      ) {
        throw new Error(
          result?.error ||
          "Could not update this response."
        );
      }

      setResponses((current) =>
        current.map((item) =>
          item.id ===
            response.id
            ? result.response
            : item
        )
      );

      await loadStats();
    } catch (error) {
      console.error(
        "Survey status toggle error:",
        error
      );

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not update this response."
      );
    }
  }

  function closeResponse() {
    if (
      savingReview
    ) {
      return;
    }

    setSelectedResponse(
      null
    );

    setReviewStatus(
      "valid"
    );

    setReviewNote("");
  }

  async function saveReview() {
    if (
      !user ||
      !selectedResponse ||
      savingReview
    ) {
      return;
    }

    setSavingReview(true);

    try {
      const idToken =
        await user.getIdToken();

      const response =
        await fetch(
          "/api/admin/community-survey",
          {
            method: "PATCH",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${idToken}`,
            },

            body: JSON.stringify({
              responseId:
                selectedResponse.id,

              reviewStatus,

              reviewNote,
            }),
          }
        );

      const result =
        await response
          .json()
          .catch(() => null);

      if (
        !response.ok ||
        !result?.ok
      ) {
        throw new Error(
          result?.error ||
          "Could not update this response."
        );
      }

      setSelectedResponse(
        result.response
      );

      await Promise.all([
        loadStats(),
        loadResponses(),
      ]);
    } catch (error) {
      console.error(
        "Survey review error:",
        error
      );

      setErrorMessage(
        error instanceof
          Error
          ? error.message
          : "Could not update this response."
      );
    } finally {
      setSavingReview(
        false
      );
    }
  }

  if (
    authLoading ||
    !user
  ) {
    return (
      <main className="min-h-screen bg-zinc-950 p-8 text-white">
        <p className="text-sm text-zinc-400">
          Loading survey...
        </p>
      </main>
    );
  }

  if (
    presentationMode
  ) {
    return (
      <main className="min-h-screen bg-[#050811] px-6 py-8 text-white sm:px-10 lg:px-14">
        <div className="mx-auto max-w-7xl">
          <div className="mb-7 flex flex-wrap items-start justify-between gap-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">
                FRDA Discussions
              </p>

              <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">
                Roblox Ban
                Community Survey
              </h1>

              <p className="mt-3 text-sm text-zinc-400">
                Live community
                responses
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-emerald-300">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                Live
              </div>

              <button
                type="button"
                onClick={() =>
                  setPresentationMode(
                    false
                  )
                }
                className="cursor-pointer border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
                style={{
                  borderRadius: 7,
                }}
              >
                Exit Presentation
              </button>
            </div>
          </div>

          <VerticalPollChart
            rows={
              summary?.tallies
                .banPosition ||
              []
            }
          />

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <SafetyChart
              rows={
                summary?.tallies
                  .robloxNeedsMoreSafety ||
                []
              }
            />

            <ConnectionBreakdown
              rows={
                summary?.tallies
                  .robloxConnection ||
                []
              }
            />
          </div>

          <p className="mt-6 text-center text-xs text-zinc-600">
            Results update
            automatically. This
            is an open community
            poll and should not be
            presented as a
            nationally
            representative
            scientific survey.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-[#060913] text-white">
      <div className="grid min-h-screen lg:grid-cols-[290px_minmax(0,1fr)]">
        <AdminSidebar
          active="admin_community_survey"
          sidebarOpen={
            sidebarOpen
          }
          onCloseSidebar={() =>
            setSidebarOpen(
              false
            )
          }
          onNavigate={(
            path
          ) =>
            router.push(
              path
            )
          }
          onSignOut={
            handleSignOut
          }
          displayName={
            displayName
          }
          email={user.email}
        />

        <section className="min-w-0 bg-zinc-900 px-4 py-5 md:px-10 md:py-8 xl:px-14">
          <div className="mb-5 flex items-center gap-3 lg:hidden">
            <button
              type="button"
              onClick={() =>
                setSidebarOpen(
                  true
                )
              }
              className="cursor-pointer bg-zinc-800 px-3 py-2 text-sm text-white"
              style={{
                borderRadius: 8,
              }}
            >
              ☰
            </button>

            <p className="text-xl font-semibold">
              Community Survey
            </p>
          </div>

          <div className="mb-6 flex flex-wrap items-start justify-between gap-5">
            <div>
              <h1 className="text-2xl font-semibold text-white">
                Roblox Ban
                Community Survey
              </h1>

              <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400">
                Live results for
                the upcoming FRDA
                Discussions episode.
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />

                <span>
                  Live updates every
                  4 seconds
                </span>

                {lastUpdated ? (
                  <>
                    <span>
                      •
                    </span>

                    <span>
                      Last updated{" "}
                      {lastUpdated.toLocaleTimeString(
                        [],
                        {
                          hour:
                            "numeric",

                          minute:
                            "2-digit",

                          second:
                            "2-digit",
                        }
                      )}
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={
                  togglePollState
                }
                disabled={
                  changingPollState
                }
                className={`cursor-pointer border px-5 py-3 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60 ${pollOpen
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                  : "border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/15"
                  }`}
                style={{
                  borderRadius: 7,
                }}
              >
                {changingPollState
                  ? "Updating..."
                  : pollOpen
                    ? "● Poll Open"
                    : "● Poll Closed"}
              </button>

              <button
                type="button"
                onClick={() =>
                  setPresentationMode(
                    true
                  )
                }
                className="cursor-pointer bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
                style={{
                  borderRadius: 7,
                }}
              >
                Presentation Mode
              </button>
            </div>
          </div>

          <div className="mb-6 flex gap-2 border-b border-zinc-800">
            <button
              type="button"
              onClick={() =>
                setActiveTab(
                  "live"
                )
              }
              className={`cursor-pointer border-b-2 px-4 py-3 text-sm font-semibold transition ${activeTab ===
                "live"
                ? "border-blue-400 text-blue-300"
                : "border-transparent text-zinc-400 hover:text-white"
                }`}
            >
              Live Results
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveTab(
                  "responses"
                )
              }
              className={`cursor-pointer border-b-2 px-4 py-3 text-sm font-semibold transition ${activeTab ===
                "responses"
                ? "border-blue-400 text-blue-300"
                : "border-transparent text-zinc-400 hover:text-white"
                }`}
            >
              Responses
            </button>
          </div>

          {errorMessage ? (
            <div
              className="mb-6 border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-200"
              style={{
                borderRadius: 8,
              }}
            >
              {errorMessage}
            </div>
          ) : null}

          {loading ? (
            <div
              className="border border-zinc-800 bg-zinc-950/35 p-6 text-sm text-zinc-400"
              style={{
                borderRadius: 8,
              }}
            >
              Loading survey
              results...
            </div>
          ) : activeTab ===
            "live" ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  {
                    label:
                      "Total Responses",

                    value:
                      summary
                        ?.statusCounts
                        .total ||
                      0,
                  },

                  {
                    label:
                      "Counted",

                    value:
                      summary
                        ?.statusCounts
                        .valid ||
                      0,
                  },

                  {
                    label:
                      "Excluded",

                    value:
                      summary
                        ?.statusCounts
                        .excluded ||
                      0,
                  },
                ].map(
                  (item) => (
                    <div
                      key={
                        item.label
                      }
                      className="border border-zinc-800 bg-zinc-950/35 p-5"
                      style={{
                        borderRadius: 8,
                      }}
                    >
                      <p className="text-xs font-medium uppercase tracking-[0.14em] text-zinc-500">
                        {
                          item.label
                        }
                      </p>

                      <p className="mt-3 text-3xl font-semibold text-white">
                        {item.value.toLocaleString()}
                      </p>
                    </div>
                  )
                )}
              </div>

              <VerticalPollChart
                rows={
                  summary?.tallies
                    .banPosition ||
                  []
                }
              />

              <div className="grid gap-6 xl:grid-cols-2">
                <SafetyChart
                  rows={
                    summary?.tallies
                      .robloxNeedsMoreSafety ||
                    []
                  }
                />

                <ConnectionBreakdown
                  rows={
                    summary?.tallies
                      .robloxConnection ||
                    []
                  }
                />
              </div>

              <div
                className="border border-zinc-800 bg-zinc-950/25 p-5"
                style={{
                  borderRadius: 8,
                }}
              >
                <h2 className="text-base font-semibold text-white">
                  A note for the
                  livestream
                </h2>

                <p className="mt-3 max-w-4xl text-sm leading-7 text-zinc-400">
                  These are responses
                  to an open FRDA
                  community poll.
                  They can be used to
                  discuss the views
                  submitted by
                  respondents, but
                  should not be
                  described as a
                  nationally
                  representative or
                  scientific measure
                  of Philippine public
                  opinion.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {loadingResponses ? (
                <div
                  className="border border-zinc-800 bg-zinc-950/35 p-5 text-sm text-zinc-400"
                  style={{
                    borderRadius: 8,
                  }}
                >
                  Loading individual
                  responses...
                </div>
              ) : null}

              <div
                className="overflow-hidden border border-zinc-700 bg-zinc-900/85"
                style={{
                  borderRadius: 12,
                }}
              >
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left">
                    <thead className="border-b border-zinc-800 bg-zinc-950/35">
                      <tr className="text-[11px] uppercase tracking-wide text-zinc-400">
                        <th className="px-4 py-3">
                          Respondent
                        </th>

                        <th className="px-4 py-3">
                          Connection
                        </th>

                        <th className="px-4 py-3">
                          Position
                        </th>

                        <th className="px-4 py-3">
                          Safety
                        </th>

                        <th className="px-4 py-3">
                          Submitted
                        </th>

                        <th className="px-4 py-3 text-center">
                          Connection Use
                        </th>

                        <th className="px-4 py-3 text-center">
                          Counted
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {responses.length ===
                        0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-7 text-sm text-zinc-400"
                          >
                            No survey
                            responses yet.
                          </td>
                        </tr>
                      ) : (
                        responses.map(
                          (
                            response
                          ) => (
                            <tr
                              key={
                                response.id
                              }
                              onClick={() =>
                                openResponse(
                                  response
                                )
                              }
                              className="cursor-pointer border-b border-zinc-800/80 text-sm transition hover:bg-white/[0.035] last:border-b-0"
                            >
                              <td className="px-4 py-4 font-semibold text-white">
                                {
                                  response.displayIdentity
                                }
                              </td>

                              <td className="px-4 py-4 text-zinc-300">
                                {response.robloxConnection ===
                                  "other" &&
                                  response.robloxConnectionOther
                                  ? response.robloxConnectionOther
                                  : CONNECTION_LABELS[
                                  response.robloxConnection
                                  ] ||
                                  "—"}
                              </td>

                              <td className="px-4 py-4 text-zinc-300">
                                {BAN_LABELS[
                                  response.banPosition
                                ] ||
                                  "—"}
                              </td>

                              <td className="px-4 py-4 text-zinc-300">
                                {SAFETY_LABELS[
                                  response.robloxNeedsMoreSafety
                                ] ||
                                  "—"}
                              </td>

                              <td className="px-4 py-4 text-zinc-400">
                                {formatDate(
                                  response.createdAt
                                )}
                              </td>

                              <td
                                className="px-4 py-4 text-center"
                                onClick={(
                                  event
                                ) =>
                                  event.stopPropagation()
                                }
                              >
                                <div className="flex items-center justify-center gap-2">
                                  <span className="whitespace-nowrap text-xs font-semibold text-zinc-300">
                                    {
                                      response.connectionSubmittedResponses
                                    }
                                    {" / "}
                                    {
                                      response.connectionAllowedResponses
                                    }
                                  </span>

                                  <select
                                    value={
                                      response.connectionAllowedResponses
                                    }
                                    onChange={(
                                      event
                                    ) =>
                                      updateConnectionAllowance(
                                        response,
                                        Number(
                                          event.target.value
                                        )
                                      )
                                    }
                                    disabled={
                                      !response.connectionFingerprint
                                    }
                                    className="cursor-pointer border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-white outline-none disabled:cursor-not-allowed disabled:opacity-40"
                                    style={{
                                      borderRadius: 6,
                                    }}
                                    aria-label="Responses allowed from this connection"
                                  >
                                    {[1, 2, 3, 4, 5]
                                      .filter(
                                        (
                                          value
                                        ) =>
                                          value >=
                                          response.connectionSubmittedResponses
                                      )
                                      .map(
                                        (
                                          value
                                        ) => (
                                          <option
                                            key={
                                              value
                                            }
                                            value={
                                              value
                                            }
                                          >
                                            {
                                              value
                                            }
                                          </option>
                                        )
                                      )}
                                  </select>
                                </div>
                              </td>

                              <td className="px-4 py-4 text-center">
                                <div className="flex flex-col items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={(
                                      event
                                    ) => {
                                      event.stopPropagation();

                                      toggleResponseStatus(
                                        response
                                      );
                                    }}
                                    aria-label={
                                      response.reviewStatus ===
                                        "valid"
                                        ? "Exclude response"
                                        : "Count response"
                                    }
                                    aria-pressed={
                                      response.reviewStatus ===
                                      "valid"
                                    }
                                    className={`relative h-7 w-12 cursor-pointer rounded-full transition ${response.reviewStatus ===
                                        "valid"
                                        ? "bg-blue-500"
                                        : "bg-zinc-700"
                                      }`}
                                  >
                                    <span
                                      className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${response.reviewStatus ===
                                          "valid"
                                          ? "left-6"
                                          : "left-1"
                                        }`}
                                    />
                                  </button>

                                  <span
                                    className={`text-[10px] font-semibold uppercase tracking-wide ${response.reviewStatus ===
                                        "valid"
                                        ? "text-blue-300"
                                        : "text-zinc-500"
                                      }`}
                                  >
                                    {response.reviewStatus ===
                                      "valid"
                                      ? "Counted"
                                      : "Excluded"}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-white">
                    Written
                    Responses
                  </h2>

                  <p className="mt-1 text-sm text-zinc-500">
                    Useful comments
                    Tanjiro may want
                    to reference
                    during the
                    discussion.
                  </p>
                </div>

                <div className="space-y-4">
                  {writtenResponses.length ===
                    0 ? (
                    <div
                      className="border border-zinc-800 bg-zinc-950/30 p-5 text-sm text-zinc-500"
                      style={{
                        borderRadius: 8,
                      }}
                    >
                      No written
                      responses yet.
                    </div>
                  ) : (
                    writtenResponses.map(
                      (
                        response
                      ) => (
                        <button
                          type="button"
                          key={
                            response.id
                          }
                          onClick={() =>
                            openResponse(
                              response
                            )
                          }
                          className="block w-full cursor-pointer border border-zinc-800 bg-zinc-950/30 p-5 text-left transition hover:border-zinc-700 hover:bg-zinc-950/45"
                          style={{
                            borderRadius: 8,
                          }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="font-medium text-white">
                              {
                                response.displayIdentity
                              }
                            </p>

                            <p className="text-xs text-zinc-600">
                              {BAN_LABELS[
                                response.banPosition
                              ] ||
                                response.banPosition}
                            </p>
                          </div>

                          {response.mainReason ? (
                            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                              {
                                response.mainReason
                              }
                            </p>
                          ) : null}

                          {response.safetyImprovement ? (
                            <p className="mt-3 whitespace-pre-wrap border-t border-zinc-800 pt-3 text-sm leading-6 text-zinc-400">
                              <span className="font-medium text-zinc-300">
                                Safety
                                suggestion
                                —{" "}
                              </span>

                              {
                                response.safetyImprovement
                              }
                            </p>
                          ) : null}
                        </button>
                      )
                    )
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {selectedResponse ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 p-4">
          <div className="flex min-h-full items-center justify-center py-6">
            <div
              className="w-full max-w-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-[0_24px_70px_rgba(0,0,0,0.5)]"
              style={{
                borderRadius: 12,
              }}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-white">
                    {
                      selectedResponse.displayIdentity
                    }
                  </h2>

                  <p className="mt-1 text-sm text-zinc-500">
                    {formatDate(
                      selectedResponse.createdAt
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={
                    closeResponse
                  }
                  className="flex h-9 w-9 cursor-pointer items-center justify-center border border-zinc-700 bg-zinc-950 text-xl text-white"
                  style={{
                    borderRadius: 7,
                  }}
                >
                  ×
                </button>
              </div>

              <div className="mt-6 space-y-5 text-sm">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Connection
                  </p>

                  <p className="mt-2 text-zinc-200">
                    {selectedResponse.robloxConnection ===
                      "other" &&
                      selectedResponse.robloxConnectionOther
                      ? selectedResponse.robloxConnectionOther
                      : CONNECTION_LABELS[
                      selectedResponse.robloxConnection
                      ] ||
                      "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Ban position
                  </p>

                  <p className="mt-2 text-zinc-200">
                    {BAN_LABELS[
                      selectedResponse.banPosition
                    ] ||
                      "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Main reason
                  </p>

                  <p className="mt-2 whitespace-pre-wrap leading-6 text-zinc-200">
                    {selectedResponse.mainReason ||
                      "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Does Roblox need
                    to do more for
                    safety?
                  </p>

                  <p className="mt-2 text-zinc-200">
                    {SAFETY_LABELS[
                      selectedResponse.robloxNeedsMoreSafety
                    ] ||
                      "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Safety
                    improvement
                  </p>

                  <p className="mt-2 whitespace-pre-wrap leading-6 text-zinc-200">
                    {selectedResponse.safetyImprovement ||
                      "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Completion time
                  </p>

                  <p className="mt-2 text-zinc-200">
                    {formatDuration(
                      selectedResponse.formCompletionTimeMs
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-7 border-t border-zinc-800 pt-6">
                <label className="mb-2 block text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Count this response?
                </label>

                <select
                  value={
                    reviewStatus
                  }
                  onChange={(
                    event
                  ) =>
                    setReviewStatus(
                      event.target
                        .value as ReviewStatus
                    )
                  }
                  className="w-full border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-white outline-none"
                  style={{
                    borderRadius: 8,
                  }}
                >
                  <option value="valid">
                    Counted
                  </option>

                  <option value="excluded">
                    Excluded
                  </option>
                </select>

                <label className="mb-2 mt-5 block text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Internal note
                </label>

                <textarea
                  value={
                    reviewNote
                  }
                  onChange={(
                    event
                  ) =>
                    setReviewNote(
                      event.target
                        .value
                    )
                  }
                  rows={3}
                  maxLength={2000}
                  placeholder="Optional"
                  className="w-full resize-y border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm leading-6 text-white outline-none placeholder:text-zinc-600"
                  style={{
                    borderRadius: 8,
                  }}
                />

                <button
                  type="button"
                  onClick={
                    saveReview
                  }
                  disabled={
                    savingReview
                  }
                  className="mt-5 w-full cursor-pointer bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-wait disabled:opacity-70"
                  style={{
                    borderRadius: 7,
                  }}
                >
                  {savingReview
                    ? "Saving..."
                    : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}