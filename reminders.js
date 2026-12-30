/* Mihrab shared prayer/reminder engine. No network or storage side effects. */
(function(root){'use strict';
function hijriCalc(date){
  const JD=Math.floor(date.getTime()/86400000)+2440588;
  const L=JD-1948440+10632;const N=Math.floor((L-1)/10631);
  const L2=L-10631*N+354;
  const J=Math.floor((10985-L2)/5316)*Math.floor((50*L2)/17719)+Math.floor(L2/5670)*Math.floor((43*L2)/15238);
  const L3=L2-Math.floor((30-J)/15)*Math.floor((17719*J)/50)-Math.floor(J/16)*Math.floor((15238*J)/43)+29;
  const M=Math.floor((24*L3)/709);const D=L3-Math.floor((709*M)/24);const Y=30*N+J-30;
  const MN=['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
  return D+' '+MN[M-1]+' '+Y+' هـ';
}

function validCoords(c){
  return !!c && Number.isFinite(c.lat) && Number.isFinite(c.lon) && Math.abs(c.lat)<90 && Math.abs(c.lon)<=180;
}
function isRamadan(date){
  try{
    const noon=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate(),12));
    const fmt=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{month:'numeric',timeZone:'UTC'});
    if(fmt.resolvedOptions().calendar==='islamic-umalqura') return Number(fmt.format(noon))===9;
  }catch(e){}
  return hijriCalc(date).includes('رمضان');
}
function calcLocalPrayerTimes(date,lat,lon){
  if(!validCoords({lat,lon}) || !Number.isFinite(date.getTime())) throw new Error('Invalid location/date');
  const rad=Math.PI/180, mod=(n,m)=>((n%m)+m)%m;
  const jd=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000+2440587.5-lon/360;
  function sun(t){
    const d=jd+t/24-2451545, g=mod(357.529+0.98560028*d,360)*rad;
    const q=mod(280.459+0.98564736*d,360);
    const l=(q+1.915*Math.sin(g)+0.020*Math.sin(2*g))*rad;
    const e=(23.439-0.00000036*d)*rad;
    const ra=mod(Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))/rad/15,24);
    return {dec:Math.asin(Math.sin(e)*Math.sin(l)),eq:mod(q/15-ra+12,24)-12};
  }
  function event(angle,t,direction){
    const s=sun(t);
    const cosH=(-Math.sin(angle*rad)-Math.sin(lat*rad)*Math.sin(s.dec))/(Math.cos(lat*rad)*Math.cos(s.dec));
    if(cosH < -1 || cosH > 1) throw new Error('Solar event unavailable at this latitude');
    return 12-s.eq+direction*Math.acos(cosH)/rad/15;
  }
  let fajr=5,dhuhr=12,asr=15,maghrib=18;
  for(let i=0;i<3;i++){
    fajr=event(18.5,fajr,-1);
    dhuhr=12-sun(dhuhr).eq;
    const altitude=Math.atan(1/(1+Math.tan(Math.abs(lat*rad-sun(asr).dec))))/rad;
    asr=event(-altitude,asr,1);
    maghrib=event(0.833,maghrib,1);
  }
  const clock=t=>{
    const minutes=mod(Math.round((t+3-lon/15)*60),1440);
    return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
  };
  return {fajr:clock(fajr),dhuhr:clock(dhuhr+1/60),asr:clock(asr),maghrib:clock(maghrib),isha:clock(maghrib+(isRamadan(date)?2:1.5))};
}

const prayers=['fajr','dhuhr','asr','maghrib','isha'];
const labels={fajr:'الفجر',dhuhr:'الظهر',asr:'العصر',maghrib:'المغرب',isha:'العشاء'};
const bounded=(v,min,max,fallback)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Math.round(Number(v)))):fallback;
function settings(n={}){
  if(!n||typeof n!=='object')n={};
  return {enabled:n.enabled===true,atAdhan:n.atAdhan!==false,before:n.before!==false,lead:bounded(n.lead,1,60,10),iqama:n.iqama===true,prayers:Object.fromEntries(prayers.map(p=>[p,n.prayers?.[p]!==false]))};
}
function civil(time=Date.now()){
  const d=new Date(time+10800000);return {y:d.getUTCFullYear(),m:d.getUTCMonth()+1,d:d.getUTCDate()};
}
function start(day){return Date.UTC(day.y,day.m-1,day.d)-10800000;}
function key(day){return `${day.y}-${String(day.m).padStart(2,'0')}-${String(day.d).padStart(2,'0')}`;}
function shift(day,n){return civil(start(day)+n*86400000);}
// Keys refer to the prayer's Riyadh civil day, even if its iqama falls after midnight.
function iqamaDay(s){
  if(typeof s!=='string'||!/^(?:19|20|21)\d\d-\d\d-\d\d$/.test(s))return null;
  const [y,m,d]=s.split('-').map(Number),day={y,m,d};
  return key(civil(start(day)))===s?day:null;
}
function mosqueFriday(day,p){return p==='dhuhr'&&new Date(Date.UTC(day.y,day.m-1,day.d)).getUTCDay()===5;}
function validIqamaOverride(id,minutes){
  if(typeof id!=='string'||!Number.isInteger(minutes)||minutes<0||minutes>90)return false;
  const [s,p,...rest]=id.split('|'),day=iqamaDay(s);
  return !!day&&!rest.length&&prayers.includes(p)&&!mosqueFriday(day,p);
}
function times(config,day){
  const date=`${day.d}-${day.m}-${day.y}`;
  const valid=t=>prayers.every(p=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t?.[p]||''));
  let raw,source;
  if(config.prayerDate===date&&valid(config.rawPrayerTimes)){raw=config.rawPrayerTimes;source=config.prayerSource||'api';}
  else if(validCoords(config.coords)){raw=calcLocalPrayerTimes(new Date(day.y,day.m-1,day.d,12),config.coords.lat,config.coords.lon);source='local';}
  else return [];
  const dateKey=key(day);
  return prayers.map(p=>{
    const [h,m]=raw[p].split(':').map(Number);
    const adhan=start(day)+(h*60+m+bounded(config.timeOffset,-180,180,0)+bounded(config.perPrayerOffset?.[p],-180,180,0))*60000;
    const friday=mosqueFriday(day,p),id=dateKey+'|'+p,temporary=config.iqamaOverrides?.[id];
    const overridden=validIqamaOverride(id,temporary);
    const delay=overridden?temporary:bounded(config.iqamaMinutes?.[p],0,90,15);
    return {prayer:p,label:friday?'الجمعة':labels[p],day:dateKey,adhan,iqama:friday?null:adhan+delay*60000,source,overridden};
  });
}
function events(config,now=Date.now()){
  const n=settings(config.notifications);if(!n.enabled)return [];
  const out=[];
  for(let d=-1;d<=2;d++)for(const t of times(config,shift(civil(now),d))){
    if(!n.prayers[t.prayer])continue;
    const add=(kind,at,title,body)=>out.push({id:`${t.day}:${t.prayer}:${kind}`,kind,at,title,body,prayer:t.prayer,source:t.source});
    if(n.before)add('before',t.adhan-n.lead*60000,`اقترب أذان ${t.label}`,`باقي ${n.lead} دقائق على الأذان${config.role==='muezzin'?'؛ تهيّأ للأذان':''}.`);
    if(n.atAdhan)add('adhan',t.adhan,`حان وقت أذان ${t.label}`,config.role==='muezzin'?'موعد الأذان بحسب المواقيت المحفوظة لمسجدك.':'حان وقت الأذان؛ استعد للصلاة.');
    if(n.iqama&&t.iqama!==null)add('iqama',t.iqama,`موعد إقامة ${t.label}`,'بحسب فاصل الإقامة الذي ضبطته لمسجدك.');
  }
  return out.sort((a,b)=>a.at-b.at);
}
function next(config,after=Date.now()){return events(config,after).find(e=>e.at>after)||null;}
const api={prayers,labels,settings,civil,start,key,shift,iqamaDay,mosqueFriday,validIqamaOverride,times,events,next,calculate:calcLocalPrayerTimes,bounded};
root.MihrabReminders=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;

})(globalThis);
