import { RosterStatus } from "@/generated/prisma/client";
import { ServiceError } from "@/lib/errors";
import type { RosterAnalysis } from "@/lib/roster-engine";

export function assertCanGenerateRoster(input: {
  draftExists: boolean;
  publishedVersion: number | null;
}): void {
  if (input.draftExists) {
    throw new ServiceError("A draft already exists for this month and Brand–Process. Open it or explicitly regenerate it.", {
      statusCode: 409,
      code: "DRAFT_ALREADY_EXISTS",
    });
  }
  if (input.publishedVersion !== null) {
    throw new ServiceError(`Version ${input.publishedVersion} is published for this month and scope. Archive it explicitly before creating a replacement.`, {
      statusCode: 409,
      code: "PUBLISHED_ROSTER_EXISTS",
    });
  }
}

export function reviewStatusForAnalysis(analysis: RosterAnalysis): RosterStatus {
  return analysis.conflicts.some((conflict) => conflict.severity === "CRITICAL")
    ? RosterStatus.DRAFT
    : RosterStatus.UNDER_REVIEW;
}

export function assertCanPublishRoster(input: {
  status: RosterStatus;
  otherPublishedVersion: number | null;
}): void {
  if (input.status !== RosterStatus.UNDER_REVIEW) {
    throw new ServiceError("Validate the draft and resolve critical conflicts before publishing.", {
      statusCode: 409,
      code: "ROSTER_NOT_REVIEW_READY",
    });
  }
  if (input.otherPublishedVersion !== null) {
    throw new ServiceError(`Version ${input.otherPublishedVersion} is already published for this month and scope.`, {
      statusCode: 409,
      code: "ROSTER_ALREADY_PUBLISHED",
    });
  }
}

export function assertAnalysisPublishable(analysis: RosterAnalysis): void {
  const criticalCount = analysis.conflicts.filter((conflict) => conflict.severity === "CRITICAL").length;
  if (criticalCount > 0) {
    throw new ServiceError(`Publishing is blocked by ${criticalCount} critical roster conflict(s). Validate and correct the draft first.`, {
      statusCode: 409,
      code: "ROSTER_HAS_CRITICAL_CONFLICTS",
    });
  }
}
