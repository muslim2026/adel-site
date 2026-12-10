# النشر (لا يُنفَّذ إلا بإذن عثمان)

الموقع مبني ومكتمل في هذا المستودع الخاص. النشر للزوار يحتاج مستودعًا عامًّا واحدًا (أو مستودعًا خاصًا مع Pages في خطة Enterprise).

## الخطوات (دقيقتان)

1. أنشئ مستودعًا عامًّا فارغًا، مثل `muslim2026/adel-site-public`.
2. أضفه إلى نطاق التوكن: Settings → Developer settings → Fine-grained tokens → `instinct-sites-push-2026-12` → Edit → Repository access → Only select repositories → أضف المستودع → Update.
3. من جذر المشروع:
   ```bash
   bash scripts/deploy_public.sh https://github.com/muslim2026/adel-site-public.git "نشر موقع عادل"
   ```
   يبني نسخة نظيفة (220 ميغا · 7,186 ملفًا · 7,101 صوتًا)، يفحص وجود كل ملفات الدروس، ويستبعد `manifest.json` و`index.tsv` وملفات الأسطر النصية.
4. Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)` → Save.
5. بعد دقيقة: `https://muslim2026.github.io/adel-site-public/`

## التحقق بعد النشر

```bash
B=https://muslim2026.github.io/adel-site-public
for u in "" assets/app.js data/subjects.json data/audio.json data/lessons/sarf-1.json audio/sarf-1/sarf-1-s1-l1.opus; do
  curl -s -o /dev/null -w "%{http_code} $u\n" "$B/$u"
done
```
كلها يجب أن تكون 200، و`data/manifest.json` يجب أن يكون 404.

## إيقاف النشر

اجعل المستودع خاصًّا (Settings → Change visibility). GitHub يعطّل Pages تلقائيًا؛ وقد يبقى كاش الشبكة يخدم نسخة قديمة لدقائق.
