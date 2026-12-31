// Вне Mini App и в автономном демо остаётся локальное хранилище path.js.
(function () {
  'use strict';
  window.createChallengeProfile = function (tg, account, goals, redraw) {
    const meta = document.querySelector('meta[name="profile-api"]');
    if (!tg || !tg.initData || !account || location.protocol !== 'https:' || !meta || !meta.content) return null;
    const url = meta.content, owner = String(account), key = 'mpCh:' + owner;
    let snapshot = null, pending = [], busy = false, retry, delay = 5000;
    let issue = '', cached = true;
    try {
      const cache = JSON.parse(localStorage.getItem(key));
      if (cache && Array.isArray(cache.pending)) {
        snapshot = cache.snapshot;
        pending = cache.pending;
      }
    } catch (_) {}

    function save() {
      try {
        localStorage.setItem(key, JSON.stringify({snapshot, pending}));
        cached = true;
      } catch (_) { cached = false; }
    }
    function notice() {
      if (!cached && pending.length) return 'Не удалось сохранить отметки на устройстве. До синхронизации они могут потеряться.';
      if (issue === 'session') return 'Для синхронизации откройте приложение заново через Telegram.';
      if (issue === 'rejected') return 'Изменение не принято. Проверьте дату устройства и доступ к челленджу.';
      if (issue === 'changed') return 'На другом устройстве прогресс изменился. Проверьте отметки.';
      if (issue === 'network') return pending.length
        ? 'Изменения сохранены здесь. Когда появится связь, попробуем отправить их снова.'
        : 'Не удалось обновить прогресс. Когда появится связь, попробуем ещё раз.';
      return '';
    }
    function version(id) {
      return snapshot && snapshot[id] ? snapshot[id].version : 0;
    }
    function read() {
      const current = {};
      for (const goal of goals) {
        const s = snapshot && snapshot[goal.id];
        if (s && s.start) current[goal.id] = {start:s.start, days:s.days.slice()};
      }
      for (const op of pending) {
        const state = current[op.id];
        if (op.type === 'start' && !state) current[op.id] = {start:op.day, days:[]};
        if (op.type === 'quit') delete current[op.id];
        if (op.type === 'mark' && state && !state.days.includes(op.day)) state.days.push(op.day);
      }
      return current;
    }
    function change(type, id, day) {
      const goal = goals.find(g => g.id === id), state = read()[id];
      if (!goal || (type === 'start' ? !!state : !state)) return false;
      if (type === 'mark' && (state.days.includes(day) || day < state.start || state.days.length >= goal.days)) return false;
      const op = {type,id,version:snapshot ? version(id) : null};
      if (type !== 'mark') op.stamp = Date.now();
      if (type === 'quit') op.count = state.days.length;
      else op.day = day;
      pending.push(op);
      save();
      sync();
      return true;
    }

    async function request(change) {
      const abort = new AbortController();
      const timeout = setTimeout(() => abort.abort(), 12000);
      try {
        const response = await fetch(url, {method:'POST', headers:{'Content-Type':'application/json'},
          signal:abort.signal, credentials:'omit', redirect:'error', cache:'no-store',
          body:JSON.stringify({initData:tg.initData,account:owner,change})});
        if (response.status === 400 && change && (await response.json()).code === 'invalid') {
          return null;
        }
        if (change && response.status === 403 && (await response.json()).code === 'premium') {
          if (window.MnePremium) window.MnePremium.refresh();
          return null;
        }
        if (!response.ok) throw new Error('profile ' + response.status);
        const data = await response.json();
        if (data.owner !== owner || !data.challenges) throw new Error('profile mismatch');
        return data;
      } finally { clearTimeout(timeout); }
    }

    // Действия идут в порядке нажатий. Старый телефон не может заменить всю запись.
    function accept(op, data) {
      snapshot = data.challenges;
      if (!op) {
        // Пока загружался первый ответ, человек мог нажать «Начать» и сразу отметить день.
        // Если попытка уже открыта на другом телефоне, оставляем её и досылаем отметку.
        const seen = new Set();
        pending = pending.filter(item => {
          if (item.version !== null) return true;
          item.version = version(item.id);
          const first = !seen.has(item.id);
          seen.add(item.id);
          return !(first && item.type === 'start' && snapshot[item.id]?.start);
        });
        return;
      }
      pending.shift();
      const row = snapshot[op.id];
      const duplicate = row && (op.type === 'mark'
        ? row.version === op.version && row.days.includes(op.day)
        : row.version === Math.max(op.stamp, op.version + 1) &&
          row.start === (op.type === 'quit' ? '' : op.day));
      if (row && (row.version === data.applied || duplicate)) {
        for (const item of pending) if (item.id === op.id) item.version = row.version;
      } else {
        // На другом устройстве уже новая попытка. Не переносим в неё старые действия.
        pending = pending.filter(item => item.id !== op.id);
        issue = 'changed';
      }
    }
    async function sync() {
      if (busy) return;
      busy = true;
      clearTimeout(retry);
      try {
        do {
          const op = snapshot ? pending[0] : undefined;
          const data = await request(op);
          const before = JSON.stringify(read()), previousNotice = notice();
          if (data) {
            issue = '';
            accept(op, data);
          } else {
            issue = 'rejected';
            pending = pending.filter(item => item.id !== op.id);
          }
          save();
          delay = 5000;
          if (before !== JSON.stringify(read()) || previousNotice !== notice()) redraw();
        } while (pending.length);
      } catch (e) {
        const previousNotice = notice();
        issue = /profile (401|403)/.test(e.message) ? 'session' : 'network';
        if (previousNotice !== notice()) redraw();
        if (!document.hidden && issue !== 'session') {
          retry = setTimeout(sync, delay);
          delay = Math.min(delay * 2, 120000);
        }
      } finally { busy = false; }
    }
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
    sync();
    return {read, change, sync, notice};
  };
})();
