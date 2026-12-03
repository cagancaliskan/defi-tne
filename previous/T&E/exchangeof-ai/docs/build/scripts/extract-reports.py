#!/usr/bin/env python3
"""Concatenate every agent result from a workflow journal into one markdown file (for `priorReports`)."""
import json, sys, re

journal, out = sys.argv[1], sys.argv[2]
labels = {}
parts = []
for line in open(journal):
    try:
        j = json.loads(line)
    except Exception:
        continue
    t = j.get('type')
    if t == 'started' and j.get('label') and j.get('agentId'):
        labels[j['agentId']] = j['label']
    if t == 'result':
        r = j.get('result')
        if r is None:
            continue
        label = labels.get(j.get('agentId'), '?')
        body = r if isinstance(r, str) else json.dumps(r, indent=2)
        parts.append((label, body))

with open(out, 'w') as f:
    for label, body in parts:
        f.write(f"\n\n<!-- ===== REPORT {label} ===== -->\n# Report from package {label}\n\n{body}\n")
print(f"{len(parts)} reports → {out}: " + ', '.join(l for l, _ in parts))
