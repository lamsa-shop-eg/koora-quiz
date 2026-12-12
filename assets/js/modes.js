/* ============================================================
   كورة كويز — محرك الأوضاع التانية
   (خمّن اللاعب · الرقم الصعب · صح ولا غلط · مين مش زي التانيين ·
    خمّن الملعب · الميركاتو)
   ============================================================ */
(function () {
  'use strict';
  const K = window.KQ;
  if (!K) return;
  const $ = K.$, ar = K.ar, toast = K.toast, sfx = K.sfx;
  const S = () => K.state;

  const META = {
    player:  { t: 'خمّن اللاعب',        s: 'تلميحات بالتدريج — بدري = نقاط أكتر' },
    number:  { t: 'الرقم الصعب',        s: 'خمّن الرقم بـ«أعلى» و«أقل»' },
    tf:      { t: 'صح ولا غلط',         s: '١٠ ثواني للسؤال — غلطة واحدة تنهي الجولة' },
    odd:     { t: 'مين مش زي التانيين', s: '٣ بينتموا لحاجة واحدة' },
    stadium: { t: 'خمّن الملعب',        s: 'من النادي والمدينة والسعة' },
    market:  { t: 'الميركاتو',          s: 'مين راح فين وبكام' }
  };
  const LETTERS = ['أ', 'ب', 'ج', 'د'];
  let M = null;
  let tfTimer = null;

  /* ---------- أدوات ---------- */
  function shuffle(a) {
    const x = a.slice();
    for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
    return x;
  }
  function take(arr, n) { return shuffle(arr).slice(0, n); }
  function body(html) { $('mode-body').innerHTML = html; }
  function head() {
    return '<div class="mode-progress"><span>سؤال ' + ar(Math.min(M.i + 1, M.items.length)) + ' من ' + ar(M.items.length) + '</span>' +
           '<span class="m-pts">' + ar(M.score) + ' نقطة</span></div>';
  }
  function score() { $('mode-score').textContent = ar(M.score); }
  function next(delay) {
    setTimeout(() => {
      if (!M || M.done) return;
      M.i++;
      if (M.i >= M.items.length) finish(); else render();
    }, delay || 900);
  }

  /* ---------- بناء الجولات ---------- */
  function build(mode) {
    if (mode === 'player') {
      return take(window.PLAYERS, 8).map((p) => {
        const pool = shuffle(window.PLAYERS.filter((x) => x.name !== p.name)).slice(0, 3).map((x) => x.name);
        return { p, opts: shuffle([p.name].concat(pool)), shown: 1 };
      });
    }
    if (mode === 'number') return take(window.NUMBERS, 8).map((n) => ({ n }));
    if (mode === 'tf') return take(window.TF, 10).map((x) => ({ s: x.s, t: x.t }));
    if (mode === 'odd') return take(window.ODD, 8).map((x) => ({ items: x.items, odd: x.odd, why: x.why }));
    if (mode === 'stadium') {
      return take(window.STADIUMS, 8).map((s) => {
        const pool = shuffle(window.STADIUMS.filter((x) => x.name !== s.name)).slice(0, 3).map((x) => x.name);
        return { s, opts: shuffle([s.name].concat(pool)) };
      });
    }
    if (mode === 'market') {
      return take(window.TRANSFERS, 8).map((t) => {
        const pool = shuffle(window.TRANSFERS.filter((x) => x.to !== t.to)).map((x) => x.to)
          .filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
        return { t, opts: shuffle([t.to].concat(pool)) };
      });
    }
    return [];
  }

  /* ---------- التشغيل ---------- */
  function start(mode) {
    const meta = META[mode];
    $('mode-title').textContent = meta.t;
    $('mode-sub').textContent = meta.s;
    M = { mode, i: 0, score: 0, items: build(mode), done: false, tries: 0 };
    score();
    K.show('mode');
    render();
  }

  function render() {
    const it = M.items[M.i];
    M.tries = 0;
    if (M.mode === 'player') renderPlayer(it);
    else if (M.mode === 'number') renderNumber(it);
    else if (M.mode === 'tf') renderTF(it);
    else if (M.mode === 'odd') renderOdd(it);
    else if (M.mode === 'stadium') renderStadium(it);
    else if (M.mode === 'market') renderMarket(it);
  }

  function good(pts) { M.score += pts; score(); sfx.ok(); }
  function bad() { sfx.no(); }

  /* ---------- خمّن اللاعب ---------- */
  function renderPlayer(it) {
    const p = it.p;
    const clues = [['المركز', p.pos], ['البلد', p.country], ['الأندية', p.clubs], ['حقبة', p.era]];
    const pts = [100, 75, 50, 25][Math.min(3, it.shown - 1)];
    body(head() +
      '<div class="qcard">' +
        '<div class="qtag">' + ar(pts) + ' نقطة لو جاوبت دلوقتي</div>' +
        '<h2 class="mode-q">مين اللاعب ده؟</h2>' +
        '<ul class="clue-list">' + clues.map((c, i) =>
          i < it.shown
            ? '<li class="clue"><b>' + c[0] + ':</b> ' + c[1] + '</li>'
            : '<li class="clue locked">تلميح مقفول 🔒</li>').join('') + '</ul>' +
        (it.shown < 4 ? '<button class="btn tiny wide" id="more-clue">+ تلميح تاني</button>' : '') +
      '</div>' +
      '<div class="options" id="opts">' + it.opts.map((n, i) =>
        '<button class="opt" data-i="' + i + '"><span class="ltr">' + LETTERS[i] + '</span><span class="txt">' + n + '</span></button>').join('') + '</div>');

    const more = $('more-clue');
    if (more) more.onclick = () => { if (it.shown < 4) { it.shown++; renderPlayer(it); } };

    document.querySelectorAll('#opts .opt').forEach((b) => {
      b.onclick = () => {
        if (M.done) return;
        const name = it.opts[+b.dataset.i];
        document.querySelectorAll('#opts .opt').forEach((x) => x.classList.add('locked'));
        if (name === p.name) {
          b.classList.add('correct'); good(pts);
          toast('+' + ar(pts) + ' نقطة');
        } else {
          b.classList.add('wrong'); bad();
          document.querySelectorAll('#opts .opt').forEach((x) => { if (x.querySelector('.txt').textContent === p.name) x.classList.add('correct'); });
        }
        next(1100);
      };
    });
  }

  /* ---------- الرقم الصعب ---------- */
  function renderNumber(it) {
    const n = it.n;
    body(head() +
      '<div class="qcard">' +
        '<div class="qtag">رقم بين ٠ و' + ar(n.max) + '</div>' +
        '<h2 class="mode-q">' + n.q + '</h2>' +
        '<div class="num-display" id="num-display">؟</div>' +
        '<div class="num-ctrl">' +
          '<button class="nbtn" id="minus">−</button>' +
          '<input id="num-in" type="number" inputmode="numeric" value="0" min="0" max="' + n.max + '">' +
          '<button class="nbtn" id="plus">+</button>' +
        '</div>' +
        '<div class="hint-line" id="hint-line">اكتب رقمك واضغط تأكيد</div>' +
        '<button class="btn primary wide" id="num-ok">تأكيد</button>' +
        '<div class="tries" id="tries"></div>' +
      '</div>');

    const input = $('num-in'), disp = $('num-display');
    const sync = () => { disp.textContent = ar(input.value || '0'); };
    input.oninput = sync;
    $('plus').onclick = () => { input.value = Math.min(n.max, (+input.value || 0) + 1); sync(); };
    $('minus').onclick = () => { input.value = Math.max(0, (+input.value || 0) - 1); sync(); };
    $('num-ok').onclick = () => {
      if (M.done) return;
      const v = +input.value;
      if (v === n.a) {
        const pts = Math.max(20, 100 - M.tries * 20);
        good(pts);
        $('hint-line').textContent = 'صح! الإجابة ' + ar(n.a);
        $('num-ok').disabled = true;
        next(1100);
      } else {
        M.tries++;
        $('tries').innerHTML = '●'.repeat(M.tries) + '○'.repeat(Math.max(0, 5 - M.tries));
        $('hint-line').textContent = v < n.a ? 'أعلى ⬆️' : 'أقل ⬇️';
        bad();
        if (M.tries >= 5) {
          $('hint-line').textContent = 'الإجابة الصح: ' + ar(n.a);
          $('num-ok').disabled = true;
          next(1400);
        }
      }
    };
    $('tries').innerHTML = '○○○○○';
  }

  /* ---------- صح ولا غلط ---------- */
  function renderTF(it) {
    body(head() +
      '<div class="qcard">' +
        '<div class="qtag">صح ولا غلط · ١٠ ثواني</div>' +
        '<h2 class="mode-q">' + it.s + '</h2>' +
        '<div class="bar timer" id="tf-bar"><i></i></div>' +
        '<div class="tf-row">' +
          '<button class="btn tf-yes" id="tf-yes">صح ✓</button>' +
          '<button class="btn tf-no" id="tf-no">غلط ✗</button>' +
        '</div>' +
      '</div>');

    let left = 10;
    const fill = document.querySelector('#tf-bar i');
    clearInterval(tfTimer);
    tfTimer = setInterval(() => {
      left -= 0.1;
      fill.style.width = Math.max(0, (left / 10) * 100) + '%';
      if (left <= 0) {
        clearInterval(tfTimer);
        if (!M || M.done) return;
        $('tf-bar').classList.add('low');
        timeUpTF();
      }
    }, 100);

    const answer = (val) => {
      if (M.done) return;
      clearInterval(tfTimer);
      document.getElementById('tf-yes').disabled = true;
      document.getElementById('tf-no').disabled = true;
      if (val === it.t) { good(100); next(700); }
      else { bad(); endRound('غلطة واحدة كفاية — الجولة خلصت'); }
    };
    $('tf-yes').onclick = () => answer(true);
    $('tf-no').onclick = () => answer(false);
  }
  function timeUpTF() {
    if (M.done) return;
    endRound('خلص الوقت — الجولة خلصت');
  }
  function endRound(msg) {
    M.done = true;
    clearInterval(tfTimer);
    setTimeout(() => {
      const pts = M.score;
      K.addPoints(pts);
      const best = K.modeBest('tf', pts);
      body(
        '<div class="result-card">' +
          '<div class="stars">' + '★'.repeat(pts >= 800 ? 3 : pts >= 500 ? 2 : pts > 0 ? 1 : 0) + '</div>' +
          '<h2>خلصت الجولة</h2>' +
          '<p class="res-line">' + msg + '</p>' +
          '<div class="res-stats">' +
            '<div><b>' + ar(M.i + 1) + '</b><small>أسئلة</small></div>' +
            '<div><b>' + ar(pts) + '</b><small>نقاط الجولة</small></div>' +
            '<div><b>' + ar(best ? (S().modes.tf || 0) : (S().modes.tf || 0)) + '</b><small>أحسن نتيجة</small></div>' +
          '</div>' +
          '<div class="res-actions">' +
            '<button class="btn primary" id="again">العب تاني</button>' +
            '<button class="btn ghost" id="home2">الرئيسية</button>' +
          '</div>' +
        '</div>');
      $('again').onclick = () => start('tf');
      $('home2').onclick = () => { K.paintHome(); K.show('home'); };
    }, 700);
  }

  /* ---------- مين مش زي التانيين ---------- */
  function renderOdd(it) {
    body(head() +
      '<div class="qcard">' +
        '<h2 class="mode-q">مين مش زي التانيين؟</h2>' +
        '<div class="odd-grid">' + it.items.map((x, i) =>
          '<button class="odd-item" data-i="' + i + '">' + x + '</button>').join('') + '</div>' +
        '<div class="hint-line" id="why"></div>' +
      '</div>');
    document.querySelectorAll('.odd-item').forEach((b) => {
      b.onclick = () => {
        if (M.done) return;
        const i = +b.dataset.i;
        document.querySelectorAll('.odd-item').forEach((x) => x.classList.add('locked'));
        if (i === it.odd) {
          b.classList.add('correct'); good(100); toast('+١٠٠ نقطة');
        } else {
          b.classList.add('wrong'); bad();
          document.querySelectorAll('.odd-item')[it.odd].classList.add('correct');
        }
        $('why').textContent = it.why;
        next(1500);
      };
    });
  }

  /* ---------- خمّن الملعب ---------- */
  function renderStadium(it) {
    const s = it.s;
    body(head() +
      '<div class="qcard">' +
        '<div class="qtag">' + s.city + '</div>' +
        '<h2 class="mode-q">ملعب ' + s.club + '</h2>' +
        '<p class="clue-line">السعة: ' + s.cap + '</p>' +
      '</div>' +
      '<div class="options" id="opts">' + it.opts.map((n, i) =>
        '<button class="opt" data-i="' + i + '"><span class="ltr">' + LETTERS[i] + '</span><span class="txt">' + n + '</span></button>').join('') + '</div>');

    document.querySelectorAll('#opts .opt').forEach((b) => {
      b.onclick = () => {
        if (M.done) return;
        const name = it.opts[+b.dataset.i];
        document.querySelectorAll('#opts .opt').forEach((x) => x.classList.add('locked'));
        if (name === s.name) { b.classList.add('correct'); good(100); }
        else {
          b.classList.add('wrong'); bad();
          document.querySelectorAll('#opts .opt').forEach((x) => { if (x.querySelector('.txt').textContent === s.name) x.classList.add('correct'); });
        }
        next(1100);
      };
    });
  }

  /* ---------- الميركاتو ---------- */
  function renderMarket(it) {
    const t = it.t;
    body(head() +
      '<div class="qcard">' +
        '<div class="qtag">ميركاتو ' + ar(t.year) + '</div>' +
        '<h2 class="mode-q">' + t.player + ' مشي من ' + t.from + ' وراح فين؟</h2>' +
      '</div>' +
      '<div class="options" id="opts">' + it.opts.map((n, i) =>
        '<button class="opt" data-i="' + i + '"><span class="ltr">' + LETTERS[i] + '</span><span class="txt">' + n + '</span></button>').join('') + '</div>');

    document.querySelectorAll('#opts .opt').forEach((b) => {
      b.onclick = () => {
        if (M.done) return;
        const name = it.opts[+b.dataset.i];
        document.querySelectorAll('#opts .opt').forEach((x) => x.classList.add('locked'));
        if (name === t.to) { b.classList.add('correct'); good(100); toast('الصفقة كانت ' + t.fee); }
        else {
          b.classList.add('wrong'); bad();
          document.querySelectorAll('#opts .opt').forEach((x) => { if (x.querySelector('.txt').textContent === t.to) x.classList.add('correct'); });
        }
        next(1200);
      };
    });
  }

  /* ---------- نهاية الجولة ---------- */
  function finish() {
    M.done = true;
    const pts = M.score;
    K.addPoints(pts);
    const isBest = K.modeBest(M.mode, pts);
    const best = (S().modes || {})[M.mode] || 0;
    body(
      '<div class="result-card">' +
        '<div class="stars">' + '★'.repeat(pts >= 700 ? 3 : pts >= 400 ? 2 : pts > 0 ? 1 : 0) + '</div>' +
        '<h2>خلصت الجولة</h2>' +
        '<p class="res-line">' + (isBest ? 'أحسن نتيجة ليك في الوضع ده 🎉' : 'جرّب تاني وتكسب أكتر.') + '</p>' +
        '<div class="res-stats">' +
          '<div><b>' + ar(M.items.length) + '</b><small>أسئلة</small></div>' +
          '<div><b>' + ar(pts) + '</b><small>نقاط الجولة</small></div>' +
          '<div><b>' + ar(best) + '</b><small>أحسن نتيجة</small></div>' +
        '</div>' +
        '<div class="res-actions">' +
          '<button class="btn primary" id="again">العب تاني</button>' +
          '<button class="btn ghost" id="shop3">المتجر 🛒</button>' +
          '<button class="btn ghost" id="home3">الرئيسية</button>' +
        '</div>' +
        '<div class="wallet-line">رصيدك دلوقتي: <b>' + ar(S().points) + '</b> 🪙</div>' +
      '</div>');
    $('again').onclick = () => start(M.mode);
    $('shop3').onclick = () => { K.paintHome(); K.show('home'); };
    $('home3').onclick = () => { K.paintHome(); K.show('home'); };
    if (pts >= 700) sfx.win();
  }

  /* ---------- ربط الأزرار ---------- */
  document.querySelectorAll('#modes-grid .mode-card').forEach((b) => {
    b.onclick = () => { sfx.tap(); start(b.dataset.mode); };
  });
  const chBtn = $('mode-challenge');
  if (chBtn) chBtn.onclick = () => { sfx.tap(); K.startChallenge(K.newSeed(), null); };

  // لينك تحدي جاي من صاحب: #c=SEED&s=SCORE[&b=SCORE]
  function readChallenge() {
    const h = location.hash || '';
    if (h.indexOf('#c=') !== 0) return;
    const p = new URLSearchParams(h.slice(1));
    const seed = p.get('c'), s = p.get('s'), b = p.get('b');
    if (!seed) return;
    history.replaceState(null, '', location.pathname);
    const other = b != null ? +b : (s != null ? +s : null);
    K.ask('تحدي من صاحبك', other == null
      ? 'صاحبك بعتلك تحدي كورة كويز. هتلعب نفس الأسئلة بنفس الترتيب.'
      : 'صاحبك جاب ' + ar(other) + ' من ١٠. تحب تلعب نفس الأسئلة؟', 'يلا', 'بعدين')
      .then((ok) => { if (ok) K.startChallenge(seed, other); });
  }
  readChallenge();
  window.KQ.startMode = start;
})();
