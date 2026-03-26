import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { morningReviewApi } from "../api/morningReview";
import { useCompany } from "../context/CompanyContext";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { queryKeys } from "../lib/queryKeys";
import { statusBadge, statusBadgeDefault } from "../lib/status-colors";
import { Sunrise, RefreshCw, ChevronDown, ChevronRight, CheckCircle2, PlusCircle, AlertTriangle, FileText } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { MorningReviewAgentSummary } from "../api/morningReview";

function relativeTime(isoString: string | null): string {
  if (!isoString) return "never";
  const diffMs = Date.now() - new Date(isoString).getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  return `${diffDays}d ago`;
}

function runCountColor(actual: number, expected: number): string {
  if (expected <= 0) return "text-foreground"; // no scheduled interval, default color
  const ratio = actual / expected;
  if (ratio <= 1.2) return "text-green-600 dark:text-green-400";
  if (ratio <= 2.0) return "text-yellow-600 dark:text-yellow-400";
  return "text-red-600 dark:text-red-400";
}

function AgentCard({ agent }: { agent: MorningReviewAgentSummary }) {
  const [expanded, setExpanded] = useState(false);
  const hasErrors = agent.errorRuns.length > 0;

  return (
    <div
      className={`rounded-lg border bg-card p-4 ${
        hasErrors ? "border-red-300 dark:border-red-800" : "border-border"
      }`}
    >
      {/* Agent header row */}
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm text-foreground truncate">
              {agent.agentName}
            </span>
            <span className="text-xs text-muted-foreground">{agent.agentRole}</span>
            {agent.lastStatus && (
              <span
                className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                  statusBadge[agent.lastStatus] ?? statusBadgeDefault
                }`}
              >
                {agent.lastStatus}
              </span>
            )}
            {agent.maxRetriesExceeded && (
              <span
                className={`text-xs px-1.5 py-0.5 rounded font-medium ${statusBadge["backoff"]}`}
              >
                backoff
              </span>
            )}
          </div>
          {/* Metrics row */}
          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-muted-foreground">
            <span>
              <span className={`font-medium ${runCountColor(agent.runCount, agent.expectedRuns)}`}>{agent.runCount}</span> runs
              {agent.expectedRuns > 0 && (
                <span className="text-muted-foreground"> (expected ~{agent.expectedRuns})</span>
              )}
            </span>
            {agent.runCount > 0 && (
              <>
                <span className="text-green-600 dark:text-green-400">
                  {agent.successCount} ok
                </span>
                {(agent.failureCount - agent.noWorkCount) > 0 && (
                  <span className="text-red-600 dark:text-red-400 font-medium">
                    {agent.failureCount - agent.noWorkCount} failed
                  </span>
                )}
                {agent.noWorkCount > 0 && (
                  <span className="text-muted-foreground">
                    {agent.noWorkCount} no-work
                  </span>
                )}
              </>
            )}
            {agent.totalTurns > 0 && (
              <span>{agent.totalTurns} turns</span>
            )}
            {(agent.issuesCompleted > 0 || agent.issuesCreated > 0) && (
              <span className="flex items-center gap-1.5">
                {agent.issuesCompleted > 0 && (
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-green-600 dark:text-green-400" />
                    {agent.issuesCompleted} completed
                  </span>
                )}
                {agent.issuesCreated > 0 && (
                  <span className="flex items-center gap-1">
                    <PlusCircle className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                    {agent.issuesCreated} created
                  </span>
                )}
              </span>
            )}
            {agent.lastFinishedAt && (
              <span>last run {relativeTime(agent.lastFinishedAt)}</span>
            )}
            {agent.consecutiveFailures > 0 && (
              <span className="text-amber-600 dark:text-amber-400">
                {agent.consecutiveFailures} consecutive failures
              </span>
            )}
          </div>
        </div>

        {/* Expand toggle for error runs */}
        {hasErrors && (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground shrink-0 mt-0.5"
            aria-label={expanded ? "Collapse error details" : "Expand error details"}
          >
            {expanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            <span>{agent.errorRuns.length} error{agent.errorRuns.length !== 1 ? "s" : ""}</span>
          </button>
        )}
      </div>

      {/* Expandable error runs */}
      {expanded && hasErrors && (
        <div className="mt-3 flex flex-col gap-2">
          {agent.errorRuns.map((run) => (
            <div
              key={run.id}
              className="border-l-2 border-red-300 dark:border-red-700 pl-3 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <AlertTriangle className="h-3 w-3 text-red-500 shrink-0" />
                {run.errorCode && (
                  <span className="font-mono text-red-700 dark:text-red-300 font-medium">
                    {run.errorCode}
                  </span>
                )}
                {run.turns != null && (
                  <span className="text-muted-foreground">{run.turns} turns</span>
                )}
                <span className="text-muted-foreground">{relativeTime(run.createdAt)}</span>
              </div>
              {run.error && (
                <p className="mt-1 text-muted-foreground line-clamp-2">{run.error}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MorningReview() {
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const [hours] = useState(24);

  useEffect(() => {
    setBreadcrumbs([{ label: "Morning Review" }]);
  }, [setBreadcrumbs]);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.morningReview(selectedCompanyId!, hours),
    queryFn: () => morningReviewApi.summary(selectedCompanyId!, hours),
    enabled: !!selectedCompanyId,
    staleTime: 60_000,
  });

  const { data: digest } = useQuery({
    queryKey: [...queryKeys.morningReview(selectedCompanyId!, hours), "digest"],
    queryFn: () => morningReviewApi.latestDigest(selectedCompanyId!),
    enabled: !!selectedCompanyId,
    staleTime: 120_000,
  });

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Page header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <Sunrise className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-base font-semibold">Morning Review</h1>
          {data && (
            <span className="text-xs text-muted-foreground">
              last {data.hours}h
            </span>
          )}
        </div>
        <button
          onClick={() => void refetch()}
          disabled={isFetching}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50 transition-opacity"
          aria-label="Refresh morning review"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {isLoading && (
          <div className="text-sm text-muted-foreground px-6 py-4">Loading...</div>
        )}

        {error && (
          <div className="text-sm text-destructive px-6 py-4">
            Failed to load morning review data.
          </div>
        )}

        {data && (
          <div className="flex h-full min-h-0">
            {/* Left column: CEO Digest (sticky) */}
            <div className="w-[40%] min-w-[320px] max-w-[520px] border-r border-border h-full overflow-y-auto shrink-0">
              <div className="px-5 py-4">
                {digest?.digestContent ? (
                  <>
                    <div className="flex items-center gap-2 mb-3">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      <h2 className="text-sm font-semibold">CEO Digest</h2>
                      <span className="text-xs text-muted-foreground ml-auto">
                        {digest.issue.identifier} -- {relativeTime(digest.issue.createdAt)}
                      </span>
                    </div>
                    <div className="prose prose-sm dark:prose-invert prose-headings:text-sm prose-headings:font-semibold prose-headings:mt-4 prose-headings:mb-1 prose-p:text-xs prose-p:leading-relaxed prose-p:my-1 prose-li:text-xs prose-li:my-0 prose-ul:my-1 prose-strong:text-foreground max-w-none">
                      <ReactMarkdown>{digest.digestContent}</ReactMarkdown>
                    </div>
                  </>
                ) : digest?.issue ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground">
                    <FileText className="h-8 w-8 opacity-20" />
                    <p className="text-xs text-center">
                      Digest issue created ({digest.issue.identifier})<br />
                      but CEO hasn't written the summary yet.
                    </p>
                    <span className="text-xs text-muted-foreground/60">Status: {digest.issue.status}</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground">
                    <FileText className="h-8 w-8 opacity-20" />
                    <p className="text-xs text-center">No CEO digest yet today.<br />The digest routine runs at 6:30 AM.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Right column: Stats + Agent cards (scrollable) */}
            <div className="flex-1 min-w-0 h-full overflow-y-auto">
              <div className="px-5 py-4">
                {/* Summary stats bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                  <div className="rounded-lg border border-border bg-card p-3">
                    <div className="text-xs text-muted-foreground">Runs</div>
                    <div className="text-xl font-semibold mt-0.5">{data.totals.runs}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      <span className="text-green-600 dark:text-green-400">{data.totals.successes} ok</span>
                      {data.totals.failures > 0 && (
                        <span className="text-red-600 dark:text-red-400 ml-2">{data.totals.failures} failed</span>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-3">
                    <div className="text-xs text-muted-foreground">Agents w/ errors</div>
                    <div className={`text-xl font-semibold mt-0.5 ${
                      data.totals.agentsWithErrors > 0 ? "text-red-600 dark:text-red-400" : ""
                    }`}>
                      {data.totals.agentsWithErrors}
                    </div>
                    {data.totals.agentsInBackoff > 0 && (
                      <div className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                        {data.totals.agentsInBackoff} in backoff
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg border border-border bg-card p-3">
                    <div className="text-xs text-muted-foreground">Issues completed</div>
                    <div className="text-xl font-semibold mt-0.5">{data.totals.issuesCompleted}</div>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-3">
                    <div className="text-xs text-muted-foreground">Issues created</div>
                    <div className="text-xl font-semibold mt-0.5">{data.totals.issuesCreated}</div>
                  </div>
                </div>

                {/* Agent cards */}
                {data.agents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
                    <Sunrise className="h-10 w-10 opacity-30" />
                    <p className="text-sm">No agent activity in the last {hours} hours</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {data.agents.map((agent) => (
                      <AgentCard key={agent.agentId} agent={agent} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
