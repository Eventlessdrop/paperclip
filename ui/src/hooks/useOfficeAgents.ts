import { useEffect, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Agent, AgentRole } from "@paperclipai/shared";
import { queryKeys } from "../lib/queryKeys";
import { agentsApi, type OrgNode } from "../api/agents";
import { issuesApi } from "../api/issues";
import { heartbeatsApi } from "../api/heartbeats";
import { useCompany } from "../context/CompanyContext";
import type { OfficeState } from "../office/engine/officeState";

interface UseOfficeAgentsOptions {
  officeState: OfficeState;
  enabled?: boolean;
}

/**
 * Deterministic hash from a string agent ID to a positive 32-bit integer.
 * Uses djb2 -- simple, fast, good distribution.
 */
function stableNumericId(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
  }
  // Ensure positive (sub-agent IDs are negative, so we stay positive)
  return (hash & 0x7fffffff) || 1;
}

/** Map agent role to a preferred palette index (0-5). */
function roleToPalette(role: AgentRole): number {
  switch (role) {
    case "ceo":
      return 0;
    case "cto":
      return 1;
    case "engineer":
      return 2;
    case "designer":
      return 3;
    case "pm":
      return 4;
    case "qa":
      return 5;
    case "cmo":
      return 0;
    case "cfo":
      return 1;
    case "devops":
      return 3;
    case "researcher":
      return 4;
    case "general":
    default:
      return 2;
  }
}

export function useOfficeAgents({
  officeState,
  enabled = true,
}: UseOfficeAgentsOptions) {
  const { selectedCompanyId } = useCompany();
  const companyId = selectedCompanyId ?? "";

  const prevAgentIdsRef = useRef<Set<string>>(new Set());
  const idMapRef = useRef<Map<string, number>>(new Map());

  const {
    data: agents,
    isLoading: agentsLoading,
  } = useQuery({
    queryKey: queryKeys.agents.list(companyId),
    queryFn: () => agentsApi.list(companyId),
    enabled: enabled && !!companyId,
  });

  const { data: orgNodes } = useQuery({
    queryKey: queryKeys.org(companyId),
    queryFn: () => agentsApi.org(companyId),
    enabled: enabled && !!companyId,
  });

  const { data: liveRuns } = useQuery({
    queryKey: queryKeys.liveRuns(companyId),
    queryFn: () => heartbeatsApi.liveRunsForCompany(companyId),
    enabled: enabled && !!companyId,
    refetchInterval: 10_000,
  });

  // Fetch in-progress issues for task bubble display
  const { data: inProgressIssues } = useQuery({
    queryKey: ["issues", companyId, "status", "in_progress"] as const,
    queryFn: () => issuesApi.list(companyId, { status: "in_progress" }),
    enabled: enabled && !!companyId,
    refetchInterval: 15_000,
  });

  /** Resolve a string agent ID to a stable numeric ID for the office engine. */
  function getNumericId(agentId: string): number {
    let numId = idMapRef.current.get(agentId);
    if (numId === undefined) {
      numId = stableNumericId(agentId);
      // Handle unlikely collisions by bumping
      const usedIds = new Set(idMapRef.current.values());
      while (usedIds.has(numId)) {
        numId = ((numId + 1) & 0x7fffffff) || 1;
      }
      idMapRef.current.set(agentId, numId);
    }
    return numId;
  }

  // Sync agent list to office characters
  useEffect(() => {
    if (!enabled || !agents) return;

    const currentIds = new Set<string>();
    const runningAgentIds = new Set<string>();

    // Build set of agents that have an active/running heartbeat
    if (liveRuns) {
      for (const run of liveRuns) {
        if (run.status === "running" || run.status === "queued") {
          runningAgentIds.add(run.agentId);
        }
      }
    }

    for (const agent of agents) {
      // Skip terminated agents -- they should not appear in the office
      if (agent.status === "terminated") continue;

      currentIds.add(agent.id);
      const numId = getNumericId(agent.id);

      // Add new agents
      if (!officeState.characters.has(numId)) {
        const palette = roleToPalette(agent.role);
        officeState.addAgent(numId, palette);
      }

      // Update activity state based on agent status + live runs
      const isRunning =
        agent.status === "running" || runningAgentIds.has(agent.id);

      switch (agent.status) {
        case "running":
          officeState.setAgentActive(numId, true);
          officeState.clearPermissionBubble(numId);
          break;

        case "active":
        case "idle":
          // Active but not currently executing -- check live runs
          if (runningAgentIds.has(agent.id)) {
            officeState.setAgentActive(numId, true);
          } else {
            officeState.setAgentActive(numId, false);
          }
          officeState.clearPermissionBubble(numId);
          break;

        case "paused":
          officeState.setAgentActive(numId, false);
          officeState.showWaitingBubble(numId);
          break;

        case "error":
          officeState.setAgentActive(numId, false);
          officeState.showWaitingBubble(numId);
          break;

        case "pending_approval":
          officeState.setAgentActive(numId, false);
          officeState.showPermissionBubble(numId);
          break;

        default:
          officeState.setAgentActive(numId, false);
          break;
      }
    }

    // Set task bubble text for agents with in-progress issues
    if (inProgressIssues) {
      // Build agent->issue map
      const agentIssueMap = new Map<string, string>();
      for (const issue of inProgressIssues) {
        if (issue.assigneeAgentId && !agentIssueMap.has(issue.assigneeAgentId)) {
          agentIssueMap.set(issue.assigneeAgentId, issue.identifier ?? issue.id.slice(0, 8));
        }
      }
      for (const agent of agents) {
        if (agent.status === "terminated") continue;
        const numId = getNumericId(agent.id);
        const taskId = agentIssueMap.get(agent.id) ?? null;
        officeState.setTaskBubble(numId, taskId);
      }
    }

    // Remove agents that are no longer in the list
    for (const prevId of prevAgentIdsRef.current) {
      if (!currentIds.has(prevId)) {
        const numId = idMapRef.current.get(prevId);
        if (numId !== undefined) {
          officeState.removeAgent(numId);
          // Clean up id map after despawn animation completes (despawn is ~0.8s)
          setTimeout(() => {
            idMapRef.current.delete(prevId);
          }, 2000);
        }
      }
    }

    prevAgentIdsRef.current = currentIds;
  }, [agents, liveRuns, inProgressIssues, officeState, enabled]);

  /** Resolve a numeric office ID back to the Paperclip Agent object. */
  const getAgentByNumericId = useCallback(
    (numId: number | null): Agent | null => {
      if (numId === null || !agents) return null;
      for (const [agentId, mappedNum] of idMapRef.current.entries()) {
        if (mappedNum === numId) {
          return agents.find((a) => a.id === agentId) ?? null;
        }
      }
      return null;
    },
    [agents],
  );

  return {
    agents: agents ?? [],
    orgNodes: orgNodes ?? [],
    liveRuns: liveRuns ?? [],
    isLoading: agentsLoading,
    /** Resolve a Paperclip agent string ID to the numeric ID used in OfficeState */
    getNumericId,
    /** Resolve a numeric office ID back to a Paperclip Agent */
    getAgentByNumericId,
  };
}
