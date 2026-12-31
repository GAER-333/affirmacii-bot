// Telegram Stars. Сервер подтверждает и срок доступа, и содержимое каждого набора.
// Автономный HTML этот модуль не загружает.
(function () {
  'use strict';
  const app = window.Telegram?.WebApp;
  const owner = String(app?.initDataUnsafe?.user?.id || '');
  const raw = app?.initData;
  const url = document.querySelector('meta[name="premium-api"]')?.content;
  const sameUser = () => !!owner && !!raw && raw === app?.initData &&
    owner === String(app?.initDataUnsafe?.user?.id) && location.protocol === 'https:' && !!url;
  const previews = AFFIRMATION_PACKS.map(p => p.phrases.slice(0,3));
  const bank = new Map();
  let info = {status:'loading', enabled:false, recurring:false, price:99, expiresAt:null, message:''};
  let revision=0, deadline=0, monotonicEnd=0, expiry, retry, watchdog, lastActive=false, checking=false, refreshQueued=false;
  const storageKey='mne:'+owner+':pending-premium';
  const badgeKey='mne:'+owner+':premium-badge';
  // Память об оформлении для следующего входа. На active() и каталог она не влияет.
  function rememberBadge(value) {
    if (!owner) return;
    try {
      if (value==null) localStorage.removeItem(badgeKey);
      else if (sameUser()) localStorage.setItem(badgeKey,String(value));
    } catch {}
  }
  let awaiting=0, permanent=false, confirmingOwner=false;
  try {
    const saved=Number(sessionStorage.getItem(storageKey));
    if (saved>Date.now() && saved<=Date.now()+600000) awaiting=saved;
  } catch {}
  function waitForPayment(value) {
    awaiting=value ? Date.now()+600000 : 0;
    try {
      if (value) sessionStorage.setItem(storageKey,String(awaiting));
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }
  const active = () => sameUser() && (permanent || (deadline>Date.now() && monotonicEnd>performance.now()));
  function publish(changes, purchased=false, ownerActivated=false) {
    info={...info,...changes};
    if (info.status!=='loading') delete document.documentElement.dataset.premiumBoot;
    const current=active();
    const lost=lastActive && !current;
    lastActive=current;
    if (lost) {
      bank.clear();
      AFFIRMATION_PACKS.forEach((p,i)=>{p.phrases=previews[i].slice()});
      window.dispatchEvent(new Event('mne-premium-off'));
    }
    window.dispatchEvent(new CustomEvent('mne-premium-change',{detail:{purchased:!!purchased && current,ownerActivated:ownerActivated && current}}));
  }
  async function post(suffix,body={}) {
    if (!sameUser()) throw Error('session');
    const abort=new AbortController();
    const timeout=setTimeout(()=>abort.abort(),12500);
    try {
      const res=await fetch(url+suffix,{method:'POST',headers:{'Content-Type':'application/json'},
        credentials:'omit',cache:'no-store',redirect:'error',signal:abort.signal,
        body:JSON.stringify({initData:raw,account:owner,...body})});
      if (!res.ok) {
        if (res.status===429 && suffix==='/invoice') {
          const reason=await res.json().catch(()=>({}));
          if (reason?.code==='checkout_pending') throw Error('checkout_pending');
          if (reason?.code==='rate_limit') throw Error('rate_limit');
        }
        throw Error('http '+res.status);
      }
      const data=await res.json();
      if (data.owner!==owner || !sameUser()) throw Error('session');
      return data;
    } finally {clearTimeout(timeout)}
  }
  function armExpiry() {
    clearTimeout(expiry);
    if (!deadline) return;
    // 30 дней превышают допустимую задержку одного setTimeout.
    expiry=setTimeout(()=>{
      if (active()) {armExpiry();return}
      deadline=monotonicEnd=0;
      rememberBadge(null);
      publish({expiresAt:null,status:'loading',message:'Проверяем срок действия…'});
      refresh();
    },Math.max(1,Math.min(86400000,deadline-Date.now(),monotonicEnd-performance.now())));
  }
  function setAccess(data) {
    if (typeof data.active!=='boolean'||data.price!==99||data.recurring!==false||
        !Number.isSafeInteger(data.serverTime)) throw Error('offer');
    const lifetime=data.permanent===true;
    if (lifetime && (!data.active || data.expiresAt!==null)) throw Error('owner');
    if (data.active) {
      const left=data.expiresAt-data.serverTime;
      if ((!lifetime && (!Number.isSafeInteger(data.expiresAt)||left<=0||left>30*86400000)) ||
         !AFFIRMATION_PACKS.every(p=>Array.isArray(data.catalog?.[p.id])&&data.catalog[p.id].length===12&&
          data.catalog[p.id].every(x=>typeof x==='string'&&x.trim()))) throw Error('catalog');
      AFFIRMATION_PACKS.forEach(p=>{p.phrases=data.catalog[p.id].slice()});
      deadline=lifetime ? 0 : Date.now()+left;
      monotonicEnd=lifetime ? 0 : performance.now()+left;
    } else deadline=monotonicEnd=0;
    permanent=lifetime;
    rememberBadge(lifetime ? 'owner' : data.active ? deadline : 'free');
    armExpiry();
  }
  function later(attempt) {
    clearTimeout(retry);
    if (document.hidden) return;
    if (awaiting && attempt < 6) {
      retry=setTimeout(()=>refresh(attempt+1),[900,1700,3200,5500,8500,12000][attempt]);
    } else if (awaiting || active()) {
      retry=setTimeout(()=>refresh(6),awaiting ? 60000 : 300000);
    }
  }
  async function refresh(attempt=0, manual=false) {
    if (!sameUser()) {
      revision++;
      permanent=confirmingOwner=false;
      rememberBadge(null);
      deadline=monotonicEnd=0;
      clearTimeout(expiry);clearTimeout(retry);
      publish({status:'unavailable',enabled:false,expiresAt:null,message:'Откройте приложение из чата с ботом в Telegram.'});
      return;
    }
    if (info.status==='paying'||info.status==='claiming') return;
    if (checking) {refreshQueued=true;return;}
    checking=true;
    const token=++revision;
    if (awaiting && awaiting<=Date.now()) waitForPayment(false);
    if (manual || (!active() && !awaiting && info.status!=='ready')) {
      publish({status:'loading',enabled:false,message:awaiting?'Проверяем оплату…':'Проверяем доступ…'});
    }
    try {
      const reply=await post('');
      if (revision!==token) return;
      setAccess(reply);
      const purchased=!!awaiting && reply.active && !permanent;
      const ownerActivated=confirmingOwner && permanent;
      confirmingOwner=false;
      if (reply.active) waitForPayment(false);
      const allowed=reply.enabled===true && typeof app.openInvoice==='function';
      publish({status:awaiting?'pending':'ready',enabled:allowed,expiresAt:reply.expiresAt,
        ownerAvailable:reply.ownerAvailable===true,
        message:reply.active||reply.ownerAvailable?'':awaiting?'Ждём подтверждения от Telegram. Повторно платить не нужно.':
          !reply.enabled?(manual && !reply.active?'Активного премиума нет. Продажи пока закрыты.':'Продажи пока закрыты.'):!allowed?'Обновите Telegram для оплаты звёздами.':''},purchased,ownerActivated);
    } catch(e) {
      if (revision!==token) return;
      const sessionError=e.message==='session'||/^http (401|403)$/.test(e.message);
      if (sessionError) {permanent=confirmingOwner=false;deadline=monotonicEnd=0;rememberBadge(null);}
      publish({status:awaiting?'pending':'error',enabled:false,message:sessionError?
        'Откройте приложение заново из Telegram.':awaiting?'Проверим оплату, когда появится связь. Повторно платить не нужно.':
        'Не удалось проверить доступ. Попробуйте ещё раз.'});
    } finally {
      checking=false;
      if (refreshQueued) {refreshQueued=false;refresh();}
      else if (revision===token) later(attempt);
    }
  }
  async function claimOwner(value) {
    if (!sameUser()||active()||!info.ownerAvailable||info.status!=='ready'||awaiting) return;
    const code=value.toUpperCase().replace(/[\s-]/g,'');
    if (!/^[A-Z2-9]{16}$/.test(code)) return;
    const token=++revision;
    clearTimeout(retry);
    publish({status:'claiming',message:'Активируем премиум…'});
    try {
      const reply=await post('/owner',{code});
      if (token!==revision) return;
      if (reply.permanent!==true) throw Error('owner');
      setAccess(reply);
      publish({status:'ready',ownerAvailable:false,expiresAt:null,message:''},false,true);
      later(0);
    } catch (e) {
      if (token!==revision) return;
      if (e.message==='http 403') {
        publish({status:'ready',message:'Проверьте код. Если уже активировали премиум, откройте приложение заново.'});
      } else {
        // Ответ мог потеряться после успешной записи. Сначала запрашиваем статус.
        confirmingOwner=true;
        publish({status:'error',message:'Не удалось подтвердить активацию. Проверяем доступ…'});
        await refresh();
      }
    }
  }
  async function buy(accepted) {
    if (accepted!==true||info.status!=='ready'||!info.enabled||active()||awaiting||!sameUser()) return;
    const token=++revision;
    clearTimeout(retry);
    publish({status:'paying',message:'Открываем счёт в Telegram…'});
    try {
      const bill=await post('/invoice',{accepted:true});
      if (token!==revision) return;
      if (typeof bill.url!=='string'||!/^https:\/\/t\.me\/(?:\$|invoice\/)[\w-]+$/.test(bill.url)) throw Error('url');
      let closed=false;
      function complete(status) {
        if (closed || token!==revision) return;
        closed=true;
        clearTimeout(watchdog);
        if (status==='paid'||status==='pending') {
          waitForPayment(true);
          publish({status:'pending',enabled:false,message:'Проверяем оплату. Повторно платить не нужно.'});
          refresh();
        } else {
          publish({status:'ready',message:status==='cancelled'?'Оплата отменена.':'Оплата не прошла. Попробуйте ещё раз.'});
        }
      }
      watchdog=setTimeout(()=>complete('pending'),180000);
      app.openInvoice(bill.url,complete);
    } catch(e) {
      if (token!==revision) return;
      clearTimeout(watchdog);
      if (e.message==='rate_limit' || e.message==='http 429') {
        publish({status:'error',enabled:false,message:e.message==='rate_limit'?
          'Слишком много попыток. Подождите минуту и проверьте доступ.':
          'Сейчас новый счёт недоступен. Если вы уже оплатили, проверьте доступ. Иначе попробуйте позже.'});
      } else if (e.message==='http 409'||e.message==='checkout_pending') {
        if (e.message==='checkout_pending') waitForPayment(true);
        publish({status:'pending',enabled:false,message:'Проверяем предыдущую покупку…'});
        refresh();
      } else publish({status:'error',enabled:false,message:'Не удалось открыть счёт. Проверьте доступ и попробуйте снова.'});
    }
  }
  // Один запрос на голос и тему. Если ответ повреждён, все фразы делят одну повторную загрузку.
  async function recording(src,decode) {
    const m=/^audio\/packs\/([a-z]+)\/((?:female|male)-(?:day|night))\//.exec(src);
    if (!m) throw Error('asset');
    const key=m[1]+':'+m[2];
    for (let attempt=0;attempt<2;attempt++) {
      if (!active()) throw Error('premium');
      if (!bank.has(key)) bank.set(key,post('/audio',{pack:m[1],voice:m[2]}).then(r=>r.files));
      const request=bank.get(key);
      try {
        const files=await request;
        if (!active()) throw Error('premium');
        const encoded=files?.[src];
        if (typeof encoded!=='string'||!encoded) throw Error('recording');
        const raw=atob(encoded), bytes=new Uint8Array(raw.length);
        for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
        const result=decode ? await decode(bytes.buffer) : bytes.buffer;
        if (!active()) throw Error('premium');
        return result;
      } catch (e) {
        const current=bank.get(key)===request;
        if (current) bank.delete(key);
        if (current && /^http (401|403)$/.test(e.message)) refresh();
        if (attempt || !active() || /^(session|premium|http 4)/.test(e.message)) throw e;
        await new Promise(resolve=>setTimeout(resolve,300));
      }
    }
  }
  window.MnePremium={active,state:()=>({...info,active:active(),permanent:permanent && active()}),buy,claimOwner,refresh:(manual=false)=>refresh(0,manual===true),recording};
  function resume() {if(!document.hidden) refresh()}
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('online',resume);
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
  try { app?.onEvent?.('activated',resume) } catch {}
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>refresh(),{once:true});
  else refresh();
})();
