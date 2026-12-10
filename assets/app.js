/* موقع عادل — منطق الواجهة */
(function () {
  'use strict';

  const LS = {
    get(k, d) { try { const v = localStorage.getItem('adel:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('adel:' + k, JSON.stringify(v)); } catch (e) {} }
  };

  const state = {
    subjects: null,
    lesson: null,
    si: 0,
    li: 0,
    playing: false,
    repeat: LS.get('repeat', false),
    autoplay: LS.get('autoplay', true),
    speed: LS.get('speed', 1),
    hideText: LS.get('hideText', false),
    fs: LS.get('fs', 30),
    theme: LS.get('theme', null),
    search: null,
    audio: null,
    missing: {},
    timer: null
  };

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- الثيم ---------- */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    state.theme = t;
    LS.set('theme', t);
    const m = $('meta[name=theme-color]');
    if (m) m.setAttribute('content', t === 'night' ? '#080D17' : '#F6F2E9');
  }
  function initTheme() {
    let t = state.theme;
    const q = new URLSearchParams(location.search).get('theme');
    if (q === 'day' || q === 'night') t = q;
    if (!t) t = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'day' : 'night';
    applyTheme(t);
  }

  /* ---------- أدوات النص ---------- */
  const AR_DIAC = /[\u064B-\u0652\u0670\u0640]/g;
  function norm(s) {
    return String(s).replace(AR_DIAC, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .toLowerCase();
  }
  // بعض المتصفحات تعطي Infinity لمدة أوبوس قبل التحميل الكامل؛ نعتمد المدة المحسوبة سلفًا كبديل
  function durOf(a) {
    if (a && isFinite(a.duration) && a.duration > 0) return a.duration;
    const d = a && parseFloat(a.dataset.dur || '');
    return isFinite(d) && d > 0 ? d : 0;
  }

  function fmt(t) {
    if (!isFinite(t)) return '0:00';
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* ---------- البيانات ---------- */
  const lessonCache = {};
  async function getSubjects() {
    if (!state.subjects) state.subjects = await (await fetch('data/subjects.json')).json();
    return state.subjects;
  }
  async function getAudioCover() {
    if (state.cover !== undefined) return state.cover;
    try { state.cover = await (await fetch('data/audio.json')).json(); }
    catch (e) { state.cover = null; }
    return state.cover;
  }
  async function subjectKeyFor(lessonId) {
    const subs = await getSubjects();
    const s = subs.find((x) => (x.lessons || []).some((l) => l.id === lessonId));
    return s ? s.key : null;
  }
  async function getExams(key) {
    if (!state.exams) state.exams = {};
    if (state.exams[key] !== undefined) return state.exams[key];
    try { state.exams[key] = await (await fetch('data/exams/' + key + '.json')).json(); }
    catch (e) { state.exams[key] = null; }
    return state.exams[key];
  }
  async function getLesson(id) {
    if (lessonCache[id]) return lessonCache[id];
    const r = await fetch('data/lessons/' + id + '.json');
    if (!r.ok) throw new Error('lesson');
    const d = await r.json();
    lessonCache[id] = d;
    return d;
  }

  /* ---------- التقدّم ---------- */
  function prog() { return LS.get('prog', {}); }
  function setProg(lessonId, si, li) {
    const p = prog();
    p[lessonId] = { s: si, l: li, t: Date.now() };
    LS.set('prog', p);
    LS.set('last', { id: lessonId, s: si, l: li, t: Date.now() });
  }
  function lessonProgress(L) {
    const p = prog()[L.id];
    if (!p) return 0;
    const total = L.sections.reduce((a, s) => a + s.lines.length, 0);
    let done = 0;
    for (let i = 0; i < p.s; i++) done += L.sections[i].lines.length;
    done += p.l;
    return total ? Math.min(1, done / total) : 0;
  }

  /* ---------- الرسم العام ---------- */
  const app = $('#app');
  const ICON = {
    play: '<svg class="ic" viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg class="ic" viewBox="0 0 24 24"><path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" stroke="none"/></svg>',
    prev: '<svg class="ic" viewBox="0 0 24 24"><path d="M18 5v14"/><path d="M5 5.5v13L15 12z" fill="currentColor" stroke="none"/></svg>',
    next: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 5v14"/><path d="M19 5.5v13L9 12z" fill="currentColor" stroke="none"/></svg>',
    repeat: '<svg class="ic" viewBox="0 0 24 24"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    eye: '<svg class="ic" viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeoff: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 6.2A9.7 9.7 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.3 4"/><path d="M6.5 7.8C3.7 9.7 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    search: '<svg class="ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>',
    sun: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>',
    moon: '<svg class="ic" viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>',
    menu: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    back: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    quiz: '<svg class="ic" viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M9 11l2 2 4-4"/></svg>',
    text: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 6h16M4 12h10M4 18h13"/></svg>',
    speed: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 20a8 8 0 1 1 8-8"/><path d="M12 12l4-4"/></svg>',
    help: '<svg class="ic" viewBox="0 0 24 24"><rect x="2" y="6.5" width="20" height="12" rx="3"/><path d="M6 10.5h.01M9.5 10.5h.01M13 10.5h.01M16.5 10.5h.01M8 14.5h8"/></svg>'
  };

  function topbar(backHref) {
    return `<header class="topbar"><div class="wrap row">
      ${backHref ? `<button class="iconbtn" data-nav="${backHref}" aria-label="رجوع">${ICON.back}</button>` : `<a class="brand" href="#/"><span class="mark">ع</span><span>عادل</span></a>`}
      <div class="spacer"></div>
      <button class="iconbtn" id="btnHelp" aria-label="اختصارات لوحة المفاتيح" title="اختصارات لوحة المفاتيح">${ICON.help}</button>
      <button class="iconbtn" id="btnSearch" aria-label="بحث">${ICON.search}</button>
      <button class="iconbtn" id="btnTheme" aria-label="الوضع الليلي">${state.theme === 'night' ? ICON.sun : ICON.moon}</button>
    </div></header>`;
  }

  function footer() {
    return `<footer class="site"><div class="wrap">
      <div class="fine">الغرض الوحيد من هذا الموقع تبسيط المواد للطلبة مع اقتراب الامتحانات، وهو لا يغني عن محاضرات الأساتذة لمن فاتته، ففي أوراق الأساتذة الأصلية فوائد قد تفوت هنا، مع خالص التحية والاحترام لجهود أساتذتنا طيلة السنة.</div>
    </div></footer>`;
  }

  /* ---------- الرئيسية ---------- */
  async function renderHome() {
    const subs = await getSubjects();
    const totalLines = subs.reduce((a, s) => a + s.line_count, 0);
    const totalLessons = subs.reduce((a, s) => a + s.lesson_count, 0);
    const last = LS.get('last', null);
    let resumeHtml = '';
    if (last) {
      try {
        const L = await getLesson(last.id);
        const sec = L.sections[last.s];
        resumeHtml = `<a class="resume" href="#/l/${L.id}/${last.s}/${last.l}">
          <span class="go">${ICON.play}</span>
          <span class="rb"><span class="k">تابع من حيث توقفت</span>
          <span class="t">${esc(L.subject)} · ${esc(L.title)}</span>
          <span class="k">${esc(sec ? sec.title : '')} — السطر ${last.l + 1}</span></span>
        </a>`;
      } catch (e) {}
    }
    const cover = (await getAudioCover()) || {};
    let covHtml = '';
    {
      const vals = Object.values(cover);
      const have = vals.reduce((a, v) => a + v[0], 0), tot = vals.reduce((a, v) => a + v[1], 0);
      const doneLessons = vals.filter(v => v[0] && v[0] >= v[1]).length;
      if (have && tot) {
        const pct = Math.round(1000 * have / tot) / 10;
        const full = have >= tot;
        const label = full ? 'الصوت كامل' : 'الصوت الجاهز';
        const value = full ? `${tot.toLocaleString('en-US')} سطرًا في ${doneLessons} درسًا` : `${have.toLocaleString('en-US')} من ${tot.toLocaleString('en-US')} سطرًا · ${doneLessons} درسًا كاملًا`;
        covHtml = `<div class="cov"><div class="covt"><span>${label}</span><span>${value}</span></div>
          <div class="covbar"><i style="width:${pct}%"></i></div></div>`;
      }
    }
    app.innerHTML = topbar() + `<main class="wrap">
      <section class="hero">
        <h1>اسمَع الدرس، <em>سطرًا سطرًا</em>.</h1>
        <p class="lead">المواد السبع كاملة: النص أمامك في سطر واحد كبير، والصوت يقرأ السطر نفسه، ثم يمضي وحده إلى الذي بعده. توقّف حيث شئت، وعُد من حيث توقفت.</p>
        <div class="stats">
          <span class="chip"><i class="dot"></i><b>${subs.length}</b> مواد</span>
          <span class="chip"><b>${totalLessons}</b> درسًا</span>
          <span class="chip"><b>${totalLines.toLocaleString('ar-EG')}</b> سطرًا مسموعًا</span>
          <span class="chip">حفظ الموضع · بحث · وضع ليلي</span>
        </div>
        ${covHtml}
        ${resumeHtml}
        <label class="searchbar">${ICON.search}<input id="homeSearch" type="search" placeholder="ابحث في كل الدروس والخطوط…" autocomplete="off"></label>
      </section>
      <div class="sec-title"><h2>المواد</h2><span class="ln"></span></div>
      <div class="grid" id="grid"></div>
      ${footer()}
    </main>`;
    const grid = $('#grid');
    for (const s of subs) {
      const card = el('a', 'scard');
      card.href = '#/s/' + s.key;
      card.style.setProperty('--hue', s.hue);
      const done = s.lessons.reduce((a, l) => a + (prog()[l.id] ? 1 : 0), 0);
      const pct = s.lesson_count ? Math.round(done / s.lesson_count * 100) : 0;
      card.innerHTML = `<span class="glyph">${esc(s.glyph)}</span>
        <h3>${esc(s.name)}</h3>
        <div class="meta">${esc(s.teacher || '')}</div>
        <div class="pct"><span>${s.lesson_count} درسًا · ${s.line_count.toLocaleString('ar-EG')} سطرًا</span><span>${pct}%</span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>`;
      grid.appendChild(card);
    }
    $('#homeSearch').addEventListener('focus', openSearch);
    $('#homeSearch').addEventListener('click', openSearch);
    wireCommon();
  }

  /* ---------- صفحة المادة ---------- */
  async function renderSubject(key) {
    const subs = await getSubjects();
    const s = subs.find(x => x.key === key);
    if (!s) return go('#/');
    app.innerHTML = topbar('#/') + `<main class="wrap" style="--hue:${s.hue}">
      <section class="subhead">
        <div class="crumb"><a href="#/">الرئيسية</a> / <span>${esc(s.name)}</span></div>
        <h1>${esc(s.name)}</h1>
        <div class="t2">${esc(s.teacher || '')} · ${s.lesson_count} درسًا · ${s.line_count.toLocaleString('ar-EG')} سطرًا مسموعًا</div>
        <button class="lbtn big" id="btnSubjAll" style="margin-top:14px">اسمع المادة كاملة</button>
      </section>
      <section class="examcard" id="examCard" hidden>
        <h2>الاختبارات النهائية للمادة</h2>
        <p class="t3">أسئلة تحليلية خياراتها متقاربة، ومع كل خيار بيان سبب صحته أو خطئه.</p>
        <div class="examlist" id="examList"></div>
      </section>
      <div class="lessons" id="lessons"></div>
      ${footer()}
    </main>`;
    const box = $('#lessons');
    const cover = (await getAudioCover()) || {};
    for (const l of s.lessons) {
      const row = el('a', 'lrow');
      row.href = '#/l/' + l.id;
      const p = prog()[l.id];
      const pct = p ? Math.round((p.l + 1) / Math.max(1, l.lines) * 100) : 0;
      const C = 2 * Math.PI * 23;
      const cleanTitle = String(l.title).replace(/^الدرس\s*\d+\s*[:：]\s*/, '');
      const cv = cover[l.id];
      const badge = !cv || !cv[0] ? '' : (cv[0] >= cv[1]
        ? '<span class="achip on" title="الصوت جاهز لكل أسطر الدرس">صوت كامل</span>'
        : `<span class="achip" title="الصوت جاهز لبعض الأسطر">صوت ${cv[0]}/${cv[1]}</span>`);
      row.innerHTML = `<span class="num">${l.n}</span>
        <span class="body"><b>${esc(cleanTitle)}</b><small>${l.sections} أقسام · ${l.lines} سطرًا${badge ? ' · ' + badge : ''}</small></span>
        <span class="progwrap"><svg class="prog ring" viewBox="0 0 56 56" width="56" height="56">
          <circle class="bg" cx="28" cy="28" r="23"></circle>
          <circle class="fg" cx="28" cy="28" r="23" stroke-dasharray="${C}" stroke-dashoffset="${C - C * pct / 100}"></circle>
        </svg><i>${pct}%</i></span>`;
      row.addEventListener('mouseenter', () => { if (!lessonCache[l.id]) getLesson(l.id).catch(() => {}); }, { once: true });
      box.appendChild(row);
    }
    (async () => {
      const ex = await getExams(s.key);
      if (!ex || !ex.finals || !ex.finals.length) return;
      const card = $('#examCard'), list = $('#examList');
      if (!card || !list) return;
      ex.finals.forEach((f) => {
        const row = el('div', 'examrow');
        row.innerHTML = `<span class="ek">${esc(f.kind)}</span><span class="eb"><b>${esc(f.title)}</b><small>${f.qs.length} سؤالًا</small></span><button class="lbtn">ابدأ</button>`;
        row.querySelector('button').onclick = () => openQuiz({ title: f.title + ' — اختبار ' + f.kind, q: f.qs });
        list.appendChild(row);
      });
      card.hidden = false;
    })();
    const sb = $('#btnSubjAll');
    if (sb) sb.onclick = () => {
      const first = s.lessons.find(l => cover[l.id] && cover[l.id][0]) || s.lessons[0];
      state.chain = 'all';
      state.chainPlay = true;
      go('#/l/' + first.id);
    };
    wireCommon();
  }

  /* ---------- المشغّل ---------- */
  async function renderPlayer(lessonId, si, li) {
    let L;
    try { L = await getLesson(lessonId); } catch (e) { return go('#/'); }
    state.lesson = L;
    const saved = prog()[lessonId];
    state.si = si != null ? +si : (saved ? saved.s : 0);
    state.li = li != null ? +li : (saved ? saved.l : 0);
    if (!L.sections[state.si]) state.si = 0;
    if (!L.sections[state.si].lines[state.li]) state.li = 0;
    const coverAll = (await getAudioCover()) || {};
    const cv = coverAll[L.id] || [0, 0];
    state.noAudioLesson = !cv[0];
    const coverNote = !cv[0]
      ? '<div class="anotebar" id="lessonAudioNote">الصوت لم يُولَّد لهذا الدرس بعد. يمكنك القراءة والاختبار الآن، وسيُضاف الصوت تباعًا.</div>'
      : (cv[0] < cv[1] ? `<div class="anotebar soft">الصوت جاهز لـ ${cv[0]} من ${cv[1]} سطرًا في هذا الدرس.</div>` : '');

    app.innerHTML = topbar('#/s/' + L.acc) + `<main class="wrap player" style="--hue:${L.hue}">
      <div class="phead">
        <div class="tt">
          <div class="k"><span class="tag">${esc(L.subject)}</span><span>الدرس ${L.n}</span></div>
          <h1>${esc(String(L.title).replace(/^الدرس\s*\d+\s*[:：]\s*/, ''))}</h1>
          <div class="sub" id="secTitle"></div>
        </div>
        <span class="linecount" id="lineCount" dir="ltr">1 / 1</span>
        <button class="iconbtn" id="btnDrawer" aria-label="الأقسام">${ICON.menu}</button>
      </div>
      ${coverNote}

      <div class="listenbar">
        <button class="lbtn" id="btnLessonAll">اسمع الدرس كاملًا</button>
        <button class="lbtn" id="btnSecAll">اسمع الجزء كاملًا</button>
        <span class="chainstate" id="chainState" hidden></span>
      </div>

      <div class="stage" id="stage">
        <div class="linewrap" id="lines"></div>
      </div>

      <div class="pbar" dir="ltr">
        <span class="audio-note" id="audioNote" dir="rtl" hidden>الصوت لم يجهز لهذا السطر بعد</span>
        <span class="t" id="tCur">0:00</span>
        <div class="rail" id="rail"><i></i></div>
        <span class="t" id="tDur">0:00</span>
      </div>

      <div class="controls">
        <button class="cbtn" id="btnPrev" aria-label="السطر السابق">${ICON.prev}</button>
        <button class="cbtn big" id="btnPlay" aria-label="تشغيل">${ICON.play}</button>
        <button class="cbtn" id="btnNext" aria-label="السطر التالي">${ICON.next}</button>
        <button class="cbtn" id="btnRepeat" aria-label="تكرار الجزء">${ICON.repeat}</button>
        <button class="cbtn" id="btnHide" aria-label="إخفاء النص">${ICON.eye}</button>
        <button class="cbtn" id="btnText" aria-label="نص القسم كاملًا">${ICON.text}</button>
        <button class="cbtn" id="btnSpeed" aria-label="السرعة"><span class="lbl">1×</span></button>
        <button class="cbtn" id="btnFont" aria-label="حجم الخط"><span class="lbl">A</span></button>
      </div>

      <div class="sections" id="chips"></div>
      <div class="transcript" id="transcript"></div>
      <div id="quizBox"></div>
      ${footer()}
    </main>
    <div class="drawer" id="drawer"><div class="backdrop" data-close-drawer></div>
      <div class="panel"><h4>أقسام الدرس</h4><div id="drawerList"></div>
        <h4 style="margin-top:22px">السرعة وحجم الخط</h4>
        <div class="drow" id="speedRow">
          <button class="dchip" data-speed="0.75">0.75×</button>
          <button class="dchip" data-speed="1">1×</button>
          <button class="dchip" data-speed="1.25">1.25×</button>
          <button class="dchip" data-speed="1.5">1.5×</button>
        </div>
        <div class="drow" id="fsRow" style="margin-top:8px">
          <button class="dchip" data-fs="26">صغير</button>
          <button class="dchip" data-fs="30">وسط</button>
          <button class="dchip" data-fs="34">كبير</button>
          <button class="dchip" data-fs="38">أكبر</button>
        </div>
      </div>
    </div>`;

    wirePlayer();
    paintSection();
    setLine(state.li, false);
    if (!cv[0]) { const bp = $('#btnPlay'); if (bp) { bp.disabled = true; bp.setAttribute('aria-disabled', 'true'); } }
    if (state.chainPlay) { state.chainPlay = false; state.playing = true; if (cv[0]) play(); }
  }

  function paintSection() {
    const L = state.lesson, sec = L.sections[state.si];
    $('#secTitle').textContent = sec.title;
    // chips
    const chips = $('#chips');
    chips.innerHTML = '';
    L.sections.forEach((s, i) => {
      const c = el('button', 'schip' + (i === state.si ? ' on' : ''));
      c.innerHTML = `<span class="n">${i + 1}</span>${esc(s.title.length > 26 ? s.title.slice(0, 26) + '…' : s.title)}`;
      c.onclick = () => { state.si = i; state.li = 0; paintSection(); setLine(0, state.playing); };
      chips.appendChild(c);
    });
    const on = chips.querySelector('.schip.on');
    if (on) {
      const cr = chips.getBoundingClientRect(), er = on.getBoundingClientRect();
      chips.scrollLeft += (er.left - cr.left) - (cr.width - er.width) / 2;
    }
    // drawer
    const dl = $('#drawerList');
    dl.innerHTML = '';
    L.sections.forEach((s, i) => {
      const b = el('button', 'ditem' + (i === state.si ? ' on' : ''));
      b.innerHTML = `<span class="dn">${i + 1}</span>${esc(s.title)}`;
      b.onclick = () => { state.si = i; state.li = 0; closeDrawer(); paintSection(); setLine(0, state.playing); };
      dl.appendChild(b);
    });
    // quiz
    const qb = $('#quizBox');
    qb.innerHTML = '';
    if (sec.quiz && sec.quiz.q && sec.quiz.q.length) {
      const d = el('div', 'quizcta');
      d.innerHTML = `<div class="qb"><b>اختبر نفسك</b><small>${sec.quiz.q.length} أسئلة على هذا القسم، مع تفسير كل جواب</small></div>
        <button class="btn">${ICON.quiz} ابدأ</button>`;
      d.querySelector('.btn').onclick = () => openQuiz(sec.quiz);
      qb.appendChild(d);
    }
    // أسئلة الدرس كاملة: أسئلة كل الأقسام + الاختبار النهائي للدرس
    (async () => {
      const sk = await subjectKeyFor(L.id);
      const ex = sk ? await getExams(sk) : null;
      const fin = ex && ex.lessonFinals ? ex.lessonFinals[L.id] : null;
      const applied = L.sections.reduce((a, x) => a + ((x.quiz && x.quiz.q) ? x.quiz.q.length : 0), 0);
      const total = applied + (fin ? fin.qs.length : 0);
      if (!total) return;
      if (!qb.isConnected || state.lesson !== L) return;
      const box = el('div', 'quizcta wide');
      box.innerHTML = `<div class="qb"><b>أسئلة الدرس كاملة</b><small>${total} سؤالًا: ${applied} على أقسام الدرس${fin ? ' + ' + fin.qs.length + ' في اختباره النهائي' : ''}، مع تفسير كل جواب</small></div>
        <button class="btn">${ICON.quiz} ابدأ</button>`;
      box.querySelector('.btn').onclick = () => {
        const qs = [];
        L.sections.forEach((x) => { if (x.quiz && x.quiz.q) x.quiz.q.forEach((q) => qs.push(q)); });
        if (fin) fin.qs.forEach((q) => qs.push(q));
        openQuiz({ title: 'أسئلة الدرس كاملة — ' + String(L.title).replace(/^الدرس\s*\d+\s*[:：]\s*/, ''), q: qs });
      };
      qb.appendChild(box);
    })();
  }

  function paintTranscript() {
    const t = $('#transcript');
    if (!t) return;
    const sec = state.lesson.sections[state.si];
    t.innerHTML = '';
    sec.lines.forEach((ln, i) => {
      const b = el('button', 'tline' + (i === state.li ? ' cur' : ''));
      b.textContent = ln.t;
      b.onclick = () => setLine(i, state.playing);
      t.appendChild(b);
    });
  }
  function scrollTranscript() {
    const t = $('#transcript'), c = $('#transcript .tline.cur');
    if (!t || !c) return;
    const cr = t.getBoundingClientRect(), er = c.getBoundingClientRect();
    t.scrollTop += (er.top - cr.top) - (cr.height - er.height) / 2;
  }

  function lineAudioUrl(L, si, li) {
    const sec = L.sections[si], ln = sec.lines[li];
    return 'audio/' + L.id + '/' + ln.id + '.opus';
  }

  function setLine(li, autoplay) {
    const L = state.lesson, sec = L.sections[state.si];
    state.li = Math.max(0, Math.min(sec.lines.length - 1, li));
    const wrap = $('#lines');
    const prev = sec.lines[state.li - 1], cur = sec.lines[state.li], next = sec.lines[state.li + 1];
    wrap.innerHTML =
      (prev ? `<div class="aline">${esc(prev.t)}</div>` : '') +
      `<div class="aline cur">${esc(cur.t)}</div>` +
      (next ? `<div class="aline">${esc(next.t)}</div>` : '');
    document.documentElement.style.setProperty('--fs', state.fs + 'px');
    setProg(L.id, state.si, state.li);
    updateRail();
    if ($('#transcript') && $('#transcript').classList.contains('open')) { paintTranscript(); scrollTranscript(); }
    loadAudio(autoplay);
    if (state.li === sec.lines.length - 1) { /* CTA stays visible */ }
  }

  function updateRail() {
    const L = state.lesson, sec = L.sections[state.si];
    const total = sec.lines.length;
    const pct = total <= 1 ? 0 : state.li / (total - 1) * 100;
    $('#rail').firstElementChild.style.width = pct + '%';
    $('#rail').title = 'السطر ' + (state.li + 1) + ' من ' + total;
    const lc = $('#lineCount');
    if (lc) lc.textContent = (state.li + 1) + ' / ' + total;
  }

  /* محرّك الصوت: عنصر لكل سطر، مع تحميل السطرين التاليين مسبقًا (تشغيل بلا فجوات) */
  const pool = new Map();
  state.keep = new Set();
  function audioFor(url) {
    let a = pool.get(url);
    if (!a) {
      a = new Audio();
      a.preload = 'auto';
      a.src = url;
      a.addEventListener('timeupdate', () => {
        if (a !== state.audio) return;
        const D = durOf(a);
        $('#tCur').textContent = fmt(a.currentTime);
        $('#tDur').textContent = D ? fmt(D) : '—';
        const p = D ? Math.min(1, a.currentTime / D) : 0;
        $('#rail').firstElementChild.style.width = (p * 100) + '%';
      });
      a.addEventListener('ended', () => { if (a === state.audio) onEnded(); });
      a.addEventListener('error', () => { if (a === state.audio) onAudioError(); });
      a.addEventListener('playing', () => { if (a === state.audio) prefetchAhead(); });
      pool.set(url, a);
      if (pool.size > 10) {
        for (const [k, v] of pool) {
          if (k !== url && v !== state.audio && !state.keep.has(k)) { v.pause(); v.removeAttribute('src'); pool.delete(k); break; }
        }
      }
    }
    return a;
  }

  function loadAudio(autoplay) {
    const L = state.lesson;
    const url = lineAudioUrl(L, state.si, state.li);
    if (state.audio) { try { state.audio.pause(); } catch (e) {} }
    clearTimeout(state.timer);
    const note = $('#audioNote'); if (note) note.hidden = true;
    $('#tCur').textContent = '0:00';
    $('#tDur').textContent = '0:00';
    if (state.missing[url]) { state.audio = null; onAudioError(); return; }
    const a = audioFor(url);
    const cur = L.sections[state.si].lines[state.li];
    if (cur && cur.d) a.dataset.dur = cur.d; else a.removeAttribute('data-dur');
    state.audio = a;
    a.playbackRate = state.speed;
    const D0 = durOf(a);
    if (D0) $('#tDur').textContent = fmt(D0);
    if (autoplay) play();
    else setPlayIcon(false);
    // تحميل الأسطر التالية مسبقًا فور بدء السطر الحالي
    prefetchAhead();
  }

  /* يجلب صوت الأسطر الثلاثة التالية (ويعبر إلى القسم التالي) قبل الحاجة إليه */
  function prefetchAhead() {
    const L = state.lesson;
    if (!L) return;
    const urls = [];
    let si = state.si, li = state.li;
    while (urls.length < 3 && si < L.sections.length) {
      const sec = L.sections[si];
      li++;
      if (li >= sec.lines.length) { si++; li = -1; continue; }
      const line = sec.lines[li];
      if (line) urls.push('audio/' + L.id + '/' + line.id + '.opus');
    }
    state.keep = new Set(urls);
    for (const u of urls) if (!state.missing[u]) audioFor(u);
  }

  function onAudioError() {
    const url = state.lesson ? lineAudioUrl(state.lesson, state.si, state.li) : null;
    if (url) state.missing[url] = true;
    setPlayIcon(false);
    const n = $('#audioNote'); if (n) n.hidden = !!state.noAudioLesson;
    if (state.autoplay && state.playing) {
      state.timer = setTimeout(() => advance(1), 1200);
    }
  }

  function play() {
    const a = state.audio;
    if (!a || !a.getAttribute('src')) return;
    state.playing = true;
    a.playbackRate = state.speed;
    const pr = a.play();
    if (pr && pr.catch) pr.catch(() => { setPlayIcon(false); });
    setPlayIcon(true);
  }
  function pause() { state.playing = false; if (state.audio) state.audio.pause(); setPlayIcon(false); clearTimeout(state.timer); }
  function toggle() { state.playing ? pause() : play(); }
  function setPlayIcon(on) {
    const b = $('#btnPlay');
    if (b) b.innerHTML = on ? ICON.pause : ICON.play;
  }
  function onEnded() {
    if (state.autoplay || state.chain) advance(1);
    else { state.playing = false; setPlayIcon(false); }
  }
  function advance(d) {
    const L = state.lesson, sec = L.sections[state.si];
    const ni = state.li + d;
    if (ni < 0) { if (state.si > 0) { state.si--; paintSection(); setLine(L.sections[state.si].lines.length - 1, state.playing); } return; }
    if (ni >= sec.lines.length) {
      if (state.repeat) { setLine(0, true); return; }
      if (state.si < L.sections.length - 1) { state.si++; paintSection(); setLine(0, true); }
      else chainNext(L);
      return;
    }
    setLine(ni, state.playing || d > 0 && state.autoplay);
  }

  /* نهاية الدرس: ننتقل إلى الدرس التالي في المادة نفسها إن كان التشغيل التتابعي مفعّلًا */
  async function chainNext(L) {
    const mode = state.chain || 'off';
    if (mode === 'off' || mode === 'section') { pause(); toast(mode === 'section' ? 'انتهى الجزء' : 'انتهى الدرس'); return; }
    if (mode === 'lesson') { pause(); toast('انتهى الدرس'); return; }
    try {
      const subs = await getSubjects();
      const sub = subs.find(x => x.lessons.some(l => l.id === L.id));
      const i = sub ? sub.lessons.findIndex(l => l.id === L.id) : -1;
      const cov = (await getAudioCover()) || {};
      const ok = id => cov[id] && cov[id][0];
      const nx = sub && i >= 0 ? sub.lessons[i + 1] : null;
      if (nx && ok(nx.id)) {
        toast('الدرس التالي: ' + String(nx.title).replace(/^الدرس\s*\d+\s*[:：]\s*/, ''));
        state.chainPlay = true;
        go('#/l/' + nx.id);
        return;
      }
      const si = subs.findIndex(x => x.key === (sub && sub.key));
      for (let k = si + 1; k < subs.length; k++) {
        const first = (subs[k].lessons || []).find(l => ok(l.id));
        if (first) {
          toast('المادة التالية: ' + subs[k].name);
          state.chainPlay = true;
          go('#/l/' + first.id);
          return;
        }
      }
      pause();
      toast('انتهت المواد');
    } catch (e) { pause(); toast('انتهى الدرس'); }
  }

  function setChain(mode) {
    state.chain = mode || 'off';
    const el = $('#chainState');
    if (el) {
      el.hidden = !mode;
      el.textContent = mode === 'all' ? 'تشغيل متصل: المادة كاملة' : mode === 'lesson' ? 'تشغيل متصل: الدرس كاملًا' : mode === 'section' ? 'تشغيل متصل: الجزء كاملًا' : '';
    }
  }
  function playWholeLesson() {
    setChain('lesson');
    state.si = 0; state.li = 0;
    paintSection(); setLine(0, true); play();
  }
  function playWholeSection() {
    setChain('section');
    setLine(0, true); play();
  }

  function wirePlayer() {
    $('#btnPlay').onclick = toggle;
    if ($('#btnLessonAll')) $('#btnLessonAll').onclick = playWholeLesson;
    if ($('#btnSecAll')) $('#btnSecAll').onclick = playWholeSection;
    setChain(state.chain && state.chain !== 'off' ? state.chain : null);
    $('#btnPrev').onclick = () => advance(-1);
    $('#btnNext').onclick = () => { const was = state.playing; state.playing = was; advance(1); };
    $('#btnRepeat').onclick = (e) => { state.repeat = !state.repeat; LS.set('repeat', state.repeat); e.currentTarget.classList.toggle('on', state.repeat); toast(state.repeat ? 'تكرار الجزء: مُفعّل' : 'تكرار الجزء: مُطفأ'); };
    $('#btnRepeat').classList.toggle('on', state.repeat);
    $('#btnHide').onclick = (e) => { state.hideText = !state.hideText; LS.set('hideText', state.hideText); document.documentElement.classList.toggle('hidetext', state.hideText); e.currentTarget.innerHTML = state.hideText ? ICON.eyeoff : ICON.eye; toast(state.hideText ? 'النص مخفي' : 'النص ظاهر'); };
    $('#btnHide').innerHTML = state.hideText ? ICON.eyeoff : ICON.eye;
    document.documentElement.classList.toggle('hidetext', state.hideText);
    const sp = $('#btnSpeed');
    const speeds = [1, 1.25, 1.5, 0.75];
    sp.querySelector('.lbl').textContent = state.speed + '×';
    sp.onclick = () => {
      state.speed = speeds[(speeds.indexOf(state.speed) + 1) % speeds.length];
      LS.set('speed', state.speed);
      sp.querySelector('.lbl').textContent = state.speed + '×';
      if (state.audio) state.audio.playbackRate = state.speed;
    };
    $('#btnFont').onclick = () => {
      const sizes = [26, 30, 34, 38, 22];
      state.fs = sizes[(sizes.indexOf(state.fs) + 1) % sizes.length];
      LS.set('fs', state.fs);
      document.documentElement.style.setProperty('--fs', state.fs + 'px');
    };
    $('#btnDrawer').onclick = () => { $('#drawer').classList.add('open'); markSettings(); };
    $$('#speedRow .dchip').forEach(b => b.onclick = () => { state.speed = parseFloat(b.dataset.speed); LS.set('speed', state.speed); if (state.audio) state.audio.playbackRate = state.speed; const l = $('#btnSpeed .lbl'); if (l) l.textContent = state.speed + '×'; markSettings(); });
    $$('#fsRow .dchip').forEach(b => b.onclick = () => { state.fs = parseInt(b.dataset.fs, 10); LS.set('fs', state.fs); document.documentElement.style.setProperty('--fs', state.fs + 'px'); markSettings(); });
    $('#btnText').onclick = (e) => {
      const t = $('#transcript');
      const open = t.classList.toggle('open');
      e.currentTarget.classList.toggle('on', open);
      if (open) { paintTranscript(); scrollTranscript(); }
    };
    $$('[data-close-drawer]').forEach(x => x.onclick = closeDrawer);
    $('#rail').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      const p = (e.clientX - r.left) / r.width;
      const sec = state.lesson.sections[state.si];
      setLine(Math.round(p * (sec.lines.length - 1)), state.playing);
    };
    document.addEventListener('keydown', keyHandler);
    wireCommon();
  }
  function markSettings() {
    $$('#speedRow .dchip').forEach(b => b.classList.toggle('on', parseFloat(b.dataset.speed) === state.speed));
    $$('#fsRow .dchip').forEach(b => b.classList.toggle('on', parseInt(b.dataset.fs, 10) === state.fs));
  }

  function closeDrawer() { const d = $('#drawer'); if (d) d.classList.remove('open'); }

  function keyHandler(e) {
    if (e.target.matches('input,textarea')) return;
    if (e.key === 'Escape') {
      const hm = $('.helpcard');
      if (hm) { hm.closest('.modal').remove(); return; }
    }
    if (!$('#btnPlay')) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); advance(1); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); advance(-1); }
    else if (e.key === 'r' || e.key === 'R') { $('#btnRepeat').click(); }
    else if (e.key === 'h' || e.key === 'H') { $('#btnHide').click(); }
    else if (e.key === 't' || e.key === 'T') { const b = $('#btnText'); if (b) b.click(); }
    else if (e.key === 's' || e.key === 'S') { openSearch(); }
    else if (e.key === 'n' || e.key === 'N') { const b = $('#btnTheme'); if (b) b.click(); }
    else if (e.key === '?') { e.preventDefault(); openHelp(); }
  }

  /* ---------- الاختبار ---------- */
  function openQuiz(quiz) {
    let i = 0, right = 0;
    const m = el('div', 'modal open');
    m.innerHTML = `<div class="backdrop" data-x></div><div class="card">
      <button class="iconbtn x" data-x aria-label="إغلاق">✕</button>
      <h3>اختبر نفسك</h3><div class="qsub">${esc(quiz.title || '')}</div>
      <div id="qbody"></div>
      <div class="qfoot"><button class="btn ghost" id="qNext">التالي</button><span class="qprog" id="qProg"></span></div>
    </div>`;
    document.body.appendChild(m);
    const body = $('#qbody', m);
    const render = () => {
      const q = quiz.q[i];
      body.innerHTML = `<div class="qtext">${esc(q.q)}</div><div class="opts" id="opts"></div>`;
      const opts = $('#opts', m);
      q.o.forEach((o, oi) => {
        const b = el('button', 'opt');
        b.innerHTML = esc(o);
        b.onclick = () => {
          if (b.dataset.done) return;
          $$('.opt', m).forEach((x, xi) => {
            x.dataset.done = '1';
            if (xi === q.a) { x.classList.add('ok'); if (q.w && q.w[xi]) x.insertAdjacentHTML('beforeend', `<span class="why">${esc(q.w[xi])}</span>`); }
            else if (xi === oi) { x.classList.add('no'); if (q.w && q.w[xi]) x.insertAdjacentHTML('beforeend', `<span class="why">${esc(q.w[xi])}</span>`); }
          });
          if (oi === q.a) right++;
        };
        opts.appendChild(b);
      });
      $('#qProg', m).textContent = 'السؤال ' + (i + 1) + ' من ' + quiz.q.length;
      $('#qNext', m).textContent = i + 1 === quiz.q.length ? 'إغلاق' : 'التالي';
    };
    $('#qNext', m).onclick = () => { if (i + 1 < quiz.q.length) { i++; render(); } else { m.remove(); toast('أجبت ' + right + ' من ' + quiz.q.length + ' إجابة صحيحة'); } };
    $$('[data-x]', m).forEach(x => x.onclick = () => m.remove());
    render();
  }

  /* ---------- البحث ---------- */
  function lessonMeta(id) {
    if (!state.meta) {
      state.meta = {};
      (state.subjects || []).forEach(s => (s.lessons || []).forEach(l => { state.meta[l.id] = { t: l.title, s: s.name, n: l.n }; }));
    }
    return state.meta[id] || { t: id, s: '', n: '' };
  }

  async function openSearch() {
    if ($('.search-overlay')) { $('.search-overlay').classList.add('open'); $('.search-overlay input').focus(); return; }
    const o = el('div', 'search-overlay open');
    o.innerHTML = `<div class="sbox">
      <div class="inp">${ICON.search}<input type="search" placeholder="ابحث في 7,101 سطرًا…" autocomplete="off"><button class="iconbtn" data-x aria-label="إغلاق">✕</button></div>
      <div class="results" id="results"><div class="nores">اكتب كلمة أو جملة…</div></div>
    </div>`;
    document.body.appendChild(o);
    const input = $('input', o);
    input.focus();
    $('[data-x]', o).onclick = () => o.classList.remove('open');
    o.addEventListener('click', e => { if (e.target === o) o.classList.remove('open'); });
    if (!state.search) state.search = await (await fetch('data/search.json')).json();
    await getSubjects();
    const results = $('#results', o);
    let t = null;
    input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const q = norm(input.value.trim());
        if (q.length < 2) { results.innerHTML = '<div class="nores">اكتب حرفين على الأقل…</div>'; return; }
        const hits = [];
        for (const r of state.search) {
          if (norm(r[4]).indexOf(q) >= 0) { hits.push(r); if (hits.length >= 40) break; }
        }
        if (!hits.length) { results.innerHTML = '<div class="nores">لا نتائج</div>'; return; }
        results.innerHTML = '';
        for (const h of hits) {
          const b = el('button', 'rrow');
          const txt = h[4];
          const idx = norm(txt).indexOf(q);
          let html = esc(txt);
          if (idx >= 0) {
            // highlight on original by finding approximate position
            html = esc(txt.slice(0, idx)) + '<mark>' + esc(txt.slice(idx, idx + input.value.trim().length)) + '</mark>' + esc(txt.slice(idx + input.value.trim().length));
          }
          b.innerHTML = `<span class="rt">${html}</span><span class="rm">${esc(lessonMeta(h[0]).s)} · الدرس ${lessonMeta(h[0]).n} · السطر ${h[3] + 1}</span>`;
          b.onclick = () => { o.classList.remove('open'); go('#/l/' + h[0] + '/' + h[2] + '/' + h[3]); };
          results.appendChild(b);
        }
      }, 140);
    });
  }

  /* ---------- اختصارات لوحة المفاتيح ---------- */
  function openHelp() {
    if ($('.helpcard')) { $('.modal').classList.add('open'); return; }
    const m = el('div', 'modal open');
    const rows = [
      ['مسافة', 'تشغيل / إيقاف'],
      ['→', 'السطر التالي'],
      ['←', 'السطر السابق'],
      ['R', 'تكرار السطر'],
      ['H', 'إخفاء النص / إظهاره'],
      ['T', 'نص القسم كاملًا'],
      ['S', 'بحث في كل الأسطر'],
      ['N', 'الوضع الليلي'],
      ['؟', 'هذه القائمة']
    ];
    m.innerHTML = `<div class="backdrop" data-x></div><div class="card helpcard">
      <button class="iconbtn x" data-x aria-label="إغلاق">✕</button>
      <h3>اختصارات لوحة المفاتيح</h3>
      <div class="qsub">تعمل في صفحة الدرس على الحاسوب.</div>
      <div class="keys">${rows.map(r => `<div><kbd>${esc(r[0])}</kbd><span>${esc(r[1])}</span></div>`).join('')}</div>
    </div>`;
    document.body.appendChild(m);
    $$('[data-x]', m).forEach(x => x.onclick = () => m.remove());
  }

  /* ---------- أدوات مشتركة ---------- */
  function wireCommon() {
    const b = $('#btnTheme');
    if (b) b.onclick = () => { applyTheme(state.theme === 'night' ? 'day' : 'night'); b.innerHTML = state.theme === 'night' ? ICON.sun : ICON.moon; };
    const s = $('#btnSearch');
    if (s) s.onclick = openSearch;
    const h = $('#btnHelp');
    if (h) h.onclick = openHelp;
    $$('[data-nav]').forEach(x => x.onclick = () => go(x.dataset.nav));
  }
  let toastT = null;
  function toast(msg) {
    let t = $('.toast');
    if (!t) { t = el('div', 'toast'); document.body.appendChild(t); }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 1800);
  }

  /* ---------- التوجيه ---------- */
  /* مواضع التمرير لكل صفحة، مع إدارة يدوية لاستعادة الموضع عند الرجوع */
  const scrollMem = new Map();
  let scrollT = 0;
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
  window.addEventListener('scroll', () => {
    const now = Date.now();
    if (now - scrollT < 150) return;
    scrollT = now;
    scrollMem.set(location.hash || '/', Math.round(window.scrollY));
  }, { passive: true });

  function go(h) {
    if (location.hash === h) route(); else location.hash = h;
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('popstate', () => { state.navBack = true; });

  async function route() {
    if (state.audio) { try { state.audio.pause(); } catch (e) {} state.audio = null; }
    state.playing = false;
    const h = location.hash.replace(/^#/, '') || '/';
    const p = h.split('/').filter(Boolean);
    const back = state.navBack;
    state.navBack = false;
    clearTimeout(window.__bootTimer);
    let out;
    if (!p.length) out = renderHome();
    else if (p[0] === 's' && p[1]) out = renderSubject(p[1]);
    else if (p[0] === 'l' && p[1]) out = renderPlayer(p[1], p[2], p[3]);
    else out = renderHome();
    await out;
    // أول تحميل: نترك التركيز كما هو حتى يصل أول Tab إلى رابط «تجاوز إلى المحتوى»
    if (state.firstRoute === undefined) state.firstRoute = false;
    else focusMain();
    // تنقل جديد يبدأ من الأعلى، والرجوع يستعيد موضع الصفحة السابقة
    const target = back ? (scrollMem.get(location.hash || '/') || 0) : 0;
    window.scrollTo(0, target);
    requestAnimationFrame(() => window.scrollTo(0, target));
  }

  /* نقل التركيز إلى المحتوى بعد كل تنقل، مع الإبقاء على موضع التمرير عند الرجوع */
  function focusMain() {
    const main = document.querySelector('main');
    if (!main) return;
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    try { main.focus({ preventScroll: true }); } catch (e) {}
  }

  /* خطّاف تشخيص للاختبار الآلي: حالة التشغيل وعنصر الصوت الحالي */
  window.__adel = { state, get audio() { return state.audio; } };

  route();
})();
