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
}

export const morningReviewApi = {
  summary: (companyId: string, hours: number = 24) =>
    api.get<MorningReviewSummary>(`/companies/${companyId}/morning-review?hours=${hours}`),

  /** Fetch the most recent "Morning Digest: ..." issue (any status, includes routine executions) */
  latestDigest: async (companyId: string): Promise<MorningDigestIssue | null> => {
    const issues = await api.get<Array<MorningDigestIssue>>(
      `/companies/${companyId}/issues?q=${encodeURIComponent("Morning Digest")}&includeRoutineExecutions=true&limit=1`,
    );
    return issues.length > 0 ? issues[0]! : null;
  },
};
