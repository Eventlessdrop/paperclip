#!/usr/bin/env bash
# Pre-flight checklist for overnight runtime validation.
# Checks all prerequisites before starting an unattended overnight agent run.
#
# Usage: bash scripts/preflight-check.sh
# Exit 0 = all checks pass (or only warnings), Exit 1 = any check failed.

set -euo pipefail

# --- Configuration ---
BASE_URL="${PAPERCLIP_URL:-http://localhost:3100}"
RENAI_COMPANY_ID="0d95d5f0-4ccf-4d8f-bb92-2c409a20f264"
EXPECTED_AGENT_COUNT=7

# --- Colors ---
GREEN="\033[0;32m"
RED="\033[0;31m"
YELLOW="\033[0;33m"
CYAN="\033[0;36m"
BOLD="\033[1m"
RESET="\033[0m"

PASS="${GREEN}PASS${RESET}"
FAIL="${RED}FAIL${RESET}"
WARN="${YELLOW}WARN${RESET}"

# --- State ---
CHECKS_PASSED=0
CHECKS_FAILED=0
CHECKS_WARNED=0
TOTAL_CHECKS=6

# --- Helpers ---
check_pass() {
  CHECKS_PASSED=$((CHECKS_PASSED + 1))
  printf "  [${PASS}] %s\n" "$1"
}

check_fail() {
  CHECKS_FAILED=$((CHECKS_FAILED + 1))
  printf "  [${FAIL}] %s\n" "$1"
}

check_warn() {
  CHECKS_WARNED=$((CHECKS_WARNED + 1))
  printf "  [${WARN}] %s\n" "$1"
}

# --- Dependency check ---
if ! command -v jq &>/dev/null; then
  printf "${RED}ERROR: jq is required but not installed.${RESET}\n"
  printf "Install with: brew install jq\n"
  exit 1
fi

printf "\n${BOLD}${CYAN}=== Paperclip Overnight Pre-Flight Checklist ===${RESET}\n\n"

# ------------------------------------------------------------------
# 1. Server health
# ------------------------------------------------------------------
printf "${BOLD}1. Server Health${RESET}\n"

SETTINGS_JSON=""
if SETTINGS_JSON=$(curl -sf "${BASE_URL}/api/settings" 2>/dev/null); then
  # Validate JSON
  if echo "$SETTINGS_JSON" | jq empty 2>/dev/null; then
    check_pass "Server is running at ${BASE_URL} -- valid JSON response"
  else
    check_fail "Server returned non-JSON response"
    SETTINGS_JSON=""
  fi
else
  check_fail "Server is not reachable at ${BASE_URL}"
  SETTINGS_JSON=""
fi
printf "\n"

# ------------------------------------------------------------------
# 2. Git deploy check
# ------------------------------------------------------------------
printf "${BOLD}2. Git Deploy Check${RESET}\n"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

if [ -d "${REPO_ROOT}/.git" ]; then
  printf "  Recent commits:\n"
  git -C "${REPO_ROOT}" log --oneline -10 | while IFS= read -r line; do
    printf "    %s\n" "$line"
  done
  check_pass "Git repo accessible -- verify Phase 8/10/12 commits above"
else
  check_fail "Not a git repository at ${REPO_ROOT}"
fi
printf "\n"

# ------------------------------------------------------------------
# 3. All 7 RenAI agents idle
# ------------------------------------------------------------------
printf "${BOLD}3. RenAI Agent Status${RESET}\n"

if AGENTS_JSON=$(curl -sf "${BASE_URL}/api/companies/${RENAI_COMPANY_ID}/agents" 2>/dev/null); then
  AGENT_COUNT=$(echo "$AGENTS_JSON" | jq 'length')
  printf "  Agent count: %s (expected %s)\n" "$AGENT_COUNT" "$EXPECTED_AGENT_COUNT"

  ALL_IDLE=true
  HAS_ERROR=false

  echo "$AGENTS_JSON" | jq -r '.[] | "\(.name)|\(.status)"' | while IFS='|' read -r name status; do
    case "$status" in
      idle)    printf "    %-25s ${GREEN}%s${RESET}\n" "$name" "$status" ;;
      running) printf "    %-25s ${CYAN}%s${RESET}\n" "$name" "$status" ;;
      error|paused|terminated|backoff)
               printf "    %-25s ${RED}%s${RESET}\n" "$name" "$status" ;;
      *)       printf "    %-25s ${YELLOW}%s${RESET}\n" "$name" "$status" ;;
    esac
  done

  # Check statuses for pass/fail
  NON_IDLE_COUNT=$(echo "$AGENTS_JSON" | jq '[.[] | select(.status != "idle")] | length')
  ERROR_COUNT=$(echo "$AGENTS_JSON" | jq '[.[] | select(.status == "error" or .status == "paused" or .status == "terminated" or .status == "backoff")] | length')

  if [ "$AGENT_COUNT" -ne "$EXPECTED_AGENT_COUNT" ]; then
    check_fail "Expected ${EXPECTED_AGENT_COUNT} agents, found ${AGENT_COUNT}"
  elif [ "$ERROR_COUNT" -gt 0 ]; then
    check_fail "${ERROR_COUNT} agent(s) in error/paused/terminated state"
  elif [ "$NON_IDLE_COUNT" -gt 0 ]; then
    check_warn "${NON_IDLE_COUNT} agent(s) not idle (may be running -- check again shortly)"
  else
    check_pass "All ${EXPECTED_AGENT_COUNT} RenAI agents are idle"
  fi
else
  check_fail "Could not fetch RenAI agents from API"
fi
printf "\n"

# ------------------------------------------------------------------
# 4. LM Studio context (128K = 131072)
# ------------------------------------------------------------------
printf "${BOLD}4. LM Studio Context${RESET}\n"

if command -v lms &>/dev/null; then
  LMS_OUTPUT=$(lms ps 2>&1 || true)
  printf "  lms ps output:\n"
  echo "$LMS_OUTPUT" | while IFS= read -r line; do
    printf "    %s\n" "$line"
  done

  if echo "$LMS_OUTPUT" | grep -q "131072"; then
    check_pass "LM Studio loaded with 128K context (131072)"
  elif echo "$LMS_OUTPUT" | grep -q "qwen3-32b"; then
    printf "  ${YELLOW}Context is not 128K. Auto-fixing: unload + reload with 131072...${RESET}\n"
    lms unload qwen3-32b 2>&1 | while IFS= read -r line; do printf "    %s\n" "$line"; done
    lms load qwen3-32b -c 131072 --gpu max 2>&1 | while IFS= read -r line; do printf "    %s\n" "$line"; done
    # Verify
    LMS_VERIFY=$(lms ps 2>&1 || true)
    if echo "$LMS_VERIFY" | grep -q "131072"; then
      check_pass "LM Studio reloaded with 128K context (131072)"
    else
      check_fail "Failed to reload LM Studio with 128K context"
    fi
  else
    printf "  ${YELLOW}No qwen3-32b loaded. Loading with 128K context...${RESET}\n"
    lms load qwen3-32b -c 131072 --gpu max 2>&1 | while IFS= read -r line; do printf "    %s\n" "$line"; done
    LMS_VERIFY=$(lms ps 2>&1 || true)
    if echo "$LMS_VERIFY" | grep -q "131072"; then
      check_pass "LM Studio loaded with 128K context (131072)"
    else
      check_fail "Failed to load LM Studio with 128K context"
    fi
  fi
else
  check_warn "lms command not found -- verify LM Studio is running with 128K context manually"
fi
printf "\n"

# ------------------------------------------------------------------
# 5. Concurrent runs
# ------------------------------------------------------------------
printf "${BOLD}5. Concurrent Runs Setting${RESET}\n"

if [ -n "$SETTINGS_JSON" ]; then
  MAX_CONCURRENT=$(echo "$SETTINGS_JSON" | jq '.globalMaxConcurrentRuns // 0')
  printf "  globalMaxConcurrentRuns: %s\n" "$MAX_CONCURRENT"

  if [ "$MAX_CONCURRENT" -eq 2 ]; then
    check_pass "globalMaxConcurrentRuns is 2"
  elif [ "$MAX_CONCURRENT" -eq 1 ]; then
    check_warn "globalMaxConcurrentRuns is 1 (works but slower -- recommended: 2)"
  else
    check_fail "globalMaxConcurrentRuns is ${MAX_CONCURRENT} (expected 2)"
  fi
else
  check_fail "Cannot check -- server settings not available"
fi
printf "\n"

# ------------------------------------------------------------------
# 6. Working hours disabled
# ------------------------------------------------------------------
printf "${BOLD}6. Working Hours${RESET}\n"

if [ -n "$SETTINGS_JSON" ]; then
  WORKING_HOURS=$(echo "$SETTINGS_JSON" | jq '.workingHoursEnabled // false')
  printf "  workingHoursEnabled: %s\n" "$WORKING_HOURS"

  if [ "$WORKING_HOURS" = "false" ] || [ "$WORKING_HOURS" = "null" ]; then
    check_pass "Working hours disabled -- agents will run overnight"
  else
    check_fail "Working hours ENABLED -- agents will NOT run overnight. Disable via Settings."
  fi
else
  check_fail "Cannot check -- server settings not available"
fi
printf "\n"

# ------------------------------------------------------------------
# Summary
# ------------------------------------------------------------------
printf "${BOLD}${CYAN}=== Summary ===${RESET}\n\n"
printf "  Passed:  ${GREEN}%s${RESET}\n" "$CHECKS_PASSED"
printf "  Warned:  ${YELLOW}%s${RESET}\n" "$CHECKS_WARNED"
printf "  Failed:  ${RED}%s${RESET}\n" "$CHECKS_FAILED"
printf "\n"

if [ "$CHECKS_FAILED" -eq 0 ]; then
  printf "  ${BOLD}${GREEN}Ready for overnight run: YES${RESET}\n"
  printf "  (%s/%s checks passed" "$CHECKS_PASSED" "$TOTAL_CHECKS"
  if [ "$CHECKS_WARNED" -gt 0 ]; then
    printf ", %s warnings" "$CHECKS_WARNED"
  fi
  printf ")\n\n"
  exit 0
else
  printf "  ${BOLD}${RED}Ready for overnight run: NO${RESET}\n"
  printf "  (%s/%s checks passed, %s failed" "$CHECKS_PASSED" "$TOTAL_CHECKS" "$CHECKS_FAILED"
  if [ "$CHECKS_WARNED" -gt 0 ]; then
    printf ", %s warnings" "$CHECKS_WARNED"
  fi
  printf ")\n\n"
  exit 1
fi
