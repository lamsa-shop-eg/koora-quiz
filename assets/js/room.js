/* ============================================================
   هاتريك — وضع «العب مع صحابك» (Firebase Realtime Database)
   الحكم بيفتح روم، اللاعيبة يدخلوا بلينك، وأول واحد يدوس الزرار
   الأحمر بيجاوب في مدة محددة. النتايج بتترتب في الآخر.
   ============================================================ */
(function () {
  'use strict';
  const K = window.KQ;
  if (!K || !window.KQ_FIREBASE) return;
  const $ = K.$, ar = K.ar, toast = K.toast, sfx = K.sfx;

  let db = null;
  let roomRef = null;
  let roomCode = null;
  let myId = null;
  let myName = '';
  let isHost = false;
  let unsub = [];
  let answerTimer = null;
  let hostTimer = null;
  let localState = null;

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }
  function makeCode() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let c = '';
    for (let i = 0; i < 5; i++) c += abc[Math.floor(Math.random() * abc.length)];
    return c;
  }
  function roomLink(code) {
    return location.origin + location.pathname + '#room=' + code;
  }
  let authReady = null;
  function ensureDb() {
    if (db) return db;
    firebase.initializeApp(window.KQ_FIREBASE);
    db = firebase.database();
    return db;
  }
  // دخول مجهول تلقائي (من غير أي شاشة تسجيل) — بيحدد uid لكل متصفح
  function ensureAuth() {
    ensureDb();
    if (authReady) return authReady;
    authReady = firebase.auth().signInAnonymously()
      .then((cred) => { myId = cred.user.uid; return myId; })
      .catch((e) => { authReady = null; throw e; });
    return authReady;
  }
  function stopListeners() {
    unsub.forEach((u) => { try { u(); } catch (e) {} });
    unsub = [];
    clearInterval(answerTimer);
    answerTimer = null;
    clearInterval(hostTimer);
    hostTimer = null;
  }

  /* ---------- واجهة ---------- */
  function shell(title, sub, bodyHtml) {
    $('room-title').textContent = title;
    $('room-sub').textContent = sub;
    $('room-body').innerHTML = bodyHtml;
    K.show('room');
  }

  /* ---------- إنشاء روم (الحكم) ---------- */
  function createRoom(hostName) {
    isHost = true;
    myName = hostName;
    roomCode = makeCode();
    ensureAuth().then(() => {
      roomRef = db.ref('rooms/' + roomCode);
      return roomRef.set({
        meta: { host: hostName, hostUid: myId, createdAt: Date.now(), state: 'lobby', secs: 20 }
      });
    }).then(() => {
      toast('الروم جاهزة: ' + roomCode);
      hostScreen();
      hostListen();
    }).catch((e) => {
      toast('مش عارف أعمل الروم: ' + e.message);
    });
  }

  function hostListen() {
    stopListeners();
    unsub.push(roomRef.on('value', (snap) => {
      const v = snap.val();
      localState = v;
      if (!v) { toast('الروم اتقفلت'); K.paintHome(); K.show('home'); return; }
      hostReferee(v);
      hostScreen(v);
    }));
    clearInterval(hostTimer);
    hostTimer = setInterval(() => {
      const v = localState;
      if (!v || !v.q || !v.buzz || !v.meta || v.meta.state !== 'buzzed') return;
      const left = v.q.secs * 1000 - (Date.now() - v.buzz.at);
      if (left <= 0) roomRef.update({ buzz: null, answers: null, 'meta/state': 'asking' });
    }, 600);
  }

  /* الحكم هو اللي بيحكم: يحوّل الحالة، ويحسب النقطة — مش اللاعب */
  function hostReferee(v) {
    if (!v || !v.meta || !v.q) return;
    const st = v.meta.state;
    const b = v.buzz;
    if (st === 'asking' && b && b.uid) {
      roomRef.child('meta/state').set('buzzed');
      return;
    }
    if (st === 'buzzed' && b && b.uid && v.answers && v.answers[b.uid]) {
      const ok = v.answers[b.uid].choice === v.q.answer;
      if (ok) roomRef.child('scores/' + b.uid).transaction((s) => (s || 0) + 1);
      roomRef.update({ buzz: null, answers: null, 'meta/state': 'asking' });
    }
  }

  function hostScreen(v) {
    v = v || localState || {};
    const players = v.players || {};
    const names = Object.keys(players).map((k) => players[k].name);
    const buzz = v.buzz;
    const scores = v.scores || {};
    const q = v.q;

    let body = '';
    body += '<div class="qcard room-code-card"><div class="qtag">كود الروم</div>' +
      '<div class="room-code">' + roomCode + '</div>' +
      '<button class="btn tiny wide" id="copy-link">📤 انسخ لينك الروم</button></div>';

    body += '<div class="qcard"><h2 class="mode-q">اللاعيبة (' + ar(names.length) + ')</h2>' +
      '<div class="player-chips">' + (names.length ? names.map((n) => '<span class="pchip">' + n + '</span>').join('') : '<span class="muted">لسه محدش دخل… ابعت اللينك</span>') + '</div></div>';

    if (v.meta && v.meta.state === 'buzzed' && buzz) {
      body += '<div class="qcard buzz-live"><h2 class="mode-q">🔔 ' + buzz.name + ' داس الأول!</h2>' +
        '<p class="clue-line">مستنيين إجابته…</p></div>';
    }

    if (q) {
      body += '<div class="qcard"><div class="qtag">السؤال الحالي</div><h2 class="mode-q">' + q.text + '</h2>' +
        '<div class="opts-mini">' + (q.options || []).map((o, i) => '<div class="opt-mini' + (i === q.answer ? ' right' : '') + '">' + o + '</div>').join('') + '</div></div>';
    }

    if (scores && Object.keys(scores).length) {
      body += '<div class="qcard"><h2 class="mode-q">النتايج</h2>' + scoreRows(players, scores) + '</div>';
    }

    if (v.meta && v.meta.state === 'ended') {
      body += '<div class="qcard"><h2 class="mode-q">خلصت الجولة</h2>' +
        '<button class="btn ghost wide" id="close-room">اقفل الروم وامسحه</button></div>';
    }

    body += '<div class="qcard"><h2 class="mode-q">اسأل سؤال</h2>' +
      '<button class="btn ghost wide" id="pick-bank">🎲 سؤال عشوائي من البنك</button>' +
      '<div class="custom-q"><input id="cq-text" placeholder="أو اكتب سؤالك" maxlength="200">' +
      '<input id="cq-o1" placeholder="اختيار ١"><input id="cq-o2" placeholder="اختيار ٢">' +
      '<input id="cq-o3" placeholder="اختيار ٣"><input id="cq-o4" placeholder="اختيار ٤">' +
      '<input id="cq-ans" type="number" min="1" max="4" placeholder="رقم الإجابة الصح (١–٤)"></div>' +
      '<div class="secs-row"><span>ثواني السؤال</span><input id="cq-secs" type="number" min="5" max="120" value="20"></div>' +
      '<button class="btn primary wide" id="ask-btn">اسأل ▶</button>' +
      '<button class="btn ghost wide" id="end-btn">إنهاء الروم وإظهار النتايج</button></div>';

    shell('الحكم', 'كود ' + roomCode, body);

    $('copy-link').onclick = async () => {
      try { await navigator.clipboard.writeText(roomLink(roomCode)); toast('اتنسخ — ابعته للاعيبة'); }
      catch (e) { toast(roomLink(roomCode)); }
    };
    $('pick-bank').onclick = () => {
      const bank = window.QUESTIONS || [];
      const q = bank[Math.floor(Math.random() * bank.length)];
      $('cq-text').value = q.q;
      $('cq-o1').value = q.a[0]; $('cq-o2').value = q.a[1];
      $('cq-o3').value = q.a[2]; $('cq-o4').value = q.a[3];
      $('cq-ans').value = '1';
    };
    $('ask-btn').onclick = askQuestion;
    const cr = $('close-room');
    if (cr) {
      let armed = false;
      cr.onclick = () => {
        if (!armed) { armed = true; cr.textContent = 'متأكد؟ دوس تاني عشان الروم تتمسح'; return; }
        cr.disabled = true;
        roomRef.remove().then(() => { toast('الروم اتقفلت'); K.paintHome(); K.show('home'); })
          .catch(() => { cr.disabled = false; toast('مش عارف أقفل الروم'); });
      };
    }
    $('end-btn').onclick = () => {
      roomRef.child('meta/state').set('ended');
      roomRef.child('meta/endedAt').set(Date.now());
    };
  }

  function scoreRows(players, scores) {
    const rows = Object.keys(players)
      .map((pid) => ({ name: players[pid].name, score: scores[pid] || 0 }))
      .sort((a, b) => b.score - a.score);
    return '<div class="score-list">' + rows.map((r, i) =>
      '<div class="score-row"><span class="rank">' + ar(i + 1) + '</span><span class="nm">' + r.name + '</span><b>' + ar(r.score) + '</b></div>').join('') + '</div>';
  }

  function askQuestion() {
    const text = ($('cq-text').value || '').trim();
    const options = [1, 2, 3, 4].map((i) => ($('cq-o' + i).value || '').trim());
    const answer = Math.max(0, Math.min(3, (parseInt($('cq-ans').value, 10) || 1) - 1));
    const secs = Math.max(5, Math.min(120, parseInt($('cq-secs').value, 10) || 20));
    if (!text || options.some((o) => !o)) { toast('اكمل السؤال والاختيارات الأربعة'); return; }
    roomRef.update({
      q: { text, options, answer, secs, n: Date.now() },
      buzz: null,
      answers: null,
      meta: { host: (localState && localState.meta.host) || myName, hostUid: myId, createdAt: (localState && localState.meta.createdAt) || Date.now(), state: 'asking', secs: secs }
    }).then(() => toast('السؤال اتفتح — مستنيين الـ buzz'));
  }

  /* ---------- الانضمام (لاعب) ---------- */
  function joinRoom(code, name) {
    isHost = false;
    roomCode = code.toUpperCase();
    myName = name;
    ensureAuth().then(() => {
      roomRef = db.ref('rooms/' + roomCode);
      return roomRef.child('players/' + myId).set({ name: name, joinedAt: Date.now() });
    }).then(() => { playerScreen(); playerListen(); })
      .catch(() => toast('مش عارف أدخل الروم — اتأكد من الكود'));
  }

  function playerListen() {
    stopListeners();
    unsub.push(roomRef.on('value', (snap) => {
      const v = snap.val();
      localState = v;
      if (!v) { toast('الروم اتقفلت'); K.paintHome(); K.show('home'); return; }
      playerScreen(v);
    }));
  }

  function playerScreen(v) {
    v = v || localState || {};
    const meta = v.meta || {};
    const q = v.q;
    const players = v.players || {};
    const scores = v.scores || {};
    const buzz = v.buzz;
    const me = players[myId] || {};

    if (meta.state === 'ended') {
      const rows = Object.keys(players).map((pid) => ({ name: players[pid].name, score: scores[pid] || 0, me: pid === myId }))
        .sort((a, b) => b.score - a.score);
      shell('النتايج', 'الروم ' + roomCode,
        '<div class="result-card"><div class="stars">🏆</div><h2>خلصت الجولة</h2>' +
        '<div class="score-list">' + rows.map((r, i) => '<div class="score-row' + (r.me ? ' me' : '') + '"><span class="rank">' + ar(i + 1) + '</span><span class="nm">' + r.name + (r.me ? ' (انت)' : '') + '</span><b>' + ar(r.score) + '</b></div>').join('') + '</div>' +
        '<div class="res-actions"><button class="btn primary" id="again2">روم تانية</button><button class="btn ghost" id="home4">الرئيسية</button></div></div>');
      $('again2').onclick = () => { K.paintHome(); K.show('home'); };
      $('home4').onclick = () => { K.paintHome(); K.show('home'); };
      return;
    }

    let body = '';
    body += '<div class="qcard"><div class="qtag">انت: ' + me.name + '</div>' +
      '<h2 class="mode-q">' + (q ? q.text : 'مستنيين الحكم يسأل…') + '</h2>' +
      (q ? '<div class="opts-mini">' + (q.options || []).map((o, i) => '<div class="opt-mini">' + o + '</div>').join('') + '</div>' : '') +
      '</div>';

    if (meta.state === 'asking' && q) {
      if (buzz) {
        body += '<div class="qcard buzz-live"><h2 class="mode-q">🔔 ' + buzz.name + ' داس الأول</h2><p class="clue-line">استنى دوره</p></div>';
      } else {
        body += '<button class="buzz-btn" id="buzz">دُوس!</button>';
      }
    }

    if (meta.state === 'buzzed' && buzz && buzz.uid === myId) {
      body += '<div class="qcard"><h2 class="mode-q">إجابتك؟ (' + ar(q.secs) + ' ثانية)</h2>' +
        '<div class="options" id="ans-opts">' + (q.options || []).map((o, i) =>
          '<button class="opt" data-i="' + i + '"><span class="ltr">' + ['أ', 'ب', 'ج', 'د'][i] + '</span><span class="txt">' + o + '</span></button>').join('') + '</div></div>';
      const startedAt = buzz.at;
      clearInterval(answerTimer);
      answerTimer = setInterval(() => {
        const left = Math.round((q.secs * 1000 - (Date.now() - startedAt)) / 1000);
        const el = $('ans-left');
        if (el) el.textContent = ar(Math.max(0, left)) + ' ث';
        if (left <= 0) {
          clearInterval(answerTimer);
          submitAnswer(-1);
        }
      }, 400);
    }

    if (meta.state === 'buzzed' && buzz && buzz.uid !== myId) {
      body += '<div class="qcard buzz-live"><h2 class="mode-q">🔔 ' + buzz.name + ' بيجاوب…</h2></div>';
    }

    body += '<div class="qcard"><h2 class="mode-q">النتايج</h2>' + scoreRows(players, scores) + '</div>';
    shell('لاعب', 'الروم ' + roomCode, body);

    const bz = $('buzz');
    if (bz) bz.onclick = () => {
      bz.disabled = true;
      roomRef.child('buzz').transaction((cur) => {
        if (cur) return; // حد سبقك
        return { uid: myId, name: myName, at: Date.now() };
      }).then(() => {
        sfx.tap();
      }).catch(() => toast('حصلت مشكلة في الاتصال'));
    };

    document.querySelectorAll('#ans-opts .opt').forEach((b) => {
      b.onclick = () => submitAnswer(+b.dataset.i);
    });
  }

  function submitAnswer(choice) {
    clearInterval(answerTimer);
    if (!localState || !localState.q) return;
    const q = localState.q;
    const ok = choice >= 0 && choice === q.answer;
    roomRef.child('answers/' + myId).set({ choice: choice }).then(() => {
      if (ok) { toast('صح! +١ نقطة ✅'); sfx.ok(); }
      else { toast(choice < 0 ? 'خلص الوقت ⏰' : 'غلط ❌'); sfx.no(); }
    }).catch(() => toast('حصلت مشكلة في الاتصال'));
  }

  /* ---------- شاشات الدخول ---------- */
  function openLobby(prefillCode) {
    const code = (prefillCode || '').toUpperCase();
    shell('العب مع صحابك', 'حكم ولا لاعب؟',
      '<div class="qcard"><h2 class="mode-q">ابدأ روم جديدة</h2>' +
      '<input id="host-name" placeholder="اسمك (الحكم)" maxlength="16">' +
      '<button class="btn primary wide" id="do-host">🎙 اعمل روم كحكم</button></div>' +
      '<div class="qcard"><h2 class="mode-q">دخول على روم</h2>' +
      '<input id="join-name" placeholder="اسمك" maxlength="16">' +
      '<input id="join-code" placeholder="كود الروم (٥ حروف)" maxlength="5" value="' + code + '">' +
      '<button class="btn ghost wide" id="do-join">👥 ادخل الروم</button></div>' +
      '<p class="foot">الحكم بيسأل ويشوف مين دوس الأول. أول واحد يدوس عنده مدة يجاوب فيها — صح = نقطة.</p>');

    $('do-host').onclick = () => {
      const n = ($('host-name').value || '').trim();
      if (n.length < 2) { toast('اكتب اسمك'); return; }
      createRoom(n.slice(0, 16));
    };
    $('do-join').onclick = () => {
      const n = ($('join-name').value || '').trim();
      const c = ($('join-code').value || '').trim().toUpperCase();
      if (n.length < 2) { toast('اكتب اسمك'); return; }
      if (!/^[A-Z0-9]{5}$/.test(c)) { toast('الكود ٥ حروف/أرقام'); return; }
      joinRoom(c, n.slice(0, 16));
    };
  }

  /* ---------- ربط ---------- */
  const btn = $('mode-party');
  if (btn) btn.onclick = () => { sfx.tap(); openLobby(''); };

  function fromHash() {
    const h = location.hash || '';
    if (h.indexOf('#room=') !== 0) return;
    const code = h.slice(6).toUpperCase();
    history.replaceState(null, '', location.pathname);
    if (!/^[A-Z0-9]{5}$/.test(code)) return;
    openLobby(code);
    const jc = $('join-code'); if (jc) jc.value = code;
    const jn = $('join-name'); if (jn) jn.focus();
  }
  fromHash();

  window.KQ.openRoomLobby = openLobby;
})();
