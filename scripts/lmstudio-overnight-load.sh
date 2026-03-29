#!/usr/bin/env bash
# Overnight model loader -- ensures qwen3-32b-128k is loaded with 128K context
# Called by launchd at 22:00 via com.lmstudio.overnight-load.plist

export PATH="/opt/homebrew/bin:$PATH"
LMS="/Users/jasoneveraert/.lmstudio/bin/lms"
MODEL="qwen3-32b-128k"

echo "$(date): Overnight model load starting"

# Check if already loaded with correct context
CURRENT=$($LMS ps 2>&1)
if echo "$CURRENT" | grep -q "$MODEL.*131072"; then
  echo "Already loaded with 128K context. No action needed."
  exit 0
fi

# Unload any existing instances (prevents duplicate)
if echo "$CURRENT" | grep -q "qwen3"; then
  echo "Unloading existing instance(s)..."
  $LMS unload --all 2>&1
  sleep 2
fi

# Load with 128K context, 8 hour TTL (covers overnight window)
echo "Loading $MODEL with 128K context..."
$LMS load "$MODEL" -c 131072 --gpu max --ttl 28800 -y 2>&1

echo "$(date): Done"
$LMS ps 2>&1
