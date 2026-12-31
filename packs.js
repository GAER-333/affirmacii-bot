// В открытой части каждой темы только первые три фразы. Полный текст приходит с сервера. Музыка и оформление по-прежнему зависят от времени суток.
const AFFIRMATION_PACKS = [
  { id:'money', name:'Деньги', hint:'Ценить свой труд и спокойно говорить о цене', phrases:[
    'Я могу назвать цену своей работы и спокойно выдержать паузу.',
    'Мой труд ценен, даже когда даётся мне легко.',
    'Я даю себе время обдумать условия, прежде чем соглашаться.'
  ]},
  { id:'success', name:'Успех', hint:'Начать своё дело и довести его до конца', phrases:[
    'Сегодня мне достаточно сделать один шаг.',
    'Я могу начать с черновика.',
    'Я решаю, что для меня значит успех.'
  ]},
  { id:'freedom', name:'Свобода', hint:'Услышать себя и выбрать свой ритм', phrases:[
    'Я выбираю, чему посвятить свободный час.',
    'Прежде чем согласиться, я спрашиваю себя, хочу ли я этого.',
    'Моё «нет» может звучать тихо и оставаться твёрдым.'
  ]},
  { id:'confidence', name:'Уверенность', hint:'Говорить своим голосом, даже когда волнуешься', phrases:[
    'Я могу волноваться и всё равно сказать то, что для меня важно.',
    'Я чувствую опору под ногами и расслабляю плечи.',
    'Моему голосу есть место в этом разговоре.'
  ]}
];

// Панель выбора не меняет воспроизведение, пока человек просматривает обложки.
function createPackPicker(onChange) {
  const daily = document.getElementById('dailyPack');
  const topics = document.getElementById('topicPack');
  const sheet = document.getElementById('packSheet');
  const content = document.getElementById('packContent');
  const title = document.getElementById('packTitle');
  const back = document.getElementById('packBack');
  const close = document.getElementById('packClose');
  const get = id => AFFIRMATION_PACKS.find(p => p.id === id);
  const localKey = window.MneKey || (key => key);
  const read = key => { try { return localStorage.getItem(localKey(key)); } catch (_) { return null; } };
  const save = (key,val) => { try { localStorage.setItem(localKey(key),val); } catch (_) {} };
  const billing = window.MnePremium;
  const demo = !billing && location.protocol === 'file:' && !window.Telegram?.WebApp?.initData && AFFIRMATION_PACKS.every(p => p.phrases.length === 12);
  const available = p => demo
    ? read('mpPremium')==='1' || read('demo-pack-'+p.id)==='1'
    : !!billing && billing.active();
  const last = get(read('selected-pack'));
  let current = last && available(last) ? last : null;
  // После запуска доступ из Telegram приходит асинхронно.
  let restore = billing && last && !current ? last : null;
  let preview = null;
  function paint() {
    daily.setAttribute('aria-pressed',String(!current));
    topics.setAttribute('aria-pressed',String(!!current));
    topics.querySelector('span').textContent = current ? current.name : 'По темам';
    topics.setAttribute('aria-label',current ? current.name + '. Сменить тему' : 'По темам');
    document.querySelector('.wrap').classList.toggle('has-pack', !!current);
  }
  function select(p, passive = false) {
    if (p && !available(p)) return;
    if (!passive) {
      restore = null;
      if(sheet.open) sheet.close();
    }
    if(current === p) return;
    current = p;
    save('selected-pack',p ? p.id : '');
    paint();
    onChange(p);
  }
  function art(id) {
    // Пейзажи сохраняют палитру исходных обложек. Основной силуэт в центре.
    const scenery = {
      money: `
        <circle cx="73" cy="33" r="25" fill="#fff2b0"/>
        <circle cx="73" cy="33" r="21.5" fill="none" stroke="#efbc66" stroke-width="1"/>
        <path d="M69 44V21h7a6.5 6.5 0 0 1 0 13H65m0 5h12" stroke="#e9ac54" stroke-width="2.7" fill="none"/>
        <path fill="#edac52" d="M0 47Q28 29 62 47T135 36V90H0Z"/>
        <path fill="#ce8240" d="M0 59Q27 39 74 54L130 65V90H0Z"/>
        <path fill="#a65931" d="M0 79Q49 50 130 44V90H0Z"/>
        <path fill="#754230" d="M0 53Q58 54 117 87H0Z"/>
        <path d="M0 59Q40 59 99 90M0 66Q36 65 80 90M0 74Q32 72 60 90M70 62Q96 51 130 50M81 67Q107 56 130 57M91 72Q113 64 130 64" fill="none" stroke="#efb85d" stroke-width="1.15"/>`,
      success: `
        <circle cx="51" cy="37" r="23" fill="#fff0bd"/>
        <path fill="#a483ac" d="M0 57L33 37L53 52L97 33L130 55V90H0Z"/>
        <path fill="#635088" d="M0 90L47 50L73 20L111 64L130 59V90Z"/>
        <path fill="#514376" d="M73 20L75 42L64 54L93 80L116 70Z"/>
        <path fill="#ffe5df" d="M52 44L73 20L94 44L76 35L72 42L65 36Z"/>
        <path stroke="#513859" stroke-width="1.6" d="M73 21V6"/>
        <path fill="#ae4859" d="M73 6L90 10L73 14Z"/>
        <path fill="#413864" d="M0 51L30 65L46 71L68 55L79 59L104 50L130 66V90H0Z"/>
        <path fill="#f3c6a4" d="M34 88Q46 79 66 74C89 68 45 67 68 55C54 65 94 67 71 76Q54 82 51 88Z"/>`,
      freedom: `
        <circle cx="87" cy="29" r="16" fill="#fff9cd"/>
        <path fill="#56afbc" d="M0 46H130V90H0Z"/>
        <path fill="#26899e" d="M0 51Q36 47 79 60T147 51V90H0Z"/>
        <path fill="#175b76" d="M0 65Q59 88 136 59V90H0Z"/>
        <path stroke="#fff4cc" stroke-width="1.5" d="M77 49H98M80 53H93M76 58H90M83 64H93M78 70H85"/>
        <path fill="none" stroke="#22455d" stroke-width="1.9" stroke-linecap="round" d="M32 20Q40 19 44 24Q47 17 54 16M50 10Q55 10 57 13Q60 9 64 9"/>
        <path fill="#fffcef" d="M62 25Q59 39 39 56L61 54Z"/>
        <path fill="#ffdfaa" d="M64 32L64 54L75 54Q68 46 64 32"/>
        <path fill="#184a61" d="M37 58L78 56L70 63H45Z"/>
        <path stroke="#a9e3df" stroke-width="1.25" d="M26 64H53M49 67H65M59 64H76"/>`,
      confidence: `
        <circle cx="51" cy="32" r="21" fill="#ffefc3"/>
        <path fill="#77a696" d="M0 44L14 38L39 49L52 47L76 55L106 39L130 46V90H0Z"/>
        <path fill="#367669" d="M0 52L32 48L52 58L71 62L111 40L130 48V90H0Z"/>
        <path fill="#78afa0" d="M0 60H130V90H0Z"/>
        <path stroke="#d3dec0" d="M27 64H56M42 68H61M21 71H45M35 76H50"/>
        <path fill="#fff9d6" opacity=".58" d="M73 26L14 17V35L73 28Z"/>
        <path fill="#174941" d="M65 61L70 30H79L84 61ZM66 24L74 17L83 24ZM67 29H82V32H67Z"/>
        <path fill="#174941" d="M74 18V13H75V18ZM69 23H80V30H69Z"/>
        <path fill="#ffeba8" d="M71 24H78V29H71Z"/>
        <path fill="#fff0c8" d="M71 32H76L77 59H67Z"/>
        <path fill="#215a50" d="M71 39H73V43H71ZM70 50H73V56H70Z"/>
        <path fill="#164a46" d="M0 87L37 78L52 66L61 56L86 54L98 59L130 48V90H0Z"/>
        <path fill="#103f40" d="M39 89L56 80L66 66L92 62L106 55L130 53V90Z"/>
        <path fill="#367669" d="M52 68L61 56L86 54L78 58L63 60Z"/>`
    };
    return '<svg class="pack-art '+id+'" viewBox="0 0 130 86" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+scenery[id]+'</svg>';
  }
  const lock='<svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="7" width="10" height="8" rx="2"/><path d="M5 7V5a3 3 0 1 1 6 0v2"/></svg>';
  function catalog() {
    preview=null;
    back.hidden=true;
    title.textContent='Темы аффирмаций';
    content.innerHTML=AFFIRMATION_PACKS.map(p=>'<button type="button" class="pack-choice" data-pack="'+p.id+'">'+art(p.id)+
      '<span><b>'+p.name+'</b><small>'+p.hint+'</small><em>'+(p===current?'✓ Выбрано':available(p)?'Открыто':lock+' Премиум')+' · '+12+' фраз</em></span><i aria-hidden="true">›</i></button>').join('');
    sheet.scrollTop=0;
  }
  function detail(p) {
    preview=p;
    back.hidden=false;
    title.textContent=p.name;
    const files = window.PACK_VOICES && window.PACK_VOICES[p.id];
    const voice = files && ['female-day','male-day','female-night','male-night'].every(k =>
      Array.isArray(files[k]) && files[k].length === 12)
      ? 'Женский и мужской голоса' : 'Голос устройства';
    content.innerHTML='<div class="pack-intro">'+art(p.id)+'<strong>'+p.hint+'</strong></div>'+
      '<h3>Первые три фразы</h3>'+p.phrases.slice(0,3).map(t=>'<p class="pack-quote">'+t+'</p>').join('')+
      '<button class="pack-use" type="button">'+(available(p)?'Выбрать набор':demo?'Открыть в демо':'Посмотреть премиум')+'</button>'+
      '<small class="pack-note">'+12+' фраз · '+voice+(demo?' · Без оплаты':'')+'</small>';
    sheet.scrollTop=0;
    back.focus({preventScroll:true});
  }
  daily.onclick=()=>select(null);
  topics.onclick=()=>{ catalog(); sheet.showModal(); };
  back.onclick=()=>{const id=preview.id;catalog();content.querySelector('[data-pack="'+id+'"]').focus();};
  close.onclick=()=>sheet.close();
  sheet.addEventListener('cancel',e=>{if(preview){e.preventDefault();back.click();}});
  sheet.onclick=e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right||e.clientY>r.bottom) sheet.close();}};
  content.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.dataset.pack) detail(get(button.dataset.pack));
    else if(preview){
      if (!available(preview)) {
        if (!demo) {
          sheet.close();
          window.dispatchEvent(new Event('mne-open-premium'));
          return;
        }
        save('demo-pack-'+preview.id,'1');
      }
      select(preview);
    }
  };
  function updateAccess() {
    if (current && !available(current)) select(null, true);
    if (!sheet.open) return;
    const pos = sheet.scrollTop;
    const focus = document.activeElement;
    if (preview) detail(preview); else catalog();
    if (focus?.matches('.pack-use')) content.querySelector('.pack-use')?.focus({preventScroll:true});
    else if (focus?.dataset.pack) content.querySelector('[data-pack="'+focus.dataset.pack+'"]')?.focus({preventScroll:true});
    sheet.scrollTop = pos;
  }
  window.addEventListener('mne-premium-change', e => {
    if (!billing) return;
    if (restore && billing.state().status === 'ready') {
      // Не прерываем прослушивание и не меняем выбор пользователя после покупки.
      if (!e.detail?.purchased && !sheet.open && !window.AffirmApp?.isPlaying() && available(restore)) {
        select(restore, true);
      }
      restore = null;
    }
    updateAccess();
  });
  window.addEventListener('mne-premium-off', () => {
    restore = null;
    if (demo) {
      AFFIRMATION_PACKS.forEach(p => {
        try { localStorage.removeItem(localKey('demo-pack-'+p.id)); } catch (_) {}
      });
      select(null);
    } else updateAccess();
  });
  paint();
  return current;
}
