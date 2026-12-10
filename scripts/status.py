#!/usr/bin/env python3
"""حالة الصوت في موقع عادل: التغطية الكلية، ولكل مادة، وأي دروس بقيت."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAN = json.load(open(os.path.join(ROOT, 'data/manifest.json'), encoding='utf-8'))
LEDGER = os.path.join(ROOT, 'audio-ledger.json')
led = json.load(open(LEDGER, encoding='utf-8')) if os.path.exists(LEDGER) else {}

have = [m for m in MAN if m['id'] in led]
tot_dur = sum(led[m['id']]['dur'] for m in have)
print('التغطية: %d / %d سطرًا (%.1f%%)' % (len(have), len(MAN), 100.0 * len(have) / len(MAN)))
print('مدة الصوت: %.2f ساعة · الحجم: %.1f ميغا' % (tot_dur / 3600, sum(led[m['id']]['bytes'] for m in have) / 1048576))

by_acc = {}
for m in MAN:
    a = by_acc.setdefault(m['acc'], [0, 0])
    a[0] += 1
    if m['id'] in led:
        a[1] += 1
for acc, (t, h) in sorted(by_acc.items(), key=lambda kv: -kv[1][0]):
    print('  %-7s %4d/%4d  %5.1f%%' % (acc, h, t, 100.0 * h / t))

lessons = {}
for m in MAN:
    l = lessons.setdefault(m['lesson'], [0, 0])
    l[0] += 1
    if m['id'] in led:
        l[1] += 1
done = [k for k, v in lessons.items() if v[1] == v[0]]
print('دروس مكتملة الصوت: %d / %d' % (len(done), len(lessons)))
pending = sorted([(v[0] - v[1], k) for k, v in lessons.items() if v[1] < v[0]], reverse=True)[:8]
if pending:
    print('أكثر الدروس نقصًا:', ', '.join('%s (%d)' % (k, n) for n, k in pending))
