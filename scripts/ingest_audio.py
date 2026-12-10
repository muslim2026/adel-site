#!/usr/bin/env python3
"""دمج دفعة صوتية في موقع عادل.

الاستعمال:
    python3 scripts/ingest_audio.py <archive.tar.gz|.zip> [<archive2> ...]

- يفكّ الأرشيف في مجلد مؤقت.
- يجد كل ملف .opus ويعتبر اسمه معرّف السطر (بلا امتداد).
- يتحقق أن المعرّف موجود في data/manifest.json، وأن الصيغة سليمة (ffprobe).
- ينقل الملف إلى audio/<lessonId>/<lineId>.opus.
- يحدّث audio-ledger.json (المدة، الحجم، md5) ويطبع تقريرًا.
"""
import json, os, sys, tarfile, zipfile, tempfile, shutil, subprocess, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAN = json.load(open(os.path.join(ROOT, 'data/manifest.json'), encoding='utf-8'))
BY_ID = {m['id']: m for m in MAN}
LEDGER = os.path.join(ROOT, 'audio-ledger.json')


def load_ledger():
    if os.path.exists(LEDGER):
        return json.load(open(LEDGER, encoding='utf-8'))
    return {}


def dur_of(path):
    try:
        out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size',
                              '-of', 'json', path], capture_output=True, text=True, timeout=60).stdout
        d = json.loads(out)['format']
        return float(d['duration']), int(d['size'])
    except Exception:
        return None, None


def md5_of(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def extract(archive, dest):
    if archive.endswith('.zip'):
        with zipfile.ZipFile(archive) as z:
            z.extractall(dest)
    else:
        with tarfile.open(archive) as t:
            for m in t.getmembers():
                # حماية من المسارات الخارجة
                if m.name.startswith('/') or '..' in m.name.split('/'):
                    continue
                t.extract(m, dest)


def main():
    if len(sys.argv) < 2:
        print('usage: ingest_audio.py <archive> [...]'); sys.exit(2)
    ledger = load_ledger()
    added, skipped, bad, extra, mism = [], [], [], [], []
    for archive in sys.argv[1:]:
        if not os.path.exists(archive):
            print('!! غير موجود:', archive); continue
        tmp = tempfile.mkdtemp(prefix='adel-in-')
        try:
            extract(archive, tmp)
            for dirpath, _, files in os.walk(tmp):
                for fn in files:
                    if not fn.lower().endswith('.opus'):
                        continue
                    lid = fn[:-5]
                    src = os.path.join(dirpath, fn)
                    m = BY_ID.get(lid)
                    if not m:
                        extra.append(fn); continue
                    folder = os.path.basename(dirpath)
                    if folder and folder != m['lesson'] and not folder.startswith('.'):
                        mism.append((fn, folder, m['lesson']))
                        continue
                    dur, size = dur_of(src)
                    if dur is None or size is None:
                        bad.append((fn, 'ffprobe فشل')); continue
                    if dur < 0.25 or dur > 90:
                        bad.append((fn, 'مدة غير معقولة %.2f ث' % dur)); continue
                    dst_dir = os.path.join(ROOT, 'audio', m['lesson'])
                    os.makedirs(dst_dir, exist_ok=True)
                    dst = os.path.join(dst_dir, fn)
                    if os.path.exists(dst) and ledger.get(lid, {}).get('md5') == md5_of(src):
                        skipped.append(fn); continue
                    shutil.move(src, dst)
                    ledger[lid] = {'lesson': m['lesson'], 'dur': round(dur, 3), 'bytes': size,
                                   'md5': md5_of(dst)}
                    added.append((lid, dur, size))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    json.dump(ledger, open(LEDGER, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True)
    total = len(MAN)
    have = len([m for m in MAN if m['id'] in ledger])
    total_dur = sum(v['dur'] for v in ledger.values())
    print('أُضيف: %d · مكرر: %d · ملفات لا تنتمي: %d · مجلد خاطئ: %d · تالف: %d' % (len(added), len(skipped), len(extra), len(mism), len(bad)))
    if extra[:10]:
        print('  أمثلة غير منتمية:', extra[:10])
    for fn, got, want in mism[:10]:
        print('  مجلد خاطئ:', fn, 'في', got, 'والصواب', want)
    for fn, why in bad[:10]:
        print('  تالف:', fn, why)
    print('الحصيلة: %d / %d سطرًا (%.1f%%) · مدة الصوت الكلية %.2f ساعة' % (have, total, 100.0 * have / total, total_dur / 3600))
    if added[:5]:
        print('  أول المضاف:', [(a[0], round(a[1], 2)) for a in added[:5]])


if __name__ == '__main__':
    main()
