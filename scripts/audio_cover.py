#!/usr/bin/env python3
"""يحسب تغطية الصوت لكل درس ويكتب data/audio.json — {lessonId: [موجود, المجموع]}."""
import json, os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAN = json.load(open(os.path.join(ROOT, 'data/manifest.json'), encoding='utf-8'))
LEDGER = os.path.join(ROOT, 'audio-ledger.json')

led = json.load(open(LEDGER, encoding='utf-8')) if os.path.exists(LEDGER) else {}
total = {}
for m in MAN:
    total[m['lesson']] = total.get(m['lesson'], 0) + 1
have = {}
for k in led:
    lid = k.rsplit('-s', 1)[0]
    have[lid] = have.get(lid, 0) + 1

out = {lid: [have.get(lid, 0), total[lid]] for lid in sorted(total)}
with open(os.path.join(ROOT, 'data/audio.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

done = sum(1 for v in out.values() if v[0] == v[1])
allh = sum(v[0] for v in out.values())
allt = sum(v[1] for v in out.values())
print('دروس مكتملة %d/%d · أسطر %d/%d (%.1f%%)' % (done, len(out), allh, allt, 100 * allh / allt))
