#!/bin/sh
# 게임 모음을 뒤에서 켭니다. 이미 켜져 있으면 그대로 둡니다.
cd "$(dirname "$0")" || exit 1
curl -s -m 3 http://localhost:3333/healthz >/dev/null && { echo "이미 켜져 있어요: http://localhost:3333"; exit 0; }
mkdir -p logs
nohup node server.js >logs/hub.log 2>&1 </dev/null &
echo "켰어요: http://localhost:3333"
