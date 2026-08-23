import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  FieldValue,
  Timestamp,
} from "firebase-admin/firestore";

import {
  adminDb,
} from "@/lib/firebaseAdmin";

import {
  createConnectionFingerprint,
  getClientAddress,
  getConnectionControl,
  isConnectionBlocked,
} from "@/lib/server/securitySignals";

export const runtime = "nodejs";

const RESPONSE_COLLECTION =
  "robloxBanSurveyResponses";

const UNIQUE_CONNECTION_COLLECTION =
  "robloxBanSurveyUniqueIps";

const RATE_LIMIT_COLLECTION =
  "robloxBanSurveyRateLimits";

const STATS_COLLECTION =
  "robloxBanSurveyStats";

const STATS_DOCUMENT =
  "current";

const CONFIG_COLLECTION =
  "robloxBanSurveyConfig";

const CONFIG_DOCUMENT =
  "current";

const MAX_REQUEST_BYTES =
  8 * 1024;

const RATE_LIMIT_WINDOW_MS =
  15 * 60 * 1000;

const MAX_ATTEMPTS_PER_WINDOW =
  10;

const MINIMUM_COMPLETION_TIME_MS =
  3_000;

const ALLOWED_CONNECTIONS =
  new Set([
    "developer",
    "player",
    "content_creator",
    "parent_guardian",
    "educator",
    "other",
  ]);

const ALLOWED_BAN_POSITIONS =
  new Set([
    "ban",
    "no_ban",
    "restrict",
    "unsure",
  ]);

const ALLOWED_SAFETY_ANSWERS =
  new Set([
    "yes",
    "no",
    "unsure",
  ]);

type TurnstileResponse = {
  success: boolean;
  challenge_ts?: string;
  hostname?: string;
  action?: string;
  cdata?: string;
  "error-codes"?: string[];
};

class RateLimitError extends Error { }

function jsonResponse(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(
    body,
    {
      status,

      headers: {
        "Cache-Control":
          "no-store",
      },
    }
  );
}

function normalizeText(
  value: unknown,
  maximumLength = 1200
): string {
  if (
    typeof value !==
    "string"
  ) {
    return "";
  }

  return value
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(
      0,
      maximumLength
    );
}

async function enforceRateLimit(
  connectionFingerprint: string
) {
  const ref =
    adminDb
      .collection(
        RATE_LIMIT_COLLECTION
      )
      .doc(
        connectionFingerprint
      );

  await adminDb.runTransaction(
    async (transaction) => {
      const snapshot =
        await transaction.get(
          ref
        );

      const data =
        snapshot.data() ||
        {};

      const windowStartedAt =
        data.windowStartedAt;

      const activeWindow =
        windowStartedAt instanceof
        Timestamp &&
        Date.now() -
        windowStartedAt.toMillis() <
        RATE_LIMIT_WINDOW_MS;

      const attemptCount =
        activeWindow &&
          typeof data.attemptCount ===
          "number"
          ? data.attemptCount
          : 0;

      if (
        attemptCount >=
        MAX_ATTEMPTS_PER_WINDOW
      ) {
        throw new RateLimitError(
          "Too many survey requests were made from this connection. Please try again later."
        );
      }

      transaction.set(
        ref,
        {
          windowStartedAt:
            activeWindow
              ? windowStartedAt
              : Timestamp.now(),

          attemptCount:
            attemptCount + 1,

          updatedAt:
            FieldValue.serverTimestamp(),
        },
        {
          merge: true,
        }
      );
    }
  );
}

async function verifyTurnstile({
  token,
  ipAddress,
}: {
  token: string;
  ipAddress: string;
}): Promise<TurnstileResponse> {
  const secretKey =
    process.env
      .TURNSTILE_SECRET_KEY
      ?.trim();

  if (!secretKey) {
    throw new Error(
      "Missing TURNSTILE_SECRET_KEY."
    );
  }

  const formData =
    new FormData();

  formData.append(
    "secret",
    secretKey
  );

  formData.append(
    "response",
    token
  );

  formData.append(
    "remoteip",
    ipAddress
  );

  const response =
    await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: formData,
        cache: "no-store",
      }
    );

  if (!response.ok) {
    throw new Error(
      `Turnstile verification returned ${response.status}.`
    );
  }

  return (
    await response.json()
  ) as TurnstileResponse;
}

function getStatsIncrementFields({
  robloxConnection,
  banPosition,
  safetyAnswer,
}: {
  robloxConnection: string;
  banPosition: string;
  safetyAnswer: string;
}) {
  return {
    totalResponses:
      FieldValue.increment(1),

    validResponses:
      FieldValue.increment(1),

    [`ban_${banPosition}`]:
      FieldValue.increment(1),

    [`safety_${safetyAnswer}`]:
      FieldValue.increment(1),

    [`connection_${robloxConnection}`]:
      FieldValue.increment(1),

    updatedAt:
      FieldValue.serverTimestamp(),
  };
}

export async function GET() {
  try {
    const configSnapshot =
      await adminDb
        .collection(
          CONFIG_COLLECTION
        )
        .doc(
          CONFIG_DOCUMENT
        )
        .get();

    const pollOpen =
      !configSnapshot.exists ||
      configSnapshot.data()
        ?.isOpen !== false;

    return jsonResponse({
      success: true,
      pollOpen,
    });
  } catch (error) {
    console.error(
      "Survey status check error:",
      error
    );

    return jsonResponse(
      {
        success: false,
        error:
          "Could not check the survey status.",
      },
      500
    );
  }
}

export async function POST(
  request: NextRequest
) {
  try {
    const contentType =
      request.headers
        .get("content-type")
        ?.toLowerCase() ||
      "";

    if (
      !contentType.includes(
        "application/json"
      )
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "This request format is not supported.",
        },
        415
      );
    }

    const contentLength =
      Number(
        request.headers.get(
          "content-length"
        ) || "0"
      );

    if (
      Number.isFinite(
        contentLength
      ) &&
      contentLength >
      MAX_REQUEST_BYTES
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "The survey request is too large.",
        },
        413
      );
    }

    const rawBody =
      await request.text();

    if (
      Buffer.byteLength(
        rawBody,
        "utf8"
      ) >
      MAX_REQUEST_BYTES
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "The survey request is too large.",
        },
        413
      );
    }

    let body:
      | Record<string, unknown>
      | null = null;

    try {
      const parsed =
        JSON.parse(rawBody);

      if (
        parsed &&
        typeof parsed ===
        "object" &&
        !Array.isArray(
          parsed
        )
      ) {
        body =
          parsed as Record<
            string,
            unknown
          >;
      }
    } catch {
      body = null;
    }

    if (!body) {
      return jsonResponse(
        {
          success: false,
          error:
            "The submitted response could not be read.",
        },
        400
      );
    }

    /*
      Honeypot bot trap.
    */
    const honeypot =
      normalizeText(
        body.companyWebsite,
        250
      );

    if (honeypot) {
      return jsonResponse({
        success: true,
      });
    }

    /*
      Check whether FRDA has
      closed the survey.
    */
    const configSnapshot =
      await adminDb
        .collection(
          CONFIG_COLLECTION
        )
        .doc(
          CONFIG_DOCUMENT
        )
        .get();

    const pollIsOpen =
      !configSnapshot.exists ||
      configSnapshot.data()
        ?.isOpen !==
      false;

    if (!pollIsOpen) {
      return jsonResponse(
        {
          success: false,
          error:
            "This survey is now closed. Thank you for your interest.",
        },
        403
      );
    }

    const ipAddress =
      getClientAddress(
        request
      );

    if (
      !ipAddress ||
      ipAddress ===
      "unknown"
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "We could not verify your connection for this survey. Please try again.",
        },
        400
      );
    }

    const connectionFingerprint =
      createConnectionFingerprint(
        ipAddress
      );

    /*
      Respect any existing FRDA
      connection-level block.
    */
    const connectionControl =
      await getConnectionControl(
        connectionFingerprint
      );

    if (
      isConnectionBlocked(
        connectionControl
      )
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "Survey submission is unavailable from this connection.",
        },
        403
      );
    }

    /*
      Protect the endpoint against
      repeated requests.
    */
    try {
      await enforceRateLimit(
        connectionFingerprint
      );
    } catch (error) {
      if (
        error instanceof
        RateLimitError
      ) {
        return jsonResponse(
          {
            success: false,
            error:
              error.message,
          },
          429
        );
      }

      throw error;
    }

    const turnstileToken =
      normalizeText(
        body.turnstileToken,
        4000
      );

    if (!turnstileToken) {
      return jsonResponse(
        {
          success: false,
          error:
            "Please complete the security check.",
        },
        400
      );
    }

    const turnstileResult =
      await verifyTurnstile({
        token:
          turnstileToken,

        ipAddress,
      });

    if (
      !turnstileResult.success
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "The security check could not be verified. Please refresh and try again.",
        },
        400
      );
    }

    const formStartedAt =
      Number(
        body.formStartedAt
      );

    const elapsedMs =
      Date.now() -
      formStartedAt;

    if (
      !Number.isFinite(
        formStartedAt
      ) ||
      formStartedAt <= 0 ||
      elapsedMs <
      MINIMUM_COMPLETION_TIME_MS
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "That response was submitted unusually quickly. Please review your answers and try again.",
        },
        400
      );
    }

    const name =
      normalizeText(
        body.name,
        100
      );

    const robloxConnection =
      normalizeText(
        body.robloxConnection,
        40
      );

    const robloxConnectionOther =
      normalizeText(
        body.robloxConnectionOther,
        120
      );

    const banPosition =
      normalizeText(
        body.banPosition,
        40
      );

    const mainReason =
      normalizeText(
        body.mainReason,
        1200
      );

    const robloxNeedsMoreSafety =
      normalizeText(
        body.robloxNeedsMoreSafety,
        20
      );

    const safetyImprovement =
      normalizeText(
        body.safetyImprovement,
        1200
      );

    if (
      !ALLOWED_CONNECTIONS.has(
        robloxConnection
      )
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "Please tell us your connection to Roblox.",
        },
        400
      );
    }

    if (
      robloxConnection ===
      "other" &&
      !robloxConnectionOther
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "Please briefly describe your connection to Roblox.",
        },
        400
      );
    }

    if (
      !ALLOWED_BAN_POSITIONS.has(
        banPosition
      )
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "Please choose your current position on a possible Roblox ban.",
        },
        400
      );
    }

    if (
      !ALLOWED_SAFETY_ANSWERS.has(
        robloxNeedsMoreSafety
      )
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "Please answer whether Roblox needs to do more to improve safety.",
        },
        400
      );
    }

    const uniqueConnectionRef =
      adminDb
        .collection(
          UNIQUE_CONNECTION_COLLECTION
        )
        .doc(
          connectionFingerprint
        );

    const responseRef =
      adminDb
        .collection(
          RESPONSE_COLLECTION
        )
        .doc();

    const statsRef =
      adminDb
        .collection(
          STATS_COLLECTION
        )
        .doc(
          STATS_DOCUMENT
        );

    const transactionResult =
      await adminDb.runTransaction(
        async (
          transaction
        ) => {
          const existingConnection =
            await transaction.get(
              uniqueConnectionRef
            );

          if (
            existingConnection.exists
          ) {
            const connectionData =
              existingConnection.data() ||
              {};

            /*
              Older connection records may
              not yet contain these new fields.
              Treat those as 1 used / 1 allowed.
            */
            const submittedResponses =
              typeof connectionData
                .submittedResponses ===
                "number"
                ? connectionData
                  .submittedResponses
                : 1;

            const allowedResponses =
              typeof connectionData
                .allowedResponses ===
                "number"
                ? connectionData
                  .allowedResponses
                : 1;

            if (
              submittedResponses >=
              allowedResponses
            ) {
              return {
                duplicate: true,
              };
            }

            transaction.set(
              uniqueConnectionRef,
              {
                connectionFingerprint,

                submittedResponses:
                  submittedResponses +
                  1,

                allowedResponses,

                responseIds:
                  FieldValue.arrayUnion(
                    responseRef.id
                  ),

                updatedAt:
                  FieldValue.serverTimestamp(),
              },
              {
                merge: true,
              }
            );
          } else {
            /*
              First response from this
              connection. Default allowance
              is exactly one.
            */
            transaction.set(
              uniqueConnectionRef,
              {
                connectionFingerprint,

                submittedResponses:
                  1,

                allowedResponses:
                  1,

                responseIds: [
                  responseRef.id,
                ],

                createdAt:
                  FieldValue.serverTimestamp(),

                updatedAt:
                  FieldValue.serverTimestamp(),
              }
            );
          }

          transaction.set(
            responseRef,
            {
              name,

              connectionFingerprint,

              robloxConnection,

              robloxConnectionOther:
                robloxConnection ===
                  "other"
                  ? robloxConnectionOther
                  : "",

              banPosition,

              mainReason,

              robloxNeedsMoreSafety,

              safetyImprovement:
                robloxNeedsMoreSafety ===
                  "yes"
                  ? safetyImprovement
                  : "",

              reviewStatus:
                "valid",

              reviewNote:
                "",

              formCompletionTimeMs:
                elapsedMs,

              turnstileHostname:
                turnstileResult.hostname ||
                "",

              userAgent:
                normalizeText(
                  request.headers.get(
                    "user-agent"
                  ),
                  500
                ),

              createdAt:
                FieldValue.serverTimestamp(),

              updatedAt:
                FieldValue.serverTimestamp(),
            }
          );

          /*
            Keep the lightweight live
            dashboard counters updated.
          */
          transaction.set(
            statsRef,

            getStatsIncrementFields({
              robloxConnection,
              banPosition,

              safetyAnswer:
                robloxNeedsMoreSafety,
            }),

            {
              merge: true,
            }
          );

          return {
            duplicate: false,
          };
        }
      );

    if (
      transactionResult.duplicate
    ) {
      return jsonResponse(
        {
          success: false,
          error:
            "A response has already been submitted from this connection. Thanks for taking part!",
        },
        409
      );
    }

    return jsonResponse({
      success: true,

      responseId:
        responseRef.id,
    });
  } catch (error) {
    console.error(
      "Roblox ban survey submission error:",
      error
    );

    return jsonResponse(
      {
        success: false,
        error:
          "Something went wrong while submitting your response. Please try again.",
      },
      500
    );
  }
}