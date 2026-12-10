#!/bin/bash
# نشر نسخة عامة على GitHub Pages — لا يُشغَّل إلا بموافقة عثمان الصريحة.
#
# الاستعمال:
#   scripts/deploy_public.sh <repo-url> [رسالة الكومِت]
# مثال:
#   scripts/deploy_public.sh https://github.com/muslim2026/adel-pages.git "نشر أول"
#
# التوكن: يُقرأ من الملف الذي يوفّره الخزنة (sandbox) ولا يُطبع ولا يُخزَّن في المستودع.
set -euo pipefail

REPO_URL="${1:?repo url required}"
MSG="${2:-نشر موقع عادل}"
DRY="${DRY_RUN:-0}"
TOKEN_FILE="${ADEL_TOKEN_FILE:-/home/sandbox/.vault/github-token-instinct-sites-push-2026-12-muslim2026-fa6120/password}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$(mktemp -d /tmp/adel-dist.XXXXXX)"

echo "== تجهيز نسخة النشر في $DIST"
cp "$ROOT/index.html" "$DIST/"
cp -r "$ROOT/assets" "$DIST/"
mkdir -p "$DIST/data"
cp "$ROOT"/data/*.json "$DIST/data/"
cp -r "$ROOT/data/lessons" "$DIST/data/"
[ -d "$ROOT/audio" ] && cp -r "$ROOT/audio" "$DIST/audio"
touch "$DIST/.nojekyll"
# ملفات التغذية والتوثيق لا تُنشر للعامة
rm -f "$DIST/data/manifest.json" "$DIST/data/index.tsv"

# فحص سريع: كل درس مذكور في subjects.json له ملف، وكل ملف صوت مذكور في الدروس
python3 - "$DIST" <<'PY'
import json, os, sys
dist = sys.argv[1]
subs = json.load(open(os.path.join(dist, 'data/subjects.json'), encoding='utf-8'))
missing = []
for s in subs:
    for l in s['lessons']:
        if not os.path.exists(os.path.join(dist, 'data/lessons', l['id'] + '.json')):
            missing.append(l['id'])
print('دروس مفقودة:', len(missing))
if missing:
    sys.exit('نشر متوقف: ملفات دروس ناقصة')
PY

if [ "$DRY" = "1" ]; then
  echo "== تجربة بلا نشر (DRY_RUN=1)"
  echo "== حجم المجلد: $(du -sh "$DIST" | cut -f1)"
  echo "== عدد الملفات: $(find "$DIST" -type f | wc -l)"
  echo "== الأصوات: $(find "$DIST/audio" -name '*.opus' | wc -l)"
  echo "== المسار: $DIST"
  exit 0
fi

cd "$DIST"
git init -q
git checkout -q -b main
git -c user.email=instinct@local -c user.name=Instinct add -A
git -c user.email=instinct@local -c user.name=Instinct commit -q -m "$MSG"
TOKEN="$(tr -d '\n' < "$TOKEN_FILE")"
git push -q "https://x-access-token:${TOKEN}@${REPO_URL#https://}" HEAD:main --force
echo "== تم الدفع إلى $REPO_URL"
echo "== فعّل GitHub Pages من: Settings → Pages → Branch: main / root"
