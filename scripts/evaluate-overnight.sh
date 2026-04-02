#!/bin/bash
# Overnight Evaluation: Compare hermes_local vs lmstudio_direct runs
# Usage: bash scripts/evaluate-overnight.sh
#
# Run this the morning after an overnight run to compare frameworks.
# Baseline data: .planning/baselines/2026-04-01-raw-runs.json

API="http://localhost:3100/api"
COMPANY_ID="0d95d5f0-4ccf-4d8f-bb92-2c409a20f264"
BASELINE=".planning/baselines/2026-04-01-raw-runs.json"

echo "=========================================="
echo "  Overnight Run Evaluation"
echo "  $(date)"
echo "=========================================="

# Agent ID to name mapping
AGENT_MAP='{"b9ecf192-f621-4629-9778-286beeff532d":"CEO","f022cc6f-1fd1-41e8-89a5-185a9b507615":"Chief of Staff","ccaa8135-ae46-435f-bac3-3ba02191c3cf":"CMO","6778e2d2-824c-43e1-b503-a8b74b432fac":"Content Writer","39405f69-96be-4bc2-b214-e4718f42238d":"Japanese QA","d1e0736f-535b-4680-97d7-58a7bf0f6be3":"Coaching Designer","7fb8f0be-94eb-4fa2-a92c-bd97f333f69a":"Founding Engineer"}'

# Fetch current runs
curl -s "$API/companies/$COMPANY_ID/heartbeat-runs?limit=200" > /tmp/tonight-runs.json 2>/dev/null

python3 << 'PYEOF'
import json, sys
from collections import defaultdict
from datetime import datetime, timedelta

agent_map = json.loads(''"$AGENT_MAP"'')

# Load tonight's runs
with open("/tmp/tonight-runs.json") as f:
    tonight = json.load(f)

# Load baseline
try:
    with open("'"$BASELINE"'") as f:
        baseline_runs = json.load(f)
except:
    baseline_runs = []
    print("WARNING: No baseline file found")

# Separate runs by adapter type
def classify_runs(runs):
    by_agent = defaultdict(lambda: {"completed": 0, "failed": 0, "other": 0, "errors": defaultdict(int), "durations": []})
    for r in runs:
        aid = r.get("agentId", "?")
        name = agent_map.get(aid, aid[:8])
        status = r.get("status", "?")
        if status == "completed":
            by_agent[name]["completed"] += 1
        elif status == "failed":
            by_agent[name]["failed"] += 1
            code = r.get("errorCode") or r.get("resultCode") or "unknown"
            by_agent[name]["errors"][code] += 1
        else:
            by_agent[name]["other"] += 1
        # Duration
        started = r.get("startedAt")
        finished = r.get("finishedAt")
        if started and finished:
            try:
                s = datetime.fromisoformat(started.replace("Z", "+00:00"))
                e = datetime.fromisoformat(finished.replace("Z", "+00:00"))
                by_agent[name]["durations"].append((e - s).total_seconds())
            except:
                pass
    return by_agent

# Classify
tonight_by_agent = classify_runs(tonight)
baseline_by_agent = classify_runs(baseline_runs)

# Find runs from last 12h only (tonight's hermes runs)
cutoff = datetime.utcnow() - timedelta(hours=12)
recent = [r for r in tonight if r.get("startedAt") and datetime.fromisoformat(r["startedAt"].replace("Z", "+00:00")) > cutoff]
recent_by_agent = classify_runs(recent)

print()
print("TONIGHT'S RUNS (last 12 hours)")
print("=" * 75)
print(f"{'Agent':25s} {'Total':>5s} {'OK':>4s} {'Fail':>5s} {'Rate':>6s} {'Avg Duration':>12s}")
print("-" * 75)
total_ok = 0
total_fail = 0
for name in sorted(recent_by_agent.keys()):
    info = recent_by_agent[name]
    total = info["completed"] + info["failed"] + info["other"]
    rate = round(info["completed"]/total*100, 1) if total > 0 else 0
    avg_dur = f"{sum(info['durations'])/len(info['durations']):.0f}s" if info["durations"] else "--"
    total_ok += info["completed"]
    total_fail += info["failed"]
    print(f"  {name:23s} {total:5d} {info['completed']:4d} {info['failed']:5d} {rate:5.1f}% {avg_dur:>12s}")
    for code, count in info["errors"].items():
        print(f"    {'':21s} -> {code}: {count}")

grand_total = total_ok + total_fail
grand_rate = round(total_ok/grand_total*100, 1) if grand_total > 0 else 0
print(f"  {'TOTAL':23s} {grand_total:5d} {total_ok:4d} {total_fail:5d} {grand_rate:5.1f}%")

# Error classification
print()
print("ERROR CLASSIFICATION")
print("=" * 75)
hardening_gaps = {"stuck_loop", "no_progress", "endpoint_repetition", "context_budget_abort"}
framework_errors = set()
all_errors = defaultdict(int)
for name, info in recent_by_agent.items():
    for code, count in info["errors"].items():
        all_errors[code] += count

if all_errors:
    print(f"  {'Error Code':30s} {'Count':>5s} {'Category':>20s}")
    print(f"  {'-'*60}")
    for code, count in sorted(all_errors.items(), key=lambda x: -x[1]):
        if code in hardening_gaps:
            cat = "HARDENING GAP"
        elif code.startswith("hermes") or code.startswith("lmstudio"):
            cat = "INFRASTRUCTURE"
        else:
            cat = "FRAMEWORK/OTHER"
        print(f"  {code:30s} {count:5d} {cat:>20s}")
else:
    print("  No errors recorded (either all succeeded or no runs yet)")

print()
print("If no runs appear above, the overnight heartbeats haven't fired yet.")
print("Check: are working hours enabled? Current time in working hours window?")

PYEOF

# Hermes memory check
echo ""
echo "HERMES MEMORY ACCUMULATION"
echo "=========================================="
for profile in ren-ceo ren-cos ren-cmo ren-cw ren-jqa ren-cd ren-fe; do
    dir="$HOME/.hermes/profiles/$profile"
    if [ -d "$dir" ]; then
        mem_size=$(wc -c < "$dir/memories/MEMORY.md" 2>/dev/null || echo "0")
        user_size=$(wc -c < "$dir/memories/USER.md" 2>/dev/null || echo "0")
        skill_count=$(ls "$dir/skills/" 2>/dev/null | wc -l | tr -d ' ')
        session_count=$(ls "$dir/sessions/" 2>/dev/null | wc -l | tr -d ' ')
        echo "  $profile: memory=${mem_size}b user=${user_size}b skills=$skill_count sessions=$session_count"
    fi
done

echo ""
echo "MANUAL CHECKLIST"
echo "=========================================="
echo "  [ ] Success rate: compare numbers above vs baseline"
echo "  [ ] New error types not seen before?"
echo "  [ ] Hardening gap errors (stuck_loop, no_progress) -- expected without our detectors"
echo "  [ ] Japanese text quality (CW, JQA) -- CJK normalization not available"
echo "  [ ] Paperclip API calls -- proper headers, body format?"
echo "  [ ] Memory growth -- did any agent learn something useful?"
echo "  [ ] Skill creation -- check ls ~/.hermes/profiles/ren-*/skills/"
echo "  [ ] Overall: framework-caused vs hardening-gap vs self-improvement signal?"
