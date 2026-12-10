#!/usr/bin/env python3
"""يبني الهيكل الساكن داخل index.html من data/subjects.json (قائمة الدروس قبل تحميل JS)."""
import json, re, os, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
subs = json.load(open(os.path.join(ROOT, 'data/subjects.json'), encoding='utf-8'))

parts = []
for s in subs:
    items = []
    for l in s['lessons']:
        title = re.sub(r'^الدرس\s*\d+\s*[:：]\s*', '', str(l['title']))
        items.append(
            '<li><a href="#/l/%s">%s <span class="sk">%s سطرًا</span></a></li>'
            % (l['id'], html.escape(title), l['lines']))
    parts.append(
        '<section class="sblk"><h3><a href="#/s/%s">%s</a> <span class="sc">%d درسًا</span></h3>'
        '<ul>%s</ul></section>' % (s['key'], html.escape(s['name']), len(s['lessons']), ''.join(items)))

block = ('<!-- STATIC-START -->\n'
         '<header class="topbar"><div class="wrap row">'
         '<a class="brand" href="#/"><span class="mark">ع</span><span>عادل</span></a>'
         '<div class="spacer"></div>'
         '<a class="iconbtn" href="#/">الرئيسية</a>'
         '</div></header>\n'
         '<main class="wrap" id="main" tabindex="-1">\n'
         '  <section class="hero"><h1>اسمَع الدرس، <em>سطرًا سطرًا</em>.</h1>\n'
         '  <p class="lead">المواد السبع كاملة: النص أمامك في سطر واحد كبير، والصوت يقرأ السطر نفسه، '
         'ثم يمضي وحده إلى الذي بعده. اختر درسًا من القائمة:</p></section>\n'
         '  <div class="sec-title"><h2>الدروس</h2><span class="ln"></span></div>\n'
         '  <div class="static-list">' + ''.join(parts) + '</div>\n'
         '</main>\n'
         '<!-- STATIC-END -->')

p = os.path.join(ROOT, 'index.html')
src = open(p, encoding='utf-8').read()
if '<!-- STATIC-START -->' in src:
    src = re.sub(r'<!-- STATIC-START -->.*?<!-- STATIC-END -->', block, src, flags=re.S)
else:
    src = src.replace('<div id="app"></div>', '<div id="app">\n' + block + '\n</div>')
open(p, 'w', encoding='utf-8').write(src)
print('index.html: %d بايت · %d مادة · %d درسًا' % (len(src), len(subs), sum(len(s['lessons']) for s in subs)))
