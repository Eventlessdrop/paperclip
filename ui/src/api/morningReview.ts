import { api } from "./client";

export interface MorningReviewAgentSummary {
  agentId: string;
  agentName: string;
  agentRole: string;
  agentStatus: string;
  runCount: number;
  successCount: number;
  failureCount: number;
  noWorkCount: number;
  intervalSec: number;
  expectedRuns: number;
  totalTurns: number;
  lastStatus: string | null;
  lastErrorCode: string | null;
  lastError: string | null;
  lastFinishedAt: string | null;
  issuesCompleted: number;
  issuesCreated: number;
  consecutiveFailures: number;
  maxRetriesExceeded: boolean;
  backoffUntil: string | null;
  errorRuns: Array<{
    id: string;
    errorCode: string | null;
    error: string | null;
    turns: number | null;
    createdAt: string;
    finishedAt: string | null;
  }>;
}

export interface MorningReviewSummary {
  companyId: string;
  since: string;
  hours: number;
  agents: MorningReviewAgentSummary[];
  totals: {
    runs: number;
    successes: number;
    failures: number;
    agentsWithErrors: number;
    agentsInBackoff: number;
    issuesCompleted: number;
    issuesCreated: number;
  };
}

export interface MorningDigestIssue {
  id: string;
  title: string;
  description: string | null;
  createdAt: string;
  identifier: string;
  status: string;
}

export interface MorningDigestComment {
  id: string;
  body: string;
  createdAt: string;
}

export const morningReviewApi = {
  summary: (companyId: string, hours: number = 24) =>
    api.get<MorningReviewSummary>(`/companies/${companyId}/morning-review?hours=${hours}`),

  /** Fetch the most recent "Morning Digest: ..." issue and its CEO-written comment */
  latestDigest: async (companyId: string): Promise<{ issue: MorningDigestIssue; digestContent: string | null } | null> => {
    const issues = await api.get<Array<MorningDigestIssue>>(
      `/companies/${companyId}/issues?q=${encodeURIComponent("Morning Digest")}&includeRoutineExecutions=true&limit=1`,
    );
    if (issues.length === 0) return null;
    const issue = issues[0]!;

    // The issue description is the routine template (instructions), not the digest.
    // The CEO writes the actual digest as a comment on the issue.
    // Fetch comments and use the latest one as the digest content.
    try {
      const comments = await api.get<Array<MorningDigestComment>>(
        `/issues/${issue.id}/comments?order=desc&limit=1`,
      );
      const digestComment = comments.length > 0 ? comments[0]! : null;
      return {
        issue,
        digestContent: digestComment?.body ?? null,
      };
    } catch {
      // If comments endpoint fails, fall back to checking if description looks like actual content
      // (not the instruction template)
      const isTemplate = issue.description?.startsWith("You are") || issue.description?.includes("Your mission:");
      return {
        issue,
        digestContent: isTemplate ? null : issue.description,
      };
    }
  },
};
