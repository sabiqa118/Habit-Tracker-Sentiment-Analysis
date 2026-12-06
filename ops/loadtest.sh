#!/usr/bin/env bash
# Load test with autocannon (needs Node). Run it against LOCAL Docker or a staging copy,
# not against production: it sends thousands of requests and would use your free quotas.
#
#   ops/loadtest.sh http://localhost:3000 http://localhost:8000
set -euo pipefail
WEB=${1:-http://localhost:3000}
ML=${2:-http://localhost:8000}
ac() { npx -y autocannon@8 "$@"; }

echo "== web: health (DB ping), habits, insights (cached) at 100 and 500 connections"
ac -c 100 -d 15 "$WEB/api/health"
ac -c 100 -d 15 "$WEB/api/habits"
ac -c 100 -d 15 "$WEB/api/insights"
ac -c 500 -d 15 "$WEB/api/insights"

echo "== ML service: uncached statistics and sentiment"
body=$(mktemp)
python3 - "$body" <<'PY'
import json, random, sys
from datetime import date, timedelta
random.seed(1); start = date(2026, 11, 1)
days = [{"day": str(start + timedelta(i)), "score": round(random.uniform(-1, 1), 3)} for i in range(30)]
habits = [{"id": f"h{k}", "name": f"Habit {k}", "logged": [d["day"] for d in days if random.random() < 0.5]} for k in range(3)]
json.dump({"days": days, "habits": habits}, open(sys.argv[1], "w"))
PY
ac -c 10 -d 15 -m POST -H content-type=application/json -i "$body" "$ML/insights"
ac -c 50 -d 15 -m POST -H content-type=application/json -b '{"text":"Great run this morning, but work was stressful."}' "$ML/analyze"
