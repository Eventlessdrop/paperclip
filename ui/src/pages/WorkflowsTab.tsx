import { useMemo } from "react";
import { Link } from "@/lib/router";
import { MermaidDiagram } from "../components/MermaidDiagram";
import { AgentIcon } from "../components/AgentIconPicker";
import { cn, agentRouteRef } from "../lib/utils";
import {
  GitBranch,
  ExternalLink,
  Zap,
  ArrowRightLeft,
  Workflow,
} from "lucide-react";
import type { Agent } from "@paperclipai/shared";

/* ---- Metadata shape ---- */

interface HeartbeatFlow {
  id: string;
  label: string;
  trigger: string;
  schedule: string;
}

interface DelegationLink {
  agentId: string;
  reason: string;
}

interface N8nWorkflow {
  id: string;
  name: string;
  schedule: string;
  url: string;
}

interface WorkflowsMetadata {
  heartbeatFlows?: HeartbeatFlow[];
  delegatesTo?: DelegationLink[];
  receivesFrom?: DelegationLink[];
  n8nWorkflows?: N8nWorkflow[];
}

function getWorkflows(agent: Agent): WorkflowsMetadata | null {
  const meta = agent.metadata as Record<string, unknown> | null;
  if (!meta || typeof meta.workflows !== "object" || meta.workflows === null) return null;
  return meta.workflows as WorkflowsMetadata;
}

/* ---- Mermaid generators ---- */

function escapeLabel(text: string): string {
  return text.replace(/"/g, "#quot;").replace(/[[\]]/g, "");
}

function buildHeartbeatDiagram(flows: HeartbeatFlow[], agentName: string): string {
  const lines = ["flowchart TD"];
  lines.push(`  HB["${escapeLabel(agentName)} Heartbeat"] --> CHECK["Get Assignments"]`);
  lines.push(`  CHECK --> D{"Dispatch"}`);
  for (const flow of flows) {
    const nodeId = flow.id.replace(/[^a-zA-Z0-9]/g, "_");
    lines.push(`  D -->|"${escapeLabel(flow.trigger)}"| ${nodeId}["${escapeLabel(flow.label)}"]`);
  }
  return lines.join("\n");
}

function buildDelegationDiagram(
  agent: Agent,
  delegatesTo: DelegationLink[],
  receivesFrom: DelegationLink[],
  allAgents: Agent[],
): string {
  const agentMap = new Map(allAgents.map((a) => [a.id, a]));
  const lines = ["flowchart LR"];
  const thisId = agent.id.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 16);
  lines.push(`  ${thisId}["${escapeLabel(agent.name)}"]`);

  for (const link of receivesFrom) {
    const from = agentMap.get(link.agentId);
    const fromId = link.agentId.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 16);
    const fromName = from?.name ?? link.agentId.slice(0, 8);
    lines.push(`  ${fromId}["${escapeLabel(fromName)}"] -->|"${escapeLabel(link.reason)}"| ${thisId}`);
  }

  for (const link of delegatesTo) {
    const to = agentMap.get(link.agentId);
    const toId = link.agentId.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 16);
    const toName = to?.name ?? link.agentId.slice(0, 8);
    lines.push(`  ${thisId} -->|"${escapeLabel(link.reason)}"| ${toId}["${escapeLabel(toName)}"]`);
  }

  return lines.join("\n");
}

/* ---- Sub-components ---- */

function SectionHeader({ icon: Icon, title }: { icon: typeof GitBranch; title: string }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-medium mb-3">
      <Icon className="h-4 w-4 text-muted-foreground" />
      {title}
    </h3>
  );
}

function N8nCard({ workflow }: { workflow: N8nWorkflow }) {
  return (
    <a
      href={workflow.url}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "flex items-center gap-3 border border-border rounded-lg p-3",
        "hover:bg-accent/50 transition-colors no-underline text-inherit group",
      )}
    >
      <div className="flex items-center justify-center h-9 w-9 rounded-md bg-orange-100 dark:bg-orange-900/30 shrink-0">
        <Zap className="h-4 w-4 text-orange-600 dark:text-orange-400" />
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-sm font-medium truncate block">{workflow.name}</span>
        <span className="text-xs text-muted-foreground">{workflow.schedule}</span>
      </div>
      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
    </a>
  );
}

function DelegationList({
  links,
  direction,
  allAgents,
}: {
  links: DelegationLink[];
  direction: "incoming" | "outgoing";
  allAgents: Agent[];
}) {
  const agentMap = new Map(allAgents.map((a) => [a.id, a]));
  return (
    <div className="border border-border rounded-lg divide-y divide-border">
      {links.map((link) => {
        const linked = agentMap.get(link.agentId);
        return (
          <Link
            key={link.agentId}
            to={linked ? `/agents/${agentRouteRef(linked)}` : "#"}
            className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-accent/50 transition-colors no-underline text-inherit"
          >
            <div className="shrink-0">
              {linked ? (
                <AgentIcon icon={linked.icon} className="h-5 w-5" />
              ) : (
                <div className="h-5 w-5 rounded-full bg-muted" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <span className="font-medium truncate block">
                {linked?.name ?? link.agentId.slice(0, 8)}
              </span>
              <span className="text-xs text-muted-foreground">{link.reason}</span>
            </div>
            <span
              className={cn(
                "text-[10px] font-medium px-1.5 py-0.5 rounded-full shrink-0",
                direction === "incoming"
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300"
                  : "bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300",
              )}
            >
              {direction === "incoming" ? "from" : "to"}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/* ---- Empty state ---- */

function WorkflowsEmpty() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="bg-muted/50 p-4 mb-4 rounded-lg">
        <Workflow className="h-10 w-10 text-muted-foreground/50" />
      </div>
      <p className="text-sm text-muted-foreground mb-2">
        No workflows configured for this agent.
      </p>
      <p className="text-xs text-muted-foreground max-w-md">
        Add a <code className="bg-muted px-1 py-0.5 rounded text-xs">workflows</code> key
        to the agent's metadata via the API to see heartbeat flows, delegation relationships,
        and connected n8n automations here.
      </p>
    </div>
  );
}

/* ---- Main component ---- */

interface WorkflowsTabProps {
  agent: Agent;
  allAgents: Agent[];
}

export function WorkflowsTab({ agent, allAgents }: WorkflowsTabProps) {
  const workflows = useMemo(() => getWorkflows(agent), [agent]);

  if (!workflows) return <WorkflowsEmpty />;

  const hasHeartbeat = workflows.heartbeatFlows && workflows.heartbeatFlows.length > 0;
  const hasDelegation =
    (workflows.delegatesTo && workflows.delegatesTo.length > 0) ||
    (workflows.receivesFrom && workflows.receivesFrom.length > 0);
  const hasN8n = workflows.n8nWorkflows && workflows.n8nWorkflows.length > 0;

  if (!hasHeartbeat && !hasDelegation && !hasN8n) return <WorkflowsEmpty />;

  const heartbeatDiagram = hasHeartbeat
    ? buildHeartbeatDiagram(workflows.heartbeatFlows!, agent.name)
    : null;

  const delegationDiagram = hasDelegation
    ? buildDelegationDiagram(
        agent,
        workflows.delegatesTo ?? [],
        workflows.receivesFrom ?? [],
        allAgents,
      )
    : null;

  return (
    <div className="space-y-8">
      {/* Heartbeat Flows */}
      {hasHeartbeat && (
        <div className="space-y-3">
          <SectionHeader icon={GitBranch} title="Heartbeat Workflows" />
          {heartbeatDiagram && (
            <div className="border border-border rounded-lg p-4 overflow-x-auto">
              <MermaidDiagram source={heartbeatDiagram} />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {workflows.heartbeatFlows!.map((flow) => (
              <div key={flow.id} className="border border-border rounded-lg p-3 space-y-1">
                <span className="text-sm font-medium">{flow.label}</span>
                <div className="text-xs text-muted-foreground">
                  <span className="font-medium">Trigger:</span> {flow.trigger}
                </div>
                <div className="text-xs text-muted-foreground">
                  <span className="font-medium">Schedule:</span> {flow.schedule}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delegation Map */}
      {hasDelegation && (
        <div className="space-y-3">
          <SectionHeader icon={ArrowRightLeft} title="Delegation Map" />
          {delegationDiagram && (
            <div className="border border-border rounded-lg p-4 overflow-x-auto">
              <MermaidDiagram source={delegationDiagram} />
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workflows.receivesFrom && workflows.receivesFrom.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider">
                  Receives from
                </p>
                <DelegationList links={workflows.receivesFrom} direction="incoming" allAgents={allAgents} />
              </div>
            )}
            {workflows.delegatesTo && workflows.delegatesTo.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider">
                  Delegates to
                </p>
                <DelegationList links={workflows.delegatesTo} direction="outgoing" allAgents={allAgents} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* n8n Automations */}
      {hasN8n && (
        <div className="space-y-3">
          <SectionHeader icon={Zap} title="n8n Automations" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {workflows.n8nWorkflows!.map((wf) => (
              <N8nCard key={wf.id} workflow={wf} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
