#!/bin/bash
# Ensure LM Studio loads qwen3-32b with 128K context
# Called at Paperclip server startup to prevent the 40K default

MODEL="qwen3-32b"
CONTEXT=131072
GPU="max"

if ! command -v lms &>/dev/null; then
  echo "[lmstudio] lms CLI not found -- skipping context check"
  exit 0
fi

# Check if model is loaded
CURRENT=$(lms ps 2>/dev/null | grep "$MODEL")
if [ -z "$CURRENT" ]; then
  echo "[lmstudio] $MODEL not loaded -- loading with ${CONTEXT} context"
  lms load "$MODEL" -c "$CONTEXT" --gpu "$GPU" 2>&1
  exit $?
fi

# Check current context length (SIZE field has a space like "34.83 GB" so context is field 6)
CURRENT_CTX=$(echo "$CURRENT" | awk '{print $6}')
if [ "$CURRENT_CTX" -lt "$CONTEXT" ] 2>/dev/null; then
  echo "[lmstudio] $MODEL loaded with ${CURRENT_CTX} context (need ${CONTEXT}) -- reloading"
  lms unload "$MODEL" 2>&1
  sleep 2
  lms load "$MODEL" -c "$CONTEXT" --gpu "$GPU" 2>&1
  exit $?
fi

echo "[lmstudio] $MODEL already loaded with ${CURRENT_CTX} context -- OK"
