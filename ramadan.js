/* The imam's Ramadan plan is independent of weekly rotations. */
const Ramadan=(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const num=n=>String(n).replace(/\d/g,x=>'٠١٢٣٤٥٦٧٨٩'[x]);
 const names={t:'التراويح',q:'القيام',f:'الفجر'};
 const dayMs=86400000;
 let engine,pending,failed=false,cache=null,viewNight=0,expanded='',prompt='',previousDay='';
 const legalRow=key=>{
   if(typeof key!=='string'||!/^(?:[1-9]|1\d|2\d):[tfq]$/.test(key))return false;
   const [n,k]=key.split(':');
   return k==='q'?+n>=21:k!=='f'||+n<29;
 };
 function clean(data){
   const state={v:1,override:null,seasons:{}};
   if(data==null)return state;
   if(data.v!==1||!data.seasons||typeof data.seasons!=='object'||Array.isArray(data.seasons))throw Error('Invalid seasons');
   if(data.override){
     if(!RamadanTime.validOverride(data.override))throw Error('Invalid calendar');
     const {year,start,length}=data.override;state.override={year,start,length};
   }
   for(const [y,p] of Object.entries(data.seasons)){
     if(!/^[1-9]\d{3}$/.test(y)||!p||!Number.isInteger(p.target)||p.target<1||p.target>6236||
        !legalRow(p.first)||!Array.isArray(p.skip)||p.skip.some(key=>!legalRow(key))||
        !Array.isArray(p.confirmed)||p.confirmed.length>324)throw Error('Invalid plan');
     const seen=new Set(),taken=new Uint8Array(p.target+1);
     const confirmed=p.confirmed.map(({key,from,to})=>{
       const [n,k,r]=typeof key==='string'?key.split(':'):[];
       if(!legalRow(n+':'+k)||key!==[n,k,r].join(':')||!/^[1-8]$/.test(r)||
         +r>({t:8,q:4,f:2})[k]||seen.has(key)||!Number.isInteger(from)||!Number.isInteger(to)||
         from<1||to<from||to>p.target)throw Error('Invalid confirmation');
       seen.add(key);
       for(let i=from;i<=to;i++)if(taken[i]++)throw Error('Overlapping confirmation');
       return {key,from,to};
     });
     state.seasons[y]={target:p.target,first:p.first,skip:[...new Set(p.skip)],confirmed};
   }
   return state;
 }
 function dates(override=ST.ramadan?.override){
   const times=dailyTimes(),at=k=>times.find(t=>t.prayer===k)?.adhan;
   const now=Date.now(),d=RamadanTime.resolve({now,maghrib:at('maghrib'),fajr:at('fajr'),override});
   d.inSeason=d.phase==='eve'||d.phase==='active';
   d.expired=d.phase==='after'||d.night>29||d.night===29&&d.afterFajr;
   d.beforeIsha=Number.isFinite(at('isha'))&&now<at('isha')&&now>=at('maghrib');
   return d;
 }
 function refresh(){
   if(curPage==='home')renderHome();
   else if(curPage==='cal')renderCal();
   else if(curPage==='settings')renderSettings();
 }
 async function init(){
   if(!engine&&!pending){
     failed=false;
     pending=MushafReader.manifest().then(m=>engine=RamadanPlan.create(m))
       .catch(()=>{failed=true;}).finally(()=>{pending=null;});
   }
   await pending;
   return engine;
 }
 const getPlan=d=>ST.ramadan?.seasons?.[d.year];
 const latest=p=>p.confirmed.reduce((max,r)=>Math.max(max,r.to),0);
 const readCount=p=>p.confirmed.reduce((sum,r)=>sum+r.to-r.from+1,0);
 function compute(d,p=getPlan(d)){
   if(!p||!engine)return null;
   const friday=ST.fridayFajrLock!==false;
   if(cache?.p===p&&cache.start===d.start&&cache.friday===friday)return cache.plan;
   const plan=engine.build({...p,start:d.start,friday});
   cache={p,start:d.start,friday,plan};
   return plan;
 }
 function write(d,p,override=ST.ramadan?.override){
   const next={v:1,override,seasons:{...ST.ramadan?.seasons}};
   if(p)next.seasons[d.year]=p;
   // Only update the live plan after its local copy succeeds.
   const checked=clean(next);
   localStorage.setItem('mihrab6',JSON.stringify({...ST,ramadan:checked}));
   ST.ramadan=checked;cache=null;prompt='';
 }
 const calendarCaption=d=>d.manual?'بداية الشهر حسب اختيارك':'تقدير أم القرى، ويُعتمد إعلان دخول الشهر';
 const timingNote=d=>d.missingMaghrib?'توقيت المغرب غير متاح. يُستخدم التاريخ المدني مؤقتًا.':d.missingFajr?'حدّد موقع المسجد لضبط وقت الفجر.':'';
 const locationLabel=i=>{
   const r=engine.ref(i);return SUR[r.n-1].name+' '+num(r.ayah);
 };
 const label=r=>r.from===r.to?locationLabel(r.from):locationLabel(r.from)+' إلى '+locationLabel(r.to);
 const pageLabel=r=>{
   const a=engine.ref(r.from).page,b=engine.ref(r.to).page;
   return a===b?'ص '+num(a):'ص '+num(a)+' إلى '+num(b);
 };
 function readings(row){
   return row.items.map(item=>({start:engine.ref(item.from),end:engine.ref(item.to),label:label(item),rakah:Number(item.key.split(':')[2])}));
 }
 function independent(kind){
   const offset=kind==='t'?87:95,key='30:'+kind;
   return {night:30,key,kind,extra:true,items:Array.from({length:kind==='t'?8:4},(_,i)=>({
     key:key+':'+(i+1),from:engine.index(offset+i,1),to:engine.index(offset+i,surA(offset+i))
   }))};
 }
 function nightRows(plan,n){
   return n===30?['t','q'].map(independent):plan.rows.filter(r=>r.night===n);
 }
 function starting(d){
   if(d.expired)return null;
   if(d.phase==='active'&&d.afterFajr)return (d.night+1)+':t';
   return (d.night||1)+':t';
 }
 const infoText=d=>[calendarCaption(d),timingNote(d)].filter(Boolean).join(' · ');
 const button=(action,title,cls='',value='')=>`<button type="button" class="${cls}" data-rm="${action}" data-value="${value}">${title}</button>`;
 function settings(){
   const d=dates(),p=getPlan(d);
   return `<div class="ss" id="ramadanConfig"><div class="ss-title">خطة رمضان</div>
   <div class="sr"><div><div class="sr-l">${p?'المؤكّد '+num(readCount(p))+' من '+num(p.target)+' آية':'بداية شهر رمضان'}</div>
   <div class="sr-s">${d.start?'<bdi>'+esc(d.start)+'</bdi> · '+calendarCaption(d):'اضبط تاريخ أول يوم صيام يدويًا'}</div></div>
   <button type="button" class="btn btn-ghost btn-sm" data-rm="setup">إعداد الخطة</button></div></div>`;
 }
 function dialog(){
   let el=$('rmDialog');
   if(!el){
     el=document.createElement('dialog');el.id='rmDialog';el.className='rm';
     el.setAttribute('aria-labelledby','rmDialogTitle');document.body.append(el);
     el.addEventListener('click',e=>{if(e.target===el)el.close();});
     el.addEventListener('close',clearPaper);
   }
   return el;
 }
 async function setup(){
   const d=dates(),p=getPlan(d),el=dialog();
   const header=`<div class="rm-head"><h2 id="rmDialogTitle" tabindex="-1">إعداد خطة رمضان</h2>${button('close','إغلاق','rm-minor')}</div>`;
   el.innerHTML=`<div class="rm-sheet">${header}<p class="rm-muted" role="status">جارٍ تجهيز فهرس المصحف…</p></div>`;
   el.showModal();
   await init();
   if(!el.open||ST.role!=='imam')return;
   const current=p&&engine?engine.ref(p.target):null;
   const full=!p||p.target===6236;
   el.innerHTML=`<div class="rm-sheet">${header}
    <p class="rm-sub">من الفاتحة إلى هدفك في قيام ليلة ٢٩</p>
    <form id="rmForm">
    <fieldset class="rm-options"><legend>الهدف</legend>
    <label><input type="radio" name="goal" value="all" ${full?'checked':''}><span>ختم القرآن</span></label>
    <label><input type="radio" name="goal" value="part" ${full?'':'checked'}><span>تخصيص القراءة</span></label></fieldset>
    <div id="rmPart" ${full?'hidden':''}>
    <label>الوصول إلى<select id="rmMode"><option value="ayah">سورة وآية</option><option value="page">نهاية صفحة</option></select></label>
    <div class="rm-fields" id="rmAyah"><label>السورة<select id="rmSurah">${SUR.map(s=>`<option value="${s.n}" ${s.n===(current?.n||114)?'selected':''}>${s.n} · ${esc(s.name)}</option>`).join('')}</select></label>
    <label>الآية<input type="number" id="rmVerse" inputmode="numeric" min="1" value="${current?.ayah||6}"></label></div>
    <label id="rmPageField" hidden>صفحة المصحف<input id="rmPage" type="number" min="1" max="604" inputmode="numeric" value="${current?.page||604}"></label></div>
    <div class="rm-rhythm"><strong>٢٩ ليلة</strong><span>٨ ركعات تراويح، وركعتا الفجر حتى يوم ٢٨. من ليلة ٢١ تُضاف ٤ ركعات قيام.</span>
     ${ST.fridayFajrLock!==false?'<span>يبقى فجر الجمعة للسجدة والإنسان، ويُوزّع نصيبه على باقي الركعات.</span>':''}</div>
    <details id="rmCalendar" ${!d.start?'open':''}><summary>أول يوم صيام <bdi>${d.start||'تحديد يدوي'}</bdi></summary>
    <p class="rm-muted">تقويم أم القرى تقديري. عدّل التاريخ والمدة وفق الإعلان المحلي.</p>
    ${!d.year?'<label>السنة الهجرية<input type="number" id="rmYear" min="1000" max="9999"></label>':''}
    <div class="rm-fields"><label>تاريخ الصيام<input type="date" id="rmStart" value="${d.start||''}"></label>
    <label>عدد الأيام<select id="rmLength"><option value="29">٢٩ يومًا</option><option value="30" ${d.length===30?'selected':''}>٣٠ يومًا</option></select></label></div>
    ${RamadanTime.forYear(d.year)?button('resetDate','استخدام أم القرى','rm-minor'):''}</details>
    <p class="rm-muted" id="rmPreview" role="status"></p>
    <p id="rmError" class="rm-note" role="alert"></p>
    <button type="submit" class="rm-primary" id="rmSubmit">حفظ الخطة</button>
    <button type="button" class="rm-minor" data-rm="dateOnly">حفظ التقويم فقط</button></form></div>`;
   el.scrollTop=0;$('rmDialogTitle').focus({preventScroll:true});
   const form=$('rmForm'),fail=text=>{$('rmError').textContent=text;};
   function draft(){
     const year=d.year||Number($('rmYear')?.value);
     const start=$('rmStart').value,length=Number($('rmLength').value);
     const base=RamadanTime.forYear(year);
     const override=base&&base.start===start&&base.length===length?null:{year,start,length};
     if(override&&!RamadanTime.validOverride(override))return {error:'حدّد بداية صحيحة ضمن يومين من تاريخ أم القرى.'};
     const season=dates(override);
     const goal=form.elements.goal.value;
     const target=goal==='all'?6236:$('rmMode').value==='page'?engine?.pageEnd(+$('rmPage').value):engine?.index(+$('rmSurah').value,+$('rmVerse').value);
     return {season,target,override};
   }
   function preview(e){
     const part=form.elements.goal.value==='part',page=$('rmMode').value==='page';
     $('rmPart').hidden=!part;$('rmPageField').hidden=!page;$('rmAyah').hidden=page;
     if(e?.target===$('rmSurah'))$('rmVerse').value=surA(+$('rmSurah').value);
     $('rmVerse').max=surA(+$('rmSurah').value);
     $('rmVerse').disabled=!part||page;$('rmPage').disabled=!part||!page;
     $('rmCalendar').querySelector('bdi').textContent=$('rmStart').value||'تحديد يدوي';
     const {season,target,error}=draft();
     $('rmPreview').textContent=error||(!engine?'تعذّر فتح فهرس المصحف. أعد المحاولة بعد الاتصال.':
       season.expired?'انتهى وقت الخطة لهذا الشهر.':target?`هدفك ${locationLabel(target)} · الصفحة ${num(engine.ref(target).page)}. ${timingNote(season)}`:'أدخل موضعًا صحيحًا في المصحف.');
     $('rmSubmit').disabled=!!error||!engine||!target||season.expired;
     fail('');
   }
   function accept(dateOnly){
     const {season,target,override,error}=draft();
     if(error)return fail(error);
     const old=getPlan(season);
     let next=old;
     if(!dateOnly){
       if(!engine||!target||season.expired)return fail('انتهى وقت الخطة أو لم يكتمل تحديد الهدف.');
       if(old&&latest(old)>target)return fail('الهدف يسبق قراءة أكّدتها. اختر هدفًا أبعد.');
       next={target,first:old?.first||starting(season),confirmed:old?.confirmed||[],skip:old?.skip||[]};
       const result=compute(season,next);
       if(result.impossible)return fail(result.reason);
     }
     try{write(season,next,override);}catch{return fail('تعذّر الحفظ. تأكّد من مساحة التخزين وحاول مجددًا.');}
     viewNight=0;expanded='';el.close();refresh();toast(dateOnly?'حُفظ تاريخ رمضان':'حُفظت خطة رمضان');
   }
   form.oninput=preview;form.onsubmit=e=>{e.preventDefault();accept(false);};
   form.querySelector('[data-rm=dateOnly]').onclick=()=>accept(true);
   const reset=form.querySelector('[data-rm=resetDate]');
   if(reset)reset.onclick=()=>{const b=RamadanTime.forYear(d.year);$('rmStart').value=b.start;$('rmLength').value=b.length;preview();};
   preview();
 }
 const checkIcon='<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
 const book='<svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"><path d="M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15M5 9l4 .5M15 9.5l4-.5"/></svg>';
 const crest='<svg width="43" height="51" aria-hidden="true" viewBox="0 0 44 54" fill="none" stroke="currentColor" stroke-width="1.1"><path d="M2 51V26C2 12 17 10 22 2c5 8 20 10 20 24v25M6 51V27Q6 17 22 8q16 9 16 19v24"/><path d="M24 22a9 9 0 1 0 9 13A10 10 0 0 1 24 22" fill="currentColor" stroke="none"/><path d="m30 20 1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/></svg>';
 function canConfirm(d,row){
   if(!d.night||row.night>d.night||row.extra)return false;
   if(row.night<d.night)return true;
   if(row.kind!=='f')return !d.beforeIsha;
   return d.afterFajr||d.missingFajr&&calendarDay(Date.now())>=Date.parse(d.start)/dayMs+row.night-1;
 }
 function showItems(d,row){
   const allowed=canConfirm(d,row);
   return row.items.map((item,i)=>{
     const rk='الركعة '+num(item.key.split(':')[2]);
     const text=label(item);
     const done=item.done;
     return `<div class="rm-rakah">
       <button type="button" data-rm="open" data-value="${item.key}">
       <span>${rk} · ${pageLabel(item)}</span><strong>${esc(text)}</strong></button>
       ${row.extra?'':`<button type="button" class="rm-check" data-rm="confirm" data-value="${item.key}" aria-pressed="${!!done}" aria-label="${done?'إلغاء تأكيد':'تأكيد قراءة'} ${rk}، ${esc(text)}" ${allowed?'':'disabled'}>${checkIcon}</button>`}
       </div>${prompt===item.key?`<div class="rm-ask">إلغاء تأكيد هذه الركعة؟${button('undo','إلغاء التأكيد','rm-minor',item.key)}${button('cancel','رجوع','rm-minor')}</div>`:''}`;
   }).join('')+(row.extra?'':`<p class="rm-muted">${allowed?'اضغط علامة الصح لما قرأته فعلًا.':'يمكنك المعاينة الآن والتأكيد بعد دخول وقت الصلاة.'}</p>`);
 }
 function rowCard(d,row,p){
   const title=names[row.kind],key=row.key;
   if(row.locked)return `<div class="rm-lock"><b>فجر الجمعة</b> · السجدة والإنسان خارج الخطة</div>`;
   if(!row.items.length)return `<p class="rm-muted">${title} · ${p.skip.includes(key)?'تخطّيت هذه الصلاة':'لا يوجد مقطع من الهدف لهذه الصلاة.'}</p>`;
   const count=row.items.filter(i=>i.done).length;
   const selected=row.items.find(i=>!i.done)||row.items[0];
   const open=expanded===key;
   const range=label({from:row.items[0].from,to:row.items.at(-1).to});
   const gap=row.items.some((v,i,a)=>i&&v.from!==a[i-1].to+1);
   const description=gap?'المقطع التالي · '+label(selected):range;
   return `<section class="rm-row">
    <button type="button" class="rm-read" data-rm="open" data-value="${selected.key}" aria-label="افتح ${title}، ${esc(description)}">
      ${book}<span><strong>${title}</strong><small>${esc(description)}</small></span><span class="rm-angle" aria-hidden="true">‹</span></button>
    <button type="button" class="rm-fold" aria-expanded="${open}" data-rm="expand" data-value="${key}">
     <span>${row.extra?'عرض الركعات':'الركعات والتأكيد'}</span><span>${row.extra?num(row.items.length)+' ركعات':num(count)+' من '+num(row.items.length)}<i aria-hidden="true"></i></span></button>
    ${open?`<div class="rm-items">${showItems(d,row)}</div>`:''}</section>`;
 }
 function setContent(el,html){
   if(!el||el._rm===html)return;
   const active=el.contains(document.activeElement)?document.activeElement:null;
   el.innerHTML=html;el.hidden=!html;el._rm=html;
   if(active?.dataset.rm){
     const replacement=[...el.querySelectorAll('[data-rm]')].find(b=>b.dataset.rm===active.dataset.rm&&b.dataset.value===active.dataset.value);
     replacement?.focus({preventScroll:true});
   }
 }
 function greeting(d,p){
   return `<div class="rm-welcome">
     <div class="rm-salute">${crest}<div><span>رمضان ${num(d.year)} هـ</span><h2>مبارك عليك الشهر</h2></div></div>
     <p>جعلنا الله وإياك من صوّامه وقوّامه.</p>
     ${button('setup',p?'مراجعة خطة رمضان':'إعداد خطة رمضان','rm-primary')}
     <small>${esc(infoText(d))}</small></div>`;
 }
 function selectedNight(d){return Math.min(d.length,viewNight||d.night||1);}
 // Unchecked is not missed. Only move earlier ranges after a deliberate choice.
 function carryFrom(d,p,through){
   return Math.max(through+1,parseInt(starting(d),10),parseInt(p.first,10));
 }
// A read-only projection of the same rows used by the reader and agenda.
 const states={
   done:['مؤكدة','✓'],part:['جزئية','◐'],planned:['مخططة','—'],pending:['بلا تأكيد','○'],
   moved:['فائت مُرحّل','↶'],empty:['بلا ورد','·'],extra:['مستقلة','◇']
 };
 function monthData(d,p,plan){
   const done=readCount(p),left=p.target-done;
   const target=p.target===6236?'ختم القرآن':'حتى '+locationLabel(p.target);
   const targetName=p.target===6236?'ليلة الختمة':'ليلة الهدف';
   const nights=[],skips=new Set(p.skip);
   let next=null,prior=0,carried=0;
   for(let n=1;n<=d.length;n++){
     const rows=nightRows(plan,n);
     const extra=n===30,friday=rows.some(r=>r.locked);
     const moved=rows.some(r=>skips.has(r.key));
     const past=n<d.night||(n===29&&d.expired);
     let confirmed=0,waiting=0;
     if(!extra){
       for(const row of rows)for(const item of row.items){
         if(item.done){confirmed++;continue}
         if(row.locked)continue;
         waiting++;
         if(!next||item.from<next.from)next={...item,n,kind:row.kind};
       }
       if(waiting&&past)prior++;
       if(moved)carried++;
     }
     const state=extra?'extra':confirmed?(waiting||moved?'part':'done'):moved?'moved':
       !waiting?'empty':past?'pending':'planned';
     const sunset=new Date(Date.parse(d.start)+(n-2)*dayMs).toISOString().slice(0,10);
     nights.push({n,rows,friday,moved,state,sunset});
   }
   const note=[];
   if(left===0)note.push('أكّدت جميع آيات هدفك.');
   else if(d.expired)note.push('انتهى وقت الخطة. راجع ما قرأته دون تأكيد.');
   else if(plan.impossible)note.push(plan.reason);
   if(prior&&!d.expired)note.push('ليالٍ سابقة بانتظار التأكيد أو الترحيل في الأجندة · '+num(prior));
   if(carried)note.push((plan.impossible?'ليالٍ طلبت ترحيلها':'ليالٍ رحّلت منها قراءات')+' · '+num(carried));
   return {d,p,plan,done,left,target,targetName,nights,next,note:note.join(' · ')};
 }
 function monthTile(m,night){
   const {n,state,friday,moved}=night,today=n===m.d.night,goal=n===29;
   const description=['ليلة '+num(n),today?'الليلة الحالية':'',goal?m.targetName:'',
     states[state][0],friday?'سنّة فجر الجمعة':'',moved&&state==='part'?'رُحّل الباقي':''].filter(Boolean).join('، ');
   return `<button type="button" class="rm-tile" data-rm="visit" data-value="${n}" data-state="${state}"
     aria-label="${description}" title="${description}" ${today?'aria-current="date"':''}>
     <b>${num(n)}</b><i aria-hidden="true">${states[state][1]}</i>
     ${friday?'<small aria-hidden="true">ج</small>':''}
     ${n===30?'<span>ليلة مستقلة خارج الهدف</span>':''}</button>`;
 }
 function openMonth(d,p,plan){
   const m=monthData(d,p,plan),{next,nights}=m;
   const el=dialog();
   const legend=Object.keys(states).filter(k=>k!=='extra'&&nights.some(n=>n.state===k));
   const current=d.night?'ليلة اليوم · '+num(d.night):'الليلة الأولى';
   const nextText=next?(d.expired||plan.impossible?'للمراجعة':next.n<d.night?'التالي للمراجعة':'التالي')+
     ' · '+names[next.kind]+' ليلة '+num(next.n):'';
   el.innerHTML=`<div class="rm-sheet" id="rmMonth">
    <div class="rm-head"><h2 id="rmDialogTitle" tabindex="-1">خطة رمضان ${num(d.year)} هـ</h2>${button('close','إغلاق','rm-minor')}</div>
    <div class="rm-month-meta"><b>${esc(m.target)}</b><span>أول الصيام <bdi>${d.start}</bdi></span></div>
    <div class="rm-totals"><span><strong>${num(m.done)}</strong> آية مؤكّدة</span><span><strong>${num(m.left)}</strong> آية متبقية</span></div>
    <progress max="${p.target}" value="${m.done}" aria-label="المؤكّد من هدف الشهر"></progress>
    ${next?`<button class="rm-follow" type="button" data-rm="visit" data-value="${next.n}" data-row="${next.kind}">
      ${book}<span><small>${esc(nextText)}</small>${esc(locationLabel(next.from))} · ص ${num(engine.ref(next.from).page)}</span><b aria-hidden="true">‹</b></button>`:''}
    ${m.note?`<p class="rm-note">${esc(m.note)}</p>`:''}
    <div class="rm-head rm-month-nav"><h3>ليالي الشهر</h3>${button('visit',current,'rm-minor',0)}</div>
    <div class="rm-grid">${nights.slice(0,20).map(n=>monthTile(m,n)).join('')}</div>
    <div class="rm-last">العشر الأواخر <span>${m.targetName} · ٢٩</span></div>
    <div class="rm-grid rm-final">${nights.slice(20,29).map(n=>monthTile(m,n)).join('')}</div>
    ${nights[29]?monthTile(m,nights[29]):''}
    <div class="rm-legend">${legend.map(k=>`<span data-state="${k}"><i aria-hidden="true">${states[k][1]}</i>${states[k][0]}</span>`).join('')}
     ${nights.some(n=>n.friday)?'<span><i>ج</i> سنّة فجر الجمعة</span>':''}</div>
    <div class="rm-export"><label for="rmFormat">تفاصيل التصدير</label>
     <select id="rmFormat"><option value="prayer">مختصر حسب الصلاة</option><option value="rakah">مفصّل حسب الركعة</option></select>
     <div>${button('text','حفظ كنص','rm-minor')}${button('print','طباعة A4','rm-primary')}</div>
     <p class="rm-muted">${esc(infoText(d))}</p>
     <p id="rmExportStatus" role="status"></p>
    </div>
   </div>`;
   el.showModal();el.scrollTop=0;$('rmDialogTitle').focus({preventScroll:true});
 }
 function visitNight(n,kind=''){
   $('rmDialog').close();
   jump(n,kind?n+':'+kind:'');
   const agenda=$('rmAgenda');
   agenda.querySelector('select')?.focus({preventScroll:true});
   agenda.scrollIntoView({block:'start'});
 }

// Use one set of lines for the UTF-8 file and the A4 table. Only consecutive
 // ranges in the same prayer may be joined, even after a carry-over.
 function exportLines(m,night,detail){
   const rows=[];
   for(const row of night.rows){
     const title=names[row.kind],moved=m.p.skip.includes(row.key);
     const count=row.items.filter(r=>r.done).length;
     const state=row.extra?'مستقلة':moved?'مؤكّد ورُحّل الباقي':
       count===row.items.length?'مؤكّدة':count?'جزئية':night.n<m.d.night||m.d.expired?'بلا تأكيد':'مخططة';
     const add=(name,item,status)=>rows.push({name,range:typeof item==='string'?item:label(item),
       pages:typeof item==='string'?'—':pageLabel(item),status});
     if(row.locked){
       for(const [i,s] of [32,76].entries())add(title+(detail?' · '+num(i+1):''),
         {from:engine.index(s,1),to:engine.index(s,surA(s))},'سنّة الجمعة خارج الهدف');
     }
     if(!row.items.length){
       if(!row.locked)add(title,moved?'رُحّل غير المؤكّد':m.plan.impossible?'تعذّر التوزيع':'بلا مقطع من الهدف','—');
       continue;
     }
     const parts=[];
     for(const item of row.items){
       const prev=parts.at(-1);
       if(!detail&&prev&&prev.to+1===item.from)prev.to=item.to;
       else parts.push({...item});
     }
     for(const item of parts){
       const rk=detail?' · '+num(item.key.split(':')[2]):'';
       const status=detail&&!row.extra?(item.done?'مؤكّدة':night.n<m.d.night||m.d.expired?'بلا تأكيد':'مخططة'):state;
       add(title+rk,item,row.locked?'تأكيد سابق من الهدف':status);
     }
   }
   return rows;
 }
 function exportMonth(m,detail,print){
   const title='محراب · خطة رمضان '+num(m.d.year)+' هـ · '+m.target;
   const formatDate=new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-arab',{timeZone:'Asia/Riyadh',day:'numeric',month:'long',year:'numeric'});
   const made=formatDate.format(new Date());
   const intro=[
     'أول الصيام '+formatDate.format(new Date(m.d.start))+' · '+calendarCaption(m.d)+' · '+(detail?'تفصيل الركعات':'مختصر حسب الصلاة'),
     'المؤكّد '+num(m.done)+' آية · المتبقي '+num(m.left)+' آية · الهدف في قيام ليلة ٢٩ قبل الفجر',
     'آخر تحديث '+made+' · قد تتغيّر المقاطع بعد الغياب وترحيل غير المؤكّد.',
     m.note,timingNote(m.d)
   ].filter(Boolean);
   const groups=m.nights.map(night=>({...night,lines:exportLines(m,night,detail)}));
   const caption=n=>'ليلة '+num(n.n)+(n.n===30?' · مستقلة':n.n===29?' · '+m.targetName:'');
   if(!print){
     const lines=[title,...intro];
     for(const g of groups){
       lines.push('',caption(g)+' · بعد مغرب '+g.sunset);
       for(const r of g.lines)lines.push([r.name,r.range,r.pages,r.status].join(' | '));
     }
     const a=document.createElement('a');
     a.href=URL.createObjectURL(new Blob(['\uFEFF',lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
     a.download='Mihrab-Ramadan-'+m.d.year+(detail?'-rakah':'-prayer')+'.txt';
     document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
     return;
   }
   clearPaper();
   const paper=document.createElement('div');paper.id='rmPaper';paper.dir='rtl';
   const heading=`<tr><th>الليلة ومغربها</th><th>${detail?'الصلاة والركعة':'الصلاة'}</th><th>من الآية إلى الآية</th><th>المصحف</th><th>الحالة</th></tr>`;
   const date=new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-arab',{timeZone:'Asia/Riyadh',day:'numeric',month:'long'});
   const entry=(g,r)=>`<tr><td>${num(g.n)} · ${date.format(new Date(g.sunset))}</td>
    <td>${esc(r.name)}</td><td>${esc(r.range)}</td><td>${esc(r.pages)}</td><td>${esc(r.status)}</td></tr>`;
   // Install portrait page rules only while printing this snapshot. The regular
   // weekly calendar retains its landscape settings.
   // The last ten nights include qiyam. Balance the three blocks by line
   // count while keeping each night together and repeating the headings.
   const starts=detail?[0,20]:[0,11,22];
   paper.innerHTML=`<style media="print">@page{size:A4 portrait;margin:12mm;background:white}</style>`+
    starts.map((start,index)=>{
     const part=groups.slice(start,starts[index+1]);
     return `<section><table>
      <colgroup><col style="width:17%"><col style="width:16%"><col style="width:32%"><col style="width:15%"><col style="width:20%"></colgroup>
      <thead><tr><th colspan="5"><h1>${esc(title)}<span>الليالي ${num(start+1)} إلى ${num(part.at(-1).n)}</span></h1>
       ${intro.map(txt=>`<p>${esc(txt)}</p>`).join('')}</th></tr>${heading}</thead>
      ${part.map(g=>`<tbody class="${g.n===30?'rm-independent':''}">${g.lines.map(r=>entry(g,r)).join('')}</tbody>`).join('')}
      </table></section>`;
    }).join('');
   document.body.append(paper);
   document.body.classList.add('rm-printing');
   window.addEventListener('afterprint',clearPaper,{once:true});
   try{window.print()}catch(e){clearPaper();throw e}
 }
 function clearPaper(){
   window.removeEventListener('afterprint',clearPaper);
   $('rmPaper')?.remove();document.body.classList.remove('rm-printing');
 }

 function agenda(d,p,plan){
   const n=selectedNight(d),rows=nightRows(plan,n);
   const done=readCount(p),late=d.expired&&done<p.target;
   const prev=`<button type="button" data-rm="prev" aria-label="الليلة السابقة" ${n===1?'disabled':''}>›</button>`;
   const next=`<button type="button" data-rm="next" aria-label="الليلة التالية" ${n===d.length?'disabled':''}>‹</button>`;
   const date=new Date(Date.parse(d.start)+(n-2)*dayMs);
   const dateText=date.toLocaleDateString('ar-SA-u-ca-gregory',{timeZone:'Asia/Riyadh',day:'numeric',month:'long'});
   const hasPending=rows.some(row=>!row.locked&&row.items.some(i=>!i.done));
   const canSkip=n<=d.night&&n<29&&hasPending&&!d.expired;
   const prior=!d.expired&&n===d.night&&plan.rows.find(r=>r.night<n&&r.items.some(i=>!i.done));
   const first=carryFrom(d,p,prompt==='carry'?n-1:n);
   const asking=(prompt==='skip'&&canSkip)||(prompt==='carry'&&prior);
   const info=n===30?(late?'انتهى وقت الخطة وبقيت آيات غير مؤكّدة. ':'')+'قراءات مستقلة لليلة الثلاثين، لا تدخل في الخطة.':done===p.target?'أكّدت جميع آيات هدفك. تقبّل الله منك.':
     late?'انتهى وقت الخطة وبقيت آيات غير مؤكّدة. يمكنك مراجعة ما قرأته.':
     plan.impossible?plan.reason:p.skip.includes(n+':t')?'رُحّل غير المؤكّد. بقيت القراءات المؤكّدة في مواضعها.':
     n===29?'ينتهي الهدف في القيام قبل أذان الفجر.':timingNote(d);
   return `<section class="rm-agenda" aria-label="خطة رمضان">
    <div class="rm-head"><h2>خطة رمضان</h2><div class="rm-tools">
      ${button('month','خطة الشهر','rm-month-button')}${button('setup','تعديل الخطة','rm-minor')}</div></div>
    <div class="rm-nights">${prev}<div><select data-rm="night" aria-label="اختيار الليلة">
     ${Array.from({length:d.length},(_,i)=>`<option value="${i+1}" ${i+1===n?'selected':''}>ليلة ${num(i+1)} رمضان</option>`).join('')}
    </select><small>بعد مغرب ${dateText}</small></div>${next}</div>
    ${n!==(d.night||1)?button('today','العودة إلى الليلة الحالية','rm-minor'):''}
    <div class="rm-progress"><span>${p.target===6236?'ختم القرآن':'حتى '+locationLabel(p.target)}</span><span>أكّدت ${num(done)} من ${num(p.target)} آية</span></div>
    <progress max="${p.target}" value="${done}" aria-label="الآيات المؤكدة من الهدف"></progress>
    ${info?`<p class="rm-note">${esc(info)}</p>`:''}
    ${prior&&!asking?`<div class="rm-ask"><span>لديك مقاطع سابقة بلا تأكيد.</span>
       ${button('review','مراجعة ليلة '+num(prior.night),'rm-minor',prior.night)}${button('carry','ترحيل الفائت','rm-minor')}</div>`:''}
    ${rows.map(r=>rowCard(d,r,p)).join('')}
    <div class="rm-foot">
      ${rows.some(r=>!r.locked&&r.items.length)?button('save','حفظ قراءات الليلة دون إنترنت','rm-minor'):''}
      ${canSkip?button('skip','تخطّي الليلة','rm-minor'):''}
    </div>
    ${asking?`<div class="rm-ask" role="group" aria-label="تأكيد الترحيل"><span>سيُعاد توزيع غير المؤكّد حتى فجر يوم ${num(first-1)} على الليالي من ${num(first)} إلى ٢٩. تبقى قراءاتك المؤكّدة كما هي.</span>
       ${button('shift','ترحيل المتبقي','rm-minor',first)}${button('cancel','رجوع','rm-minor')}</div>`:''}
   </section>`;
 }
 function fajrRow(d,day,slot){
   if(!day||!d.inSeason||!getPlan(d)||slot?.prayer!=='fajr'||slot.locked)return null;
   const night=calendarDay(day.date)-Date.parse(d.start)/dayMs+1;
   if(night<1||night>=29)return null;
   const row=compute(d)?.rows.find(r=>r.key===night+':f');
   return row&&!row.locked&&row.items.length?row:null;
 }
 function calendarFajr(di){
   if(ST.role!=='imam'||!ST.ramadan)return null;
   const day=ST.week[di],row=fajrRow(dates(),day,day?.slots[0]);
   if(!row)return null;
   return `<div class="pcard" data-slot="${di}-0"><div class="phead"><div class="pnw"><div class="pname">الفجر</div><bdi class="plan-time"></bdi><span class="fri-badge">رمضان</span></div></div>
     <div class="rm rm-cal">${row.items.map(item=>button('open','الركعة '+num(item.key.split(':')[2])+' · '+esc(label(item)),'rm-minor',item.key)).join('')}
     ${button('showNight','مراجعة الليلة','rm-minor',row.night)}</div></div>`;
 }
 function active(){
   return ST.role==='imam'&&setupComplete()&&dates().inSeason;
 }
 function draw(model){
   const d=dates(),p=getPlan(d),read=$('readings');
   const token=[d.year,d.phase,d.night].join('/');
   if($('rmDialog')?.open&&$('rmMonth')&&(token!==previousDay||!p||!d.inSeason))$('rmDialog').close();
   if(token!==previousDay){viewNight=0;expanded='';prompt='';previousDay=token;}
   if(d.inSeason&&p&&!engine&&!pending&&!failed)init().then(refresh);
   const plan=d.inSeason&&p&&compute(d,p);
   const slot=model?.selected?.slot;
   const row=plan&&fajrRow(d,ST.week.find(day=>day.slots.includes(slot)),slot);
   read.classList.toggle('rm-replace',!!row);
   setContent($('rmFajr'),row?`<div class="rm-fajr"><span>فجر ${num(row.night)} رمضان</span>${row.items.map(item=>button('open','الركعة '+num(item.key.split(':')[2])+' · '+esc(label(item)),'rm-minor',item.key)).join('')}${button('showNight','مراجعة الركعتين والتأكيد','rm-minor',row.night)}</div>`:'');
   setContent($('rmInvite'),d.inSeason&&(!p||d.phase==='eve')?greeting(d,p):'');
   const loading=failed?`<p>تعذّر فتح فهرس المصحف.</p>${button('retry','إعادة المحاولة','rm-minor')}`:'جارٍ تجهيز القراءات…';
   setContent($('rmAgenda'),!d.inSeason||!p?'':plan?agenda(d,p,plan):loading);
 }
 function weekly(di){
   if(ST.role!=='imam'||!engine||!ST.ramadan)return null;
   const day=ST.week[di];
   return fajrRow(dates(),day,day?.slots[0]);
 }
 // Follow the same calendar overrides as calendarFajr. Never fall back
 // to the ordinary Fajr while an active Ramadan plan is unresolved.
 function offlinePlan(night){
   const d=dates(),active=d.inSeason&&getPlan(d);
   if(!active)return night?null:{fajr:()=>null};
   if(!engine)return null;
   if(!night)return {fajr:day=>fajrRow(d,day,day.slots[0])};
   if(selectedNight(d)!==night)return null;
   const rows=nightRows(compute(d),night);
   return {readings:rows.filter(r=>!r.locked).flatMap(readings),locked:rows.some(r=>r.locked)};
 }
 function open(row,key){
   if(!row||row.locked)return;
   const i=row.items.findIndex(r=>r.key===key);
   if(i<0)return;
   const night='ليلة '+num(row.night);
   MushafReader.prepareRamadan(readings(row),{prayer:names[row.kind],day:night,timing:pageLabel(row.items[i])},i);
 }
 function search(di,i,q,normalize){
   const row=weekly(di),item=row?.items[i];
   if(!item)return null;
   const a=engine.ref(item.from),b=engine.ref(item.to);
   const match=SUR.slice(a.n-1,b.n).some(s=>/^\d+$/.test(q)?s.n===Number(q):normalize(s.name).includes(q));
   return match?{label:label(item),open:()=>open(row,item.key)}:null;
 }
 function jump(n,key=''){
   viewNight=n;expanded=key;prompt='';
   if(curPage!=='home')goto('home');else refresh();
 }
 async function action(b){
   if(ST.role!=='imam')return;
   const {rm:a,value:v}=b.dataset;
   if(a==='close'){ $('rmDialog').close();return; }
   if(a==='setup'){await setup();return;}
   if(a==='retry'){await init();refresh();return;}
   const d=dates(),p=getPlan(d);
   if(!p||!d.inSeason||!engine)return;
   if(a==='month'){openMonth(d,p,compute(d,p));return;}
   if(['visit','text','print'].includes(a)){
     if(!$('rmDialog')?.open||!$('rmMonth'))return;
     if(a==='visit'){
       if(Number.isInteger(+v)&&+v>=0&&+v<=d.length)visitNight(+v,b.dataset.row);
     }else{
       try{exportMonth(monthData(d,p,compute(d,p)),$('rmFormat').value==='rakah',a==='print')}
       catch{$('rmExportStatus').textContent='تعذّر التصدير هنا. جرّب الخيار الآخر.'}
     }
     return;
   }
   const n=selectedNight(d),plan=compute(d);
   if(a==='showNight'){
     jump(+v,v+':f');$('rmAgenda')?.scrollIntoView({block:'start'});return;
   }
   if(['prev','next','today'].includes(a)){
     const k=a==='today'?0:n+(a==='next'?1:-1);
     if(k>=0&&k<=d.length)jump(k);
     return;
   }
   if(a==='save'){ReadingDownloads.open(n);return;}
   if(a==='cancel'){prompt='';refresh();return;}
   if(a==='review'){jump(+v);return;}
   if(a==='skip'||a==='carry'){
     prompt=a;refresh();
     $('rmAgenda')?.querySelector('[data-rm=shift]')?.focus();
     return;
   }
   if(a==='shift'&&['skip','carry'].includes(prompt)&&n<=d.night&&!d.expired){
     const first=carryFrom(d,p,prompt==='carry'?n-1:n);
     if(first!==+v||first>29){prompt='';refresh();return;}
     const skip=plan.rows.filter(r=>r.night<first&&!r.locked&&r.items.some(i=>!i.done)).map(r=>r.key);
     const next={...p,first:first+':t',skip:[...p.skip,...skip]};
     const result=compute(d,next);
     write(d,next);jump(first);
     if(result.impossible)toast(result.reason);
     return;
   }
   if(!v)return;
   const [night,kind]=v.split(':');
   const row=nightRows(plan,+night).find(r=>r.kind===kind);
   if(!row||row.locked)return;
   if(a==='expand'){
     expanded=expanded===v?'':v;prompt='';refresh();return;
   }
   const item=row.items.find(r=>r.key===v);
   if(!item)return;
   if(a==='open'){open(row,v);return;}
   if(!canConfirm(d,row))return;
   if(a==='confirm'&&item.done){prompt=v;refresh();return;}
   if(a==='confirm'||(a==='undo'&&prompt===v&&item.done)){
     const confirmed=item.done?p.confirmed.filter(r=>r.key!==v):[...p.confirmed,{key:v,from:item.from,to:item.to}];
     write(d,{...p,confirmed});refresh();
   }
 }
 document.addEventListener('click',e=>{
   const button=e.target.closest('button[data-rm]');
   if(button)action(button).catch(()=>toast('تعذّر إتمام العملية. راجع الخطة ومساحة التخزين.'));
 });
 document.addEventListener('change',e=>{
   if(e.target.matches('select[data-rm=night]')&&ST.role==='imam')jump(+e.target.value);
 });
 return {clean,settings,active,draw,weekly,calendarFajr,readings,search,label,offlinePlan};
})();
