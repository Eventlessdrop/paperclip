#!/usr/bin/env bash
# post-phase-smoke.sh -- Quick browser smoke test for Paperclip at localhost:3100
#
# Usage: bash scripts/post-phase-smoke.sh
#
# Requires: agent-browser CLI (brew install agent-browser)
# Requires: Paperclip server running at localhost:3100 (pnpm dev)
#
# Checks 3 key pages after phase execution to catch "compiles but crashes"
# scenarios. Each page is verified for a page-specific success signal using
# the accessibility snapshot from agent-browser.

set -euo pipefail

AGENT_BROWSER="${AGENT_BROWSER:-agent-browser}"
BASE_URL="http://localhost:3100"

PASS=0
FAIL=0

# --- Color helpers (disabled when not a tty) ---
if [ -t 1 ]; then
  GREEN="\033[0;32m"
  RED="\033[0;31m"
  YELLOW="\033[0;33m"
  RESET="\033[0m"
else
  GREEN=""
  RED=""
  YELLOW=""
  RESET=""
fi

log_pass() { echo -e "${GREEN}  PASS${RESET} $1"; PASS=$((PASS + 1)); }
log_fail() { echo -e "${RED}  FAIL${RESET} $1"; FAIL=$((FAIL + 1)); }
log_warn() { echo -e "${YELLOW}  WARN${RESET} $1"; }

# --- Prerequisite: agent-browser ---
if ! command -v "$AGENT_BROWSER" >/dev/null 2>&1 && [ ! -x "/opt/homebrew/bin/agent-browser" ]; then
  echo "ERROR: agent-browser not found. Install with: brew install agent-browser" >&2
  exit 1
fi

# Prefer the absolute path if the PATH lookup fails
if ! command -v "$AGENT_BROWSER" >/dev/null 2>&1; then
  AGENT_BROWSER="/opt/homebrew/bin/agent-browser"
fi

# --- Prerequisite: server health ---
echo "==> Checking server at $BASE_URL"
if ! curl -sf "$BASE_URL/api/health" >/dev/null 2>&1; then
  echo "ERROR: Server not running at $BASE_URL. Start with: pnpm dev" >&2
  exit 1
fi
echo "    Server is up."

# --- Fetch company prefix ---
echo "==> Fetching company prefix from $BASE_URL/api/companies"
COMPANIES_JSON="$(curl -sf "$BASE_URL/api/companies" 2>/dev/null || echo "[]")"
PREFIX="$(echo "$COMPANIES_JSON" | grep -o '"issuePrefix":"[^"]*"' | head -1 | cut -d'"' -f4 || true)"

if [ -z "$PREFIX" ]; then
  log_warn "No companies found. Smoke-testing root URL only."
  PREFIX=""
fi

if [ -n "$PREFIX" ]; then
  echo "    Using company prefix: $PREFIX"
fi

# --- Helper: navigate, wait for load, get snapshot ---
check_page() {
  local name="$1"
  local url="$2"
  local success_signal="$3"
  local fail_signal="${4:-}"

  echo ""
  echo "--> $name"
  echo "    URL: $url"

  local snapshot
  "$AGENT_BROWSER" open "$url" >/dev/null 2>&1
  sleep 2
  "$AGENT_BROWSER" wait 3000 >/dev/null 2>&1
  if ! snapshot="$(
    "$AGENT_BROWSER" snapshot 2>&1 | sed $'s/\033\[[0-9;]*m//g'
  )"; then
    log_fail "$name -- agent-browser command failed"
    return
  fi

  # Check for hard failure signals first
  if [ -n "$fail_signal" ] && echo "$snapshot" | grep -qiF "$fail_signal"; then
    log_fail "$name -- found failure signal: \"$fail_signal\""
    echo "    Snapshot excerpt:"
    echo "$snapshot" | grep -iF "$fail_signal" | head -3 | sed 's/^/      /'
    return
  fi

  # Check for error boundaries / crash states
  if echo "$snapshot" | grep -qiE "Something went wrong|Error boundary|Unhandled error|Failed to render|Cannot read properties"; then
    log_fail "$name -- error boundary or crash detected in snapshot"
    echo "    Snapshot excerpt:"
    echo "$snapshot" | grep -iE "Something went wrong|Error boundary|Unhandled error|Failed to render|Cannot read properties" | head -3 | sed 's/^/      /'
    return
  fi

  # Check for blank / empty content (snapshot under 100 chars likely means no content rendered)
  local snapshot_len="${#snapshot}"
  if [ "$snapshot_len" -lt 100 ]; then
    log_fail "$name -- snapshot too short ($snapshot_len chars), page may be blank"
    return
  fi

  # Check for success signal
  if echo "$snapshot" | grep -qF "$success_signal"; then
    log_pass "$name"
  else
    log_fail "$name -- success signal not found: \"$success_signal\""
    echo "    Snapshot length: $snapshot_len chars"
    echo "    First 5 lines of snapshot:"
    echo "$snapshot" | head -5 | sed 's/^/      /'
  fi
}

# --- Run checks ---
echo ""
echo "==> Running browser smoke checks"

if [ -n "$PREFIX" ]; then
  check_page "Dashboard" \
    "$BASE_URL/$PREFIX/dashboard" \
    "DASHBOARD"

  check_page "Agents list" \
    "$BASE_URL/$PREFIX/agents/all" \
    "New Agent"

  check_page "Morning Review" \
    "$BASE_URL/$PREFIX/morning-review" \
    "Morning Review" \
    "Failed to load morning review data"
else
  # No companies -- just verify the root doesn't crash
  check_page "Root (no companies)" \
    "$BASE_URL/" \
    "Paperclip"
fi

# --- Summary ---
TOTAL=$((PASS + FAIL))
echo ""
echo "==> Smoke summary: $PASS/$TOTAL pages passed"

if [ "$FAIL" -gt 0 ]; then
  echo -e "${RED}    $FAIL page(s) failed. Check output above for details.${RESET}"
  exit 1
fi

echo -e "${GREEN}    All pages passed.${RESET}"
exit 0
