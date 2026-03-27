#!/usr/bin/env bash
# Morning validation script for overnight runtime results.
# Checks the 3 E2EV success criteria after an overnight agent run.
#
# Usage: bash scripts/morning-validation.sh
#        PAPERCLIP_URL=http://host:port bash scripts/morning-validation.sh
#        HOURS=12 bash scripts/morning-validation.sh
#
# Exit 0 = all 3 E2EV criteria pass, Exit 1 = any criterion failed.

set -euo pipefail

# --- Configuration ---
BASE_URL="${PAPERCLIP_URL:-http://localhost:3100}"
COMPANY_ID="0d95d5f0-4ccf-4d8f-bb92-2c409a20f264"  # RenAI
HOURS="${HOURS:-10}"

# --- Colors ---
GREEN="\033[0;32m"
RED="\033[0;31m"
YELLOW="\033[0;33m"
CYAN="\033[0;36m"
BOLD="\033[1m"
DIM="\033[2m"
RESET="\033[0m"

PASS_TAG="${GREEN}PASS${RESET}"
FAIL_TAG="${RED}FAIL${RESET}"
INFO_TAG="${CYAN}INFO${RESET}"

# --- State ---
CRITERIA_PASSED=0
CRITERIA_FAILED=0
TOTAL_CRITERIA=3

# --- Helpers ---
criterion_pass() {
  CRITERIA_PASSED=$((CRITERIA_PASSED + 1))
  printf "  [${PASS_TAG}] %s\n" "$1"
}

criterion_fail() {
  CRITERIA_FAILED=$((CRITERIA_FAILED + 1))
  printf "  [${FAIL_TAG}] %s\n" "$1"
}

info() {
  printf "  [${INFO_TAG}] %s\n" "$1"
}

detail() {
  printf "         %s\n" "$1"
}

# --- Dependency check ---
if ! command -v jq &>/dev/null; then
  printf "${RED}ERROR: jq is required but not installed.${RESET}\n"
  printf "Install with: brew install jq\n"
  exit 1
fi

printf "\n${BOLD}${CYAN}=== Paperclip Morning Validation ===${RESET}\n"
printf "${DIM}  Server:  %s${RESET}\n" "$BASE_URL"
printf "${DIM}  Company: %s (RenAI)${RESET}\n" "$COMPANY_ID"
printf "${DIM}  Window:  %s hours${RESET}\n\n" "$HOURS"

# --- Fetch morning review data ---
REVIEW_JSON=""
if ! REVIEW_JSON=$(curl -sf "${BASE_URL}/api/companies/${COMPANY_ID}/morning-review?hours=${HOURS}" 2>/dev/null); then
  printf "${RED}ERROR: Could not reach morning review API at ${BASE_URL}${RESET}\n"
  printf "Is the server running? Try: pnpm dev:server\n"
  exit 1
fi

if ! echo "$REVIEW_JSON" | jq empty 2>/dev/null; then
  printf "${RED}ERROR: Morning review API returned invalid JSON${RESET}\n"
  exit 1
fi

# --- Fetch issues data ---
ISSUES_JSON=""
if ! ISSUES_JSON=$(curl -sf "${BASE_URL}/api/companies/${COMPANY_ID}/issues?status=done" 2>/dev/null); then
  printf "${YELLOW}WARNING: Could not fetch issues list -- RVAL-02 check will rely on morning review only${RESET}\n"
  ISSUES_JSON="[]"
fi

if ! echo "$ISSUES_JSON" | jq empty 2>/dev/null; then
  printf "${YELLOW}WARNING: Issues API returned invalid JSON -- using empty list${RESET}\n"
  ISSUES_JSON="[]"
fi

# ------------------------------------------------------------------
# Pre-extract agent data from morning review
# ------------------------------------------------------------------

# Chief of Staff
COS_CREATED=$(echo "$REVIEW_JSON" | jq '[.agents[] | select(.agentName == "Chief of Staff")] | if length > 0 then .[0].issuesCreated else 0 end')

# CMO
CMO_CREATED=$(echo "$REVIEW_JSON" | jq '[.agents[] | select(.agentName == "CMO")] | if length > 0 then .[0].issuesCreated else 0 end')

# Content Writer
CW_COMPLETED=$(echo "$REVIEW_JSON" | jq '[.agents[] | select(.agentName == "Content Writer")] | if length > 0 then .[0].issuesCompleted else 0 end')
CW_SUCCESS=$(echo "$REVIEW_JSON" | jq '[.agents[] | select(.agentName == "Content Writer")] | if length > 0 then .[0].successCount else 0 end')

# Japanese QA
QA_SUCCESS=$(echo "$REVIEW_JSON" | jq '[.agents[] | select(.agentName == "Japanese QA")] | if length > 0 then .[0].successCount else 0 end')

# Worker agents (Content Writer, Founding Engineer, Coaching Designer, Japanese QA)
WORKER_SUCCESS_TOTAL=$(echo "$REVIEW_JSON" | jq '[.agents[] | select(.agentName == "Content Writer" or .agentName == "Founding Engineer" or .agentName == "Coaching Designer" or .agentName == "Japanese QA") | .successCount] | add // 0')

# Totals
TOTAL_RUNS=$(echo "$REVIEW_JSON" | jq '.totals.runs // 0')
TOTAL_SUCCESSES=$(echo "$REVIEW_JSON" | jq '.totals.successes // 0')
TOTAL_FAILURES=$(echo "$REVIEW_JSON" | jq '.totals.failures // 0')
TOTAL_ISSUES_CREATED=$(echo "$REVIEW_JSON" | jq '.totals.issuesCreated // 0')
TOTAL_ISSUES_COMPLETED=$(echo "$REVIEW_JSON" | jq '.totals.issuesCompleted // 0')
TOTAL_AGENTS_SUCCESS=$(echo "$REVIEW_JSON" | jq '[.agents[] | select(.successCount > 0)] | length')

# Total noWorkCount across all agents
TOTAL_NO_WORK=$(echo "$REVIEW_JSON" | jq '[.agents[].noWorkCount] | add // 0')

# ------------------------------------------------------------------
# Check 1: RVAL-01 / E2EV-01 -- CoS delegation and worker execution
# ------------------------------------------------------------------
printf "${BOLD}RVAL-01: CoS Delegation & Worker Execution${RESET}\n"
printf "${DIM}  (CoS assigns >= 1 issue AND >= 1 worker executes successfully)${RESET}\n\n"

detail "Chief of Staff issues created: ${COS_CREATED}"
detail "Worker agents total successes: ${WORKER_SUCCESS_TOTAL}"

# Per-worker breakdown
echo "$REVIEW_JSON" | jq -r '.agents[] | select(.agentName == "Content Writer" or .agentName == "Founding Engineer" or .agentName == "Coaching Designer" or .agentName == "Japanese QA") | "         \(.agentName): \(.successCount) successes, \(.issuesCompleted) completed"' 2>/dev/null || true

printf "\n"

RVAL01_COS_OK=false
RVAL01_WORKER_OK=false

if [ "$COS_CREATED" -gt 0 ] 2>/dev/null; then
  RVAL01_COS_OK=true
fi

if [ "$WORKER_SUCCESS_TOTAL" -gt 0 ] 2>/dev/null; then
  RVAL01_WORKER_OK=true
fi

if [ "$RVAL01_COS_OK" = true ] && [ "$RVAL01_WORKER_OK" = true ]; then
  criterion_pass "CoS created ${COS_CREATED} issue(s), workers had ${WORKER_SUCCESS_TOTAL} successful run(s)"
else
  REASON=""
  if [ "$RVAL01_COS_OK" = false ]; then
    REASON="CoS created 0 issues"
  fi
  if [ "$RVAL01_WORKER_OK" = false ]; then
    if [ -n "$REASON" ]; then REASON="${REASON}; "; fi
    REASON="${REASON}No worker had a successful run"
  fi
  criterion_fail "RVAL-01 not met: ${REASON}"
fi
printf "\n"

# ------------------------------------------------------------------
# Check 2: RVAL-02 / E2EV-02 -- Content pipeline completion
# ------------------------------------------------------------------
printf "${BOLD}RVAL-02: Content Pipeline (CMO -> CW -> QA)${RESET}\n"
printf "${DIM}  (CMO creates, Content Writer completes, QA reviews)${RESET}\n\n"

detail "CMO issues created: ${CMO_CREATED}"
detail "Content Writer issues completed: ${CW_COMPLETED}"
detail "Content Writer successful runs: ${CW_SUCCESS}"
detail "Japanese QA successful runs: ${QA_SUCCESS}"

# Check for article-related done issues in the overnight window
ARTICLE_DONE_COUNT=0
if [ "$ISSUES_JSON" != "[]" ]; then
  ARTICLE_DONE_COUNT=$(echo "$ISSUES_JSON" | jq '[.[] | select(.title != null) | select((.title | test("article|Note|note\\.com|content"; "i")))] | length' 2>/dev/null || echo "0")
  if [ "$ARTICLE_DONE_COUNT" -gt 0 ]; then
    detail "Article-related done issues found: ${ARTICLE_DONE_COUNT}"
    echo "$ISSUES_JSON" | jq -r '.[] | select(.title != null) | select((.title | test("article|Note|note\\.com|content"; "i"))) | "         - \(.title) (status: \(.status))"' 2>/dev/null | head -5 || true
  else
    detail "No article-related done issues found in issues list"
  fi
fi

printf "\n"

RVAL02_CMO_OK=false
RVAL02_CW_OK=false
RVAL02_QA_OK=false

if [ "$CMO_CREATED" -gt 0 ] 2>/dev/null; then
  RVAL02_CMO_OK=true
fi

if [ "$CW_COMPLETED" -gt 0 ] 2>/dev/null || [ "$CW_SUCCESS" -gt 0 ] 2>/dev/null; then
  RVAL02_CW_OK=true
fi

if [ "$QA_SUCCESS" -gt 0 ] 2>/dev/null; then
  RVAL02_QA_OK=true
fi

if [ "$RVAL02_CMO_OK" = true ] && [ "$RVAL02_CW_OK" = true ] && [ "$RVAL02_QA_OK" = true ]; then
  criterion_pass "Pipeline active: CMO created ${CMO_CREATED}, CW completed ${CW_COMPLETED}, QA ran ${QA_SUCCESS} time(s)"
else
  MISSING=""
  if [ "$RVAL02_CMO_OK" = false ]; then
    MISSING="CMO created 0 issues"
  fi
  if [ "$RVAL02_CW_OK" = false ]; then
    if [ -n "$MISSING" ]; then MISSING="${MISSING}; "; fi
    MISSING="${MISSING}CW completed 0 issues and had 0 successes"
  fi
  if [ "$RVAL02_QA_OK" = false ]; then
    if [ -n "$MISSING" ]; then MISSING="${MISSING}; "; fi
    MISSING="${MISSING}QA had 0 successful runs"
  fi
  criterion_fail "RVAL-02 not met: ${MISSING}"
fi
printf "\n"

# ------------------------------------------------------------------
# Check 3: RVAL-03 / E2EV-03 -- Meaningful morning review activity
# ------------------------------------------------------------------
printf "${BOLD}RVAL-03: Meaningful Agent Activity${RESET}\n"
printf "${DIM}  (Runs > 0, issues created > 0, issues completed > 0 or >= 3 agents succeeded)${RESET}\n\n"

detail "Total runs: ${TOTAL_RUNS}"
detail "Total successes: ${TOTAL_SUCCESSES}"
detail "Total failures: ${TOTAL_FAILURES}"
detail "Issues created: ${TOTAL_ISSUES_CREATED}"
detail "Issues completed: ${TOTAL_ISSUES_COMPLETED}"
detail "Agents with successes: ${TOTAL_AGENTS_SUCCESS}"

printf "\n"

RVAL03_RUNS_OK=false
RVAL03_CREATED_OK=false
RVAL03_BREADTH_OK=false

if [ "$TOTAL_RUNS" -gt 0 ] 2>/dev/null; then
  RVAL03_RUNS_OK=true
fi

if [ "$TOTAL_ISSUES_CREATED" -gt 0 ] 2>/dev/null; then
  RVAL03_CREATED_OK=true
fi

if [ "$TOTAL_ISSUES_COMPLETED" -gt 0 ] 2>/dev/null || [ "$TOTAL_AGENTS_SUCCESS" -ge 3 ] 2>/dev/null; then
  RVAL03_BREADTH_OK=true
fi

if [ "$RVAL03_RUNS_OK" = true ] && [ "$RVAL03_CREATED_OK" = true ] && [ "$RVAL03_BREADTH_OK" = true ]; then
  criterion_pass "Meaningful activity: ${TOTAL_RUNS} runs, ${TOTAL_ISSUES_CREATED} created, ${TOTAL_ISSUES_COMPLETED} completed, ${TOTAL_AGENTS_SUCCESS} agents succeeded"
else
  MISSING=""
  if [ "$RVAL03_RUNS_OK" = false ]; then
    MISSING="No runs recorded"
  fi
  if [ "$RVAL03_CREATED_OK" = false ]; then
    if [ -n "$MISSING" ]; then MISSING="${MISSING}; "; fi
    MISSING="${MISSING}No issues created"
  fi
  if [ "$RVAL03_BREADTH_OK" = false ]; then
    if [ -n "$MISSING" ]; then MISSING="${MISSING}; "; fi
    MISSING="${MISSING}No issues completed and fewer than 3 agents succeeded"
  fi
  criterion_fail "RVAL-03 not met: ${MISSING}"
fi
printf "\n"

# ------------------------------------------------------------------
# Bonus: Failure rate check (informational)
# ------------------------------------------------------------------
printf "${BOLD}Bonus: Failure Rate${RESET}\n"
printf "${DIM}  (Target: < 10%% -- informational, not a gate)${RESET}\n\n"

# Exclude no_work from both numerator and denominator
REAL_RUNS=$((TOTAL_RUNS - TOTAL_NO_WORK))
REAL_FAILURES=$((TOTAL_FAILURES - TOTAL_NO_WORK))

if [ "$REAL_RUNS" -gt 0 ] 2>/dev/null; then
  # Use awk for floating point division
  FAILURE_RATE=$(awk "BEGIN { printf \"%.1f\", (${REAL_FAILURES} / ${REAL_RUNS}) * 100 }")
  detail "Real runs (excl. no_work): ${REAL_RUNS}"
  detail "Real failures (excl. no_work): ${REAL_FAILURES}"
  info "Failure rate: ${FAILURE_RATE}% (target: < 10%)"
else
  info "No real runs to calculate failure rate (${TOTAL_RUNS} total, ${TOTAL_NO_WORK} no_work)"
fi
printf "\n"

# ------------------------------------------------------------------
# Per-agent summary table
# ------------------------------------------------------------------
printf "${BOLD}Per-Agent Summary${RESET}\n\n"

printf "  ${DIM}%-22s %6s %6s %6s %6s %6s %6s${RESET}\n" "Agent" "Runs" "OK" "Fail" "NoWork" "Crtd" "Done"
printf "  ${DIM}%-22s %6s %6s %6s %6s %6s %6s${RESET}\n" "----------------------" "------" "------" "------" "------" "------" "------"

echo "$REVIEW_JSON" | jq -r '.agents[] | "\(.agentName)|\(.runCount)|\(.successCount)|\(.failureCount)|\(.noWorkCount)|\(.issuesCreated)|\(.issuesCompleted)"' | while IFS='|' read -r name runs ok fail nowork created done; do
  # Color the agent name based on activity
  if [ "$ok" -gt 0 ] 2>/dev/null; then
    NAME_COLOR="${GREEN}"
  elif [ "$fail" -gt 0 ] 2>/dev/null && [ "$fail" != "$nowork" ]; then
    NAME_COLOR="${RED}"
  elif [ "$runs" -gt 0 ] 2>/dev/null; then
    NAME_COLOR="${YELLOW}"
  else
    NAME_COLOR="${DIM}"
  fi
  printf "  ${NAME_COLOR}%-22s${RESET} %6s %6s %6s %6s %6s %6s\n" "$name" "$runs" "$ok" "$fail" "$nowork" "$created" "$done"
done

printf "\n"

# ------------------------------------------------------------------
# Overall Verdict
# ------------------------------------------------------------------
printf "${BOLD}${CYAN}=== Overall Verdict ===${RESET}\n\n"

printf "  RVAL-01 (CoS + Worker):  "
if [ "$RVAL01_COS_OK" = true ] && [ "$RVAL01_WORKER_OK" = true ]; then
  printf "${GREEN}PASS${RESET}\n"
else
  printf "${RED}FAIL${RESET}\n"
fi

printf "  RVAL-02 (CMO->CW->QA):  "
if [ "$RVAL02_CMO_OK" = true ] && [ "$RVAL02_CW_OK" = true ] && [ "$RVAL02_QA_OK" = true ]; then
  printf "${GREEN}PASS${RESET}\n"
else
  printf "${RED}FAIL${RESET}\n"
fi

printf "  RVAL-03 (Activity):      "
if [ "$RVAL03_RUNS_OK" = true ] && [ "$RVAL03_CREATED_OK" = true ] && [ "$RVAL03_BREADTH_OK" = true ]; then
  printf "${GREEN}PASS${RESET}\n"
else
  printf "${RED}FAIL${RESET}\n"
fi

printf "\n"
printf "  Criteria passed: ${GREEN}%s${RESET} / %s\n" "$CRITERIA_PASSED" "$TOTAL_CRITERIA"
printf "\n"

if [ "$CRITERIA_FAILED" -eq 0 ]; then
  printf "  ${BOLD}${GREEN}MILESTONE COMPLETE: YES${RESET}\n"
  printf "  ${DIM}All 3 E2EV criteria satisfied in a single overnight run.${RESET}\n"
  printf "  ${DIM}v2.1 Runtime Validation & Platform Hardening is complete.${RESET}\n\n"
  exit 0
else
  printf "  ${BOLD}${RED}MILESTONE COMPLETE: NO${RESET}\n"
  printf "  ${DIM}%s of %s E2EV criteria failed.${RESET}\n" "$CRITERIA_FAILED" "$TOTAL_CRITERIA"
  printf "\n"

  # Diagnosis hint per D-11
  printf "  ${BOLD}Diagnosis:${RESET}\n"
  if [ "$TOTAL_RUNS" -eq 0 ] 2>/dev/null; then
    printf "  ${YELLOW}No agent runs recorded. Likely causes:${RESET}\n"
    printf "    - Server was not running overnight\n"
    printf "    - Working hours were enabled (agents paused at night)\n"
    printf "    - All agents were in error/paused state\n"
    printf "    ${DIM}=> Check platform configuration, not agent instructions${RESET}\n"
  elif [ "$REAL_FAILURES" -gt "$((REAL_RUNS / 2))" ] 2>/dev/null; then
    printf "  ${YELLOW}High failure rate suggests a platform issue:${RESET}\n"
    printf "    - LM Studio may have disconnected or run out of memory\n"
    printf "    - A tool or env var may be misconfigured\n"
    printf "    ${DIM}=> Check server logs and LM Studio status${RESET}\n"
  else
    printf "  ${YELLOW}Agents ran but criteria not met -- likely agent instruction issue:${RESET}\n"
    printf "    - CoS HEARTBEAT.md may need delegation workflow tuning\n"
    printf "    - CMO editorial calendar may need content issue templates\n"
    printf "    - QA may not be picking up review issues\n"
    printf "    ${DIM}=> Review ~/Projects/renai/agents/ HEARTBEAT.md files${RESET}\n"
  fi
  printf "\n"
  exit 1
fi
