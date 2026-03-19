import { X, ExternalLink, User, Clock, DollarSign, GitBranch } from "lucide-react";
import type { Agent } from "@paperclipai/shared";
import { AGENT_ROLE_LABELS } from "@paperclipai/shared";
import type { AgentRole } from "@paperclipai/shared";
import type { OrgNode } from "../../api/agents";
import { StatusBadge } from "../../components/StatusBadge";
import { timeAgo } from "../../lib/timeAgo";
import type { CharacterState } from "../types";
import { CharacterState as CS } from "../types";

interface AgentInfoPanelProps {
  agent: Agent | null;
  orgNodes: OrgNode[];
  characterState: CharacterState | null;
  onClose: () => void;
  onNavigate: (agentId: string) => void;
}

/** Describe what the pixel character is doing based on agent status + character state. */
function behaviorLabel(
  agentStatus: string,
  charState: CharacterState | null,
): { text: string; color: string } {
  switch (agentStatus) {
    case "running":
      return { text: "Working at desk", color: "text-cyan-400" };
    case "pending_approval":
      return { text: "Needs approval", color: "text-amber-400" };
    case "error":
      return { text: "Error", color: "text-red-400" };
    case "paused":
      return { text: "Paused", color: "text-orange-400" };
    default:
      break;
  }

  if (charState === CS.TYPE) {
    return { text: "Working at desk", color: "text-cyan-400" };
  }
  if (charState === CS.WALK) {
    return { text: "Wandering", color: "text-yellow-400" };
  }
  return { text: "Idle", color: "text-muted-foreground" };
}

/** Find the parent agent name from the org tree. */
function findReportsTo(orgNodes: OrgNode[], agentId: string): string | null {
  for (const node of orgNodes) {
    for (const child of node.reports) {
      if (child.id === agentId) return node.name;
      // Check deeper nesting
      const found = findReportsTo([child], agentId);
      if (found) return found;
    }
  }
  return null;
}

function formatBudget(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function AgentInfoPanel({
  agent,
  orgNodes,
  characterState,
  onClose,
  onNavigate,
}: AgentInfoPanelProps) {
  if (!agent) {
    return (
      <div className="w-72 border-l border-border bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center text-muted-foreground text-sm p-4">
        <User className="w-8 h-8 mb-2 opacity-40" />
        <span>Hover or click an agent</span>
      </div>
    );
  }

  const behavior = behaviorLabel(agent.status, characterState);
  const reportsTo = findReportsTo(orgNodes, agent.id);
  const budgetPct =
    agent.budgetMonthlyCents > 0
      ? Math.min(100, Math.round((agent.spentMonthlyCents / agent.budgetMonthlyCents) * 100))
      : 0;

  return (
    <div className="w-72 border-l border-border bg-background/80 backdrop-blur-sm flex flex-col shrink-0 overflow-y-auto">
      {/* Header */}
      <div className="flex items-start justify-between p-3 border-b border-border">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {agent.icon && <span className="text-lg">{agent.icon}</span>}
            <h3 className="text-sm font-semibold text-foreground truncate">{agent.name}</h3>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs text-muted-foreground">
              {AGENT_ROLE_LABELS[agent.role as AgentRole] ?? agent.role}
            </span>
            {agent.title && (
              <>
                <span className="text-xs text-muted-foreground/50">-</span>
                <span className="text-xs text-muted-foreground truncate">{agent.title}</span>
              </>
            )}
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded hover:bg-accent text-muted-foreground shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="p-3 space-y-4 text-xs">
        {/* Status */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Status</span>
            <StatusBadge status={agent.status} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Activity</span>
            <span className={behavior.color}>{behavior.text}</span>
          </div>
        </div>

        {/* Budget */}
        {agent.budgetMonthlyCents > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <DollarSign className="w-3 h-3" />
              <span>Monthly budget</span>
            </div>
            <div className="flex items-center justify-between text-foreground">
              <span>{formatBudget(agent.spentMonthlyCents)} used</span>
              <span className="text-muted-foreground">
                of {formatBudget(agent.budgetMonthlyCents)}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  budgetPct > 90
                    ? "bg-red-500"
                    : budgetPct > 70
                      ? "bg-amber-500"
                      : "bg-cyan-500"
                }`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Reports to */}
        {reportsTo && (
          <div className="flex items-center gap-1.5">
            <GitBranch className="w-3 h-3 text-muted-foreground" />
            <span className="text-muted-foreground">Reports to</span>
            <span className="text-foreground">{reportsTo}</span>
          </div>
        )}

        {/* Last heartbeat */}
        {agent.lastHeartbeatAt && (
          <div className="flex items-center gap-1.5">
            <Clock className="w-3 h-3 text-muted-foreground" />
            <span className="text-muted-foreground">Last heartbeat</span>
            <span className="text-foreground">{timeAgo(agent.lastHeartbeatAt)}</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-auto p-3 border-t border-border">
        <button
          onClick={() => onNavigate(agent.id)}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <ExternalLink className="w-3 h-3" />
          View Agent
        </button>
      </div>
    </div>
  );
}
