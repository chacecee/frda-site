import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  FieldValue,
  Timestamp,
} from "firebase-admin/firestore";

import {
  adminAuth,
  adminDb,
} from "@/lib/firebaseAdmin";

export const runtime = "nodejs";

const RESPONSE_COLLECTION =
  "robloxBanSurveyResponses";

const STATS_COLLECTION =
  "robloxBanSurveyStats";

const STATS_DOCUMENT =
  "current";

const UNIQUE_CONNECTION_COLLECTION =
  "robloxBanSurveyUniqueIps";

const CONFIG_COLLECTION =
  "robloxBanSurveyConfig";

const CONFIG_DOCUMENT =
  "current";

const PERMISSION_DOCUMENT =
  "sidebar";

const SURVEY_PERMISSION_KEY =
  "admin_community_survey";

const ALLOWED_REVIEW_STATUSES =
  new Set([
    "valid",
    "excluded",
  ]);

type StaffAccess = {
  uid: string;
  email: string;
  staffId: string;
  role: string;
};

type ReviewStatus =
  | "valid"
  | "excluded";

type SurveyRecord = {
  name?: string;

  connectionFingerprint?: string;

  robloxConnection?: string;
  robloxConnectionOther?: string;

  banPosition?: string;
  mainReason?: string;

  robloxNeedsMoreSafety?: string;
  safetyImprovement?: string;

  reviewStatus?: string;
  reviewNote?: string;

  reviewedByUid?: string;
  reviewedByEmail?: string;
  reviewedByName?: string;
  reviewedAt?: Timestamp;

  formCompletionTimeMs?: number;

  createdAt?: Timestamp;
  updatedAt?: Timestamp;
};

type StatsRecord = {
  totalResponses?: number;
  validResponses?: number;
  excludedResponses?: number;

  ban_ban?: number;
  ban_no_ban?: number;
  ban_restrict?: number;
  ban_unsure?: number;

  safety_yes?: number;
  safety_no?: number;
  safety_unsure?: number;

  connection_developer?: number;
  connection_player?: number;
  connection_content_creator?: number;
  connection_parent_guardian?: number;
  connection_educator?: number;
  connection_other?: number;

  updatedAt?: Timestamp;
};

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

function normalizeEmail(
  value?: string | null
): string {
  return (
    value?.trim().toLowerCase() ||
    ""
  );
}

function normalizeRole(
  value?: string | null
): string {
  return (
    value?.trim().toLowerCase() ||
    ""
  );
}

function normalizeText(
  value: unknown,
  maximumLength = 2000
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

function timestampToIso(
  value?: Timestamp
): string | null {
  if (
    !value ||
    typeof value.toDate !==
      "function"
  ) {
    return null;
  }

  return value
    .toDate()
    .toISOString();
}

async function findStaffByEmail(
  email: string
) {
  const exactSnapshot =
    await adminDb
      .collection("staff")
      .where(
        "emailAddress",
        "==",
        email
      )
      .limit(1)
      .get();

  if (
    !exactSnapshot.empty
  ) {
    return exactSnapshot
      .docs[0];
  }

  const allStaffSnapshot =
    await adminDb
      .collection("staff")
      .get();

  return (
    allStaffSnapshot.docs.find(
      (docSnap) => {
        const data =
          docSnap.data() as {
            emailAddress?: string;
          };

        return (
          normalizeEmail(
            data.emailAddress
          ) === email
        );
      }
    ) || null
  );
}

async function verifySurveyAccess(
  request: NextRequest
): Promise<
  StaffAccess | null
> {
  try {
    const authHeader =
      request.headers.get(
        "authorization"
      ) || "";

    const token =
      authHeader.startsWith(
        "Bearer "
      )
        ? authHeader
            .slice(
              "Bearer ".length
            )
            .trim()
        : "";

    if (!token) {
      return null;
    }

    const decoded =
      await adminAuth.verifyIdToken(
        token
      );

    const email =
      normalizeEmail(
        decoded.email
      );

    if (!email) {
      return null;
    }

    const staffDoc =
      await findStaffByEmail(
        email
      );

    if (!staffDoc) {
      return null;
    }

    const staffData =
      staffDoc.data() as {
        role?: string;
        status?: string;
      };

    const role =
      staffData.role?.trim() ||
      "";

    const status =
      staffData.status
        ?.trim()
        .toLowerCase() ||
      "";

    if (
      status &&
      status !== "active" &&
      status !== "invited"
    ) {
      return null;
    }

    if (
      normalizeRole(role) ===
      "admin"
    ) {
      return {
        uid: decoded.uid,
        email,
        staffId:
          staffDoc.id,
        role,
      };
    }

    const permissionsSnapshot =
      await adminDb
        .collection(
          "adminUiPermissions"
        )
        .doc(
          PERMISSION_DOCUMENT
        )
        .get();

    const permissionData =
      permissionsSnapshot.exists
        ? (permissionsSnapshot.data() as Record<
            string,
            unknown
          >)
        : {};

    const permittedStaffIds =
      Array.isArray(
        permissionData[
          SURVEY_PERMISSION_KEY
        ]
      )
        ? (
            permissionData[
              SURVEY_PERMISSION_KEY
            ] as unknown[]
          ).filter(
            (
              value
            ): value is string =>
              typeof value ===
              "string"
          )
        : [];

    if (
      !permittedStaffIds.includes(
        staffDoc.id
      )
    ) {
      return null;
    }

    return {
      uid: decoded.uid,
      email,
      staffId:
        staffDoc.id,
      role,
    };
  } catch (error) {
    console.error(
      "Survey access verification error:",
      error
    );

    return null;
  }
}

function getReviewStatus(
  value?: string
): ReviewStatus {
  return value ===
    "excluded"
    ? "excluded"
    : "valid";
}

function serializeResponse(
  id: string,
  record: SurveyRecord
) {
  return {
    id,

    name:
      record.name || "",

    connectionFingerprint:
      record.connectionFingerprint ||
      "",

    robloxConnection:
      record.robloxConnection ||
      "",

    robloxConnectionOther:
      record.robloxConnectionOther ||
      "",

    banPosition:
      record.banPosition ||
      "",

    mainReason:
      record.mainReason ||
      "",

    robloxNeedsMoreSafety:
      record.robloxNeedsMoreSafety ||
      "",

    safetyImprovement:
      record.safetyImprovement ||
      "",

    reviewStatus:
      getReviewStatus(
        record.reviewStatus
      ),

    reviewNote:
      record.reviewNote ||
      "",

    reviewedByEmail:
      record.reviewedByEmail ||
      "",

    reviewedByName:
      record.reviewedByName ||
      "",

    reviewedAt:
      timestampToIso(
        record.reviewedAt
      ),

    formCompletionTimeMs:
      Number(
        record.formCompletionTimeMs ||
          0
      ),

    createdAt:
      timestampToIso(
        record.createdAt
      ),

    updatedAt:
      timestampToIso(
        record.updatedAt
      ),

    displayIdentity:
      record.name?.trim() ||
      `Anonymous ${id
        .slice(-4)
        .toUpperCase()}`,
  };
}

function numberValue(
  value: unknown
): number {
  return typeof value ===
    "number"
    ? value
    : 0;
}

function statsToSummary(
  stats: StatsRecord
) {
  return {
    statusCounts: {
      total:
        numberValue(
          stats.totalResponses
        ),

      valid:
        numberValue(
          stats.validResponses
        ),

      excluded:
        numberValue(
          stats.excludedResponses
        ),
    },

    tallies: {
      banPosition: [
        {
          value: "no_ban",
          count:
            numberValue(
              stats.ban_no_ban
            ),
        },

        {
          value: "restrict",
          count:
            numberValue(
              stats.ban_restrict
            ),
        },

        {
          value: "ban",
          count:
            numberValue(
              stats.ban_ban
            ),
        },

        {
          value: "unsure",
          count:
            numberValue(
              stats.ban_unsure
            ),
        },
      ],

      robloxNeedsMoreSafety: [
        {
          value: "yes",
          count:
            numberValue(
              stats.safety_yes
            ),
        },

        {
          value: "no",
          count:
            numberValue(
              stats.safety_no
            ),
        },

        {
          value: "unsure",
          count:
            numberValue(
              stats.safety_unsure
            ),
        },
      ],

      robloxConnection: [
        {
          value:
            "developer",

          count:
            numberValue(
              stats.connection_developer
            ),
        },

        {
          value:
            "player",

          count:
            numberValue(
              stats.connection_player
            ),
        },

        {
          value:
            "content_creator",

          count:
            numberValue(
              stats.connection_content_creator
            ),
        },

        {
          value:
            "parent_guardian",

          count:
            numberValue(
              stats.connection_parent_guardian
            ),
        },

        {
          value:
            "educator",

          count:
            numberValue(
              stats.connection_educator
            ),
        },

        {
          value:
            "other",

          count:
            numberValue(
              stats.connection_other
            ),
        },
      ].filter(
        (row) =>
          row.count > 0
      ),

      updatedAt:
        timestampToIso(
          stats.updatedAt
        ),
    },
  };
}

async function getConnectionUsage(
  connectionFingerprint: string
) {
  if (
    !connectionFingerprint
  ) {
    return {
      allowedResponses: 1,
      submittedResponses: 1,
    };
  }

  const snapshot =
    await adminDb
      .collection(
        UNIQUE_CONNECTION_COLLECTION
      )
      .doc(
        connectionFingerprint
      )
      .get();

  if (!snapshot.exists) {
    return {
      allowedResponses: 1,
      submittedResponses: 1,
    };
  }

  const data =
    snapshot.data() || {};

  return {
    allowedResponses:
      typeof data.allowedResponses ===
      "number"
        ? data.allowedResponses
        : 1,

    submittedResponses:
      typeof data.submittedResponses ===
      "number"
        ? data.submittedResponses
        : 1,
  };
}

function getStatsAdjustment({
  record,
  direction,
}: {
  record: SurveyRecord;
  direction: 1 | -1;
}) {
  const updates: Record<
    string,
    unknown
  > = {
    validResponses:
      FieldValue.increment(
        direction
      ),

    excludedResponses:
      FieldValue.increment(
        -direction
      ),

    updatedAt:
      FieldValue.serverTimestamp(),
  };

  const banPosition =
    record.banPosition?.trim();

  const safetyAnswer =
    record.robloxNeedsMoreSafety?.trim();

  const connection =
    record.robloxConnection?.trim();

  if (banPosition) {
    updates[
      `ban_${banPosition}`
    ] =
      FieldValue.increment(
        direction
      );
  }

  if (safetyAnswer) {
    updates[
      `safety_${safetyAnswer}`
    ] =
      FieldValue.increment(
        direction
      );
  }

  if (connection) {
    updates[
      `connection_${connection}`
    ] =
      FieldValue.increment(
        direction
      );
  }

  return updates;
}

export async function GET(
  request: NextRequest
) {
  try {
    const staffAccess =
      await verifySurveyAccess(
        request
      );

    if (!staffAccess) {
      return jsonResponse(
        {
          ok: false,
          error:
            "You do not have permission to view the community survey.",
        },
        403
      );
    }

    const view =
      request.nextUrl.searchParams.get(
        "view"
      ) ||
      "stats";

    const [
      statsSnapshot,
      configSnapshot,
    ] =
      await Promise.all([
        adminDb
          .collection(
            STATS_COLLECTION
          )
          .doc(
            STATS_DOCUMENT
          )
          .get(),

        adminDb
          .collection(
            CONFIG_COLLECTION
          )
          .doc(
            CONFIG_DOCUMENT
          )
          .get(),
      ]);

    const stats =
      statsSnapshot.exists
        ? (statsSnapshot.data() as StatsRecord)
        : {};

    const summary =
      statsToSummary(
        stats
      );

    const pollOpen =
      !configSnapshot.exists ||
      configSnapshot.data()
        ?.isOpen !==
        false;

    if (
      view === "stats"
    ) {
      return jsonResponse({
        ok: true,
        summary,
        pollOpen,
      });
    }

    if (
      view !== "responses"
    ) {
      return jsonResponse(
        {
          ok: false,
          error:
            "The requested survey view is not supported.",
        },
        400
      );
    }

    const responseSnapshot =
      await adminDb
        .collection(
          RESPONSE_COLLECTION
        )
        .orderBy(
          "createdAt",
          "desc"
        )
        .get();

    const responses =
      await Promise.all(
        responseSnapshot.docs.map(
          async (docSnap) => {
            const record =
              docSnap.data() as SurveyRecord;

            const serialized =
              serializeResponse(
                docSnap.id,
                record
              );

            const connectionUsage =
              await getConnectionUsage(
                record.connectionFingerprint ||
                  ""
              );

            return {
              ...serialized,

              connectionAllowedResponses:
                connectionUsage.allowedResponses,

              connectionSubmittedResponses:
                connectionUsage.submittedResponses,
            };
          }
        )
      );

    return jsonResponse({
      ok: true,
      summary,
      responses,
      pollOpen,
    });
  } catch (error) {
    console.error(
      "Community survey admin GET error:",
      error
    );

    return jsonResponse(
      {
        ok: false,
        error:
          "Could not load the community survey.",
      },
      500
    );
  }
}

export async function PATCH(
  request: NextRequest
) {
  try {
    const staffAccess =
      await verifySurveyAccess(
        request
      );

    if (!staffAccess) {
      return jsonResponse(
        {
          ok: false,
          error:
            "You do not have permission to update the community survey.",
        },
        403
      );
    }

    const body =
      await request
        .json()
        .catch(() => null);

    if (
      !body ||
      typeof body !==
        "object"
    ) {
      return jsonResponse(
        {
          ok: false,
          error:
            "The request could not be read.",
        },
        400
      );
    }

    const action =
      normalizeText(
        body?.action,
        50
      ) ||
      "response_status";

    /*
      Open / close the poll.
    */
    if (
      action ===
      "poll_state"
    ) {
      if (
        typeof body?.isOpen !==
        "boolean"
      ) {
        return jsonResponse(
          {
            ok: false,
            error:
              "The poll status is invalid.",
          },
          400
        );
      }

      await adminDb
        .collection(
          CONFIG_COLLECTION
        )
        .doc(
          CONFIG_DOCUMENT
        )
        .set(
          {
            isOpen:
              body.isOpen,

            updatedAt:
              FieldValue.serverTimestamp(),
          },
          {
            merge: true,
          }
        );

      return jsonResponse({
        ok: true,
        pollOpen:
          body.isOpen,
      });
    }

    /*
      Increase or decrease how
      many responses one connection
      may submit.
    */
    if (
      action ===
      "connection_allowance"
    ) {
      const connectionFingerprint =
        normalizeText(
          body?.connectionFingerprint,
          200
        );

      const allowedResponses =
        Number(
          body?.allowedResponses
        );

      if (
        !connectionFingerprint
      ) {
        return jsonResponse(
          {
            ok: false,
            error:
              "The connection could not be identified.",
          },
          400
        );
      }

      if (
        !Number.isInteger(
          allowedResponses
        ) ||
        allowedResponses <
          1 ||
        allowedResponses >
          5
      ) {
        return jsonResponse(
          {
            ok: false,
            error:
              "Responses Allowed must be between 1 and 5.",
          },
          400
        );
      }

      const connectionRef =
        adminDb
          .collection(
            UNIQUE_CONNECTION_COLLECTION
          )
          .doc(
            connectionFingerprint
          );

      const connectionSnapshot =
        await connectionRef.get();

      if (
        !connectionSnapshot.exists
      ) {
        return jsonResponse(
          {
            ok: false,
            error:
              "This connection has not submitted a response yet.",
          },
          404
        );
      }

      const connectionData =
        connectionSnapshot.data() ||
        {};

      const submittedResponses =
        typeof connectionData
          .submittedResponses ===
        "number"
          ? connectionData
              .submittedResponses
          : 1;

      if (
        allowedResponses <
        submittedResponses
      ) {
        return jsonResponse(
          {
            ok: false,
            error:
              `This connection has already submitted ${submittedResponses} responses, so its allowance cannot be lower than ${submittedResponses}.`,
          },
          400
        );
      }

      await connectionRef.set(
        {
          allowedResponses,

          submittedResponses,

          updatedAt:
            FieldValue.serverTimestamp(),
        },
        {
          merge: true,
        }
      );

      return jsonResponse({
        ok: true,

        connectionUsage: {
          allowedResponses,
          submittedResponses,
        },
      });
    }

    if (
      action !==
      "response_status"
    ) {
      return jsonResponse(
        {
          ok: false,
          error:
            "The requested survey action is not supported.",
        },
        400
      );
    }

    const responseId =
      normalizeText(
        body?.responseId,
        200
      );

    const reviewStatus =
      normalizeText(
        body?.reviewStatus,
        30
      ).toLowerCase();

    const reviewNote =
      normalizeText(
        body?.reviewNote,
        2000
      );

    if (!responseId) {
      return jsonResponse(
        {
          ok: false,
          error:
            "No survey response was selected.",
        },
        400
      );
    }

    if (
      !ALLOWED_REVIEW_STATUSES.has(
        reviewStatus
      )
    ) {
      return jsonResponse(
        {
          ok: false,
          error:
            "The selected review status is not valid.",
        },
        400
      );
    }

    const staffSnapshot =
      await adminDb
        .collection("staff")
        .doc(
          staffAccess.staffId
        )
        .get();

    const staffData =
      staffSnapshot.exists
        ? (staffSnapshot.data() as {
            displayName?: string;
          })
        : {};

    const reviewerName =
      staffData.displayName
        ?.trim() ||
      staffAccess.email.split(
        "@"
      )[0] ||
      "Staff reviewer";

    const responseRef =
      adminDb
        .collection(
          RESPONSE_COLLECTION
        )
        .doc(
          responseId
        );

    const statsRef =
      adminDb
        .collection(
          STATS_COLLECTION
        )
        .doc(
          STATS_DOCUMENT
        );

    await adminDb.runTransaction(
      async (
        transaction
      ) => {
        const responseSnapshot =
          await transaction.get(
            responseRef
          );

        if (
          !responseSnapshot.exists
        ) {
          throw new Error(
            "SURVEY_RESPONSE_NOT_FOUND"
          );
        }

        const record =
          responseSnapshot.data() as SurveyRecord;

        const previousStatus =
          getReviewStatus(
            record.reviewStatus
          );

        const nextStatus =
          reviewStatus as ReviewStatus;

        transaction.update(
          responseRef,
          {
            reviewStatus:
              nextStatus,

            reviewNote,

            reviewedByUid:
              staffAccess.uid,

            reviewedByEmail:
              staffAccess.email,

            reviewedByName:
              reviewerName,

            reviewedAt:
              FieldValue.serverTimestamp(),

            updatedAt:
              FieldValue.serverTimestamp(),
          }
        );

        if (
          previousStatus !==
          nextStatus
        ) {
          const direction:
            | 1
            | -1 =
            nextStatus ===
            "valid"
              ? 1
              : -1;

          transaction.set(
            statsRef,

            getStatsAdjustment({
              record,
              direction,
            }),

            {
              merge: true,
            }
          );
        }
      }
    );

    const updatedSnapshot =
      await responseRef.get();

    return jsonResponse({
      ok: true,

      response:
        serializeResponse(
          updatedSnapshot.id,
          updatedSnapshot.data() as SurveyRecord
        ),
    });
  } catch (error) {
    console.error(
      "Community survey admin PATCH error:",
      error
    );

    if (
      error instanceof Error &&
      error.message ===
        "SURVEY_RESPONSE_NOT_FOUND"
    ) {
      return jsonResponse(
        {
          ok: false,
          error:
            "The selected survey response could not be found.",
        },
        404
      );
    }

    return jsonResponse(
      {
        ok: false,
        error:
          "Could not update the community survey.",
      },
      500
    );
  }
}