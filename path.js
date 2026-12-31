// Мой путь. Отправка писем только из Telegram при подключённом сервере. Демо-доступ есть только в автономном HTML.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var screen = $('pathScreen'), body = $('pathBody'), openBtn = $('pathOpen');
  if (!screen || !body || !openBtn) return;
  var sheet = $('pathSheet'), panel = $('pathSheetPanel');

  var tg = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData ? window.Telegram.WebApp : null;
  function haptic(kind) { try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(kind || 'light'); else if (navigator.vibrate) navigator.vibrate(kind === 'soft' ? 16 : 8); } catch (e) {} }
  var account = tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.id;
  var keyFor = window.MneKey || function (key) { return account ? 'mne:' + account + ':' + key : key; };
  var logKey = keyFor('mpLog'), premiumKey = keyFor('mpPremium'), challengeKey = keyFor('mpCh');
  function get(k, def) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function esc(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // --- Даты ---
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parse(k) { var p = k.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  var MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var WD = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  function human(k, withYear) { var d = parse(k); return d.getDate() + ' ' + MON[d.getMonth()] + (withYear ? ' ' + d.getFullYear() : ''); }
  function plural(n, a, b, c) { var x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c; }
  var today = function () { return ymd(new Date()); };

  var billing = window.MnePremium;
  if (!billing && document.documentElement.dataset) delete document.documentElement.dataset.premiumBoot;
  var demo = !billing && !tg && location.protocol === 'file:';
  var premium = function () { return demo ? !!get(premiumKey, 0) : !!billing && billing.active(); };
  var demoBadge = screen.querySelector('.mp-demo');
  if (demoBadge && !demo) demoBadge.hidden = true;
  var tab = 'log';

  // ================= Журнал дня =================
  var Q = [
    ['did', 'Что я сегодня сделал', 'Даже маленькие шаги считаются'],
    ['learned', 'Что я понял', 'Мысль, вывод, урок дня'],
    ['next', 'Что сделаю завтра', 'Один главный шаг'],
  ];
  var editing = false, logDate = '', logDraft = null;
  function renderLog() {
    var log = get(logKey, {}), now = today();
    var t = logDraft ? logDraft.date : editing && logDate ? logDate : now;
    var rec = logDraft ? logDraft.rec : log[t], d = parse(t);
    logDate = t;
    var h = '<div class="mp-paper"><div class="mp-pdate">' + WD[d.getDay()] + ', ' + human(t, t !== now) + '</div>';
    if (rec && !editing && !logDraft) {
      Q.forEach(function (q) { if (rec[q[0]]) h += '<div class="mp-pq">' + q[1] + '</div><p class="mp-pa">' + esc(rec[q[0]]) + '</p>'; });
      h += '</div><button class="mp-link" data-act="edit" type="button">Изменить запись</button>';
    } else {
      Q.forEach(function (q) {
        h += '<label class="mp-pq" for="mp_' + q[0] + '">' + q[1] + '</label>' +
          '<textarea class="mp-pa" id="mp_' + q[0] + '" rows="2" placeholder="' + q[2] + '…">' + esc(rec && rec[q[0]]) + '</textarea>';
      });
      h += '</div><button class="mp-btn" data-act="save" type="button">' +
        (log[t] ? 'Сохранить изменения' : 'Записать в журнал') + '</button>';
    }
    h += '<p class="mp-empty" style="padding-top:6px">Записи хранятся только на этом устройстве.</p>';
    var keys = Object.keys(log).filter(function (k) { return k !== t; }).sort().reverse();
    var count = Object.keys(log).length;
    if (count) h += '<div class="mp-sub">Записей в журнале: ' + count + '</div>';
    keys.forEach(function (k) {
      var r = log[k];
      var peek = r.did || r.learned || r.next || '';
      h += '<details class="mp-paper mp-old"><summary><span class="mp-pdate">' + human(k, k.slice(0, 4) !== now.slice(0, 4)) + '</span><span class="mp-peek">' + esc(peek.length > 34 ? peek.slice(0, 34) + '…' : peek) + '</span></summary>';
      Q.forEach(function (q) { if (r[q[0]]) h += '<div class="mp-pq">' + q[1] + '</div><p class="mp-pa">' + esc(r[q[0]]) + '</p>'; });
      h += '</details>';
    });
    if (!keys.length) h += '<p class="mp-empty">Здесь будут ваши прошлые записи. Через месяц будет интересно перечитать 🙂</p>';
    return h;
  }
  function saveLog() {
    var rec = {}, any = false;
    Q.forEach(function (q) { var v = ($('mp_' + q[0]).value || '').trim(); if (v) { rec[q[0]] = v; any = true; } });
    if (!any) { toast('Напишите хотя бы одну строчку'); return; }
    // В полночь запись остаётся за тем днём, который показан на листе.
    var log = get(logKey, {}); log[logDate] = rec;
    if (!put(logKey, log)) {
      toast('Не удалось сохранить. Скопируйте текст перед выходом.', 5000);
      return;
    }
    logDraft = null; editing = false; haptic('medium');
    toast(logDate === today() ? 'Записано в журнал ✓' : 'Сохранено за ' + human(logDate, true)); render();
  }

  // ================= Челленджи =================
  var CH = [
    { id: 'nocomplain', icon: '🤐', name: 'Неделя без жалоб', days: 7, free: true, task: 'Поймали себя на жалобе — переформулируйте в «я хочу…»' },
    { id: 'morning', icon: '🌅', name: '21 день утренних аффирмаций', days: 21, free: true, task: 'Каждое утро слушайте аффирмации хотя бы 5 минут' },
    { id: 'phone', icon: '📵', name: '7 вечеров без телефона', days: 7, task: 'За 30 минут до сна — телефон в сторону' },
    { id: 'thanks', icon: '🙏', name: '21 день благодарности', days: 21, task: 'Вечером назовите 3 вещи, за которые благодарны' },
    { id: 'breath', icon: '🌬', name: '14 дней дыхания', days: 14, task: 'Проходите дыхательную практику каждый день' },
    { id: 'kind', icon: '💛', name: '7 дней доброты', days: 7, task: 'Одно маленькое доброе дело в день' },
  ];
  function chState() { return profile ? profile.read() : get(challengeKey, {}); }
  function changeChallenge(action, id) {
    var day = today();
    if (profile) return profile.change(action, id, day);
    var st = chState();
    if (action === 'start') {
      if (st[id]) return false;
      st[id] = { start: day, days: [] };
    } else if (action === 'mark') {
      if (!st[id] || st[id].days.indexOf(day) >= 0) return false;
      st[id].days.push(day);
    } else delete st[id];
    if (!put(challengeKey, st)) { toast('Не удалось сохранить прогресс.'); return false; }
    return true;
  }
  function renderCh() {
    var st = chState(), t = today(), h = '';
    var notice = profile ? profile.notice() : 'Отметки сохраняются только на этом устройстве.';
    if (notice) h += '<p class="mp-hint" role="status">' + esc(notice) + '</p>';
    var active = CH.filter(function (c) { return st[c.id]; });
    active.forEach(function (c) {
      var s = st[c.id], done = s.days.length, finished = done >= c.days, marked = s.days.indexOf(t) >= 0;
      var dayNo = Math.max(1, daysBetween(s.start, t) + 1);
      var progress = dayNo > c.days ? 'Выполнено ' + done + ' из ' + c.days :
        'День ' + dayNo + ' из ' + c.days + ' · выполнено ' + done;
      h += '<div class="mp-card mp-active"><div class="mp-ch-head"><span class="mp-ch-ic">' + c.icon + '</span><div><b>' + c.name + '</b>' +
        '<small>' + (finished ? 'Пройден! 🎉' : progress) + '</small></div></div>';
      h += trail(c, s, t) + '<p class="mp-task">' + c.task + '</p>';
      if (finished) h += '<button class="mp-btn" data-act="chdone" data-id="' + c.id + '" type="button">Завершить челлендж</button>';
      else if (!c.free && !premium()) h += '<button class="mp-btn" type="button" data-act="premium">Продолжить с премиумом</button>';
      else if (marked) h += '<div class="mp-okline">✓ Сегодня выполнено — до завтра!</div>';
      else h += '<button class="mp-btn" data-act="mark" data-id="' + c.id + '" type="button">✓ Отметить за сегодня</button>';
      if (!finished) h += '<button class="mp-link" data-act="askQuit" data-id="' + c.id + '" type="button">Прекратить челлендж</button>';
      h += '</div>';
    });
    if (active.length < CH.length) h += '<div class="mp-sub">' + (active.length ? 'Ещё челленджи' : 'Выберите челлендж') + '</div>';
    CH.forEach(function (c) {
      if (st[c.id]) return;
      var locked = !c.free && !premium();
      h += '<button class="mp-card mp-ch" data-act="' + (locked ? 'premium' : 'pick') + '" data-id="' + c.id + '" type="button">' +
        '<span class="mp-ch-ic">' + c.icon + '</span><span class="mp-ch-t"><b>' + c.name + '</b><small>' + c.task + '</small></span>' +
        (locked ? '<span class="mp-free mp-lock">Премиум</span>' : c.free ? '<span class="mp-free">Бесплатно</span>' : '') + '</button>';
    });
    return h;
  }
  // Тропинка: дни идут змейкой по 7 в ряд, пройденный путь подсвечен
  function trail(c, s, t) {
    var per = 7, rows = Math.ceil(c.days / per), W = 300, rowH = 62, pad = 22, pts = [];
    for (var i = 0; i < c.days; i++) {
      var r = Math.floor(i / per), j = i % per; if (r % 2) j = per - 1 - j;
      var wave = (j % 2 ? -10 : 10);
      pts.push([pad + j * (W - 2 * pad) / (per - 1), rows * rowH - r * rowH - rowH / 2 + wave]);
    }
    var H = rows * rowH, path = '';
    pts.forEach(function (p, i) {
      if (!i) { path = 'M' + p[0] + ' ' + p[1]; return; }
      var q = pts[i - 1], mx = (q[0] + p[0]) / 2;
      path += ' C' + mx + ' ' + q[1] + ' ' + mx + ' ' + p[1] + ' ' + p[0] + ' ' + p[1];
    });
    var lastOk = -1, dots = '';
    // После пропусков дни за пределами календарной тропинки тоже учитываются.
    var byCount = daysBetween(s.start, t) >= c.days || s.days.length >= c.days;
    var marked = s.days.indexOf(t) >= 0;
    for (var i = 0; i < c.days; i++) {
      var p = pts[i], cls;
      if (byCount) {
        cls = i < s.days.length ? 'ok' : (!marked && i === s.days.length ? 'now' : 'next');
      } else {
        var k = ymd(addDays(parse(s.start), i));
        cls = s.days.indexOf(k) >= 0 ? 'ok' : k < t ? 'miss' : k === t ? 'now' : 'next';
      }
      if (cls === 'ok') lastOk = i;
      dots += '<circle class="' + cls + '" cx="' + p[0] + '" cy="' + p[1] + '" r="' + (cls === 'now' ? 12 : 9) + '"/>';
      if (cls === 'now') dots += '<text x="' + p[0] + '" y="' + (p[1] + 4.5) + '">' + (i + 1) + '</text>';
    }
    // флажок финиша
    var f = pts[pts.length - 1];
    dots += '<path class="flag" d="M' + (f[0] + 2) + ' ' + (f[1] - 10) + 'v-20l14 6-14 6"/>';
    var lit = lastOk >= 0 ? (lastOk) / Math.max(1, c.days - 1) : 0;
    return '<svg class="mp-trail" viewBox="0 -14 ' + W + ' ' + (H + 14) + '" aria-hidden="true">' +
      '<path class="road" d="' + path + '" pathLength="100"/>' +
      '<path class="lit" d="' + path + '" pathLength="100" stroke-dasharray="' + (lit * 100) + ' 100"/>' + dots + '</svg>';
  }
  function pick(id) {
    var c = CH.filter(function (x) { return x.id === id; })[0];
    sheetOpen('<div class="mp-big">' + c.icon + '</div><h3>' + c.name + '</h3><p>' + c.days + ' ' + plural(c.days, 'день', 'дня', 'дней') + '. ' + c.task + '.</p>' +
      '<p>Каждый день отмечайте, что выполнили. Пропустили день — ничего страшного, просто продолжайте.</p>' +
      '<button class="sk-ok" data-act="start" data-id="' + id + '" type="button">Начать сегодня</button>');
  }
  function confirmQuit(id) {
    var c = CH.find(function (item) { return item.id === id; }), attempt = chState()[id];
    if (!c || !attempt) return;
    var done = attempt.days.length >= c.days;
    sheetOpen('<h3>' + (done ? 'Завершить' : 'Прекратить') + ' челлендж?</h3>' +
      '<p>«' + c.name + '»</p><p>Отметки этой попытки удалятся. ' +
      (done ? 'Вы сможете пройти челлендж заново.' : 'Чтобы продолжить позже, оставьте челлендж в списке.') + '</p>' +
      '<button class="sk-ok" type="button" data-act="close">Оставить в списке</button>' +
      '<button class="mp-link" type="button" data-act="quit" data-id="' + c.id + '" data-count="' + attempt.days.length +
      '" data-start="' + esc(attempt.start) + '">' + (done ? 'Завершить' : 'Прекратить') + ' и удалить отметки</button>');
  }

  // ================= Письма в будущее =================
  var PERIODS = [[7, 'Неделя'], [14, '2 недели'], [30, 'Месяц'], [91, '3 месяца'], [182, 'Полгода'], [365, 'Год'], [730, '2 года'], [1826, '5 лет']];
  var period = 30, mailDate = '', mailDraft = null;
  // Записи конкретного аккаунта остаются на устройстве. Вне Telegram — только локальное демо.
  var profile = window.createChallengeProfile && window.createChallengeProfile(tg, account, CH, function () {
    if (tab === 'ch' && screen.classList.contains('open')) render();
  });
  var mailKey = account ? 'mpMail:' + account : 'mpMail';
  var service = document.querySelector('meta[name="letters-api"]');
  var endpoint = account && location.protocol === 'https:' && service && service.content;
  var sending = false;
  function monthDate(months) {
    var d = new Date();
    var last = new Date(d.getFullYear(), d.getMonth()+months+1, 0);
    last.setDate(Math.min(d.getDate(),last.getDate()));
    return ymd(last);
  }
  function periodDate() {
    var months = {30:1,91:3,182:6,365:12,730:24,1826:60}[period];
    return months ? monthDate(months) : ymd(addDays(new Date(), period));
  }
  function dateLabel() { return mailDate ? 'Откроется ' + human(mailDate, true) : 'Выберите дату'; }
  function selectDate(p, date) {
    period = p;
    mailDate = date === undefined ? periodDate() : date;
    screen.querySelectorAll('[data-act="period"]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.p === period); });
    if (p) $('mpOwnDate').value = '';
    $('mpOpenDate').textContent = dateLabel();
  }
  // Черновики живут только в открытом приложении. Не отправляем их на сервер.
  function rememberDraft() {
    if (tab === 'log' && $('mp_did')) {
      var rec = {}, saved = get(logKey, {})[logDate] || {}, changed = false;
      Q.forEach(function (q) {
        var k = q[0]; rec[k] = $('mp_' + k).value;
        if (rec[k] !== (saved[k] || '')) changed = true;
      });
      logDraft = changed ? {date:logDate, rec:rec} : null;
    }
    if (tab === 'mail') {
      var input = $('mp_letter');
      if (!input || input.readOnly) return;
      var custom = $('mpOwnDate').value;
      mailDraft = input.value || !period || custom || period !== 30 ?
        {text:input.value, date:custom || mailDate, period:custom ? 0 : period, custom:custom} : null;
    }
  }
  function saveMail(list) { return put(mailKey, list); }
  // Для писем в Telegram учитываем точный момент, даже после смены часового пояса.
  function mailTime(m) {
    var due = tg && m.state !== 'local' && Number.isFinite(m.due) ? new Date(m.due) : null;
    var day = due ? ymd(due) : m.open;
    var left = daysBetween(today(), day);
    var label = left === 0 ? 'сегодня' : human(day, true);
    if (due) label += ' в ' + ('0' + due.getHours()).slice(-2) + ':' + ('0' + due.getMinutes()).slice(-2);
    return { ready: due ? Date.now() >= m.due : day <= today(), left: left, label: label };
  }
  async function submitLetter(letter) {
    if (!endpoint || letter.state !== 'pending' || letter.due <= Date.now()) return;
    var stop = new AbortController(), timer = setTimeout(function(){ stop.abort(); },12000);
    try {
      var response = await fetch(endpoint, {method:'POST', credentials:'omit', redirect:'error',
        signal:stop.signal, headers:{'Content-Type':'application/json'},
        body:JSON.stringify({initData:tg.initData,id:letter.id,text:letter.text,due:letter.due})});
      var result = await response.json();
      if (response.ok && result.code==='scheduled') {
        letter.state='scheduled';
        var all = get(mailKey,[]);
        all.forEach(function (item) { if (item.id===letter.id) item.state='scheduled'; });
        saveMail(all);
        // Меняем только статус этого письма, не сбрасывая новый черновик.
        var tag = body.querySelector('[data-id="' + letter.id + '"] .delivery');
        if (tag) tag.textContent = deliveryNote(letter);
        if (sheet.classList.contains('open') && panel.querySelector('[data-act="retry"][data-id="'+letter.id+'"]')) {
          sealedSheet(letter);
        }
      } else if (result.code==='limit') return 'В очереди уже 100 писем.';
      else if (response.status===401) return 'Заново откройте приложение через Telegram.';
      else if (result.code==='invalid') return 'Проверьте дату и время на устройстве.';
    } catch (_) {} finally { clearTimeout(timer); }
    return '';
  }
  function deliveryNote(m) {
    if (m.state==='scheduled') return 'Принято ботом';
    if (m.state==='pending') return 'Бот не подтвердил приём';
    return 'Только на этом устройстве';
  }
  async function retryLetter(id) {
    if (sending) return;
    var m=get(mailKey,[]).find(function(item){return item.id===id;});
    if(!m || m.state!=='pending')return;
    sending=true;
    var btn=panel.querySelector('[data-act="retry"]');
    if(btn) {btn.disabled=true;btn.textContent='Проверяем…';}
    var note=await submitLetter(m);
    sending=false;
    if (m.state === 'pending' && btn && panel.contains(btn) && sheet.classList.contains('open')) {
      sealedSheet(m,note);
    }
  }
  function retryButton(m) {
    return endpoint && m.state==='pending' && m.due>Date.now() ?
      '<button class="mp-link" data-act="retry" data-id="'+esc(m.id)+'">Повторить отправку</button>' : '';
  }
  function renderMail() {
    period = mailDraft ? mailDraft.period : 30;
    mailDate = mailDraft ? mailDraft.date : periodDate();
    var mail = get(mailKey, []);
    var h = '<p class="mp-hint" style="text-align:center;margin:4px 12px 14px">Что хочется рассказать себе в будущем? ' + (endpoint ? 'Бот отправит письмо в выбранный день около 09:00 по времени устройства.' : 'Письмо сохранится только здесь, без отправки в Telegram.') + '</p>' +
      '<div class="mp-envelope" id="mpEnv"><div class="mp-env-back"></div>' +
      '<div class="mp-env-paper"><textarea id="mp_letter" maxlength="3900" aria-label="Текст письма" placeholder="Привет! Сейчас я…">' + esc(mailDraft && mailDraft.text) + '</textarea></div>' +
      '<div class="mp-env-front"></div><div class="mp-env-flap"></div><div class="mp-env-seal">М</div></div>' +
      '<div class="mp-open-date" id="mpOpenDate" aria-live="polite">' + dateLabel() + '</div><div class="mp-chips">';
    PERIODS.forEach(function (p) { h += '<button type="button" data-act="period" data-p="' + p[0] + '" aria-pressed="' + (p[0] === period) + '">' + p[1] + '</button>'; });
    h += '<label class="mp-own"><span>Свой день</span><input type="date" id="mpOwnDate" min="' + ymd(addDays(new Date(), 1)) +
      '" max="' + monthDate(120) + '" value="' + esc(mailDraft && mailDraft.custom) + '"></label></div>';
    h += '<button class="mp-btn mp-btn-warm" data-act="seal" type="button">Запечатать письмо</button>';
    if (mail.length) h += '<div class="mp-sub">Мои письма</div>';
    mail.slice().reverse().forEach(function (m) {
      var time = mailTime(m), ready = time.ready, left = time.left;
      h += '<button class="mp-card mp-env' + (ready ? ' ready' : '') + '" data-act="env" data-id="' + esc(m.id) + '" type="button">' +
        '<span class="mp-mini' + (ready ? ' open' : '') + '"><i></i></span><span class="mp-ch-t"><b>' + (ready ? 'Можно открыть' : 'Откроется ' + time.label) + '</b>' +
        '<small>Написано ' + human(m.created, true) + (ready || left <= 0 ? '' : ' · через ' + left + ' ' + plural(left, 'день', 'дня', 'дней')) + ' · <span class="delivery">' + deliveryNote(m) + '</span></small></span></button>';
    });
    return h;
  }
  async function seal() {
    if (sending) { toast('Дождитесь ответа по предыдущему письму.'); return; }
    var input=$('mp_letter'), text=input.value.trim();
    if (text.length<5 || text.length>3900) {toast('Длина письма — от 5 до 3900 символов');return;}
    // Используем видимую дату, даже если за время написания наступила полночь.
    var date=$('mpOwnDate').value || mailDate, due=parse(date);
    due.setHours(9,0,0,0);
    if(date<=today() || !Number.isFinite(due.getTime()) || date>monthDate(120)) {
      toast('Выберите будущую дату в пределах 10 лет');return;
    }
    var letter={id:crypto.randomUUID(),text:text,created:today(),open:date,due:due.getTime(),
      clock:'09:00',state:endpoint?'pending':'local'};
    var list=get(mailKey,[]);list.push(letter);
    if (!saveMail(list)) {toast('Нет места для письма. Скопируйте текст перед выходом.');return;}
    mailDraft = null;
    sending=true;
    var button=body.querySelector('[data-act="seal"]');
    button.disabled=true;button.textContent=endpoint?'Отправляем…':'Запечатываем…';
    input.blur();input.readOnly=true;
    body.querySelectorAll('[data-act="period"],#mpOwnDate').forEach(function(b){b.disabled=true;});
    haptic('medium');
    var animate=!window.matchMedia || !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(animate)$('mpEnv').classList.add('sealing');
    var result=await Promise.all([submitLetter(letter),new Promise(function(done){setTimeout(done,animate?1900:0);})]);
    sending=false;
    if (screen.classList.contains('open') && $('mp_letter')===input) {
      render(); sealedSheet(letter,result[0]);
    }
  }
  function sealedSheet(m,note) {
    var info=m.state==='scheduled'?'Бот принял письмо. Отправка в личный чат запланирована на 09:00 в часовом поясе, где вы написали письмо.':
      m.state==='pending'?'Письмо сохранено на устройстве. Бот пока не подтвердил приём. '+(note||'Проверьте соединение и повторите отправку.'):
      'Письмо сохранено только на этом устройстве. Уведомления в Telegram нет.';
    sheetOpen('<div class="mp-mini mp-mini-big"><i></i></div><h3>Письмо запечатано</h3><p>Откроется '+mailTime(m).label+'.</p><p>'+info+'</p>'+
      '<button class="sk-ok" data-act="close" type="button">Хорошо</button>'+retryButton(m));
  }
  function env(id) {
    var m = get(mailKey, []).filter(function (x) { return x.id === id; })[0]; if (!m) return;
    var time = mailTime(m);
    if (time.ready) {
      sheetOpen('<div class="mp-q">Письмо от ' + human(m.created, true) + '</div><div class="mp-letter-read mp-paper-plain">' + esc(m.text).replace(/\n/g, '<br>') + '</div>' +
        '<button class="sk-ok" data-act="close" type="button">Закрыть</button>');
    } else {
      sheetOpen('<div class="mp-mini mp-mini-big"><i></i></div><h3>Ещё рано</h3><p>Письмо откроется ' + time.label + '. Пусть немного подождёт 🙂</p>' +
        '<button class="sk-ok" data-act="close" type="button">Понятно</button>' +
        retryButton(m) + (demo ? '<button class="mp-link" data-act="peek" data-id="' + esc(id) + '" type="button">Открыть сейчас (только в демо)</button>' : ''));
    }
  }

  // ================= Премиум =================
  // One canvas for the rotating gem, its glow and the landing sparks.
  var stopCelebration;
  function celebratePremium(origin, keyboard) {
    var button = $('premiumOpen');
    var icon = button.querySelector('svg');
    var box = button.getBoundingClientRect();
    var bottom = Math.min(innerHeight, $('playBtn').getBoundingClientRect().top || innerHeight);
    if (box.top < 12 || box.bottom > bottom - 16) {
      window.scrollBy({top:box.top < 12 ? box.top-20 : box.bottom-bottom+32,behavior:'instant'});
    }
    if (keyboard) button.focus({preventScroll:true});
    function goldWithFeedback() {
      paintPremium();
      haptic('soft');
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return goldWithFeedback();
    var layer = document.createElement('canvas');
    layer.setAttribute('aria-hidden','true');
    layer.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:210';
    var ctx = layer.getContext('2d');
    if (!ctx) return goldWithFeedback();
    document.body.appendChild(layer);
    var w = layer.clientWidth, h = layer.clientHeight;
    var dpr = Math.min(devicePixelRatio || 1, 2);
    layer.width = Math.round(w*dpr); layer.height = Math.round(h*dpr);
    ctx.scale(dpr,dpr);
    var tau = 2*Math.PI, sin = Math.sin, cos = Math.cos;
    var start = performance.now(), frame, pulse;
    var radius = Math.min(w*.132,h*.081,65);
    var sky = document.querySelector('.hero-space').getBoundingClientRect();
    var cx = w/2, cy = Math.max(radius+18,Math.min(h*.42,sky.top+sky.height*.58));
    var ox = origin.left+origin.width/2, oy = Math.min(h-16,origin.top+origin.height/2);
    function clamp(t) { return Math.min(1,Math.max(0,t)); }
    function smooth(t) { t=clamp(t); return t*t*(3-2*t); }
    function glow(x,y,r,alpha) {
      var g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(255,235,156,'+alpha+')');
      g.addColorStop(.38,'rgba(255,167,48,'+alpha*.48+')');
      g.addColorStop(1,'rgba(255,159,38,0)');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    function glint(x,y,r,angle) {
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.beginPath();ctx.moveTo(0,-r);
      for(var i=0;i<4;i++){ctx.quadraticCurveTo(r*.09,-r*.09,r,0);ctx.rotate(tau/4);}
      ctx.fillStyle='#ffedaa';ctx.fill();ctx.restore();
    }
    // Project the front, back and bevels of a four-point star. Paint far faces first.
    var faces=[];
    for (var side of [-1,1]) {
      var tip=[0,0,side*.32];
      function point(i,z) {
        var a=i*tau/8, r=i%2 ? .365 : 1;
        return [r*sin(a),-r*cos(a)*1.08,z];
      }
      for(var i=0;i<8;i++){
        var a=point(i,side*.055), b=point(i+1,side*.055);
        faces.push([tip,a,b,i]);
        if(side===1) faces.push([a,b,point(i+1,-.055),point(i,-.055),8]);
      }
    }
    function gem(x,y,r,angle,roll) {
      ctx.save();ctx.translate(x,y);ctx.rotate(roll);
      var c=cos(angle),s=sin(angle);
      var polygons=faces.map(function(f){
        var depth=0, pts=f.slice(0,-1).map(function(v){
          var z=v[2]*c-v[0]*s, k=r/(1-z*.18);
          depth+=z;return [(v[0]*c+v[2]*s)*k,(v[1]+z*.12)*k];
        });
        return {pts:pts,z:depth/pts.length,n:f[f.length-1]};
      });
      polygons.sort(function(a,b){return a.z-b.z;});
      polygons.forEach(function(f) {
        var p=f.pts, n=f.n, lit=cos((n+.5)*tau/8+angle+1.05);
        var light=n===8?44:65+lit*14+(n%2?10:-7);
        var g=ctx.createLinearGradient(0,0,p[1][0]+p[2][0],p[1][1]+p[2][1]);
        g.addColorStop(0,'hsl(47,100%,'+Math.min(96,light+17)+'%)');
        g.addColorStop(.42,'hsl('+(light>60?43:34)+',98%,'+light+'%)');
        g.addColorStop(.62,'#fff2b0');
        ctx.fillStyle=g;ctx.strokeStyle='rgba(255,222,128,.8)';ctx.lineWidth=.8;
        ctx.beginPath();p.forEach(function(v){ctx.lineTo(v[0],v[1]);});ctx.closePath();ctx.fill();ctx.stroke();
      });
      ctx.restore();
    }
    var sparks=Array.from({length:65},function(_,i){
      return {x:i%3?Math.random():.085, vx:(Math.random()-.5)*140,
        vy:(i%4?-1:1)*(42+Math.random()*124),delay:Math.random()*140,
        life:520+Math.random()*475,r:1+Math.random()*2.2};
    });
    // Keep access active. Reveal the gold badge on impact.
    var landed = false;
    function revealGold(impact) {
      if (landed) return;
      landed = true;
      if (impact) goldWithFeedback();
      else paintPremium();
    }
    function stop(){
      revealGold();
      cancelAnimationFrame(frame);layer.remove();if(pulse)pulse.cancel();
      document.removeEventListener('visibilitychange',stop);
      window.removeEventListener('resize',stop);stopCelebration=null;
    }
    stopCelebration=stop;
    document.addEventListener('visibilitychange',stop);
    window.addEventListener('resize',stop);
    function fly(now){
      var t=Math.max(0,now-start), land=t-1530;
      if(land>1140){stop();return;}
      var dest=icon.getBoundingClientRect(), rect=button.getBoundingClientRect();
      var dx=dest.left+dest.width*.38,dy=dest.top+dest.height*.54;
      ctx.clearRect(0,0,w,h);
      if(land<0){
        var rise=1-Math.pow(1-clamp(t/570),3), fall=smooth((t-1040)/490);
        var x=ox+(cx-ox)*rise+(dx-cx)*fall+sin(fall*Math.PI)*w*.065;
        var y=oy+(cy-oy)*rise+(dy-cy)*fall-sin(fall*Math.PI)*56;
        var r=radius*(.12+rise*.88+.085*sin(Math.PI*rise))*(1-fall)+11*fall;
        glow(x,y,r*2.1,.64);
        for(var i=0;i<32;i++){
          var a=i*2.4+t*.00045,dist=r*(.86+(i%11)*.097);
          ctx.globalAlpha=(.55+.45*sin(i*8+t*.007))*(1-fall);
          glint(x+cos(a)*dist,y+sin(a)*dist,i%5?2:6,a*.18);
        }
        ctx.globalAlpha=1;
        gem(x,y,r,tau*smooth(t/965),-.32*(1-rise)+.13*sin(t*.004)*(1-fall));
        if(t>830 && t<1160)glint(x+r*.16,y-r*.53,15*sin((t-830)*Math.PI/330),.16);
      }else{
        revealGold(true);
        if(!pulse && button.animate) pulse=button.animate([
          {transform:'scale(1)'},{transform:'scale(1.035)',boxShadow:'0 0 30px #ffc75488',offset:.27},{transform:'scale(1)'}
        ],{duration:540,easing:'ease-out'});
        if(land<400)glow(dx,dy,74,1-land/400);
        sparks.forEach(function(p,i){
          var u=(land-p.delay)/p.life;
          if(u<0 || u>=1)return;
          var k=1-(1-u)*(1-u), x=rect.left+rect.width*p.x+p.vx*k;
          var y=rect.top+rect.height*.5+p.vy*k+54*u*u;
          ctx.globalAlpha=(1-u*u)*(.75+.25*cos(i+u*13));
          glow(x,y,p.r*4,.58);
          if(i%3===0)glint(x,y,p.r*2.7,u*2);
          else{ctx.fillStyle=i%2?'#ffcd63':'#fff4c9';ctx.beginPath();ctx.arc(x,y,p.r*(1-u*.6),0,tau);ctx.fill();}
        });
        ctx.globalAlpha=1;
      }
      frame=requestAnimationFrame(fly);
    }
    frame=requestAnimationFrame(fly);
  }

  function premiumSheet() {
    if (stopCelebration) stopCelebration();
    var active = premium();
    function benefit(icon, title, text) {
      return '<li class="premium-benefit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        icon + '</svg><div><b>' + title + '</b><span>' + text + '</span></div></li>';
    }
    sheetOpen('<section class="pr-view'+(active?' pr-on':'')+'" aria-labelledby="pr-title">' +
      `<svg class="pr-lake" viewBox="0 0 400 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
<linearGradient id="prSky" x2="0" y2="1"><stop stop-color="#111630"/><stop offset=".39" stop-color="#484981"/><stop offset=".68" stop-color="#d39088"/><stop offset=".77" stop-color="#ffd18d"/></linearGradient>
<radialGradient id="prGlow"><stop stop-color="#fff5c3"/><stop offset=".35" stop-color="#ffbf7e" stop-opacity=".55"/><stop offset="1" stop-color="#ffba77" stop-opacity="0"/></radialGradient>
<linearGradient id="prMoon" x2=".28" y2="1"><stop stop-color="#fffdeb"/><stop offset="1" stop-color="#ffd291"/></linearGradient>
<linearGradient id="prWater" x2="0" y2="1"><stop stop-color="#d99d95"/><stop offset=".3" stop-color="#635e90"/><stop offset=".82" stop-color="#262640"/><stop offset="1" stop-color="#151526"/></linearGradient>
<path id="prPine" d="M0 0l-3 12 1-1-3 9 2-1-4 9 3-1-5 10 8-2v5h2v-5l8 2-5-10 3 1-4-9 2 1-3-9 1 1z"/>
<path id="prSpark" d="M0-6Q.6-.6 4 0Q.6.6 0 6Q-.6.6-4 0Q-.6-.6 0-6" fill="#ffefc6"/>
</defs>
<path fill="url(#prSky)" d="M0 0h400v140H0z"/>
<circle cx="200" cy="82" r="95" fill="url(#prGlow)"/>
<g fill="#fff1d2"><circle cx="0" cy="3" r="0.4" opacity="0.34"/><circle cx="137" cy="51" r="0.65" opacity="0.66"/><circle cx="274" cy="78" r="0.95" opacity="0.85"/><circle cx="11" cy="84" r="0.4" opacity="0.52"/><circle cx="148" cy="69" r="0.65" opacity="0.34"/><circle cx="285" cy="33" r="0.95" opacity="0.66"/><circle cx="22" cy="59" r="0.4" opacity="0.85"/><circle cx="159" cy="64" r="0.65" opacity="0.52"/><circle cx="296" cy="48" r="0.95" opacity="0.34"/><circle cx="33" cy="11" r="0.4" opacity="0.66"/><circle cx="170" cy="36" r="0.65" opacity="0.85"/><circle cx="307" cy="40" r="0.95" opacity="0.52"/><circle cx="44" cy="23" r="0.4" opacity="0.34"/><circle cx="181" cy="68" r="0.65" opacity="0.66"/><circle cx="318" cy="9" r="0.95" opacity="0.85"/><circle cx="55" cy="12" r="0.4" opacity="0.52"/><circle cx="192" cy="77" r="0.65" opacity="0.34"/><circle cx="329" cy="38" r="0.95" opacity="0.66"/><circle cx="66" cy="61" r="0.4" opacity="0.85"/><circle cx="203" cy="63" r="0.65" opacity="0.52"/><circle cx="340" cy="44" r="0.95" opacity="0.34"/><circle cx="77" cy="4" r="0.4" opacity="0.66"/><circle cx="214" cy="26" r="0.65" opacity="0.85"/><circle cx="351" cy="27" r="0.95" opacity="0.52"/><circle cx="88" cy="7" r="0.4" opacity="0.34"/><circle cx="225" cy="49" r="0.65" opacity="0.66"/><circle cx="362" cy="70" r="0.95" opacity="0.85"/><circle cx="99" cy="70" r="0.4" opacity="0.52"/><circle cx="236" cy="49" r="0.65" opacity="0.34"/><circle cx="373" cy="7" r="0.95" opacity="0.66"/><circle cx="110" cy="27" r="0.4" opacity="0.85"/><circle cx="247" cy="26" r="0.65" opacity="0.52"/><circle cx="384" cy="4" r="0.95" opacity="0.34"/><circle cx="121" cy="44" r="0.4" opacity="0.66"/><circle cx="258" cy="63" r="0.65" opacity="0.85"/><circle cx="395" cy="61" r="0.95" opacity="0.52"/><circle cx="132" cy="38" r="0.4" opacity="0.34"/><circle cx="269" cy="77" r="0.65" opacity="0.66"/><circle cx="6" cy="12" r="0.95" opacity="0.85"/><circle cx="143" cy="9" r="0.4" opacity="0.52"/><circle cx="280" cy="68" r="0.65" opacity="0.34"/><circle cx="17" cy="23" r="0.95" opacity="0.66"/><circle cx="154" cy="40" r="0.4" opacity="0.85"/><circle cx="291" cy="36" r="0.65" opacity="0.52"/><circle cx="28" cy="11" r="0.95" opacity="0.34"/><circle cx="165" cy="48" r="0.4" opacity="0.66"/><circle cx="302" cy="64" r="0.65" opacity="0.85"/><circle cx="39" cy="59" r="0.95" opacity="0.52"/><circle cx="176" cy="33" r="0.4" opacity="0.34"/><circle cx="313" cy="69" r="0.65" opacity="0.66"/><circle cx="50" cy="84" r="0.95" opacity="0.85"/><circle cx="187" cy="78" r="0.4" opacity="0.52"/><circle cx="324" cy="51" r="0.65" opacity="0.34"/><circle cx="61" cy="3" r="0.95" opacity="0.66"/><circle cx="198" cy="17" r="0.4" opacity="0.85"/><circle cx="335" cy="10" r="0.65" opacity="0.52"/><circle cx="72" cy="65" r="0.95" opacity="0.34"/><circle cx="209" cy="16" r="0.4" opacity="0.66"/><circle cx="346" cy="29" r="0.65" opacity="0.85"/><circle cx="83" cy="21" r="0.95" opacity="0.52"/><circle cx="220" cy="75" r="0.4" opacity="0.34"/><circle cx="357" cy="25" r="0.65" opacity="0.66"/><circle cx="94" cy="37" r="0.95" opacity="0.85"/><circle cx="231" cy="28" r="0.4" opacity="0.52"/><circle cx="368" cy="81" r="0.65" opacity="0.34"/><circle cx="105" cy="30" r="0.95" opacity="0.66"/><circle cx="242" cy="41" r="0.4" opacity="0.85"/><circle cx="379" cy="31" r="0.65" opacity="0.52"/><circle cx="116" cy="83" r="0.95" opacity="0.34"/><circle cx="253" cy="31" r="0.4" opacity="0.66"/><circle cx="390" cy="41" r="0.65" opacity="0.85"/><circle cx="127" cy="30" r="0.95" opacity="0.52"/><circle cx="264" cy="81" r="0.4" opacity="0.34"/><circle cx="1" cy="28" r="0.65" opacity="0.66"/><circle cx="138" cy="37" r="0.95" opacity="0.85"/><circle cx="275" cy="25" r="0.4" opacity="0.52"/></g>
<use href="#prSpark" x="116" y="52"/><use href="#prSpark" x="267" y="30"/><use href="#prSpark" x="308" y="68"/>
<g fill="none" stroke="#ffe8b7" stroke-width=".65"><circle cx="200" cy="78" r="42" opacity=".34"/><circle cx="200" cy="78" r="48" opacity=".2"/><path d="M37 68Q78 39 110 30" opacity=".45"/></g>
<circle cx="241" cy="69" r="2" fill="#fff8d5"/><circle cx="200" cy="78" r="30" fill="url(#prMoon)"/>
<path fill="#ffe5bf" opacity=".38" d="M91 85l57-3 38 3zm122-12 42-3 26 3zm-31 25 58-3 27 3z"/>
<path fill="#926c91" d="M0 69l56 11 25-8 39 27 24-9 48 26 34-8 19-9 16 2 27-22 52 12 60-9v52H0z"/>
<path fill="#554e7b" d="M0 54l52 24 12-1 48 29 23-3 54 20 24 2 28-14 20-2 57-30 20 3 62-27v77H0z"/>
<path fill="#323458" d="M0 81q61-2 100 31l74 15H0zm400-12q-26 29-78 32l-29 13-65 13h172z"/>
<path fill="url(#prWater)" d="M0 126h400v44H0z"/>
<ellipse cx="200" cy="129" rx="57" ry="22" fill="url(#prGlow)" opacity=".74"/>
<g stroke="#ffdc97" stroke-linecap="round" stroke-width="1.5"><path d="M174 127h54m-46 3h28m-18 3h25m-41 3h18m2 0h10m-21 4h27m-21 4h13m-4 4h11m-20 4h8m0 5h4"/></g>
<path d="M89 133h48m-6 7h30m80-8h57m-61 7h33m-146 10h50m53 3h65" stroke="#e4b7ce" opacity=".38"/>
<g fill="#191c37"><path d="M0 91q52 13 113 37l40 5H0zm400-8-83 34-64 13h147z"/>
<use href="#prPine" transform="translate(400 89) scale(0.28)"/><use href="#prPine" transform="translate(37 102) scale(0.20)"/><use href="#prPine" transform="translate(326 115) scale(0.12)"/><use href="#prPine" transform="translate(2 87) scale(0.34)"/><use href="#prPine" transform="translate(361 101) scale(0.25)"/><use href="#prPine" transform="translate(76 115) scale(0.14)"/><use href="#prPine" transform="translate(396 85) scale(0.41)"/><use href="#prPine" transform="translate(41 99) scale(0.29)"/><use href="#prPine" transform="translate(322 115) scale(0.16)"/><use href="#prPine" transform="translate(6 83) scale(0.47)"/><use href="#prPine" transform="translate(357 98) scale(0.33)"/><use href="#prPine" transform="translate(80 115) scale(0.17)"/><use href="#prPine" transform="translate(392 81) scale(0.54)"/><use href="#prPine" transform="translate(45 97) scale(0.37)"/><use href="#prPine" transform="translate(318 115) scale(0.18)"/><use href="#prPine" transform="translate(10 79) scale(0.59)"/><use href="#prPine" transform="translate(353 97) scale(0.40)"/><use href="#prPine" transform="translate(84 120) scale(0.08)"/><use href="#prPine" transform="translate(388 92) scale(0.27)"/><use href="#prPine" transform="translate(49 106) scale(0.19)"/><use href="#prPine" transform="translate(314 120) scale(0.09)"/><use href="#prPine" transform="translate(14 91) scale(0.33)"/><use href="#prPine" transform="translate(349 105) scale(0.22)"/><use href="#prPine" transform="translate(88 120) scale(0.10)"/><use href="#prPine" transform="translate(384 89) scale(0.39)"/><use href="#prPine" transform="translate(53 104) scale(0.26)"/><use href="#prPine" transform="translate(310 120) scale(0.11)"/><use href="#prPine" transform="translate(18 87) scale(0.44)"/><use href="#prPine" transform="translate(345 103) scale(0.29)"/><use href="#prPine" transform="translate(92 120) scale(0.12)"/><use href="#prPine" transform="translate(380 86) scale(0.50)"/><use href="#prPine" transform="translate(57 103) scale(0.32)"/><use href="#prPine" transform="translate(306 120) scale(0.12)"/><use href="#prPine" transform="translate(22 84) scale(0.55)"/><use href="#prPine" transform="translate(341 111) scale(0.14)"/><use href="#prPine" transform="translate(96 124) scale(0.05)"/><use href="#prPine" transform="translate(376 96) scale(0.26)"/><use href="#prPine" transform="translate(61 110) scale(0.17)"/><use href="#prPine" transform="translate(302 124) scale(0.06)"/><use href="#prPine" transform="translate(26 95) scale(0.31)"/><use href="#prPine" transform="translate(337 109) scale(0.19)"/><use href="#prPine" transform="translate(100 125) scale(0.06)"/><use href="#prPine" transform="translate(372 93) scale(0.36)"/><use href="#prPine" transform="translate(65 109) scale(0.22)"/><use href="#prPine" transform="translate(298 125) scale(0.06)"/><use href="#prPine" transform="translate(30 92) scale(0.41)"/><use href="#prPine" transform="translate(333 108) scale(0.24)"/><use href="#prPine" transform="translate(104 126) scale(0.06)"/><use href="#prPine" transform="translate(368 91) scale(0.45)"/><use href="#prPine" transform="translate(69 108) scale(0.26)"/><use href="#prPine" transform="translate(294 126) scale(0.06)"/><use href="#prPine" transform="translate(34 101) scale(0.19)"/><use href="#prPine" transform="translate(329 115) scale(0.12)"/><use href="#prPine" transform="translate(108 128) scale(0.02)"/><use href="#prPine" transform="translate(364 100) scale(0.24)"/><use href="#prPine" transform="translate(73 114) scale(0.14)"/><use href="#prPine" transform="translate(399 84) scale(0.40)"/><use href="#prPine" transform="translate(38 99) scale(0.29)"/><use href="#prPine" transform="translate(325 114) scale(0.16)"/><use href="#prPine" transform="translate(3 82) scale(0.46)"/><use href="#prPine" transform="translate(360 98) scale(0.33)"/><use href="#prPine" transform="translate(77 114) scale(0.18)"/><use href="#prPine" transform="translate(395 80) scale(0.53)"/><use href="#prPine" transform="translate(42 97) scale(0.37)"/><use href="#prPine" transform="translate(321 114) scale(0.19)"/><use href="#prPine" transform="translate(7 78) scale(0.59)"/><use href="#prPine" transform="translate(356 96) scale(0.40)"/><use href="#prPine" transform="translate(81 114) scale(0.20)"/><use href="#prPine" transform="translate(391 92) scale(0.25)"/><use href="#prPine" transform="translate(46 105) scale(0.18)"/><use href="#prPine" transform="translate(317 119) scale(0.09)"/><use href="#prPine" transform="translate(11 90) scale(0.32)"/><use href="#prPine" transform="translate(352 104) scale(0.22)"/><use href="#prPine" transform="translate(85 119) scale(0.11)"/><use href="#prPine" transform="translate(387 88) scale(0.38)"/><use href="#prPine" transform="translate(50 103) scale(0.26)"/><use href="#prPine" transform="translate(313 119) scale(0.12)"/><use href="#prPine" transform="translate(15 87) scale(0.44)"/><use href="#prPine" transform="translate(348 102) scale(0.29)"/><use href="#prPine" transform="translate(89 119) scale(0.13)"/><use href="#prPine" transform="translate(383 85) scale(0.49)"/><use href="#prPine" transform="translate(54 102) scale(0.32)"/><use href="#prPine" transform="translate(309 119) scale(0.13)"/><use href="#prPine" transform="translate(19 83) scale(0.54)"/><use href="#prPine" transform="translate(344 101) scale(0.35)"/><use href="#prPine" transform="translate(93 123) scale(0.05)"/><use href="#prPine" transform="translate(379 96) scale(0.25)"/><use href="#prPine" transform="translate(58 109) scale(0.16)"/><use href="#prPine" transform="translate(305 123) scale(0.06)"/><use href="#prPine" transform="translate(23 94) scale(0.30)"/><use href="#prPine" transform="translate(340 108) scale(0.19)"/><use href="#prPine" transform="translate(97 123) scale(0.07)"/><use href="#prPine" transform="translate(375 93) scale(0.35)"/><use href="#prPine" transform="translate(62 108) scale(0.22)"/><use href="#prPine" transform="translate(301 124) scale(0.07)"/><use href="#prPine" transform="translate(27 91) scale(0.40)"/><use href="#prPine" transform="translate(336 107) scale(0.25)"/><use href="#prPine" transform="translate(101 124) scale(0.07)"/><use href="#prPine" transform="translate(371 90) scale(0.45)"/><use href="#prPine" transform="translate(66 107) scale(0.27)"/><use href="#prPine" transform="translate(297 125) scale(0.07)"/><use href="#prPine" transform="translate(31 89) scale(0.49)"/><use href="#prPine" transform="translate(332 114) scale(0.11)"/><use href="#prPine" transform="translate(105 127) scale(0.03)"/><use href="#prPine" transform="translate(367 100) scale(0.23)"/><use href="#prPine" transform="translate(70 113) scale(0.14)"/><use href="#prPine" transform="translate(293 128) scale(0.03)"/><use href="#prPine" transform="translate(35 98) scale(0.28)"/><use href="#prPine" transform="translate(328 113) scale(0.16)"/><use href="#prPine" transform="translate(0 82) scale(0.45)"/></g>
<g fill="#101224"><path d="M0 107l77 36 96 27H0zm400-7q-31 42-115 53l-64 17h179z"/>
<use href="#prPine" transform="translate(0 92) scale(1.38)"/><use href="#prPine" transform="translate(16 85) scale(1.56)"/><use href="#prPine" transform="translate(30 81) scale(1.66)"/><use href="#prPine" transform="translate(44 105) scale(1.05)"/><use href="#prPine" transform="translate(58 104) scale(1.07)"/><use href="#prPine" transform="translate(68 121) scale(0.66)"/><use href="#prPine" transform="translate(82 123) scale(0.60)"/><use href="#prPine" transform="translate(92 134) scale(0.31)"/><use href="#prPine" transform="translate(101 136) scale(0.27)"/><use href="#prPine" transform="translate(308 127) scale(0.50)"/><use href="#prPine" transform="translate(321 124) scale(0.57)"/><use href="#prPine" transform="translate(337 107) scale(1.00)"/><use href="#prPine" transform="translate(345 113) scale(0.85)"/><use href="#prPine" transform="translate(363 91) scale(1.39)"/><use href="#prPine" transform="translate(379 99) scale(1.21)"/><use href="#prPine" transform="translate(391 77) scale(1.76)"/><use href="#prPine" transform="translate(400 54) scale(2.33)"/></g></svg>` +
      '<div class="pr-body"><h3 id="pr-title">Мне спокойно</h3>' +
      '<div class="pr-level">✦ &nbsp;Премиум' + (active ? ' активен' : '') + '&nbsp; ✦</div>' +
      '<ul>' +
      benefit('<path d="M12 2c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10 7-1 9-3 10-10Z"/><path d="M20 2v5m-2.5-2.5h5"/>','48 аффирмаций по темам','Деньги, успех, свобода и уверенность. По 12 фраз в каждой теме.') +
      benefit('<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-8v6"/>','Озвучка каждой фразы','Выбирайте женский или мужской голос. Для ночи есть отдельные записи.') +
      benefit('<path d="m2 19 8-14 5 9 3-5 5 10H2Zm5-9 3 2 3-2"/>','Ещё 4 челленджа','7 вечеров без телефона, 21 день благодарности, 14 дней дыхания и 7 дней доброты.') +
      '</ul><p class="premium-free">Бесплатно доступны ежедневные фразы, дыхательная практика, журнал, письма и два челленджа.</p>' +
      '<div class="pr-checkout" aria-live="polite">' + purchaseControls(active) + '</div></div></section>', true);
  }
  function purchaseControls(active) {
    if (demo) {
      return '<button class="sk-ok'+(active?'':' pr-buy')+'" type="button" data-act="'+(active?'unpremium':'buy')+'">'+
        (active ? 'Выключить демо' : 'Попробовать бесплатно')+'</button>' +
        '<small>Демо без списаний. Подписка не оформляется.</small>';
    }
    if (!billing) return '<small>Не удалось подключиться. Откройте приложение заново в Telegram.</small>';
    var info = billing.state();
    var note = info.message ? '<small class="pr-message">'+esc(info.message)+'</small>' : '';
    var support = '<small>В чате с ботом /terms покажет условия, /paysupport поможет с оплатой.</small>';
    if (active) {
      if (info.permanent) return '<p class="pr-until">Премиум владельца</p><small>Бесплатно и без ограничения срока</small>' +
        '<button class="sk-ok" type="button" data-act="close">Понятно</button>';
      var end = new Date(info.expiresAt);
      var until = human(ymd(end), true) + ' в ' + end.toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'});
      return '<p class="pr-until">Доступ до ' + until + '</p><small>Без автопродления</small>' +
        '<button class="sk-ok" type="button" data-act="close">Понятно</button>' + support;
    }
    if (info.status === 'claiming') return note;
    if (info.status === 'ready' && info.ownerAvailable) {
      return '<p class="pr-until">Доступ владельца</p><small>Бесплатно и без ограничения срока</small>' +
        '<label class="pr-code">Одноразовый код с компьютера' +
        '<input type="text" id="ownerCode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="XXXX-XXXX-XXXX-XXXX"></label>' +
        note + '<button class="sk-ok pr-buy" type="button" data-act="activateOwner" disabled>Активировать премиум</button>';
    }
    if (info.status === 'loading' || info.status === 'paying') {
      return note || '<small class="pr-message">' + (info.status === 'loading' ? 'Проверяем доступ…' : 'Ждём ответа Telegram…') + '</small>';
    }
    if (info.status === 'unavailable') return note + support;
    if (info.status !== 'ready' || !info.enabled || !Number.isSafeInteger(info.price) || info.price < 1 || info.recurring) {
      var pending = info.status === 'pending';
      return (note || '<small class="pr-message">' + (pending ? 'Ждём подтверждения оплаты. Повторно платить не нужно.' : 'Сейчас покупка недоступна.') + '</small>') +
        '<button class="sk-ok" type="button" data-act="checkPremium">' + (pending ? 'Проверить оплату' : 'Проверить доступ') + '</button>' + support;
    }
    return note +
      '<details class="pr-terms"><summary>Условия покупки</summary>' +
        '<p>Разовый платёж ' + info.price + ' ⭐ за 30 дней с момента оплаты. Доступ действует только для этого аккаунта Telegram. Автопродления нет.</p>' +
        '<p>Когда срок закончится, платные наборы и челленджи закроются. При возврате оплаты доступ прекращается.</p>' +
        '<p>За помощь с оплатой отвечает команда «Мне спокойно». Напишите /paysupport в чат с ботом.</p></details>' +
      '<label class="pr-consent"><input type="checkbox" id="premiumConsent" value="' + info.price + '" autocomplete="off">' +
        '<span>Принимаю условия покупки. Оплата один раз, без автопродления.</span></label>' +
      '<button class="sk-ok pr-buy" type="button" data-act="buy" disabled aria-label="Открыть на 30 дней за ' + info.price + ' звёзд Telegram">' +
        '<span>Открыть на 30 дней за <span class="pr-price">' + info.price + '&nbsp;<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M10.7 2.45a1.44 1.44 0 0 1 2.6 0l2.51 5.1 5.61.82a1.44 1.44 0 0 1 .8 2.45l-4.06 3.95.96 5.59a1.44 1.44 0 0 1-2.09 1.52L12 19.24l-5.03 2.64a1.44 1.44 0 0 1-2.09-1.52l.96-5.59-4.06-3.95a1.44 1.44 0 0 1 .8-2.45l5.61-.82z" fill="currentColor" stroke="currentColor" stroke-linejoin="round"/>' +
        '<path fill="#fff9cd" d="M12 3.5v9L4 10l5.1-.9z" opacity=".8"/></svg></span></span></button>';
  }
  var purchaseOrigin, purchaseKeyboard, hadAccess = premium();
  function paintPremium() {
    var active = premium();
    $('premiumOpen').setAttribute('aria-label', active ? 'Премиум активен. Посмотреть привилегии' : 'Премиум. Посмотреть привилегии');
    $('premiumOpen').classList.toggle('is-active', active);
  }
  function onAccessChange(e) {
    if (demo) return;
    var active = premium();
    var changed = hadAccess !== active;
    hadAccess = active;
    var visible = sheet.classList.contains('open') && panel.querySelector('.pr-view');
    var inPath = screen.classList.contains('open');
    if (changed && tab === 'ch' && inPath) render();
    if (changed && active && e.detail && (e.detail.purchased || e.detail.ownerActivated) && purchaseOrigin &&
        (visible || (!inPath && !sheet.classList.contains('open')))) {
      if (visible) sheetClose();
      if (inPath) close();
      celebratePremium(purchaseOrigin, purchaseKeyboard);
      purchaseOrigin = null;
      return;
    }
    if (!active && stopCelebration) stopCelebration();
    if (!stopCelebration) paintPremium();
    if (!visible) return;
    if (changed) {
      premiumSheet();
      return;
    }
    var footer = panel.querySelector('.pr-checkout');
    var next = purchaseControls(active);
    if (!footer || footer.dataset.last === next) return;
    var entry = $('ownerCode');
    if (entry && next.indexOf('id="ownerCode"') >= 0 && !footer.dataset.last) {
      footer.dataset.last = next;
      return;
    }
    var old = $('premiumConsent'), terms = footer.querySelector('details');
    var checked = old && old.checked, opened = terms && terms.open;
    footer.innerHTML = next;
    footer.dataset.last = next;
    var consent = $('premiumConsent');
    if (old && consent && consent.value === old.value) {
      if (opened) footer.querySelector('details').open = true;
      if (checked) { consent.checked = true; footer.querySelector('[data-act=buy]').disabled = false; }
    }
  }
  panel.addEventListener('input', function (e) {
    if (e.target.id !== 'ownerCode') return;
    var button = panel.querySelector('[data-act=activateOwner]');
    if (button) button.disabled = !/^[A-Z2-9]{16}$/.test(e.target.value.toUpperCase().replace(/[\s-]/g,''));
  });
  panel.addEventListener('change', function (e) {
    if (e.target.id !== 'premiumConsent') return;
    var button = panel.querySelector('[data-act=buy]');
    if (button) button.disabled = !e.target.checked;
  });
  $('premiumOpen').addEventListener('click', premiumSheet);
  window.addEventListener('mne-open-premium', premiumSheet);
  window.addEventListener('mne-premium-change', onAccessChange);
  window.addEventListener('mne-premium-off', onAccessChange);
  paintPremium();
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && sheet.classList.contains('open')) sheetClose();
  });

  // The dialog stays independent of both the document and the My Path scroller.
  var premiumPage, sheetTimer, drag;
  function updatePhoneInset() {
    // На некоторых Samsung в полноэкранном режиме Telegram сообщает нулевой отступ.
    var android = tg && tg.platform === 'android' && (tg.isFullscreen ||
      (tg.contentSafeAreaInset && tg.contentSafeAreaInset.top > 0));
    sheet.classList.toggle('pr-android', !!android);
  }
  if (tg && tg.onEvent) {
    try {
      tg.onEvent('fullscreenChanged', updatePhoneInset);
      tg.onEvent('contentSafeAreaChanged', updatePhoneInset);
    } catch (_) {}
  }
  function lockPremium() {
    if (premiumPage) return;
    var home = document.querySelector('.wrap');
    premiumPage = {x:window.scrollX, y:window.scrollY, home:home,
      opener:document.activeElement, inPath:screen.classList.contains('open')};
    document.documentElement.classList.add('pr-open');
    home.inert = true;
    screen.inert = true;
    sheet.setAttribute('aria-labelledby','pr-title');
  }
  function unlockPremium() {
    if (!premiumPage) return;
    var page = premiumPage;
    premiumPage = null;
    page.home.inert = false;
    screen.inert = false;
    sheet.removeAttribute('aria-labelledby');
    document.documentElement.classList.remove('pr-open');
    var target = page.opener;
    if (!target || target === document.body || !target.isConnected || !target.getClientRects().length) {
      target = page.inPath ? $('pathClose') : $('premiumOpen');
    }
    target.focus({preventScroll:true});
    if (window.scrollY !== page.y || window.scrollX !== page.x) window.scrollTo(page.x, page.y);
  }
  function sheetOpen(html, isPremium) {
    clearTimeout(sheetTimer);
    if (!screen.classList.contains('open') && tg && tg.BackButton) {try {tg.BackButton.offClick(sheetClose); tg.BackButton.onClick(sheetClose); tg.BackButton.show();} catch (_) {}}
    if (drag) resetDrag();
    if (isPremium) { updatePhoneInset(); lockPremium(); } else unlockPremium();
    sheet.classList.remove('exit-up');
    sheet.classList.toggle('premium-mode', !!isPremium);
    var top = isPremium ? '<div class="pr-tools">' +
      '<button type="button" class="sk-grip pr-grip" aria-label="Закрыть премиум" data-act="close"></button>' +
      '<button class="premium-close" type="button" aria-label="Закрыть" data-act="close">×</button></div>' :
      '<div class="sk-grip"></div>';
    panel.innerHTML = top + html;
    panel.classList.remove('pr-scrolled');
    panel.style.setProperty('--pr-scroll','0');
    sheet.hidden = false;
    panel.scrollTop = 0;
    void sheet.offsetWidth;
    sheet.classList.add('open');
    if (isPremium) panel.querySelector('.premium-close').focus({preventScroll:true});
  }
  function sheetClose(upward) {
    if (!sheet.classList.contains('open')) return;
    if (!screen.classList.contains('open') && tg && tg.BackButton) {try {tg.BackButton.offClick(sheetClose);tg.BackButton.hide();} catch (_) {}}
    sheet.classList.toggle('exit-up', upward === true && !!premiumPage);
    sheet.classList.remove('open');
    var entry = $('ownerCode');
    if (entry) {entry.blur();entry.value = '';}
    if (drag) resetDrag();
    unlockPremium();
    sheetTimer=setTimeout(function () {
      if (!sheet.classList.contains('open')) {
        sheet.hidden = true;
        sheet.classList.remove('exit-up');
      }
    }, 310);
  }
  panel.addEventListener('scroll', function () {
    if (!premiumPage) return;
    panel.classList.toggle('pr-scrolled', panel.scrollTop > 3);
    panel.style.setProperty('--pr-scroll', Math.max(0, Math.min(1, panel.scrollTop / 38)));
  }, {passive:true});
  // Вся верхняя полоса, кроме крестика, тянет окно. Список прокручивается как обычно.
  function resetDrag() {
    drag = null;
    panel.classList.remove('pr-dragging');
    sheet.classList.remove('pr-tracking');
    panel.style.removeProperty('--pr-drag');
    sheet.style.removeProperty('--pr-opacity');
  }
  panel.addEventListener('pointerdown', function(e) {
    var bar = e.target.closest('.pr-tools');
    if (!bar || e.target.closest('.premium-close') || !premiumPage || !e.isPrimary || e.button !== 0 || drag) return;
    bar.removeEventListener('click',suppressDragClick,true);
    var rect = panel.getBoundingClientRect();
    var offset = rect.bottom - sheet.getBoundingClientRect().bottom;
    drag = {id:e.pointerId, bar:bar, x:e.clientX, y:e.clientY, offset:offset, height:rect.height,
      last:e.clientY, time:e.timeStamp, velocity:0, moved:false};
    e.target.setPointerCapture(e.pointerId);
  });
  panel.addEventListener('pointermove', function(e) {
    if (!drag || drag.id !== e.pointerId) return;
    var dy = e.clientY - drag.y;
    if (Math.abs(dy) < 4 && Math.abs(e.clientX - drag.x) < 4 && !drag.moved) return;
    if (!drag.moved) {
      drag.moved = true;
      panel.classList.add('pr-dragging');
      sheet.classList.add('pr-tracking');
    }
    var dt = e.timeStamp - drag.time;
    if (dt > 0) {
      var speed = (e.clientY - drag.last) / dt;
      drag.velocity = dt > 100 ? speed : .4 * drag.velocity + .6 * speed;
      drag.last = e.clientY;
      drag.time = e.timeStamp;
    }
    var y = dy + drag.offset;
    panel.style.setProperty('--pr-drag', y + 'px');
    var travel = y < 0 ? sheet.clientHeight : drag.height;
    sheet.style.setProperty('--pr-opacity', Math.max(0, 1 - Math.abs(y) / travel));
  });
  panel.addEventListener('pointerup', function(e) {
    if (!drag || drag.id !== e.pointerId) return;
    var dy = e.clientY - drag.y, distance = Math.abs(dy);
    if (drag.moved || distance >= 4) {
      var bar = drag.bar;
      bar.addEventListener('click', suppressDragClick, {once:true, capture:true});
      setTimeout(function(){bar.removeEventListener('click',suppressDragClick,true);},350);
    }
    var velocity = e.timeStamp - drag.time < 100 ? drag.velocity : 0;
    var fast = distance >= 20 && velocity * Math.sign(dy) > .36;
    // Над ручкой мало места, поэтому для движения вверх порог короче.
    var threshold = dy < 0 ? Math.min(42, Math.max(22, drag.y * .44)) : Math.min(94, drag.height * .14);
    if (distance > Math.abs(e.clientX - drag.x) && (distance >= threshold || fast)) {
      sheetClose(dy < 0);
    } else resetDrag();
  });
  function suppressDragClick(e) {
    if (e.detail !== 0) {e.preventDefault(); e.stopPropagation();}
  }
  function cancelDrag(e) { if (drag && drag.id === e.pointerId) resetDrag(); }
  panel.addEventListener('pointercancel',cancelDrag);
  panel.addEventListener('lostpointercapture',cancelDrag);
  var toastEl;
  function toast(msg, duration) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'mp-toast'; toastEl.setAttribute('role','status'); screen.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, duration || 1800);
  }

  // ================= Экран =================
  function render() {
    screen.querySelectorAll('.mp-tabs button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === tab); });
    body.innerHTML = tab === 'log' ? renderLog() : tab === 'ch' ? renderCh() : renderMail();
  }
  function onAct(e) {
    var el = e.target.closest('[data-act]'); if (!el) return;
    var a = el.dataset.act, id = el.dataset.id;
    if (a === 'pick' || a === 'start' || a === 'mark') {
      var challenge = CH.find(function (item) { return item.id === id; });
      if (!challenge) return;
      if (!challenge.free && !premium()) { premiumSheet(); return; }
    }
    if (a === 'save') saveLog();
    else if (a === 'edit') { editing = true; render(); }
    else if (a === 'pick') pick(id);
    else if (a === 'premium') premiumSheet();
    else if (a === 'start') { var started = changeChallenge('start', id); sheetClose(); if (started) haptic('medium'); render(); }
    else if (a === 'mark') { if (!changeChallenge('mark', id)) return; haptic('medium'); toast('Сегодня отмечено ✓'); render(); }
    else if (a === 'askQuit' || a === 'chdone') confirmQuit(id);
    else if (a === 'quit') {
      var attempt = chState()[id]; sheetClose();
      if (attempt && (el.dataset.start === undefined || (attempt.start === el.dataset.start && attempt.days.length === +el.dataset.count))) {
        changeChallenge('quit', id);
      } else toast('Прогресс изменился. Проверьте отметки.');
      render();
    }
    else if (a === 'period') selectDate(+el.dataset.p);
    else if (a === 'retry') retryLetter(id);
    else if (a === 'seal') seal();
    else if (a === 'env') env(id);
    else if (a === 'peek' && demo) {
      var m = get(mailKey, []); m.forEach(function (x) { if (x.id === id) x.open = today(); });
      if (!put(mailKey, m)) { el.textContent = 'Нет места на устройстве'; return; }
      rememberDraft(); env(id); render();
    }
    else if (a === 'checkPremium' && billing) billing.refresh(true);
    else if (a === 'activateOwner') {
      var input = $('ownerCode');
      if (!billing || !input || el.disabled || premium() || !sheet.classList.contains('open')) return;
      purchaseOrigin = el.getBoundingClientRect();
      purchaseKeyboard = e.detail === 0;
      input.blur();
      billing.claimOwner(input.value);
    }
    else if (a === 'buy') {
      if (premium() || !sheet.classList.contains('open')) return;
      var origin = el.getBoundingClientRect();
      if (!demo) {
        if (!billing || el.disabled) return;
        var offer = billing.state(), consent = $('premiumConsent');
        if (!consent || !consent.checked || offer.status !== 'ready' || !offer.enabled ||
            offer.recurring || Number(consent.value) !== offer.price) return;
        purchaseOrigin = origin;
        purchaseKeyboard = e.detail === 0;
        el.disabled = true;
        billing.buy(true);
        return;
      }
      put(premiumKey, 1);
      if (!premium()) { el.textContent = 'Не удалось сохранить. Попробуйте ещё раз'; return; }
      sheetClose();
      if (screen.classList.contains('open')) close();
      if (tab==='ch') render();
      celebratePremium(origin, e.detail === 0);
    }
    else if (a === 'unpremium' && demo) {
      if (!put(premiumKey, 0)) { el.textContent = 'Не удалось сохранить. Попробуйте ещё раз'; return; }
      if (window.dispatchEvent) window.dispatchEvent(new Event('mne-premium-off'));
      paintPremium(); sheetClose(); if (tab==='ch') render();
    }
    else if (a === 'close') sheetClose();
  }
  body.addEventListener('click', onAct);
  // «Свой день» в письме: любая дата в будущем
  body.addEventListener('change', function (e) {
    if (e.target.id !== 'mpOwnDate') return;
    if (!e.target.value) { selectDate(30); return; }
    if (e.target.value <= today() || e.target.value > monthDate(120)) {
      toast('Выберите будущую дату в пределах 10 лет'); e.target.value = ''; selectDate(0, ''); return;
    }
    selectDate(0, e.target.value);
  });
  panel.addEventListener('click', onAct);
  $('pathSheetBg').addEventListener('click', sheetClose);
  screen.querySelector('.mp-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (!b) return;
    if (tab === b.dataset.tab && tab !== 'ch') return;
    rememberDraft();
    tab = b.dataset.tab; if (tab === 'ch' && profile) profile.sync(); editing = false; haptic(); render(); body.scrollTop = 0;
  });

  function onBack() { if (!sheet.hidden) sheetClose(); else close(); }
  var TITLES = { log: 'Журнал', ch: 'Челленджи', mail: 'Письмо себе' };
  function open(only) {
    // из меню открывается сразу нужный раздел — без вкладок, с его названием
    if (typeof only === 'string' && TITLES[only]) tab = only;
    if (tab === 'ch' && profile) profile.sync();
    var single = typeof only === 'string';
    screen.querySelector('.mp-tabs').hidden = single;
    screen.querySelector('.mp-top h2').textContent = single ? TITLES[tab] : 'Мой путь';
    editing = false; haptic(); render();
    screen.hidden = false; document.documentElement.classList.add('mp-open');
    void screen.offsetWidth; screen.classList.add('open');
    if (tg && tg.BackButton) { try { tg.BackButton.onClick(onBack); tg.BackButton.show(); } catch (e) {} }
  }
  function close() {
    rememberDraft();
    screen.classList.remove('open'); document.documentElement.classList.remove('mp-open');
    setTimeout(function () { if (!screen.classList.contains('open')) screen.hidden = true; }, 300);
    if (tg && tg.BackButton) { try { tg.BackButton.offClick(onBack); tg.BackButton.hide(); } catch (e) {} }
  }
  openBtn.addEventListener('click', function () { open(); });
  $('pathClose').addEventListener('click', close);
  window.PathScreen = { open: open, close: close };
})();
