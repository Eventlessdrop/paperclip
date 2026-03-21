export interface AgentLearning {
  id: string;
  agentId: string;
  companyId: string;
  type: "correction" | "error" | "pattern" | "preference";
  area: "code" | "content" | "qa" | "infra" | "marketing" | "design" | "general";
  priority: "critical" | "high" | "medium" | "low";
  status: "pending" | "confirmed" | "promoted" | "archived";
  body: string;
  sourceIssueId: string | null;
  sourceRunId: string | null;
  recurrenceCount: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
