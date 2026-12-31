// Экран «Дыхательная практика» (холотропное дыхание).
// Весь звук сеанса — один готовый файл audio/breath/session.mp3 (собирается tools/breathing/build.py):
// обычный аудиоплеер Telegram не глушит, когда экран гаснет или приложение свёрнуто.
// Картинка (солнце, «Вдох / Выдох», таймер задержки) берёт текущую секунду у плеера и смотрит
// в расписание breath/timeline.js — поэтому всегда идёт точно в такт голосу.
(function () {
  var TL = window.BREATH_TIMELINE;
  var $ = function (id) { return document.getElementById(id); };
  var openBtn = $('breathOpen'), screen = $('breathScreen');
  if (!TL || !openBtn || !screen) return;

  var tg = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData ? window.Telegram.WebApp : null;
  var els = {
    close: $('breathClose'), dots: $('breathDots').querySelectorAll('.br-dot'), round: $('breathRound'),
    subs: $('breathSubs'),
    sun: $('breathSun'), ring: $('breathRing'), ringFill: $('breathRingFill'),
    phase: $('breathPhase'), hint: $('breathHint'),
    start: $('breathStart'), go: $('breathGo'),
    player: $('breathPlayer'), prev: $('breathPrev'), play: $('breathPlay'), next: $('breathNext'),
    playIcon: $('breathPlayIcon'), playLabel: $('breathPlayLabel'),
    vibe: $('breathVibe'), goLabel: $('breathGoLabel'), cta: $('breathCtaText'), restart: $('breathRestart'),
  };
  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
  var ROUNDS = TL.rounds.length;
  var finishAt = TL.phases[TL.phases.length - 1].t;   // начало завершения — конец третьего раунда

  var audio = null, mode = 'ready', raf = 0, wakeLock = null, lastText = '';

  function haptic(kind) {
    try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(kind || 'light'); } catch (e) {}
  }

  // --- Вибрация в такт практике (можно выключить кнопкой справа вверху) ---
  // Лёгкий толчок на каждом вдохе, двойной — в начале раунда и задержки, тики на отсчёте «пять…один».
  // Работает, пока экран включён: в свёрнутом приложении телефон вибрацию не даёт.
  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function store(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch (e) {} }
  var VIBE_KEY = window.MneKey ? window.MneKey('breathVibe') : 'breathVibe';
  var vibeOn = load(VIBE_KEY) !== '0';
  function showVibe() { els.vibe.setAttribute('aria-pressed', vibeOn ? 'true' : 'false'); }
  showVibe();
  els.vibe.addEventListener('click', function () {
    vibeOn = !vibeOn; store(VIBE_KEY, vibeOn ? '1' : '0'); showVibe();
    if (vibeOn) buzz();
  });
  function buzz() {
    if (!vibeOn || document.hidden) return;
    try {
      if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
      else if (navigator.vibrate) navigator.vibrate(8);
    } catch (e) {}
  }
  function buzzTwice() { buzz(); setTimeout(buzz, 140); }
  var lastPhase = null, lastTick = -1;
  function vibeFor(p, t) {
    if (mode !== 'playing') { lastPhase = p; return; }
    if (p !== lastPhase) {
      var fresh = t - p.t < 0.6;   // после перемотки посреди фазы не жужжим
      lastPhase = p; lastTick = -1;
      if (!fresh) return;
      // Все толчки — «лёгкие», слабее щелчка линейки таймера в аффирмациях (там «средний»).
      // Важные моменты (раунд, задержка, вдох после неё, конец) отмечаем двойным толчком.
      if (p.type === 'inhale' && !p.last) buzz();
      else if (/^(inhale|round|hold|recover|finish)$/.test(p.type)) buzzTwice();
      return;
    }
    // Конец задержки: диктор считает «пять, четыре, три, два, один» по полторы секунды — тик на каждое число
    if (p.type === 'hold') {
      var j = Math.floor((t - (p.end - 7.5)) / 1.5);
      if (j >= 0 && j <= 4 && j !== lastTick) { lastTick = j; buzz(); }
    }
  }

  // --- Продолжить с места: помним, где остановились (на этом телефоне, 12 часов) ---
  var RESUME_KEY = window.MneKey ? window.MneKey('breathResume') : 'breathResume';
  var resumeAt = null, lastSave = 0, heardBefore = 0, credited = false;
  // При смене источника или продолжении после перезапуска played начинается заново.
  function heardSeconds() {
    var heard = heardBefore, ranges = audio && audio.played;
    if (ranges) {
      for (var i = 0; i < ranges.length; i++) {
        heard += Math.max(0, Math.min(finishAt, ranges.end(i)) - ranges.start(i));
      }
    }
    return Math.min(finishAt, heard);
  }
  function creditPractice() {
    if (credited || !window.Streak || audio.currentTime < finishAt) return;
    // Длительность трёх раундов без вступления. Кнопка раунда отступает на 0,6 с.
    if (heardSeconds() + 1 < finishAt - TL.rounds[0]) return;
    credited = true;
    window.Streak.markToday();
  }
  (function () {
    try {
      var r = JSON.parse(load(RESUME_KEY) || 'null');
      if (r && Number.isFinite(r.t) && r.t > 20 && r.t < finishAt && Date.now() - r.at < 12 * 3600e3) {
        resumeAt = r.t;
        if (Number.isFinite(r.heard)) heardBefore = Math.max(0, Math.min(r.heard, finishAt));
      }
    } catch (e) {}
  })();
  function saveSpot(force) {
    if (!audio || mode === 'ready' || mode === 'error' || pendingSeek !== null || !audio.readyState) return;
    var now = Date.now();
    if (!force && now - lastSave < 3000) return;
    lastSave = now;
    var t = audio.currentTime;
    store(RESUME_KEY, t > 20 && t < finishAt && !audio.ended ? JSON.stringify({ t: Math.round(t), at: now, heard: heardSeconds() }) : null);
  }
  function showResume() {
    var has = mode === 'ready' && resumeAt !== null;
    screen.classList.toggle('has-resume', has);
    els.restart.hidden = !has;
    els.goLabel.textContent = has ? 'Продолжить с ' + mmss(resumeAt) : 'Начать';
    els.cta.textContent = has ? 'Нажмите, чтобы продолжить' : 'Просто нажмите «Начать»';
  }

  // --- Звук скачивается в память телефона ЦЕЛИКОМ до старта ---
  // Если играть «потоком», телефон докачивает файл по ходу. Когда экран гаснет, система может
  // остановить докачку, и звук обрывается там, где кончилось скачанное (так было на 3-м раунде).
  // Поэтому сначала забираем весь файл (12 МБ), потом играем его из памяти — сеть больше не нужна.
  // Скачанный файл ещё и сохраняется в кэше: в следующий раз практика стартует сразу.
  var AUDIO_URL = 'audio/breath/session.mp3';
  var CACHE_NAME = 'breath-audio-' + TL.total;       // новый сеанс (другая длина) — новый кэш
  var loadState = 'idle', audioSrc = null;
  function setSrc(src) {
    if (audioSrc && audioSrc !== src && audioSrc.indexOf('blob:') === 0) URL.revokeObjectURL(audioSrc);
    audioSrc = src;
    ensureAudio();
    audio.src = src;
    audio.load();
  }
  // Скачалось. Если человек уже нажал «Начать» и слушает «потоком» — незаметно пересаживаем
  // плеер на скачанный файл с той же секунды, дальше сеть не нужна.
  function finishLoad(src) {
    loadState = 'ready';
    if (audioSrc === src) return;
    if (!audioSrc) { setSrc(src); return; }
    var wasPlaying = mode === 'playing' && !audio.paused;
    if (pendingSeek === null) pendingSeek = audio.currentTime;
    heardBefore = heardSeconds();
    swapping = true;
    setSrc(src);
    if (wasPlaying) startAudio();
    setTimeout(function () { swapping = false; }, 1500);
  }
  var swapping = false;
  function preloadAudio(refresh) {
    if (loadState !== 'idle') return;
    loadState = 'loading';
    var cache = null;
    var openCache = window.caches ? caches.open(CACHE_NAME).then(function (c) { cache = c; return refresh ? null : c.match(AUDIO_URL); }).catch(function () { return null; }) : Promise.resolve(null);
    openCache.then(function (hit) {
      if (hit) return hit.blob();
      return fetch(AUDIO_URL).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.blob();
      }).then(function (blob) {
        if (cache) {
          cache.put(AUDIO_URL, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } })).catch(function () {});
          // старые версии сеанса из кэша убираем, чтобы не занимали место
          caches.keys().then(function (ks) { ks.forEach(function (k) { if (/^breath-audio-/.test(k) && k !== CACHE_NAME) caches.delete(k); }); }).catch(function () {});
        }
        return blob;
      });
    }).then(function (blob) {
      finishLoad(URL.createObjectURL(blob));
    }).catch(function () {
      // Не вышло скачать целиком (нет памяти, старый телефон) — играем как раньше, потоком
      finishLoad(AUDIO_URL);
    });
  }

  function ensureAudio() {
    if (audio) return;
    audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    audio.addEventListener('ended', function () {
      creditPractice();
      store(RESUME_KEY, null);
      setMode('done');
    });
    audio.addEventListener('error', function () {
      if (audio.error && mode === 'playing') playbackError();
    });
    // timeupdate приходит и в фоне (когда экран погас) — так место сохраняется всегда
    audio.addEventListener('timeupdate', function () {
      if (mode !== 'playing') return;
      creditPractice();
      saveSpot(false);
    });
    audio.addEventListener('loadedmetadata', function () {
      if (pendingSeek !== null) { audio.currentTime = pendingSeek; pendingSeek = null; }
    });
    // Пауза могла прийти «снаружи» (наушники, экран блокировки) — показываем её на экране
    audio.addEventListener('pause', function () {
      if (mode === 'playing' && !audio.ended && !swapping && audio.paused) {
        if (audio.error) playbackError(); else setMode('paused');
      }
    });
    audio.addEventListener('play', function () { if (!audio.paused && mode === 'paused') setMode('playing'); });
  }

  // --- Экран блокировки: название и кнопки плеера ---
  // Только на iPhone, как и у аффирмаций: на Android в Telegram системные команды мешают.
  // Кнопки «вперёд/назад» на экране блокировки листают раунды, а не фразы аффирмаций.
  function setupMediaSession() {
    var media = window.AffirmApp && window.AffirmApp.media;
    if (!media) return;
    try {
      media.metadata = new MediaMetadata({ title: 'Дыхательная практика', artist: 'Аффирмации' });
      media.setActionHandler('play', function () { play(); });
      media.setActionHandler('pause', function () {
        // iPhone сам присылает «паузу», когда приложение сворачивают, — её пропускаем, практика идёт дальше
        if (window.AffirmApp.isSystemPause && window.AffirmApp.isSystemPause()) return;
        pause();
      });
      media.setActionHandler('previoustrack', function () { els.prev.click(); });
      media.setActionHandler('nexttrack', function () { if (!els.next.disabled) els.next.click(); });
    } catch (e) {}
  }
  function setMediaState() {
    var media = window.AffirmApp && window.AffirmApp.media;
    try { if (media) media.playbackState = mode === 'playing' ? 'playing' : 'paused'; } catch (e) {}
  }

  // Пока идёт практика, экран не гаснет сам (если телефон это умеет)
  function keepAwake(on) {
    try {
      if (on && !wakeLock && navigator.wakeLock) {
        navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; l.addEventListener('release', function () { wakeLock = null; }); }).catch(function () {});
      } else if (!on && wakeLock) { wakeLock.release(); wakeLock = null; }
    } catch (e) {}
  }

  function playbackError() {
    if (pendingSeek === null) pendingSeek = audio.currentTime;
    setMode('error');
    keepAwake(false);
  }
  function startAudio() {
    var source = audioSrc;
    var p = audio.play();
    if (p && p.catch) p.catch(function (err) {
      // При переключении на загруженный файл браузер прерывает прошлый play().
      if (mode !== 'playing' || source !== audioSrc || err.name === 'AbortError') return;
      playbackError();
    });
  }
  function play() {
    ensureAudio();
    if (mode === 'done') {
      heardBefore = 0;
      credited = false;
      pendingSeek = null;
      audio.load();
    } else if (mode === 'error' || audio.error) {
      heardBefore = heardSeconds();
      setSrc(AUDIO_URL);
      if (loadState !== 'loading') {
        loadState = 'idle';
        preloadAudio(true);
      }
    } else if (!audioSrc) setSrc(AUDIO_URL);
    setMode('playing');
    startAudio();
    setupMediaSession();
    keepAwake(true);
  }
  function pause() {
    if (audio) audio.pause();
    saveSpot(true);
    if (mode === 'playing') setMode('paused');
    keepAwake(false);
  }

  function setMode(m) {
    mode = m;
    screen.classList.toggle('is-ready', m === 'ready');
    els.start.hidden = m !== 'ready';
    els.player.hidden = m === 'ready';
    var playing = m === 'playing';
    els.playIcon.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    els.playLabel.textContent = m === 'error' ? 'Повторить' : playing ? 'Пауза' : (m === 'done' ? 'Ещё раз' : 'Продолжить');
    if (m === 'done') keepAwake(false);
    if (m !== 'ready') resumeAt = null;
    showResume();
    setMediaState();
    draw();
  }

  // --- Переходы по раундам ---
  function roundIndexAt(t) {
    var i = -1;
    for (var k = 0; k < ROUNDS; k++) if (t >= TL.rounds[k]) i = k;
    return i;
  }
  var pendingSeek = null;
  function seek(t) {
    ensureAudio();
    t = Math.max(0, Math.min(t, TL.total - 0.5));
    // Пока файл не начал грузиться, перемотать нельзя — запомним и перемотаем, как только сможем
    if (audio.readyState < 1) {
      pendingSeek = t;
      if (audioSrc && audio.networkState === 0) audio.load();
    } else audio.currentTime = t;
    if (mode === 'done') setMode('paused');
    draw();
  }
  els.prev.addEventListener('click', function () {
    var t = audio ? audio.currentTime : 0, i = roundIndexAt(t);
    haptic();
    // Если раунд только начался — на предыдущий, иначе — к началу текущего
    if (i >= 0 && t - TL.rounds[i] < 4) i -= 1;
    seek(i >= 0 ? TL.rounds[i] + 0.6 : 0);
  });
  els.next.addEventListener('click', function () {
    var t = audio ? audio.currentTime : 0, i = roundIndexAt(t);
    haptic();
    seek(i + 1 < ROUNDS ? TL.rounds[i + 1] + 0.6 : finishAt);
  });
  els.play.addEventListener('click', function () {
    haptic('medium');
    if (mode === 'playing') pause(); else play();
  });
  els.go.addEventListener('click', function () {
    haptic('medium');
    // Чуть назад от места остановки (5 секунд), чтобы не начинать с середины фразы
    if (resumeAt !== null) seek(Math.max(0, resumeAt - 5));
    play();
  });
  els.restart.addEventListener('click', function () {
    haptic('medium');
    resumeAt = null; heardBefore = 0; store(RESUME_KEY, null);
    play();
  });

  // --- Открыть / закрыть ---
  function onBack() { close(); }
  function open() {
    if (window.AffirmApp) window.AffirmApp.pause();
    haptic();
    screen.hidden = false;
    document.documentElement.classList.add('br-open');
    if (tg && tg.BackButton) { try { tg.BackButton.onClick(onBack); tg.BackButton.show(); } catch (e) {} }
    setMode(mode === 'playing' ? 'playing' : mode);
    preloadAudio();
    loop();
  }
  function close() {
    pause();
    // Экран блокировки снова управляет аффирмациями
    if (window.AffirmApp && window.AffirmApp.restoreMedia) window.AffirmApp.restoreMedia();
    screen.hidden = true;
    document.documentElement.classList.remove('br-open');
    if (tg && tg.BackButton) { try { tg.BackButton.offClick(onBack); tg.BackButton.hide(); } catch (e) {} }
    cancelAnimationFrame(raf); raf = 0;
  }
  openBtn.addEventListener('click', open);
  els.close.addEventListener('click', close);

  // --- Что происходит в секунду t ---
  var phases = TL.phases;
  function phaseAt(t) {
    var lo = 0, hi = phases.length - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (phases[mid].t <= t) lo = mid; else hi = mid - 1; }
    return phases[lo];
  }
  function ease(k) { k = Math.max(0, Math.min(1, k)); return 0.5 - 0.5 * Math.cos(Math.PI * k); }
  function mmss(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function beat(t) { var f = t - Math.floor(t); return Math.exp(-f * 9) + 0.6 * Math.exp(-Math.max(0, f - 0.25) * 9) * (f > 0.25 ? 1 : 0); }

  function setText(phase, hint, cls, round) {
    var key = phase + '|' + hint + '|' + cls + '|' + round;
    if (key === lastText) return;
    lastText = key;
    els.phase.textContent = phase;
    els.phase.className = 'br-phase' + (cls ? ' ' + cls : '');
    els.hint.textContent = hint;
    els.round.textContent = round || ' ';
  }

  function draw() {
    var t = pendingSeek !== null ? pendingSeek : (audio ? audio.currentTime : 0);
    var p = phaseAt(t), k = (t - p.t) / Math.max(0.01, p.end - p.t);
    vibeFor(p, t);
    var scale = 0.6, ring = null;

    if (mode === 'ready') {
      scale = 0.58 + 0.03 * Math.sin(performance.now() / 1300);
      setText('Дыхание с задержками', '13 минут · 3 раунда · задержки 30, 60 и 90 секунд', 'small', '');
    } else if (mode === 'error') {
      setText('Звук недоступен', 'Проверьте интернет и нажмите «Повторить».', 'small', '');
    } else if (p.type === 'intro') {
      scale = 0.6 + 0.04 * Math.sin(t * 0.8);
      setText('Настройтесь', '', 'small', 'Вступление');
    } else if (p.type === 'round') {
      scale = 0.55 + 0.04 * Math.sin(t * 0.8);
      setText('Раунд ' + p.round, '30 глубоких вдохов', '', 'Приготовьтесь');
    } else if (p.type === 'inhale') {
      scale = 0.55 + 0.45 * ease(k);
      setText(p.last ? 'Последний вдох' : 'Вдох', '', p.last ? 'small' : '', 'Вдох ' + p.breath + ' из ' + TL.breaths);
    } else if (p.type === 'exhale') {
      scale = 1 - 0.45 * ease(p.last ? (t - p.t) / 2 : k);
      setText(p.last ? 'Полный выдох' : 'Выдох', '', p.last ? 'small' : '', 'Выдох ' + p.breath + ' из ' + TL.breaths);
    } else if (p.type === 'hold') {
      scale = 0.42 * (1 + 0.05 * beat(t - p.t));
      ring = k;
      setText(mmss(t - p.t), 'из ' + mmss(p.hold), 'timer', 'Задержка на выдохе');
    } else if (p.type === 'recover') {
      if (t < p.holdFrom) {
        scale = 0.42 + 0.58 * ease((t - p.t) / Math.max(0.5, p.holdFrom - p.t));
        setText('Глубокий вдох', '', 'small', 'Задержка на вдохе');
      } else {
        scale = 1 + 0.02 * beat(t - p.holdFrom);
        ring = (t - p.holdFrom) / Math.max(0.5, p.end - p.holdFrom);
        setText(mmss(t - p.holdFrom), 'из 0:15', 'timer', 'Задержка на вдохе');
      }
    } else if (p.type === 'rest') {
      scale = 1 - 0.4 * ease(k * 2);
      setText('Выдох', '', '', p.round < ROUNDS ? 'Скоро следующий раунд' : 'Отпускаем');
    } else {
      scale = 0.6 + 0.03 * Math.sin(t * 0.6);
      setText(mode === 'done' ? 'Отличная работа' : 'Практика завершена', '', 'small', 'Завершение');
    }

    els.sun.style.transform = 'scale(' + scale.toFixed(4) + ')';
    els.ring.classList.toggle('on', ring !== null);
    if (ring !== null) els.ringFill.style.strokeDashoffset = (100 - 100 * Math.max(0, Math.min(1, ring))).toFixed(2);

    // Три полоски сверху — сколько пройдено в каждом раунде; текущий раунд подсвечен
    for (var i = 0; i < ROUNDS; i++) {
      var a = TL.rounds[i], b = i + 1 < ROUNDS ? TL.rounds[i + 1] : finishAt;
      var f = mode === 'ready' ? 0 : Math.max(0, Math.min(1, (t - a) / (b - a)));
      els.dots[i].querySelector('b').style.width = (100 * f).toFixed(1) + '%';
      els.dots[i].classList.toggle('on', mode !== 'ready' && f > 0 && f < 1);
    }
    drawSubs(t);
    els.prev.disabled = mode === 'ready' || mode === 'error';
    els.next.disabled = mode === 'error' || t >= finishAt;
    var n = roundIndexAt(t);
    var to = n >= ROUNDS - 1 ? 'К завершению' : 'К раунду ' + (n + 2);
    var back = n < 0 || (n === 0 && t - TL.rounds[n] < 4) ? 'К началу практики'
      : t - TL.rounds[n] < 4 ? 'К предыдущему раунду' : 'К началу раунда';
    if (els.next.getAttribute('aria-label') !== to) els.next.setAttribute('aria-label', to);
    if (els.prev.getAttribute('aria-label') !== back) els.prev.setAttribute('aria-label', back);
  }

  // --- Субтитры: что говорит диктор ---
  // Фраза висит, пока звучит, и ещё чуть-чуть; потом буквы по очереди «сдувает» вправо-вверх.
  var SUBS = TL.subs || [], subIdx = -1, subEl = null;
  function subAt(t) {
    for (var i = SUBS.length - 1; i >= 0; i--) {
      if (SUBS[i].t <= t) {
        var hideAt = Math.min(SUBS[i].end + 1.6, i + 1 < SUBS.length ? SUBS[i + 1].t : 1e9);
        return t < hideAt ? i : -1;
      }
    }
    return -1;
  }
  function blowAway(el) {
    el.classList.remove('in'); el.classList.add('gone');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2600);
  }
  function showSub(text) {
    var line = document.createElement('div'), n = 0;
    var step = Math.min(18, 900 / Math.max(1, text.replace(/ /g, '').length));   // длинная фраза «пишется» не дольше секунды
    line.className = 'br-line';
    text.split(' ').forEach(function (word, wi) {
      if (wi) line.appendChild(document.createTextNode(' '));
      var w = document.createElement('span'); w.className = 'br-w';
      for (var c = 0; c < word.length; c++) {
        var ch = document.createElement('span'); ch.className = 'br-c'; ch.textContent = word[c];
        // у каждой буквы свой «порыв ветра»: в основном вправо и вверх
        ch.style.cssText = '--i:' + n + ';--d:' + Math.round(n++ * step) + 'ms;--dx:' + (40 + Math.random() * 90).toFixed(0) + 'px;--dy:' +
          (-20 - Math.random() * 60).toFixed(0) + 'px;--r:' + (Math.random() * 60 - 15).toFixed(0) + 'deg';
        w.appendChild(ch);
      }
      line.appendChild(w);
    });
    els.subs.appendChild(line);
    void line.offsetWidth;            // чтобы браузер заметил начальное состояние и включил плавность
    line.classList.add('in');
    return line;
  }
  function drawSubs(t) {
    var i = mode === 'ready' || mode === 'error' ? -1 : subAt(t);
    if (i === subIdx) return;
    subIdx = i;
    if (subEl) { blowAway(subEl); subEl = null; }
    if (i >= 0) subEl = showSub(SUBS[i].text);
  }

  function loop() {
    draw();
    if (!screen.hidden) raf = requestAnimationFrame(loop);
  }

  // Для проверки из консоли: BreathScreen.seek(секунда)
  window.BreathScreen = { seek: seek, open: open, _audio: function () { return audio; } };

  setMode('ready');
})();
