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
    close: $('breathClose'), dots: $('breathDots').querySelectorAll('b'), round: $('breathRound'),
    sun: $('breathSun'), ring: $('breathRing'), ringFill: $('breathRingFill'),
    phase: $('breathPhase'), hint: $('breathHint'),
    start: $('breathStart'), go: $('breathGo'),
    player: $('breathPlayer'), prev: $('breathPrev'), play: $('breathPlay'), next: $('breathNext'),
    playIcon: $('breathPlayIcon'), playLabel: $('breathPlayLabel'),
  };
  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
  var ROUNDS = TL.rounds.length;
  var finishAt = TL.phases[TL.phases.length - 1].t;   // начало завершения — конец третьего раунда

  var audio = null, mode = 'ready', raf = 0, wakeLock = null, lastText = '';

  function haptic(kind) {
    try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(kind || 'light'); } catch (e) {}
  }

  function ensureAudio() {
    if (audio) return;
    audio = new Audio('audio/breath/session.mp3');
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    audio.addEventListener('ended', function () { setMode('done'); });
    audio.addEventListener('loadedmetadata', function () {
      if (pendingSeek !== null) { audio.currentTime = pendingSeek; pendingSeek = null; }
    });
    // Пауза могла прийти «снаружи» (наушники, экран блокировки) — показываем её на экране
    audio.addEventListener('pause', function () { if (mode === 'playing' && !audio.ended) setMode('paused'); });
    audio.addEventListener('play', function () { if (mode !== 'playing') setMode('playing'); });
  }

  // --- Экран блокировки: название и кнопки плеера ---
  function setupMediaSession() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: 'Дыхательная практика', artist: 'Аффирмации' });
      navigator.mediaSession.setActionHandler('play', function () { play(); });
      navigator.mediaSession.setActionHandler('pause', function () { pause(); });
    } catch (e) {}
  }

  // Пока идёт практика, экран не гаснет сам (если телефон это умеет)
  function keepAwake(on) {
    try {
      if (on && !wakeLock && navigator.wakeLock) {
        navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; l.addEventListener('release', function () { wakeLock = null; }); }).catch(function () {});
      } else if (!on && wakeLock) { wakeLock.release(); wakeLock = null; }
    } catch (e) {}
  }

  function play() {
    ensureAudio();
    if (mode === 'done') audio.currentTime = 0;
    var p = audio.play();
    if (p && p.catch) p.catch(function () { setMode('paused'); });
    setMode('playing');
    setupMediaSession();
    keepAwake(true);
  }
  function pause() {
    if (audio) audio.pause();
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
    els.playLabel.textContent = playing ? 'Пауза' : (m === 'done' ? 'Ещё раз' : 'Продолжить');
    if (m === 'done') keepAwake(false);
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
      if (audio.preload !== 'auto' || audio.networkState === 0) audio.load();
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
  els.go.addEventListener('click', function () { haptic('medium'); play(); });

  // --- Открыть / закрыть ---
  function onBack() { close(); }
  function open() {
    if (window.AffirmApp) window.AffirmApp.pause();
    haptic();
    screen.hidden = false;
    document.documentElement.classList.add('br-open');
    if (tg && tg.BackButton) { try { tg.BackButton.onClick(onBack); tg.BackButton.show(); } catch (e) {} }
    setMode(mode === 'playing' ? 'playing' : mode);
    loop();
  }
  function close() {
    pause();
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
    var scale = 0.6, ring = null;
    var roundLabel = p.round ? 'Раунд ' + p.round + ' из ' + ROUNDS : '';

    if (mode === 'ready') {
      scale = 0.58 + 0.03 * Math.sin(performance.now() / 1300);
      setText('Холотропное дыхание', '13 минут · 3 раунда · задержки 30 с, 1 мин, 1,5 мин', 'small', '');
    } else if (p.type === 'intro') {
      scale = 0.6 + 0.04 * Math.sin(t * 0.8);
      setText('Настройтесь', 'Сядьте или лягте поудобнее, закройте глаза', 'small', 'Вступление');
    } else if (p.type === 'round') {
      scale = 0.55 + 0.04 * Math.sin(t * 0.8);
      setText('Раунд ' + p.round, 'Приготовьтесь: 30 глубоких вдохов', '', roundLabel);
    } else if (p.type === 'inhale') {
      scale = 0.55 + 0.45 * ease(k);
      setText(p.last ? 'Последний вдох' : 'Вдох', p.last ? 'Самый глубокий' : 'Глубоко — в живот, в грудь', p.last ? 'small' : '',
        roundLabel + ' · вдох ' + p.breath + ' из ' + TL.breaths);
    } else if (p.type === 'exhale') {
      scale = 1 - 0.45 * ease(p.last ? (t - p.t) / 2 : k);
      setText(p.last ? 'Полный выдох' : 'Выдох', p.last ? 'И задержите дыхание' : 'Свободно отпускаем', p.last ? 'small' : '',
        roundLabel + ' · вдох ' + p.breath + ' из ' + TL.breaths);
    } else if (p.type === 'hold') {
      scale = 0.42 * (1 + 0.05 * beat(t - p.t));
      ring = k;
      setText(mmss(t - p.t), 'из ' + mmss(p.hold) + ' · не дышите, слушайте сердце', 'timer', roundLabel + ' · задержка');
    } else if (p.type === 'recover') {
      if (t < p.holdFrom) {
        scale = 0.42 + 0.58 * ease((t - p.t) / Math.max(0.5, p.holdFrom - p.t));
        setText('Глубокий вдох', 'И задержите дыхание на 15 секунд', 'small', roundLabel);
      } else {
        scale = 1 + 0.02 * beat(t - p.holdFrom);
        ring = (t - p.holdFrom) / Math.max(0.5, p.end - p.holdFrom);
        setText(mmss(t - p.holdFrom), 'из 0:15 · держите воздух', 'timer', roundLabel + ' · задержка на вдохе');
      }
    } else if (p.type === 'rest') {
      scale = 1 - 0.4 * ease(k * 2);
      setText('Выдох', p.round < ROUNDS ? 'Отпускаем. Скоро следующий раунд' : 'Отпускаем', '', roundLabel);
    } else {
      scale = 0.6 + 0.03 * Math.sin(t * 0.6);
      setText(mode === 'done' ? 'Отличная работа' : 'Практика завершена', 'Дышите спокойно, как обычно. Не вставайте резко', 'small', 'Завершение');
    }

    els.sun.style.transform = 'scale(' + scale.toFixed(4) + ')';
    els.ring.classList.toggle('on', ring !== null);
    if (ring !== null) els.ringFill.style.strokeDashoffset = (100 - 100 * Math.max(0, Math.min(1, ring))).toFixed(2);

    // Три полоски сверху — сколько пройдено в каждом раунде
    for (var i = 0; i < ROUNDS; i++) {
      var a = TL.rounds[i], b = i + 1 < ROUNDS ? TL.rounds[i + 1] : finishAt;
      els.dots[i].style.width = (100 * Math.max(0, Math.min(1, (t - a) / (b - a)))).toFixed(1) + '%';
    }
    els.prev.disabled = mode === 'ready';
    els.next.disabled = t >= finishAt;
  }

  function loop() {
    draw();
    if (!screen.hidden) raf = requestAnimationFrame(loop);
  }

  // Для проверки из консоли: BreathScreen.seek(секунда)
  window.BreathScreen = { seek: seek, open: open };

  setMode('ready');
})();
