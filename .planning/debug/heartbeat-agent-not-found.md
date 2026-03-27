---
status: investigating
trigger: "Heartbeat button on CMO agent dashboard returns 'Agent not found' error"
created: 2026-03-21T00:00:00Z
updated: 2026-03-21T06:15:00Z
---

## Current Focus

hypothesis: Cannot reproduce from code analysis. Code path is correct. Most likely a transient state or stale cache condition during/after the bulk adapterType PATCH operations.
test: Full code trace + API simulation + live curl tests
expecting: Need user to confirm if issue is still reproducible
next_action: Present findings and ask user to reproduce with browser DevTools Network tab open

## Symptoms

expected: Clicking heartbeat button triggers a heartbeat run for the CMO agent
actual: "Agent not found" error when clicking the UI heartbeat button
errors: "Agent not found"
reproduction: Click heartbeat button on http://127.0.0.1:3100/REN/agents/cmo/dashboard
started: After recent changes (adapterType switch to lmstudio_direct, adapterConfig updates)

## Eliminated

- hypothesis: API heartbeat invoke route does not support urlKey lookup
  evidence: router.param("id") middleware at line 415 calls normalizeAgentReference() which resolves urlKeys to UUIDs. Tested via curl -- works.
  timestamp: 2026-03-21T05:35:00Z

- hypothesis: UI sends urlKey instead of UUID
  evidence: agentLookupRef = agent?.id ?? routeAgentRef. Button only renders after agent loads (line 732 guard). When agent is loaded, agentLookupRef is the UUID.
  timestamp: 2026-03-21T05:38:00Z

- hypothesis: Auth difference between curl and UI
  evidence: In local_trusted mode, actor is always {type:"board",source:"local_implicit"} regardless of auth method.
  timestamp: 2026-03-21T05:40:00Z

- hypothesis: CSRF/Origin validation blocks UI request
  evidence: boardMutationGuard passes through for local_implicit source.
  timestamp: 2026-03-21T05:42:00Z

- hypothesis: Duplicate agents with same urlKey causing ambiguity
  evidence: Only one agent with urlKey=cmo. No ambiguity.
  timestamp: 2026-03-21T05:45:00Z

- hypothesis: Navigate calls drop company prefix causing redirects
  evidence: AgentDetail imports useNavigate from @/lib/router which auto-applies company prefix. Navigation is correct.
  timestamp: 2026-03-21T06:10:00Z

- hypothesis: Run execution fails with "Agent not found" (heartbeat.ts line 1827)
  evidence: Checked all recent CMO heartbeat runs -- none have "Agent not found" error.
  timestamp: 2026-03-21T05:50:00Z

- hypothesis: React mutation closure captures stale agentLookupRef
  evidence: TanStack Query v5 useMutation calls mutationFn with latest closure values.
  timestamp: 2026-03-21T06:05:00Z

## Evidence

- timestamp: 2026-03-21T05:30:00Z
  checked: Full UI code path trace (AgentDetail.tsx -> agentsApi.invoke -> API route)
  found: Button calls agentAction.mutate("invoke") -> agentsApi.invoke(agentLookupRef, resolvedCompanyId) -> POST /api/agents/{uuid}/heartbeat/invoke?companyId={companyId}. agentLookupRef = agent.id (UUID) when agent is loaded.
  implication: Code path should produce correct UUID request.

- timestamp: 2026-03-21T05:34:00Z
  checked: Server-side route handling
  found: router.param("id") normalizes urlKeys to UUIDs via resolveByReference. svc.getById queries agents table by id column (UUID).
  implication: Both UUID and urlKey requests should work correctly.

- timestamp: 2026-03-21T05:38:00Z
  checked: Guard preventing button interaction before agent data loads
  found: Line 732 "if (!agent) return null;" prevents rendering entire component when agent is null.
  implication: User cannot interact with button before agent data is available.

- timestamp: 2026-03-21T05:55:00Z
  checked: Full Node.js simulation of exact UI flow
  found: Fetch agent -> compute refs -> build URL -> POST -- all succeeds with 202.
  implication: The code path works correctly when executed.

- timestamp: 2026-03-21T05:58:00Z
  checked: All identifier combinations via curl
  found: UUID -> 202, UUID+companyId -> 202, urlKey+companyId -> 202, urlKey only -> 422 (different error), wrong UUID -> 404 "Agent not found".
  implication: "Agent not found" only occurs with incorrect/unknown UUID.

- timestamp: 2026-03-21T06:10:00Z
  checked: Custom router wrapper (@/lib/router.tsx)
  found: useNavigate auto-applies company prefix via applyCompanyPrefix(). All navigations correctly include prefix.
  implication: No intermediate state from redirect without prefix.

- timestamp: 2026-03-21T06:12:00Z
  checked: Recent heartbeat runs for CMO agent
  found: No runs with "Agent not found" error. Recent failures are "LM Studio API call failed" and "Process lost".
  implication: The heartbeat execution pipeline did not encounter agent-not-found.

## Resolution

root_cause: Unable to definitively identify a code-level bug through analysis. The code path from UI button click to API call appears correct -- the UUID is used when agent data is loaded, and the button is guarded against rendering before agent data arrives. The most likely explanation is a transient condition during/immediately after the bulk PATCH operations (adapterType, adapterConfig, instructionsFilePath changes), possibly involving React Query cache invalidation that briefly made agent data unavailable.
fix:
verification:
files_changed: []
