#!/usr/bin/env python3
"""تحقق من أمانة النصوص: إعادة تركيب أسطر كل قسم ومقارنتها بنص الفقرة الأصلي."""
import json, re, sys, unicodedata

ROOT = '/downloads/adel'
man = json.load(open(ROOT + '/data/manifest.json', encoding='utf-8'))
content = json.load(open(ROOT + '/data/content.json', encoding='utf-8'))
raw = json.load(open('/downloads/content_raw.json', encoding='utf-8'))

def norm(s):
    s = unicodedata.normalize('NFC', s)
    s = re.sub(r'[\u064B-\u0652\u0670\u0640]', '', s)
    s = re.sub(r'[«»"\'’‘\u200f\u200e]', '', s)
    s = re.sub(r'[\s\u00a0]+', ' ', s)
    s = s.replace('،', ',').replace('؛', ';').replace('؟', '?')
    return s.strip()

# أسطر كل قسم من السجل
by_sec = {}
for m in man:
    by_sec.setdefault((m['lesson'], m['section']), []).append(m['text'])

problems = 0
checked = 0
for d in raw:
    lid = d['deck'].replace('mat-', '')
    for si, s in enumerate(d['sections']):
        key = (lid, s['id'])
        lines = by_sec.get(key)
        if lines is None:
            print('!! قسم بلا أسطر:', key); problems += 1; continue
        joined = norm(' '.join(lines))
        orig = norm(' '.join(s['paras']))
        checked += 1
        if joined != orig:
            problems += 1
            # ابحث عن أول اختلاف
            i = 0
            while i < min(len(joined), len(orig)) and joined[i] == orig[i]:
                i += 1
            print('!! اختلاف في', key, 'عند', i)
            print('   الأصل :', orig[max(0, i - 40):i + 60])
            print('   الأسطر:', joined[max(0, i - 40):i + 60])

print('أقسام مفحوصة:', checked, '· إشكالات:', problems)

# فحص آثار HTML أو رموز غريبة
bad = []
for m in man:
    t = m['text']
    if re.search(r'<[a-zA-Z/]|&[a-z]+;|\{\{|\}\}|\bnull\b|\bundefined\b', t):
        bad.append((m['id'], t[:120]))
print('أسطر فيها آثار HTML/برمجة:', len(bad))
for b in bad[:10]:
    print('  ', b)
