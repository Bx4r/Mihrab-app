/* Portable data only. Never install arbitrary keys from a backup into ST or storage. */
const MihrabBackup=(()=>{
  'use strict';
  const MAX=4*1024*1024,MAIN='mihrab6',PLACE='mihrabQuranPlace',AZ=MihrabAdhkar.key;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
  class Invalid extends Error{}
  const check=(ok,message='بعض بيانات النسخة غير صالحة. اختر نسخة سليمة.')=>{if(!ok)throw new Invalid(message)};
  const whole=(n,min,max)=>{check(Number.isSafeInteger(n)&&n>=min&&n<=max);return n};
  const flag=v=>{check(typeof v==='boolean');return v};
  const text=(s,max)=>{check(typeof s==='string'&&s.length<=max);return s};
  const count=o=>Object.keys(o).length;
  const number=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
  const today=()=>readingDay(new Date());
  const dayString=s=>typeof s==='string'&&/^(?:19|20|21)\d\d-\d\d-\d\d$/.test(s)&&
    Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  function stamp(s){
    check(typeof s==='string'&&dayString(s.slice(0,10))&&
      /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d))?$/.test(s)&&Number.isFinite(Date.parse(s)));
    return s;
  }
  function fields(obj,keys,read,partial=false){
    check(record(obj));
    return Object.fromEntries(keys.filter(k=>!partial||own(obj,k)).map(k=>[k,read(obj[k],k)]));
  }
  function pools(input,legacy){
    return fields(input,PKEYS,p=>fields(legacy&&Array.isArray(p)?{r1:p,r2:p}:p,RAKAHS,list=>{
      check(Array.isArray(list)&&list.length<=114);
      return [...new Set(list.map(n=>whole(n,1,114)))];
    }));
  }
  function reading(r,empty=false){
    check(record(r));
    if(empty&&r.n===0&&r.from===0&&r.to===0)return emptyReading();
    const n=whole(r.n,1,114),from=whole(r.from,1,surA(n)),to=whole(r.to,from,surA(n));
    return canonicalReading({n,from,to});
  }
  function passages(list,legacy){
    check(Array.isArray(list)&&list.length<=5000);
    const used=new Set(),out=[];
    let next=1;
    for(const p of list){
      const {n,from,to}=reading(p);
      check(PKEYS.includes(p.prayer));
      for(const rakah of legacy&&p.rakah==null?RAKAHS:[p.rakah]){
        check(RAKAHS.includes(rakah));
        let id=p.id;
        if(legacy&&(!id||used.has(id))){while(used.has(next))next++;id=next++}
        check(Number.isFinite(id)&&id>0&&id<=Number.MAX_SAFE_INTEGER&&!used.has(id));
        used.add(id);
        out.push({id,n,from,to,sname:SUR[n-1].name,prayer:p.prayer,rakah});
      }
    }
    return out;
  }
  function week(list,ps,legacy){
    check(Array.isArray(list)&&(!list.length||list.length===7),'الجدول الأسبوعي في النسخة غير مكتمل.');
    const passagesById=new Map(ps.map(p=>['p'+p.id,p]));
    return list.map((d,i)=>{
      check(record(d)&&Array.isArray(d.slots)&&d.slots.length===3);
      const date=stamp(d.date);
      check(calendarDay(date)===calendarDay(list[0].date)+i);
      const slots=d.slots.map((s,j)=>{
        const prayer=PKEYS[j];
        check(record(s)&&(s.prayer===prayer||legacy&&s.prayer===undefined));
        const pair=fields(s,RAKAHS,(item,k)=>{
          const r=reading(item,true),p=passagesById.get(item.id);
          if(p&&p.prayer===prayer&&p.rakah===k&&sameReading(r,p))r.id='p'+p.id;
          return r;
        });
        const {r1,r2}=pair;
        check(!r1.n||!r2.n||orderedReadings(r1,r2),'ترتيب قراءات الجدول غير صالح.');
        const slot={prayer,r1,r2,locked:s.locked===undefined?false:flag(s.locked)};
        if(slot.locked)check(i===5&&j===0&&RAKAHS.every(k=>sameReading(slot[k],fridayPair()[k])),'قراءة فجر الجمعة المثبتة غير متطابقة.');
        if(own(s,'manual'))slot.manual=fields(s.manual,RAKAHS,flag,true);
        if(own(s,'skipped'))slot.skipped=flag(s.skipped);
        if(own(s,'notice'))slot.notice=text(s.notice,320);
        return slot;
      });
      return {date,slots,...(own(d,'backfilled')?{backfilled:flag(d.backfilled)}:{})};
    });
  }
  function log(input){
    check(record(input));
    const out={};
    for(const item of Object.values(input)){
      check(record(item)&&PKEYS.includes(item.prayer));
      const date=stamp(item.date),prayer=item.prayer,key=readingKey(date,prayer);
      const r1=item.r1==null?null:reading(item.r1),r2=item.r2==null?null:reading(item.r2);
      check(!own(out,key)&&(r1||r2)&&(!r1||!r2||orderedReadings(r1,r2)),'تحقّق من سجل القراءات في النسخة.');
      out[key]={date,prayer,r1,r2,recordedAt:stamp(item.recordedAt??date)};
    }
    return out;
  }
  function tail(rows){
    check(Array.isArray(rows));
    for(const row of rows){
      check(record(row)&&Array.isArray(row.numbers));
      whole(row.day,0,calendarDay(new Date()));
      if(own(row,'prayer'))whole(row.prayer,-1,2);
      row.numbers.forEach(n=>whole(n,1,114));
    }
    return cleanPlanTail(rows);
  }
  function muLog(input){
    const allowed=['ready','audio','clean',...PORDER.flatMap(p=>[p+'-adhan',p+'-iqama'])];
    check(record(input));
    const out={},cutoff=R.key(R.shift(R.civil(),-13));
    for(const [date,row] of Object.entries(input)){
      check(dayString(date)&&record(row));
      if(date>=cutoff)out[date]=fields(row,allowed,flag,true);
    }
    return out;
  }
  function alerts(n){
    const v=fields(n,['before','atAdhan','iqama'],flag,true);
    if(own(n,'lead'))v.lead=whole(n.lead,1,60);
    if(own(n,'prayers'))v.prayers=fields(n.prayers,PORDER,flag,true);
    return v;
  }
  const keys=['pools','passages','week','weekStart','readingLog','planTail','role','onboarding','mosqueName','mosqueNotes',
    'iqamaMinutes','timeOffset','perPrayerOffset','fridayFajrLock','notifications','muezzinLog','reviewMarks','ramadan'];
  async function portable(data,legacy=false,exporting=false){
    check(record(data)&&own(data,'pools'),'هذا الملف ليس نسخة من بيانات محراب.');
    if(!legacy&&!exporting)check(keys.every(k=>own(data,k)),'النسخة غير مكتملة. اختر ملفًا آخر.');
    const result={pools:pools(data.pools,legacy)};
    const take=(k,read)=>{if(own(data,k))result[k]=read(data[k])};
    take('role',x=>{check(x===null||x==='imam'||x==='muezzin');return x});
    take('onboarding',s=>{
      check(record(s));
      return {completed:fields(s.completed,['imam','muezzin'],flag)};
    });
    take('mosqueName',x=>text(x,80));take('mosqueNotes',x=>text(x,1000));
    take('iqamaMinutes',x=>fields(x,PORDER,n=>whole(n,0,90)));
    // Optional in schema 1. Restoring an older file keeps existing one-day overrides.
    take('iqamaOverrides',x=>{
      check(record(x)&&Object.entries(x).every(([id,n])=>R.validIqamaOverride(id,n)),'تاريخ أو فاصل غير صالح في تعديلات الإقامة المؤقتة.');
      const cutoff=R.key(R.shift(R.civil(),-1));
      return Object.fromEntries(Object.entries(x).filter(([id])=>id>=cutoff));
    });
    take('timeOffset',x=>whole(x,-180,180));
    take('perPrayerOffset',x=>fields(x,PORDER,n=>whole(n,-180,180)));
    take('notifications',alerts);take('fridayFajrLock',flag);take('muezzinLog',muLog);
    take('passages',x=>passages(x,legacy));
    take('readingLog',log);take('planTail',tail);
    if(own(data,'week')){
      result.week=week(data.week,result.passages||[],legacy);
      result.weekStart=result.week[0]?.date||null;
      if(data.weekStart!=null)check(result.weekStart&&calendarDay(stamp(data.weekStart))===calendarDay(result.weekStart));
      for(const d of result.week)for(const slot of d.slots){
        const actual=result.readingLog?.[readingKey(d.date,slot.prayer)];
        if(actual)check(!slot.skipped&&RAKAHS.every(k=>!actual[k]||sameReading(actual[k],slot[k])),'الجدول لا يطابق سجل القراءة المؤكّد.');
      }
    }
    if(own(data,'ramadan')||exporting){
      check(exporting&&data.ramadan==null||record(data.ramadan));
      try{result.ramadan=Ramadan.clean(data.ramadan)}catch{throw new Invalid('خطة رمضان أو تأكيداتها غير صالحة.')}
    }
    if(own(data,'reviewMarks')){
      try{result.reviewMarks=exporting?MihrabQuran.cleanMarks(data.reviewMarks):await MihrabQuran.importMarks(data.reviewMarks)}
      catch{throw new Invalid('تعذّر التحقق من مواضع المراجعة. راجع الملف وتوفّر فهرس المصحف.')}
    }
    return result;
  }

  const tooLarge='الملف أكبر من ٤ ميغابايت. اختر ملف JSON أصغر.';
  function extras(input){
    check(record(input));
    const local={};
    if(own(input,'mushaf')){
      const ref=input.mushaf;
      check(record(ref));
      local.mushaf={page:whole(ref.page,1,604)};
      if(own(ref,'updatedAt'))local.mushaf.updatedAt=whole(ref.updatedAt,0,8640000000000000);
    }
    if(own(input,'adhkar')){
      check(dayString(input.adhkar?.date),'تاريخ الأذكار غير صالح.');
      try{local.adhkar=MihrabAdhkar.backupSession(input.adhkar)}
      catch{throw new Invalid('عدادات الأذكار لا تطابق الأذكار المعتمدة.')}
    }
    return local;
  }
  function deviceExtras(){
    const local={},page=localStorage.getItem(PLACE),daily=localStorage.getItem(AZ);
    if(page!==null)local.mushaf=JSON.parse(page);
    if(daily!==null){
      const saved=JSON.parse(daily);
      if(saved?.date===today())local.adhkar=saved;
    }
    return extras(local);
  }
  async function download(){
    const local=deviceExtras(),data=await portable(ST,false,true);
    check(keys.every(k=>own(data,k)),'تعذّر جمع كل البيانات. أعد فتح التطبيق وحاول ثانية.');
    const exportedAt=new Date().toISOString();
    const blob=new Blob([JSON.stringify({format:'mihrab',schemaVersion:1,exportedAt,data,local})],{type:'application/json'});
    check(blob.size<=MAX,tooLarge);
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;a.download='mihrab-backup-'+exportedAt.slice(0,19).replace(/:/g,'-')+'.json';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function decode(file){
    check(file.size>0,'الملف فارغ. اختر نسخة احتياطية من محراب.');
    check(file.size<=MAX,tooLarge);
    let raw;
    try{raw=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}
    catch{throw new Invalid('تعذّرت قراءة الملف. اختر نسخة JSON سليمة من محراب.')}
    check(record(raw));
    if(!own(raw,'schemaVersion')&&!own(raw,'format')){
      return {data:await portable(raw,true),local:{},exportedAt:null};
    }
    check(raw.format==='mihrab'&&raw.schemaVersion===1,'إصدار النسخة غير مدعوم. راجع إصدار محراب ثم حاول مجددًا.');
    const exportedAt=stamp(raw.exportedAt),local=extras(raw.local);
    return {data:await portable(raw.data),local,exportedAt};
  }
  function merged(data){
    // Keep device-specific preferences, notification activation and coordinates here.
    const next={...ST,...data};
    if(data.notifications){
      next.notifications={...ST.notifications,...data.notifications,
        prayers:{...ST.notifications.prayers,...data.notifications.prayers}};
    }
    if(data.onboarding)next.onboarding={...ST.onboarding,completed:data.onboarding.completed};
    else if(data.role)next.onboarding={...ST.onboarding,completed:{...ST.onboarding.completed,[data.role]:true}};
    return next;
  }
  const snapshot=()=>[MAIN,PLACE,AZ].map(key=>localStorage.getItem(key));
  function restore(model,before,day){
    check(day===today()&&snapshot().every((raw,i)=>raw===before[i]),'تغيّرت البيانات أو بدأ يوم جديد. افتح الملف مرة أخرى لمراجعة أحدث حالة.');
    const {data,local}=model,next=merged(data);
    const writes=[];
    function write(key,index,value){
      const after=JSON.stringify(value),prior=before[index];
      if(after!==prior)writes.push({key,prior,after,delta:after.length-(prior?.length||0)});
    }
    write(MAIN,0,next);
    if(local.mushaf)write(PLACE,1,local.mushaf);
    if(local.adhkar?.date===day)write(AZ,2,local.adhkar);
    // localStorage is atomic per key only. Shrink first, synchronously apply,
    // and undo in reverse order so rollback also fits under the original quota.
    const done=[];
    try{
      for(const row of writes.sort((a,b)=>a.delta-b.delta)){
        localStorage.setItem(row.key,row.after);
        done.push(row);
      }
    }catch{
      let rolledBack=true;
      for(const {key,prior} of done.reverse()){
        try{if(prior===null)localStorage.removeItem(key);else localStorage.setItem(key,prior)}
        catch{rolledBack=false}
      }
      check(rolledBack,'تعذّر التراجع عن كل التغييرات. احتفظ بالنسخة وافحص مساحة الجهاز قبل إعادة المحاولة.');
      throw new Invalid('تعذّر الحفظ. بقيت بياناتك السابقة كما هي. تحقّق من مساحة الجهاز ثم أعد المحاولة.');
    }
    ST=next;
    prayerRequestId++;
  }
  function preview(model){
    const {data:d,local,exportedAt}=model;
    const day=today(),before=snapshot();
    const dialog=document.createElement('dialog');
    dialog.id='restorePreview';dialog.setAttribute('aria-labelledby','restoreTitle');
    dialog.innerHTML='<header><h2 id="restoreTitle" tabindex="-1">معاينة الاستعادة</h2><p class="restore-time"></p></header>'+
      '<section tabindex="0" aria-label="تفاصيل النسخة"><h3>ما سيُستبدل على هذا الجهاز</h3><dl></dl>'+
      '<h3>ما سيبقى كما هو</h3><p class="restore-keep"></p></section>'+
      '<footer><button type="button" class="restore-copy">حفظ نسخة من بياناتي الحالية</button>'+
      '<p role="status">لن تتغيّر بياناتك حتى تؤكّد الاستعادة.</p><div>'+
      '<button type="button" class="btn btn-main" id="restoreApply">تأكيد الاستعادة</button>'+
      '<button type="button" class="btn btn-ghost" id="restoreCancel">إلغاء</button></div></footer>';
    const get=s=>dialog.querySelector(s);
    const status=get('[role=status]');
    get('.restore-time').textContent=exportedAt?'نسخة محراب · '+new Date(exportedAt).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'}):'نسخة سابقة · تاريخ التصدير غير متوفر';
    const kept=['الموقع والمواقيت الأساسية','تفعيل التنبيهات وأذوناتها','تفضيلات العرض'];
    function row(name,value){
      if(value==null){kept.push(name);return}
      const group=document.createElement('div'),label=document.createElement('dt'),detail=document.createElement('dd');
      label.textContent=name;detail.textContent=value;group.append(label,detail);get('dl').append(group);
    }
    row('الدور',own(d,'role')?(d.role==='imam'?'إمام':d.role==='muezzin'?'مؤذن':'اختيار الدور عند الفتح'):null);
    row('قوائم السور','الفجر والمغرب والعشاء');
    row('فجر الجمعة',own(d,'fridayFajrLock')?(d.fridayFajrLock?'السجدة والإنسان':'دون تثبيت'):null);
    const settings={iqamaMinutes:'الإقامة',timeOffset:'التصحيح العام',perPrayerOffset:'تصحيح الأذان',notifications:'خيارات التذكير',mosqueName:'اسم المسجد',mosqueNotes:'الملاحظات'};
    const changes=Object.keys(settings).filter(k=>own(d,k)).map(k=>settings[k]);
    if(changes.length)row('الإعدادات',changes.join('، '));
    row('تعديلات الإقامة المؤقتة',d.iqamaOverrides?number(count(d.iqamaOverrides)):null);
    row('الجدول',d.week?(d.week.length?'٧ أيام من '+new Date(d.weekStart).toLocaleDateString('ar-EG',{timeZone:'Asia/Riyadh',dateStyle:'medium'}):'فارغ'):null);
    row('المقاطع',d.passages?number(d.passages.length):null);
    if(d.readingLog){
      const entries=Object.values(d.readingLog);
      const total=entries.reduce((sum,s)=>sum+Number(!!s.r1)+Number(!!s.r2),0);
      row('سجل القراءة',total?'الصلوات '+number(entries.length)+' · الركعات المؤكدة '+number(total):'لا توجد قراءات مؤكدة');
    }else kept.push('سجل القراءة');
    if(d.planTail||d.readingLog)row('منع التكرار',(d.readingLog?'تُحسب الدورات من السجل المستعاد':'يُحفظ السجل الحالي')+
      (d.planTail?' · الحجوزات غير المؤكدة '+number(d.planTail.length):' · تبقى الحجوزات الحالية'));
    if(count(d.muezzinLog||{})||count(ST.muezzinLog||{})||d.role==='muezzin')
      row('سجل المؤذن',d.muezzinLog?'الأيام المحفوظة '+number(count(d.muezzinLog)):null);
    if(d.ramadan){
      const plans=Object.values(d.ramadan.seasons);
      row('خطة رمضان',plans.length?'المواسم '+number(plans.length)+' · الركعات المؤكدة '+number(plans.reduce((n,p)=>n+p.confirmed.length,0)):'لا توجد خطة');
    }else kept.push('خطة رمضان');
    row('مواضع المراجعة',d.reviewMarks?number(d.reviewMarks.length)+' · تمت مراجعة '+number(d.reviewMarks.filter(m=>m.reviewed).length):null);
    row('آخر موضع للمصحف',local.mushaf?'صفحة '+number(local.mushaf.page):null);
    if(local.adhkar?.date===day){
      const sum=Object.values(local.adhkar.sessions).reduce((n,s)=>n+Object.values(s.counts).reduce((a,b)=>a+b,0),0);
      row('أذكار اليوم','التكرارات المسجّلة '+number(sum));
    }else kept.push(local.adhkar?'أذكار اليوم (عداد النسخة ليوم آخر)':'أذكار اليوم');
    get('.restore-keep').textContent=kept.join('، ')+'، وأي بيانات غائبة عن الملف. يُحدّث محراب الجدول حسب تاريخ اليوم عند الفتح.';
    get('#restoreCancel').onclick=()=>dialog.close();
    const copy=get('.restore-copy'),apply=get('#restoreApply');
    copy.onclick=async()=>{
      copy.disabled=apply.disabled=true;
      try{await download();status.textContent='تحقّق من وجود الملف في التنزيلات قبل الاستعادة.'}
      catch(err){status.textContent=err instanceof Invalid?err.message:'تعذّر تصدير بياناتك الحالية.'}
      finally{copy.disabled=apply.disabled=false}
    };
    apply.onclick=()=>{
      apply.disabled=true;
      try{restore(model,before,day)}
      catch(err){
        status.textContent=err instanceof Invalid?err.message:'تعذّر الوصول إلى التخزين المحلي.';
        status.setAttribute('role','alert');apply.disabled=false;return;
      }
      dialog.close();
      location.reload();
    };
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);dialog.showModal();get('h2').focus({preventScroll:true});
  }
  let checking=false;
  function choose(){
    if(checking||document.getElementById('restorePreview'))return;
    const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';
    inp.onchange=async()=>{
      const file=inp.files?.[0];if(!file||checking)return;
      checking=true;
      try{preview(await decode(file))}
      catch(err){toast(err instanceof Invalid?err.message:'تعذّر فحص النسخة. لم تتغيّر بياناتك.',4800)}
      finally{checking=false}
    };
    inp.click();
  }
  return Object.freeze({choose,download,Invalid});
})();
async function exportData(){
  try{await MihrabBackup.download();toast('تحقّق من حفظ النسخة في التنزيلات.')}
  catch(err){toast(err instanceof MihrabBackup.Invalid?err.message:'تعذّر تصدير النسخة. تحقّق من بيانات الجهاز.',4800)}
}
function importData(){MihrabBackup.choose()}
