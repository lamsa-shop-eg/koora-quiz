/* ============================================================
   كورة كويز — منطق اللعبة
   كل التقدم (نقاط، مستويات، مشتريات) محفوظ في localStorage
   ============================================================ */
(function () {
  'use strict';

  /* ---------- ثوابت ---------- */
  const KEY = 'kooraQuiz.v1';
  const LETTERS = ['أ', 'ب', 'ج', 'د'];

  const LEVELS = [
    { n: 1, name: 'الإحماء',      tier: 1 },
    { n: 2, name: 'الشوط الأول',  tier: 1 },
    { n: 3, name: 'نص المباراة',  tier: 2 },
    { n: 4, name: 'الضغط العالي', tier: 2 },
    { n: 5, name: 'ربع النهائي',  tier: 2 },
    { n: 6, name: 'نصف النهائي',  tier: 3 },
    { n: 7, name: 'النهائي',      tier: 3 },
    { n: 8, name: 'أساطير',       tier: 3 }
  ];
  const PER_LEVEL = 10;          // عدد الأسئلة في كل مستوى
  const PASS = 6;                // كام إجابة صح تفتح اللي بعده
  const ESCALATE_EVERY = 5;      // كل كام سؤال يصعّب

  const DIFF = {
    easy:   { off: -1, time: 6,  label: 'سهل' },
    medium: { off: 0,  time: 0,  label: 'متوسط' },
    hard:   { off: 1,  time: -3, label: 'صعب' }
  };
  const TIER = {
    1: { time: 22, pts: 100, label: 'سهل' },
    2: { time: 17, pts: 150, label: 'متوسط' },
    3: { time: 13, pts: 200, label: 'صعب' }
  };
  const CATS = { eg: 'مصري', eu: 'أوروبي وعالمي', mix: 'مختلط' };

  const SHOP = [
    { id: 'fifty',    name: '٥٠:٥٠',          icon: '✂️', price: 250, desc: 'يشيل إجابتين غلط من السؤال' },
    { id: 'time',     name: 'وقت زيادة',      icon: '⏱️', price: 200, desc: '+١٠ ثواني على السؤال الحالي' },
    { id: 'skip',     name: 'تخطي سؤال',      icon: '⏭️', price: 400, desc: 'تعدّي السؤال من غير ما تخسر نقاط' },
    { id: 'freeze',   name: 'تجميد الوقت',    icon: '🧊', price: 350, desc: 'يوقف العداد ٨ ثواني' },
    { id: 'audience', name: 'مساعدة الجمهور', icon: '📊', price: 500, desc: 'نِسَب تصويت الجمهور على الاختيارات' }
  ];

  /* ---------- أدوات ---------- */
  const AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const ar = (v) => String(v).replace(/\d/g, (d) => AR[+d]);
  const $ = (id) => document.getElementById(id);
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  /* ---------- الحفظ ---------- */
  const DEF = {
    v: 1, points: 0, earned: 0, unlocked: 1,
    levels: {}, powerups: { fifty: 0, time: 0, skip: 0, freeze: 0, audience: 0 },
    cat: 'mix', diff: 'medium', sound: true,
    used: [],           // أسئلة اتلعبت في الجولة الحالية (ممنوع تتكرر)
    modes: {}           // أحسن نتيجة لكل وضع من الأوضاع التانية
  };
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEF));
      const p = JSON.parse(raw) || {};
      return {
        ...DEF, ...p,
        levels: p.levels || {},
        powerups: { ...DEF.powerups, ...(p.powerups || {}) },
        used: Array.isArray(p.used) ? p.used : [],
        modes: p.modes || {}
      };
    } catch (e) { return JSON.parse(JSON.stringify(DEF)); }
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  /* ---------- صوت بسيط ---------- */
  let actx = null;
  function beep(freq, dur, type, gain) {
    if (!S.sound) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.value = gain == null ? 0.05 : gain;
      o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  const sfx = {
    ok: () => { beep(660, .12, 'triangle'); setTimeout(() => beep(990, .16, 'triangle'), 90); },
    no: () => beep(150, .3, 'sawtooth', .04),
    tap: () => beep(420, .06, 'square', .025),
    win: () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, .18, 'triangle'), i * 110)); }
  };

  /* ---------- تنقل الشاشات ---------- */
  let backTo = 'home';
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('is-active', s.id === 'scr-' + id));
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* ---------- توست + مودال ---------- */
  let toastT = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('show'), 2200);
  }
  function ask(title, text, okLabel, cancelLabel) {
    return new Promise((resolve) => {
      const m = $('modal');
      $('modal-title').textContent = title;
      $('modal-text').textContent = text;
      $('modal-ok').textContent = okLabel || 'تمام';
      $('modal-cancel').textContent = cancelLabel || 'إلغاء';
      m.hidden = false;
      const done = (v) => {
        m.hidden = true;
        $('modal-ok').onclick = null; $('modal-cancel').onclick = null;
        resolve(v);
      };
      $('modal-ok').onclick = () => done(true);
      $('modal-cancel').onclick = () => done(false);
    });
  }

  /* ---------- عرض النقاط ---------- */
  function paintPoints() {
    const v = ar(S.points);
    ['home-points', 'map-points', 'shop-points'].forEach((id) => {
      const el = $(id); if (el) el.querySelector('b').textContent = v;
    });
    const owned = SHOP.reduce((n, it) => n + (S.powerups[it.id] || 0), 0);
    const badge = $('shop-badge'); if (badge) badge.textContent = ar(owned);
  }

  /* ---------- الرئيسية ---------- */
  function paintHome() {
    document.querySelectorAll('#cat-chips .chip').forEach((b) => b.classList.toggle('on', b.dataset.cat === S.cat));
    document.querySelectorAll('#diff-row .diff').forEach((b) => b.classList.toggle('on', b.dataset.diff === S.diff));
    const lv = $('ms-level'); if (lv) lv.textContent = ar(S.unlocked);
    const pt = $('ms-points'); if (pt) pt.textContent = ar(S.points);
    const it = $('ms-items'); if (it) it.textContent = ar(SHOP.reduce((n, x) => n + (S.powerups[x.id] || 0), 0));
    paintPoints();
  }
  const catChips = $('cat-chips');
  if (catChips) catChips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    S.cat = b.dataset.cat; save(); paintHome(); sfx.tap();
  });
  const diffRow = $('diff-row');
  if (diffRow) diffRow.addEventListener('click', (e) => {
    const b = e.target.closest('.diff'); if (!b) return;
    S.diff = b.dataset.diff; save(); paintHome(); sfx.tap();
  });
  on('btn-play', () => { sfx.tap(); paintMap(); show('map'); });
  on('btn-shop-home', () => { backTo = 'home'; paintShop(); show('shop'); });
  on('btn-howto', () => ask(
    'إزاي تلعب؟',
    'اختار الدوري والصعوبة، وبعدين ادخل المستوى. كل مستوى ١٠ أسئلة، وكل ٥ أسئلة بيصعّبوا شوية. الإجابة الصح والسرعة بيدّوك نقاط، والنقاط بتشتري بيها مساعدات من المتجر. تخلص ٦ إجابات صح تفتح اللي بعده — ولو عايز تطلع بنفسك تقدر.',
    'فهمت', 'قفل'
  ));
  on('btn-reset', async () => {
    const ok = await ask('تصفير التقدم', 'هتمسح النقاط والمستويات والمشتريات كلها. متأكد؟', 'امسح', 'لأ');
    if (!ok) return;
    S = JSON.parse(JSON.stringify(DEF)); save(); paintHome(); toast('تم التصفير — يلا نبدأ من جديد');
  });

  /* ---------- خريطة المستويات ---------- */
  function paintMap() {
    $('map-sub').textContent = CATS[S.cat] + ' · ' + DIFF[S.diff].label;
    const grid = $('level-grid');
    grid.innerHTML = '';
    LEVELS.forEach((L) => {
      const rec = S.levels[L.n] || {};
      const open = L.n <= S.unlocked;
      const stars = rec.stars || 0;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'level-card ' + (open ? 'open' : 'locked');
      card.innerHTML =
        '<span class="num">' + ar(L.n) + '</span>' +
        '<span class="nm">' + L.name + '</span>' +
        '<span class="stars-sm">' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</span>' +
        '<span class="st">' + (open ? (rec.best ? 'أحسن نتيجة: ' + ar(rec.best) : 'لسه ما اتلعبتش') : 'مقفول') + '</span>' +
        (open ? '<span class="go">ابدأ ←</span>' : '<span class="lock">🔒</span>');
      card.onclick = () => {
        if (!open) { sfx.no(); toast('المستوى ده مقفول — خلّص اللي قبله الأول'); return; }
        startLevel(L.n);
      };
      grid.appendChild(card);
    });
    paintPoints();
  }

  /* ---------- اختيار الأسئلة ---------- */
  function bankFor(cat) {
    return (window.QUESTIONS || []).filter((q) => cat === 'mix' || q.cat === cat);
  }

  /* اختيار الأسئلة: ممنوع تكرار جوّه المستوى، وممنوع تكرار بين المستويات
     في نفس الجولة. البول بيتفضّى الأول، وبعدها بس بيبدأ يعيد من الأول. */
  function pickQuestions(cat, count, startTier) {
    const bank = bankFor(cat);
    const bankIds = new Set(bank.map((q) => q.id));
    let used = new Set((S.used || []).filter((id) => bankIds.has(id)));

    // لو الفاضي في البول أقل من عدد أسئلة المستوى، نبدأ جولة جديدة للوضع ده
    const fresh = bank.filter((q) => !used.has(q.id));
    if (fresh.length < count) {
      used = new Set();
      S.used = (S.used || []).filter((id) => !bankIds.has(id));
      toast('خلصنا أسئلة الجولة — بدأنا لفة جديدة 🔄');
    }

    const out = [];
    for (let i = 0; i < count; i++) {
      const tier = clamp(startTier + Math.floor(i / ESCALATE_EVERY), 1, 3);
      let pool = bank.filter((q) => q.d === tier && !used.has(q.id));
      if (!pool.length) pool = bank.filter((q) => !used.has(q.id));
      if (!pool.length) { used = new Set(); pool = bank; }
      const q = pool[Math.floor(Math.random() * pool.length)];
      used.add(q.id);
      S.used = Array.from(used);
      out.push({ q, tier });
    }
    save();
    return out;
  }

  /* ---------- حالة اللعب ---------- */
  let G = null;

  function startLevel(n) {
    const L = LEVELS.find((l) => l.n === n);
    const startTier = clamp(L.tier + DIFF[S.diff].off, 1, 3);
    const qs = pickQuestions(S.cat, PER_LEVEL, startTier);
    G = {
      level: n, qs, i: 0, correct: 0, score: 0, streak: 0,
      tierBoost: 0, locked: false, tLeft: 0, tTotal: 1, frozen: 0,
      timerId: null, usedThisQ: new Set(), done: false
    };
    show('quiz');
    renderQuestion();
  }

  function tierNow() {
    if (G.challenge) {
      const cur = G.qs[G.i];
      return clamp((cur && cur.tier) || 2, 1, 3);
    }
    const L = LEVELS.find((l) => l.n === G.level);
    if (!L) return 2;
    return clamp(L.tier + DIFF[S.diff].off + Math.floor(G.i / ESCALATE_EVERY) + G.tierBoost, 1, 3);
  }

  function renderQuestion() {
    const cur = G.qs[G.i];
    const q = cur.q;
    const tier = tierNow();
    const secs = Math.max(8, TIER[tier].time + DIFF[S.diff].time);

    G.locked = false;
    G.usedThisQ = new Set();
    G.frozen = 0;

    $('q-level').textContent = G.challenge ? 'تحدي الأصحاب' : ('المستوى ' + ar(G.level) + ' · ' + LEVELS[G.level - 1].name);
    $('q-count').textContent = 'سؤال ' + ar(G.i + 1) + ' من ' + ar(G.qs.length);
    $('q-score').textContent = ar(G.score);
    $('bar-progress').style.width = ((G.i) / G.qs.length * 100) + '%';
    $('q-tag').textContent = TIER[tier].label + ' · ' + ar(TIER[tier].pts) + ' نقطة';
    $('q-text').textContent = q.q;

    // خلط الاختيارات (أول إجابة في البنك هي الصح)
    const order = shuffle([0, 1, 2, 3]);
    G.order = order;
    G.correctIdx = order.indexOf(0);

    const box = $('q-options');
    box.innerHTML = '';
    order.forEach((srcIdx, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt';
      b.dataset.idx = i;
      b.innerHTML = '<span class="ltr">' + LETTERS[i] + '</span><span class="txt">' + q.a[srcIdx] + '</span>';
      b.onclick = () => answer(i, b);
      box.appendChild(b);
    });

    renderPowerups();
    startTimer(secs);
    if (G.i > 0 && G.i % ESCALATE_EVERY === 0) toast('🔥 الأسئلة صعّبت شوية');
  }

  /* ---------- العداد ---------- */
  function startTimer(sec) {
    clearInterval(G.timerId);
    G.tTotal = sec; G.tLeft = sec; G.frozen = 0;
    let last = performance.now();
    paintTimer();
    G.timerId = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (G.frozen > 0) { G.frozen = Math.max(0, G.frozen - dt); paintTimer(); return; }
      G.tLeft = Math.max(0, G.tLeft - dt);
      paintTimer();
      if (G.tLeft <= 0) { clearInterval(G.timerId); timeUp(); }
    }, 80);
  }
  function paintTimer() {
    const pct = G.tTotal ? (G.tLeft / G.tTotal) * 100 : 0;
    const bar = $('bar-timer');
    bar.style.width = pct + '%';
    $('timer-wrap').classList.toggle('low', G.tLeft <= 5 && G.frozen <= 0);
    $('timer-num').textContent = G.frozen > 0 ? '❄️ ' + ar(Math.ceil(G.frozen)) : ar(Math.ceil(G.tLeft)) + ' ث';
  }

  /* ---------- الإجابة ---------- */
  function lockOptions() {
    document.querySelectorAll('#q-options .opt').forEach((b) => b.classList.add('locked'));
  }
  function reveal() {
    const opts = document.querySelectorAll('#q-options .opt');
    opts.forEach((b, i) => {
      if (i === G.correctIdx) b.classList.add('correct');
      else if (!b.classList.contains('wrong')) b.classList.add('dim');
    });
  }

  function answer(i, btn) {
    if (G.locked || G.done) return;
    G.locked = true;
    clearInterval(G.timerId);

    const tier = tierNow();
    const ok = i === G.correctIdx;
    const opts = document.querySelectorAll('#q-options .opt');

    if (ok) {
      G.streak++;
      const base = TIER[tier].pts;
      const speed = Math.round(60 * (G.tLeft / G.tTotal));
      const streakBonus = Math.min(50, (G.streak - 1) * 10);
      const gain = base + speed + streakBonus;
      G.score += gain;
      G.correct++;
      btn.classList.add('correct');
      opts.forEach((b, k) => { if (k !== i) b.classList.add('dim'); });
      $('q-score').textContent = ar(G.score);
      toast('+' + ar(gain) + ' نقطة' + (G.streak > 1 ? ' · ' + ar(G.streak) + ' ورا بعض 🔥' : ''));
      sfx.ok();
      setTimeout(nextQuestion, 950);
    } else {
      G.streak = 0;
      btn.classList.add('wrong');
      reveal();
      sfx.no();
      setTimeout(nextQuestion, 1500);
    }
    lockOptions();
  }

  function timeUp() {
    if (G.locked || G.done) return;
    G.locked = true;
    G.streak = 0;
    reveal();
    sfx.no();
    toast('خلص الوقت ⏰');
    setTimeout(nextQuestion, 1400);
  }

  function nextQuestion() {
    if (!G || G.done) return;
    G.i++;
    if (G.i >= G.qs.length) endLevel();
    else renderQuestion();
  }

  /* ---------- المساعدات ---------- */
  function renderPowerups() {
    const box = $('powerups');
    box.innerHTML = '';
    SHOP.forEach((it) => {
      const n = S.powerups[it.id] || 0;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pu' + (n ? '' : ' empty') + (G.usedThisQ.has(it.id) ? ' used' : '');
      b.innerHTML = '<span class="cnt">' + ar(n) + '</span><span class="ic">' + it.icon + '</span><span>' + it.name + '</span>';
      b.onclick = () => usePowerup(it.id);
      box.appendChild(b);
    });
  }

  async function usePowerup(id) {
    if (!G || G.locked || G.done) return;
    if (G.usedThisQ.has(id)) return;
    const item = SHOP.find((x) => x.id === id);
    const owned = S.powerups[id] || 0;

    if (owned > 0) {
      S.powerups[id] = owned - 1;
    } else {
      if (S.points < item.price) {
        toast('محتاج ' + ar(item.price - S.points) + ' نقطة كمان عشان تشتري «' + item.name + '»');
        sfx.no();
        return;
      }
      const ok = await ask('تشتري ' + item.name + '؟', item.desc + '\nالسعر: ' + ar(item.price) + ' نقطة.', 'اشتري واستخدم', 'لأ');
      if (!ok) return;
      S.points -= item.price;
    }
    save(); paintPoints();
    applyPowerup(id);
    G.usedThisQ.add(id);
    renderPowerups();
  }

  function applyPowerup(id) {
    const opts = Array.from(document.querySelectorAll('#q-options .opt'));
    if (id === 'fifty') {
      const wrongs = opts.map((b, i) => i).filter((i) => i !== G.correctIdx);
      shuffle(wrongs).slice(0, 2).forEach((i) => { opts[i].classList.add('dim'); opts[i].classList.add('locked'); });
      toast('✂️ اتشالت إجابتين غلط');
      sfx.tap();
    } else if (id === 'time') {
      G.tLeft = Math.min(G.tTotal, G.tLeft + 10);
      paintTimer();
      toast('⏱️ +١٠ ثواني');
      sfx.tap();
    } else if (id === 'freeze') {
      G.frozen = 8;
      paintTimer();
      toast('🧊 الوقت متجمّد ٨ ثواني');
      sfx.tap();
    } else if (id === 'skip') {
      toast('⏭️ عدّينا السؤال');
      G.streak = 0;
      G.locked = true;
      clearInterval(G.timerId);
      setTimeout(nextQuestion, 450);
    } else if (id === 'audience') {
      const correctPct = 42 + Math.floor(Math.random() * 18);
      let rest = 100 - correctPct;
      const others = opts.map((b, i) => i).filter((i) => i !== G.correctIdx);
      const shares = others.map((_, k) => k === others.length - 1 ? rest : Math.floor(Math.random() * (rest * 0.7)));
      others.forEach((i, k) => { shares[k] = Math.min(shares[k], rest); rest -= shares[k]; });
      const pct = {};
      pct[G.correctIdx] = correctPct;
      others.forEach((i, k) => { pct[i] = shares[k]; });
      opts.forEach((b, i) => {
        if (b.querySelector('.pct')) return;
        const s = document.createElement('span');
        s.className = 'pct';
        s.textContent = ar(pct[i] || 0) + '٪';
        b.appendChild(s);
      });
      toast('📊 ده رأي الجمهور');
      sfx.tap();
    }
  }

  /* ---------- صعّب بنفسك ---------- */
  on('btn-harder', () => {
    if (!G || G.locked || G.done) return;
    if (G.tierBoost >= 2) { toast('الأسئلة وصلت لأصعب درجة خلاص 😅'); return; }
    G.tierBoost++;
    sfx.tap();
    toast('🔺 تمام — من السؤال الجاي أصعب');
  });

  /* ---------- خروج ---------- */
  on('btn-quit', async () => {
    if (!G) return;
    const ok = await ask('تخرج من المستوى؟', 'اللي جمعته في المستوى ده هيتلغي، والنقاط اللي في رصيدك مش هتتأثر.', 'اخرج', 'كمّل');
    if (!ok) return;
    G.done = true; clearInterval(G.timerId);
    paintMap(); show('map');
  });

  /* ---------- نهاية المستوى ---------- */
  function endLevel() {
    G.done = true;
    clearInterval(G.timerId);
    if (G.challenge) return endChallenge();
    const correct = G.correct, total = G.qs.length;
    const passed = correct >= PASS;
    const stars = correct === total ? 3 : correct >= 8 ? 2 : correct >= PASS ? 1 : 0;
    const bonus = passed ? 200 * G.level : 0;
    const perfect = correct === total ? 300 : 0;
    const totalPts = G.score + bonus + perfect;

    S.points += totalPts;
    S.earned += totalPts;

    const rec = S.levels[G.level] || { best: 0, stars: 0, clears: 0 };
    rec.best = Math.max(rec.best || 0, totalPts);
    rec.stars = Math.max(rec.stars || 0, stars);
    rec.clears = (rec.clears || 0) + 1;
    S.levels[G.level] = rec;

    if (passed && G.level + 1 > S.unlocked) S.unlocked = Math.min(LEVELS.length, G.level + 1);
    save();
    paintPoints();
    passed ? sfx.win() : sfx.no();

    // الشاشة
    $('res-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('res-title').textContent = correct === total ? 'مستوى كامل! 🏆'
      : passed ? 'عدّيت المستوى 🎉' : 'محاولة كويسة 💪';
    $('res-line').textContent = correct === total
      ? 'كل الإجابات صح. ده مستوى محترف بجد.'
      : passed ? 'كسبت ' + ar(correct) + ' من ' + ar(total) + '، والمستوى اللي بعده فتح.'
      : 'محتاج ' + ar(PASS) + ' إجابات صح عشان تفتح اللي بعده. جرّب تاني، أو اختار بنفسك تطلع.';
    $('res-correct').textContent = ar(correct) + '/' + ar(total);
    $('res-points').textContent = ar(totalPts);
    $('res-best').textContent = ar(rec.best);
    $('res-wallet').textContent = ar(S.points);

    const box = $('res-actions');
    box.innerHTML = '';
    const add = (label, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + cls; b.textContent = label;
      b.onclick = fn; box.appendChild(b);
    };
    const isLast = G.level >= LEVELS.length;
    const lvl = G.level;

    if (passed && !isLast) {
      add('اطلع للمستوى الأصعب ←', 'primary', () => startLevel(lvl + 1));
      add('أفضل هنا وألعب تاني', 'ghost', () => startLevel(lvl));
      add('المتجر 🛒', 'ghost', () => { backTo = 'result'; paintShop(); show('shop'); });
    } else if (passed && isLast) {
      add('أفضل وألعب تاني', 'primary', () => startLevel(lvl));
      add('المتجر 🛒', 'ghost', () => { backTo = 'result'; paintShop(); show('shop'); });
      add('الرئيسية', 'ghost', () => { paintHome(); show('home'); });
    } else {
      add('أفضل هنا وألعب تاني', 'primary', () => startLevel(lvl));
      if (!isLast) add('اطلع للمستوى الأصعب برضه', 'ghost', async () => {
        const ok = await ask('تطلع للمستوى الأصعب؟', 'المستوى اللي بعده بيتفتح تلقائي لو كسبت ' + ar(PASS) + ' صح. تحب تطلع بنفسك؟', 'أيوه اطلع', 'لأ أفضل');
        if (!ok) return;
        if (lvl + 1 > S.unlocked) { S.unlocked = Math.min(LEVELS.length, lvl + 1); save(); }
        startLevel(lvl + 1);
      });
      add('المتجر 🛒', 'ghost', () => { backTo = 'result'; paintShop(); show('shop'); });
    }
    show('result');
  }

  /* ---------- المتجر ---------- */
  function paintShop() {
    const grid = $('shop-grid');
    grid.innerHTML = '';
    SHOP.forEach((it) => {
      const n = S.powerups[it.id] || 0;
      const row = document.createElement('div');
      row.className = 'shop-item';
      row.innerHTML =
        '<span class="ic">' + it.icon + '</span>' +
        '<span class="body"><b>' + it.name + (n ? ' <span class="owned">· معاك ' + ar(n) + '</span>' : '') + '</b><small>' + it.desc + '</small></span>';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'buy';
      btn.innerHTML = ar(it.price) + '<small>🪙 نقطة</small>';
      btn.disabled = S.points < it.price;
      btn.onclick = () => {
        if (S.points < it.price) { sfx.no(); return; }
        S.points -= it.price;
        S.powerups[it.id] = (S.powerups[it.id] || 0) + 1;
        save(); paintPoints(); paintShop();
        sfx.ok();
        toast('اشتريت ' + it.name + ' ✅');
      };
      row.appendChild(btn);
      grid.appendChild(row);
    });
    paintPoints();
  }

  /* ---------- رجوع ---------- */
  document.querySelectorAll('[data-back]').forEach((b) => {
    b.onclick = () => {
      const t = b.dataset.back;
      if (t === 'home') { paintHome(); show('home'); }
      else if (t === 'back') {
        if (backTo === 'result' && G && G.done) { show('result'); }
        else { paintHome(); show('home'); }
      }
    };
  });


  /* ---------- تحدي الأصحاب ---------- */
  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffleRng(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function newSeed() {
    return Math.random().toString(36).slice(2, 8);
  }
  function challengeLink(seed, aScore, bScore) {
    const base = location.origin + location.pathname;
    let h = '#c=' + seed + '&s=' + aScore;
    if (bScore != null) h += '&b=' + bScore;
    return base + h;
  }
  function startChallenge(seed, otherScore) {
    seed = seed || newSeed();
    const rng = mulberry32(hashSeed(seed));
    const bank = (window.QUESTIONS || []).slice();
    // نفس الترتيب عند الاتنين لأن البذرة واحدة
    const pool = shuffleRng(bank, rng).slice(0, 10);
    G = {
      level: 0, qs: pool.map((q) => ({ q, tier: q.d })), i: 0, correct: 0, score: 0,
      streak: 0, tierBoost: 0, locked: false, tLeft: 0, tTotal: 1, frozen: 0,
      timerId: null, usedThisQ: new Set(), done: false,
      challenge: { seed, otherScore: otherScore == null ? null : otherScore }
    };
    show('quiz');
    renderQuestion();
  }
  function endChallenge() {
    const correct = G.correct, total = G.qs.length;
    const pts = G.score + correct * 50;
    S.points += pts; S.earned += pts; save(); paintPoints();
    const ch = G.challenge;
    const other = ch.otherScore;

    $('res-stars').textContent = '★'.repeat(correct >= 9 ? 3 : correct >= 7 ? 2 : correct >= 5 ? 1 : 0) +
                                 '☆'.repeat(3 - (correct >= 9 ? 3 : correct >= 7 ? 2 : correct >= 5 ? 1 : 0));
    $('res-title').textContent = other == null ? 'نتيجتك في التحدي' : 'نتيجة التحدي';
    $('res-correct').textContent = ar(correct) + '/' + ar(total);
    $('res-points').textContent = ar(pts);
    $('res-best').textContent = ar(other == null ? S.points : other);
    $('res-line').textContent = other == null
      ? 'ابعت اللينك لصاحبك، وهو هيلعب نفس الأسئلة بنفس الترتيب — من غير ما حد يشوف إجابات حد.'
      : (correct > other ? 'كسبت التحدي 🏆 (' + ar(correct) + ' ضد ' + ar(other) + ')'
        : correct === other ? 'تعادل (' + ar(correct) + ' لكل واحد)'
        : 'صاحبك كسب التحدي (' + ar(other) + ' ضد ' + ar(correct) + ')');
    $('res-wallet').textContent = ar(S.points);

    const box = $('res-actions');
    box.innerHTML = '';
    const add = (label, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + cls; b.textContent = label;
      b.onclick = fn; box.appendChild(b);
    };
    const link = other == null
      ? challengeLink(ch.seed, correct, null)
      : challengeLink(ch.seed, other, correct);
    add('📤 ابعت اللينك', 'primary', async () => {
      const txt = other == null
        ? 'تحدي كورة كويز — نفس الأسئلة للاتنين: ' + link
        : 'نتيجتي في تحدي كورة كويز: ' + ar(correct) + ' من ' + ar(total) + ' — العب انت كمان: ' + link;
      try {
        if (navigator.share) { await navigator.share({ text: txt }); return; }
        await navigator.clipboard.writeText(link);
        toast('اللينك اتنسخ — ابعته لصاحبك');
      } catch (e) { toast('انسخ اللينك من تحت'); }
    });
    add('تحدي جديد', 'ghost', () => startChallenge(newSeed(), null));
    add('الرئيسية', 'ghost', () => { paintHome(); show('home'); });
    show('result');
  }

  /* ---------- واجهة بسيطة للأوضاع التانية ---------- */
  window.KQ = {
    get state() { return S; },
    save, toast, ask, show, paintPoints, paintHome, sfx, ar, on, $, startChallenge, newSeed, challengeLink,
    addPoints(n) { S.points += n; S.earned += n; save(); paintPoints(); },
    modeBest(mode, v) {
      S.modes = S.modes || {};
      const cur = S.modes[mode] || 0;
      if (v > cur) { S.modes[mode] = v; save(); return true; }
      return false;
    }
  };

  /* ---------- تشغيل ---------- */
  paintHome();

  // أوفلاين: خدمة التخزين المؤقت
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
