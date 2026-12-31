// Серия «огонёк»: сколько дней подряд человек занимается.
// День засчитывается, если дыхательная практика пройдена до конца ИЛИ аффирмации слушали 5 минут.
// Раз в неделю (пн–вс) можно пропустить один день — «заморозка», огонёк не гаснет.
// Дни хранятся на телефоне и в облаке Telegram (CloudStorage), чтобы не потерялись при смене телефона.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var line = $('streak'), sheet = $('streakSheet');
  if (!line || !sheet) return;

  var tg = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData ? window.Telegram.WebApp : null;
  var cloud = null;
  try { cloud = tg && tg.CloudStorage && tg.isVersionAtLeast('6.9') ? tg.CloudStorage : null; } catch (e) {}
  var KEY = 'streakDays', LISTEN_KEY = 'streakListen', LISTEN_GOAL = 300;
  var localKey = window.MneKey || function (key) { return tg ? null : key; };

  function load(k) {
    var key = localKey(k);
    try { return key ? localStorage.getItem(key) : null; } catch (e) { return null; }
  }
  function store(k, v) {
    var key = localKey(k);
    try { if (key) localStorage.setItem(key, v); } catch (e) {}
  }
  function haptic(kind) { try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(kind || 'light'); } catch (e) {} }

  // --- Даты: «2026-12-05» по часам телефона ---
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function monday(d) { return addDays(d, -((d.getDay() + 6) % 7)); }   // понедельник той же недели

  var days = {}, reading = false;
  var DAY = 86400000, CLOUD_LIMIT = 4096;
  var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  function validDay(key) {
    if (typeof key !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(key)) return false;
    var time = Date.parse(key);
    return isFinite(time) && new Date(time).toISOString().slice(0, 10) === key;
  }

  // На устройстве по-прежнему храним массив. В Telegram длинные списки
  // упаковываем по шесть календарных дней в знак, включая дни пропусков.
  function forCloud(list) {
    var json = JSON.stringify(list);
    if (json.length <= CLOUD_LIMIT) return json;
    var start = Date.parse(list[0]);
    var size = 1 + Math.floor((Date.parse(list[list.length - 1]) - start) / (6 * DAY));
    if (size > CLOUD_LIMIT) return null;
    var blocks = new Array(size).fill(0);
    list.forEach(function (key) {
      var index = (Date.parse(key) - start) / DAY;
      blocks[Math.floor(index / 6)] |= 1 << (index % 6);
    });
    var mask = blocks.map(function (n) { return alphabet[n]; }).join('');
    json = JSON.stringify({ first: list[0], mask: mask });
    return json.length <= CLOUD_LIMIT ? json : null;
  }

  function parse(json) {
    var data;
    try { data = JSON.parse(json || '[]'); } catch (e) { return null; }
    if (Array.isArray(data)) return data.filter(validDay);
    if (!data || !validDay(data.first) || typeof data.mask !== 'string' ||
        data.mask.length > CLOUD_LIMIT || !/^[A-Za-z0-9_-]+$/.test(data.mask)) return null;
    var start = Date.parse(data.first), list = [];
    for (var i = 0; i < data.mask.length; i++) {
      var block = alphabet.indexOf(data.mask[i]);
      for (var j = 0; j < 6; j++) {
        if (block & (1 << j)) list.push(new Date(start + (i * 6 + j) * DAY).toISOString().slice(0, 10));
      }
    }
    return list;
  }
  (parse(load(KEY)) || []).forEach(function (d) { days[d] = 1; });

  // При ошибке чтения не затираем данные второго устройства. Пока идёт запрос,
  // новые отметки остаются в days и попадут в объединённый список при ответе.
  function sync() {
    if (!cloud || reading) return;
    reading = true;
    try {
      cloud.getItem(KEY, function (err, val) {
        reading = false;
        if (err) return;
        var remote = parse(val);
        if (!remote) return;
        var before = Object.keys(days).length;
        remote.forEach(function (d) { days[d] = 1; });
        var list = Object.keys(days).sort();
        if (list.length !== before) {
          store(KEY, JSON.stringify(list));
          render();
        }
        if (list.length === remote.length) return;
        var merged = forCloud(list);
        if (merged) { try { cloud.setItem(KEY, merged, function () {}); } catch (e) {} }
      });
    } catch (e) { reading = false; }
  }

  // --- Подсчёт серии ---
  // Идём от сегодня назад. Сегодня ещё не занимались — серия не сгорела, считаем со вчера.
  // Пропущенный день закрывает «заморозка», если в той неделе она ещё не потрачена.
  function compute() {
    var today = new Date(), first = Object.keys(days).sort()[0];
    var res = { count: 0, frozen: {}, today: !!days[ymd(today)], freezeLeft: 1 };
    if (!first) return res;
    var usedWeek = {}, d = res.today ? today : addDays(today, -1);
    while (ymd(d) >= first) {
      var k = ymd(d);
      if (days[k]) res.count++;
      else {
        var w = ymd(monday(d));
        if (usedWeek[w]) break;
        usedWeek[w] = 1; res.frozen[k] = 1;
      }
      d = addDays(d, -1);
    }
    // если серия прервалась прямо на «заморозке» — она была не нужна
    if (!res.count) res.frozen = {};
    res.freezeLeft = usedWeek[ymd(monday(today))] && res.count ? 0 : 1;
    return res;
  }

  function plural(n) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? 'день' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'дня' : 'дней';
  }

  // --- Строчка под подзаголовком и окошко ---
  var els = {
    text: $('streakText'), title: $('streakTitle'), note: $('streakNote'), week: $('streakWeek'),
    freeze: $('streakFreeze'), close: $('streakClose'), bg: $('streakBg'),
  };
  var WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  function render() {
    var s = compute();
    line.classList.toggle('is-off', s.count === 0);
    els.text.textContent = s.count ? s.count + ' ' + plural(s.count) + ' подряд' : 'Начните серию сегодня';
    els.title.textContent = s.count ? s.count + ' ' + plural(s.count) + ' подряд' : 'Серия ещё не началась';
    els.note.textContent = s.today ? 'Сегодня засчитано — огонёк горит 🔥' :
      s.count ? 'Позанимайтесь сегодня, чтобы огонёк не погас' :
      'Пройдите дыхательную практику или послушайте аффирмации 5 минут — и огонёк загорится';
    els.freeze.textContent = s.freezeLeft ? '❄ Можно пропустить 1 день в неделю — огонёк не погаснет'
      : '❄ Пропуск на этой неделе уже использован';
    var mon = monday(new Date()), todayKey = ymd(new Date()), html = '';
    for (var i = 0; i < 7; i++) {
      var k = ymd(addDays(mon, i));
      var cls = days[k] ? 'ok' : s.frozen[k] ? 'fr' : '';
      html += '<div class="sk-d ' + cls + (k === todayKey ? ' now' : '') + '"><i></i>' + WD[i] + '</div>';
    }
    els.week.innerHTML = html;
  }

  function onBack() { closeSheet(); }
  function openSheet() {
    haptic();
    render();
    sheet.hidden = false;
    void sheet.offsetWidth;
    sheet.classList.add('open');
    if (tg && tg.BackButton) { try { tg.BackButton.onClick(onBack); tg.BackButton.show(); } catch (e) {} }
  }
  function closeSheet() {
    sheet.classList.remove('open');
    setTimeout(function () { if (!sheet.classList.contains('open')) sheet.hidden = true; }, 300);
    if (tg && tg.BackButton) { try { tg.BackButton.offClick(onBack); tg.BackButton.hide(); } catch (e) {} }
  }
  line.addEventListener('click', openSheet);
  els.close.addEventListener('click', closeSheet);
  els.bg.addEventListener('click', closeSheet);

  // --- Засчитать сегодняшний день ---
  function markToday() {
    var k = ymd(new Date());
    if (days[k]) return;
    days[k] = 1;
    store(KEY, JSON.stringify(Object.keys(days).sort()));
    render();
    sync();
    // огонёк «вспыхивает»
    line.classList.remove('pop'); void line.offsetWidth; line.classList.add('pop');
    haptic('medium');
  }

  // Аффирмации: копим минуты прослушивания за день (и в фоне тоже)
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now(), dt = Math.min(30, (now - lastTick) / 1000); lastTick = now;
    if (!(window.AffirmApp && window.AffirmApp.isPlaying && window.AffirmApp.isPlaying())) return;
    var k = ymd(new Date()), rec = {};
    try { rec = JSON.parse(load(LISTEN_KEY) || '{}'); } catch (e) {}
    if (rec.day !== k) rec = { day: k, sec: 0 };
    rec.sec += dt;
    store(LISTEN_KEY, JSON.stringify(rec));
    if (rec.sec >= LISTEN_GOAL) markToday();
  }, 5000);

  // Полночь прошла, пока приложение открыто, — пересчитать
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { render(); sync(); } });

  window.Streak = { markToday: markToday, render: render, _days: function () { return days; } };
  render();
  sync();
})();
