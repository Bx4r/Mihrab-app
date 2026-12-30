/* Mihrab · daily adhkar. References use Hisn al-Muslim item numbers.
   A missing repeat count is a manual check, never a prescribed number. */
const MihrabAdhkar=(()=>{
  'use strict';
  const protection={id:'protection',hisn:86,source:'سنن أبي داود ٥٠٨٨',repeat:3,
    text:'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ.'};
  const praise={id:'praise',hisn:91,source:'صحيح مسلم ٢٦٩٢',repeat:100,text:'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ.'};
  const chapters=[112,113,114].map(n=>({id:'s'+n,surah:n,hisn:76,source:'جامع الترمذي ٣٥٧٥',repeat:3}));
  const peace={hisn:66,source:'صحيح مسلم ٥٩١'};
  const tasbih={hisn:69,source:'صحيح مسلم ٥٩٧'};
  const groups={
    morning:{name:'الصباح',icon:'M4 17h16M7 17a5 5 0 0 1 10 0M12 4v4M4 9l2 2M20 9l-2 2M7 21h10',items:[
      protection,
      {id:'creation',hisn:94,source:'صحيح مسلم ٢٧٢٦',repeat:3,
        text:'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ.'},
      praise,...chapters
    ]},
    evening:{name:'المساء',icon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11ZM17 3v6M14 6h6',items:[
      protection,
      {id:'refuge',hisn:97,source:'جامع الترمذي ٣٦٠٤ ب',repeat:3,
        text:'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ.'},
      praise,...chapters
    ]},
    prayer:{name:'بعد الصلاة',icon:'M4 21h16M6 21V11c0-3 4-5 6-8 2 3 6 5 6 8v10M10 21v-7l2-2 2 2v7',items:[
      {...peace,id:'forgiveness',repeat:3,text:'أَسْتَغْفِرُ اللَّهَ.'},
      {...peace,id:'peace',text:'اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ ذَا الْجَلَالِ وَالْإِكْرَامِ.'},
      {...tasbih,id:'tasbih',repeat:33,text:'سُبْحَانَ اللَّهِ.'},
      {...tasbih,id:'tahmid',repeat:33,text:'الْحَمْدُ لِلَّهِ.'},
      {...tasbih,id:'takbir',repeat:33,text:'اللَّهُ أَكْبَرُ.'},
      {...tasbih,id:'hundred',text:'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.'}
    ]},
    sleep:{name:'النوم',icon:'M3 19V7M3 16h18v3M21 16v-4a2 2 0 0 0-2-2h-7v6M6 10h3v3H6z',items:[
      {id:'sleep',hisn:105,source:'صحيح البخاري ٦٣٢٤',text:'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا.'},
      {id:'shelter',hisn:108,source:'صحيح مسلم ٢٧١٥',
        text:'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا، وَكَفَانَا وَآوَانَا، فَكَمْ مِمَّنْ لَا كَافِيَ لَهُ وَلَا مُؤْوِيَ.'}
    ]},
    waking:{name:'الاستيقاظ',icon:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M19 19l-1.5-1.5M5 19l1.5-1.5M19 5l-1.5 1.5',items:[
      {id:'waking',hisn:1,source:'صحيح البخاري ٦٣٢٤',text:'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا، وَإِلَيْهِ النُّشُورُ.'},
      {id:'health',hisn:3,source:'جامع الترمذي ٣٤٠١',
        text:'الْحَمْدُ لِلَّهِ الَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لِي بِذِكْرِهِ.'}
    ]}
  };
  const key='mihrab-adhkar-v1', root=document.getElementById('adhkarContent');
  const $=id=>root.querySelector('#az-'+id);
  const number=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
  const svg=d=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const maximum=item=>item.repeat||1;
  const clamp=(n,max)=>Number.isSafeInteger(n)?Math.min(max,Math.max(0,n)):0;
  const prayerName=(p,date)=>R.mosqueFriday(R.civil(Date.parse(date)),p)?'الجمعة':PL[p];
  let state,activeDate,context,timer,manual=false,local=true,ready=false;

  function sunrise(day,rows){
    if(!rows.length)return null;
    const valid=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
    let time=ST.prayerDate===`${day.d}-${day.m}-${day.y}`&&ST.rawPrayerTimes?.sunrise;
    if(!valid(time)&&validCoords(ST.coords)){
      // Also covers offline days and saved timetables from before Sunrise was retained.
      try{time=calcLocalPrayerTimes(new Date(day.y,day.m-1,day.d,12),ST.coords.lat,ST.coords.lon).sunrise}catch{}
    }
    if(!valid(time))return null;
    const [h,m]=time.split(':').map(Number);
    const at=R.start(day)+(60*h+m+R.bounded(ST.timeOffset,-180,180,0))*60000;
    return at>rows[0].adhan&&at<rows[1].adhan?at:null;
  }
  function suggestion(){
    const now=Date.now(),day=R.civil(now),today=R.key(day),previous=R.key(R.shift(day,-1));
    const start=R.start(day),hour=3600000;
    const rows=dailyTimes(day),rise=now<start+10*hour?sunrise(day,rows):null;
    const times=rows.slice();
    if(rows.length&&now<rows[0].adhan)times.push(...dailyTimes(R.shift(day,-1)));
    let last=times.filter(t=>t.adhan<=now).sort((a,b)=>b.adhan-a.adhan)[0];
    // A cached timetable may have no coordinates for yesterday. Use the known
    // order before today's Fajr without manufacturing an Isha timestamp.
    if(!last&&rows.length===PORDER.length&&now<rows[0].adhan&&
        rows.every((t,i)=>!i||t.adhan>rows[i-1].adhan))last={prayer:'isha',day:previous};
    const changes=[start+2*hour,rise,start+10*hour,start+22*hour,start+24*hour,...times.map(t=>t.adhan)];
    const next=Math.min(...changes.filter(at=>at>now));
    // These windows choose a display only. Every group remains available.
    let pick=null;
    if(now>=start+22*hour||now<start+2*hour)pick={group:'sleep',date:now<start+2*hour?previous:today};
    else if(rise!==null&&now>=rise&&now<start+10*hour)pick={group:'morning',date:today};
    else if(last)pick={group:'prayer',prayer:last.prayer,date:last.day};
    return {today,previous,pick,last,next};
  }

  function restore(){
    let saved;
    try{saved=JSON.parse(localStorage.getItem(key))}catch(err){local=err instanceof SyntaxError}
    state={date:context.today,group:'morning',prayer:'fajr',counter:saved?.counter!==false,sessions:{},previous:{}};
    if(saved?.date!==context.today&&saved?.date!==context.previous)return;
    if(typeof saved.group==='string'&&Object.prototype.hasOwnProperty.call(groups,saved.group))state.group=saved.group;
    if(PORDER.includes(saved.prayer))state.prayer=saved.prayer;
    const same=saved.date===context.today;
    for(const [name,group] of Object.entries(groups)){
      for(const slot of name==='prayer'?PORDER:[name]){
        for(const bucket of ['sessions','previous']){
          const src=same?saved[bucket]:bucket==='previous'?saved.sessions:null;
          const s=src?.[slot];
          if(!s)continue;
          const counts={};
          for(const item of group.items)counts[item.id]=clamp(s.counts?.[item.id],maximum(item));
          const index=clamp(s.index,group.items.length-1);
          state[bucket][slot]={counts,index,back:!!(s.back&&index&&counts[group.items[index-1].id]===maximum(group.items[index-1]))};
        }
      }
    }
    // Older versions wrote post-midnight counts to the new calendar date.
    if(same&&saved.previous===undefined){
      for(const slot of ['sleep','isha']){
        if(state.sessions[slot]&&manualDate(slot==='isha'?'prayer':slot,slot)===context.previous){
          state.previous[slot]=state.sessions[slot];delete state.sessions[slot];
        }
      }
    }
  }
  function saveDay(){
    try{localStorage.setItem(key,JSON.stringify(state));local=true}catch{local=false}
    $('notice').hidden=local;
  }
  const slot=()=>state.group==='prayer'?state.prayer:state.group;
  const bucket=()=>activeDate===state.date?state.sessions:state.previous;
  const session=()=>bucket()[slot()]??={counts:{},index:0};
  const list=()=>groups[state.group].items;
  const current=()=>list()[session().index];
  const count=item=>session().counts[item.id]||0;
  const label=()=>state.group==='prayer'?'بعد صلاة '+prayerName(state.prayer,activeDate):groups[state.group].name;
  function leave(){clearTimeout(timer)}
  function syncTime(){
    leave();
    context=suggestion();
    if(state&&state.date!==context.today){
      state.previous=state.date===context.previous?state.sessions:{};
      state.sessions={};
      state.date=context.today;
      if(activeDate!==context.previous)manual=false;
    }
    if(!document.hidden&&curPage==='adhkar')timer=setTimeout(checkDay,Math.max(1,context.next-Date.now()));
  }
  function manualDate(group,p){
    if(group==='prayer'&&p===context.last?.prayer)return context.last.day;
    if(group==='sleep'&&context.pick?.group==='sleep')return context.pick.date;
    if(group==='sleep'&&context.last?.day===context.previous)return context.previous;
    return context.today;
  }
  function choose(group,prayer,date){
    state.group=group;
    if(prayer)state.prayer=prayer;
    activeDate=date;
  }
  function follow(){
    manual=false;
    const pick=context.pick;
    if(pick)choose(pick.group,pick.prayer,pick.date);
    else activeDate=manualDate(state.group,state.prayer);
  }
  function selectGroup(group,prayer){
    manual=true;
    choose(group,prayer,manualDate(group,prayer));
    saveDay();show();
  }
  function updateHint(){
    const {pick}=context;
    $('auto').hidden=!manual||!pick;
    $('unavailable').hidden=!!pick;
    if(pick&&manual){
      const title=pick.group==='prayer'?'بعد صلاة '+prayerName(pick.prayer,pick.date):groups[pick.group].name;
      $('auto').textContent='العودة للتلقائي · '+title;
    }
    const date=state.group==='prayer'&&state.prayer==='dhuhr'?activeDate:context.today;
    $('prayer').querySelector('[value="dhuhr"]').textContent=prayerName('dhuhr',date);
  }
  function checkDay(){
    if(!state||document.hidden||curPage!=='adhkar')return false;
    const before=activeDate+slot();
    syncTime();
    if($('dialog').open)return false;
    if(!manual)follow();
    if(before===activeDate+slot()){updateHint();return false}
    show();return true;
  }
  function render(){
    syncTime();
    if(!state||local)restore();
    follow();
    root.innerHTML=`
      <header class="az-head">
        <h1>الأذكار</h1>
        <button id="az-toggle" role="switch" aria-label="عدّاد الأذكار">العدّاد<span aria-hidden="true"></span></button>
      </header>
      <div class="az-groups" role="group" aria-label="أقسام الأذكار">
        ${Object.entries(groups).map(([name,g])=>`<button data-group="${name}">${svg(g.icon)}${g.name}</button>`).join('')}
      </div>
      <button id="az-auto" hidden></button>
      <p id="az-unavailable" hidden>المواقيت غير متاحة. اختر القسم يدويًا.</p>
      <label id="az-prayer-row" hidden>أذكار بعد صلاة
        <select id="az-prayer">${PORDER.map(p=>`<option value="${p}">${PL[p]}</option>`).join('')}</select>
      </label>
      <article class="az-card" aria-labelledby="az-title">
        <div class="az-info"><h2 id="az-title"></h2><span id="az-position"></span></div>
        <div id="az-track" aria-hidden="true"></div>
        <div id="az-reading" aria-live="polite" aria-atomic="true"></div>
        <div class="az-refs"><span id="az-hisn"></span><span id="az-source"></span></div>
        <div id="az-repeat"></div>
        <div id="az-actions">
          <button id="az-add"><span id="az-meter" aria-hidden="true"></span><span id="az-word"></span></button>
          <button id="az-undo" aria-label="تراجع عن آخر ضغطة">${svg('M4 11h11a5 5 0 0 1 0 10h-4M10 5l-6 6 6 6')}</button>
        </div>
        <div class="az-browse">
          <button id="az-prev">${svg('M9 6l6 6-6 6')}السابق</button>
          <span id="az-status" role="status"></span>
          <button id="az-next">التالي${svg('M15 6l-6 6 6 6')}</button>
        </div>
      </article>
      <footer class="az-foot"><span id="az-summary"></span><button id="az-reset">${svg('M4 10a8 8 0 1 1 1 7M4 4v6h6')}تصفير القسم</button></footer>
      <p id="az-notice" role="alert" hidden>تعذّر الحفظ على الجهاز. التقدّم متاح مؤقتًا في هذه الصفحة.</p>
      <dialog id="az-dialog" aria-labelledby="az-question">
        <h2 id="az-question"></h2><p>يعود هذا القسم إلى أوّله، وتبقى بقية الأذكار كما هي.</p>
        <form method="dialog"><button id="az-cancel" autofocus>إلغاء</button><button id="az-confirm">تصفير</button></form>
      </dialog>`;
    $('notice').hidden=local;
    $('prayer').onchange=e=>{syncTime();selectGroup('prayer',e.target.value)};
    $('dialog').onclose=checkDay;
    show();
  }
  function show(){
    const items=list(),item=current(),index=session().index;
    updateHint();
    root.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.group===state.group));
    $('prayer-row').hidden=state.group!=='prayer';
    $('prayer').value=state.prayer;
    $('title').textContent='أذكار '+label();
    $('position').textContent=number(index+1)+' من '+number(items.length);
    $('track').innerHTML=items.map((_,i)=>`<i class="${i===index?'here':''}"></i>`).join('');
    $('hisn').textContent='حصن المسلم '+number(item.hisn);
    $('source').textContent=item.source;
    $('prev').disabled=index===0;
    $('next').disabled=index===items.length-1;
    $('repeat').textContent=item.repeat===3?'٣ مرات':item.repeat?number(item.repeat)+' مرة':'';
    ready=!item.surah;
    const text=document.createElement('div');
    $('reading').replaceChildren(text);
    if(item.surah)showChapter(text,item.surah);
    else text.textContent=item.text;
    refresh();
  }
  async function showChapter(text,n){
    text.className='az-message';text.textContent='جارٍ فتح السورة…';
    try{
      const chapter=await MihrabQuran.surah(n);
      if(!text.isConnected)return;
      const title=document.createElement('h3'),basmala=document.createElement('div'),verses=document.createElement('p');
      title.textContent='سورة '+chapter.name;
      basmala.textContent=chapter.bismillah;
      verses.textContent=chapter.verses.map(v=>v.text+' ۝'+number(v.n)).join(' ');
      text.className='q-uthmani';
      text.replaceChildren(title,basmala,verses);
      ready=true;
    }catch{
      if(!text.isConnected)return;
      text.innerHTML='تعذّر فتح السورة أو التحقّق من ملف المصحف.<button id="az-retry">إعادة المحاولة</button>';
    }
    refresh();
  }
  function refresh(){
    const item=current(),value=count(item),total=maximum(item),done=value===total;
    const finished=list().filter(i=>count(i)===maximum(i)).length;
    $('toggle').setAttribute('aria-checked',state.counter);
    $('actions').hidden=!state.counter||(!ready&&!session().back);
    $('add').hidden=!ready;
    $('add').setAttribute('aria-disabled',done);
    $('word').textContent=done?'مكتمل':item.surah?'قرأت السورة':item.repeat?'قرأت الذكر':'تمّ';
    $('meter').hidden=!item.repeat;
    $('meter').style.setProperty('--angle',(value/total*360)+'deg');
    $('meter').textContent=number(value);
    $('undo').disabled=!value&&!session().back;
    $('status').textContent=!state.counter||!ready?'':done?'اكتمل':item.repeat?number(value)+' من '+number(total):'';
    $('add').setAttribute('aria-label',done?'مكتمل':($('word').textContent+' '+$('status').textContent).trim());
    $('summary').textContent=state.counter?(finished===list().length?'اكتملت أذكار '+label():'أنجزت '+number(finished)+' من '+number(list().length)):'وضع القراءة';
    $('reset').hidden=!state.counter||!list().some(count);
    list().forEach((entry,i)=>$('track').children[i].classList.toggle('done',state.counter&&count(entry)===maximum(entry)));
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||!state)return;
    if(b.dataset.group){
      syncTime();
      selectGroup(b.dataset.group,b.dataset.group==='prayer'?context.last?.prayer||state.prayer:state.prayer);
      return;
    }
    if(b.id==='az-auto'){
      syncTime();follow();show();
      root.querySelector('[data-group][aria-pressed=true]').focus({preventScroll:true});
      return;
    }
    if(Date.now()>=context.next&&checkDay())return;
    const s=session(),item=current();
    switch(b.id){
      case 'az-toggle':state.counter=!state.counter;break;
      case 'az-add':
        if(!ready||!state.counter||count(item)>=maximum(item))return;
        s.back=false;
        s.counts[item.id]=count(item)+1;
        if(count(item)===maximum(item)&&s.index<list().length-1){
          s.index++;s.back=true;
          saveDay();show();
          $('title').scrollIntoView({block:'nearest'});return;
        }
        break;
      case 'az-undo':
        if(!state.counter)return;
        if(s.back&&s.index>0){
          s.index--;s.back=false;
          const previous=current();
          s.counts[previous.id]=Math.max(0,count(previous)-1);
          saveDay();show();$('title').scrollIntoView({block:'nearest'});return;
        }
        if(!ready||!count(item))return;
        s.counts[item.id]=count(item)-1;break;
      case 'az-next':
      case 'az-prev':
        s.back=false;
        s.index=clamp(s.index+(b.id==='az-next'?1:-1),list().length-1);
        saveDay();show();
        if(b.disabled)$(b.id==='az-next'?'prev':'next').focus({preventScroll:true});
        $('title').scrollIntoView({block:'nearest'});return;
      case 'az-retry':show();return;
      case 'az-reset':$('question').textContent='تصفير أذكار '+label()+'؟';$('dialog').showModal();return;
      case 'az-confirm':
        $('dialog').close();delete bucket()[slot()];saveDay();show();
        root.querySelector('[data-group][aria-pressed=true]').focus();return;
      default:return;
    }
    saveDay();refresh();
  });
  document.addEventListener('visibilitychange',()=>document.hidden?leave():checkDay());
  window.addEventListener('pagehide',leave);
  window.addEventListener('pageshow',checkDay);
  window.addEventListener('focus',checkDay);
  // A portable session is limited to this catalogue and its actual repeat counts.
  function backupSession(saved){
    const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
    const check=ok=>{if(!ok)throw Error('Invalid adhkar session')};
    check(object(saved)&&typeof saved.group==='string'&&Object.prototype.hasOwnProperty.call(groups,saved.group)&&
      PORDER.includes(saved.prayer)&&typeof saved.counter==='boolean'&&object(saved.sessions));
    function readSessions(input){
      check(object(input));
      const result={};
      for(const [slot,s] of Object.entries(input)){
        const group=PORDER.includes(slot)?groups.prayer:slot!=='prayer'&&Object.prototype.hasOwnProperty.call(groups,slot)&&groups[slot];
        check(group&&object(s)&&object(s.counts)&&Number.isInteger(s.index)&&s.index>=0&&s.index<group.items.length);
        const counts={};
        for(const [id,n] of Object.entries(s.counts)){
          const item=group.items.find(i=>i.id===id);
          check(item&&Number.isInteger(n)&&n>=0&&n<=maximum(item));
          counts[id]=n;
        }
        result[slot]={counts,index:s.index};
        if(s.back===true){
          const previous=group.items[s.index-1];
          check(previous&&counts[previous.id]===maximum(previous));
          result[slot].back=true;
        }
      }
      return result;
    }
    const {date,group,prayer,counter}=saved;
    const copy={date,group,prayer,counter,sessions:readSessions(saved.sessions)};
    if(saved.previous!==undefined){
      const prior=readSessions(saved.previous);
      copy.previous={};
      for(const slot of ['isha','sleep'])if(prior[slot])copy.previous[slot]=prior[slot];
    }
    return copy;
  }
  return Object.freeze({render,checkDay,leave,backupSession,key});
})();
