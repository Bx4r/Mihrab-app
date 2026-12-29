'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=fs.existsSync(path.join(__dirname,'../site/index.html'))?'../site':'..';
const html=fs.readFileSync(path.join(__dirname,root,'index.html'),'utf8');
const section=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,a);return html.slice(i,j)};
const code=[
 section('const SUR=[','const AYAHS='),
 section('function getSunday','function hijriCalc'),
 section('function poolItems','let actualTarget='),
 section('function selectReading','/* ===== SURAH INFO'),
 section('function togglePrayerSkip','/* ===== HOME'),
 section('function surA','function cardH')
].join('\n');
function fixture(day='2026-12-15'){
 let today=day,alerts=[];
 class Clock extends Date{constructor(...args){super(...(args.length?args:[today+'T12:00:00+03:00']))}static now(){return +new Clock()}}
 const context=vm.createContext({Date:Clock,crypto:globalThis.crypto,console,toast:m=>alerts.push(m),
   document:{querySelectorAll:()=>[],querySelector:()=>null,getElementById:()=>({})},MihrabMotion:{animate(){}},
   curPage:'test',renderHome(){},renderCal(){},save(){},closeSurPick(){},setupComplete:()=>true,surPickTarget:null});
 vm.runInContext(code+'\nglobalThis.ST={role:"imam",pools:DEFPOOLS,passages:[],readingLog:{},fridayFajrLock:true,week:[]};',context);
 const {ST}=context;
 const item=(n,from=1,to=context.surA(n))=>context.canonicalReading({n,from,to});
 const slot=(d,p=2)=>ST.week[d].slots[p];
 const set=(d,p,n,m)=>Object.assign(slot(d,p),{r1:item(n),r2:item(m)});
 const check=(d,p=2,r='r1')=>context.toggleReadingCheck(d,p,r);
 const generate=()=>context.generateWeek(true);
 const choose=(d,p,r,n,start=1,end=context.surA(n))=>{
   context.surPickTarget={di:d,si:p,rakah:r};context.selectReading(n,start,end);
 };
 return {ST,context,item,slot,set,check,choose,generate,alerts,date:d=>{today=d}};
}
function misses(f,n,from=8){
 for(const [i,s] of f.ST.week.flatMap(d=>d.slots).entries()){
  if(i<=from||s.locked)continue;
  for(const k of ['r1','r2'])assert.notEqual(s[k].n,n,'slot '+i+' '+k+' repeated '+n);
 }
}
test('Tuesday confirmation blocks Wednesday and Saturday even when every alternative is planned',()=>{
 const f=fixture();f.ST.pools.isha={r1:[84,85],r2:[89]};f.generate();
 f.set(2,2,84,89);f.set(3,0,85,89);f.set(3,2,84,89);f.set(6,2,84,89);
 f.check(2);misses(f,84);
 assert.equal(f.slot(3).r1.n,85);assert.equal(f.slot(6).r1.n,85);
 assert.equal(f.slot(3).r2.n,89);assert.equal(f.alerts.length,1);assert(!/تكرار|صلوات/.test(f.alerts[0]));
});
test('missed prayers never count and earlier unchecked readings remain available',()=>{
 const f=fixture();f.ST.pools.isha={r1:[84],r2:[90]};f.generate();
 for(let d=0;d<7;d++)assert.equal(f.slot(d).r1.n,84);
 assert.equal(Object.keys(f.ST.readingLog).length,0);
 f.check(2);assert.equal(f.slot(3).r1.n,84);assert.equal(f.slot(3).r2.n,90);
 assert.match(f.slot(3).notice,/الخيارات/);
 assert.equal(f.slot(0).r1.n,84);assert.equal(f.slot(1).r1.n,84);
 f.check(2);assert.equal(f.slot(3).r1.n,84);assert.equal(Object.keys(f.ST.readingLog).length,0);
});
test('the confirmed surah is blocked across prayers, rakahs and passages',()=>{
 const f=fixture();f.generate();f.set(2,0,67,77);
 f.set(2,1,53,67);f.set(3,2,49,67);f.set(4,0,67,75);
 f.slot(5,1).r2=f.item(67,3,7);f.check(2,0);
 misses(f,67,6);assert.equal(f.slot(2,0).r1.n,67);
 f.check(2,0,'r2');misses(f,77,6);misses(f,67,6);
});
test('partial confirmation preserves facts and repairs only the unconfirmed side',()=>{
 const f=fixture();f.generate();f.set(2,0,50,72);f.set(3,1,50,113);
 const day=f.ST.week[3];f.ST.readingLog[f.context.readingKey(day.date,'maghrib')]={date:day.date,prayer:'maghrib',r1:null,r2:f.item(113)};
 f.check(2,0);assert.equal(f.slot(3,1).r2.n,113);assert.notEqual(f.slot(3,1).r1.n,50);
});
test('full redraw, single redraw, and saved plan repair respect checked readings',()=>{
 const f=fixture();f.generate();f.set(2,2,84,91);f.check(2);f.check(2,2,'r2');
 const history=JSON.stringify(f.ST.readingLog);
 for(let pass=0;pass<16;pass++){
   f.generate();f.context.reroll(3,2);f.set(6,2,84,91);f.context.repairInvalidReadings();
   misses(f,84);misses(f,91);assert.equal(f.slot(2).r1.n,84);assert.equal(f.slot(2).r2.n,91);
   assert.equal(JSON.stringify(f.ST.readingLog),history);
 }
});
test('editing and rechecking a passage changes history, undo releases only that rakah',()=>{
 const f=fixture();f.generate();f.set(2,2,84,89);f.check(2);f.check(2,2,'r2');
 f.choose(2,2,'r1',67,1,3);
 const record=Object.values(f.ST.readingLog)[0];assert.equal(record.r1,null);assert.equal(record.r2.n,89);
 f.check(2);assert.equal(record.r1.n,67);assert.equal(record.r1.to,3);misses(f,67);misses(f,89);
 f.check(2);assert.equal(record.r1,null);misses(f,89);
});
test('Saturday carries across the week and a long absence without expiring by age alone',()=>{
 const f=fixture('2026-12-19');f.ST.pools.isha={r1:[84,85],r2:[89,90]};f.generate();
 f.set(6,2,84,89);f.check(6);f.check(6,2,'r2');
 f.date('2026-12-20');f.generate();
 assert.equal(f.slot(0).r1.n,85);assert.equal(f.slot(0).r2.n,90);
 f.date('2027-01-03');f.generate();
 assert.equal(f.slot(0).r1.n,85);assert.equal(f.slot(0).r2.n,90);
 assert.equal(Object.keys(f.ST.readingLog).length,1);
});
test('Friday lock stays fixed and unchecked Friday is not added to the log',()=>{
 const f=fixture();f.generate();assert(f.slot(5,0).locked);
 assert.equal(f.slot(5,0).r1.n,32);assert.equal(f.slot(5,0).r2.n,76);
 assert.equal(Object.keys(f.ST.readingLog).length,0);f.ST.fridayFajrLock=false;f.context.scheduleReadings();assert(!f.slot(5,0).locked);
});
test('only ordered pairs, full diversity when pools allow, randomized choices',()=>{
 const f=fixture('2026-12-13');f.ST.fridayFajrLock=false;
 for(const pr of Object.keys(f.ST.pools))for(const k of ['r1','r2'])f.ST.pools[pr][k]=Array.from({length:66},(_,i)=>i+49);
 const seen=new Set();
 for(let i=0;i<24;i++){
   f.generate();const used=new Set();
   for(const s of f.ST.week.flatMap(day=>day.slots)){
     assert(f.context.orderedReadings(s.r1,s.r2));
     used.add(s.r1.n);used.add(s.r2.n);
   }
   assert.equal(used.size,42);seen.add(f.slot(0,0).r1.n);
 }
 assert(seen.size>1);
});
test('short pools allow ordered passages within the same surah, never a reversed pair',()=>{
 const f=fixture();f.ST.pools.fajr={r1:[],r2:[]};
 f.ST.passages=[{id:1,n:2,sname:'البقرة',from:1,to:5,prayer:'fajr',rakah:'r1'},{id:2,n:2,sname:'البقرة',from:6,to:10,prayer:'fajr',rakah:'r2'}];
 f.generate();assert.equal(f.slot(2,0).r1.from,1);assert.equal(f.slot(2,0).r2.from,6);
 f.check(2,0);assert.equal(f.slot(3,0).r1.n,2);assert.equal(f.slot(3,0).r2.n,2);
 assert.match(f.slot(3,0).notice,/الخيارات/);
 f.ST.pools.maghrib={r1:[114],r2:[113]};f.generate();assert(!(f.slot(3,1).r1.n&&f.slot(3,1).r2.n));
});
test('two missed days, then another passage from a confirmed surah is still protected',()=>{
 const f=fixture('2026-12-13');f.ST.pools.isha={r1:[85],r2:[90,91]};
 f.ST.passages=[{id:1,n:84,from:3,to:8,sname:'الانشقاق',prayer:'isha',rakah:'r1'}];
 f.generate();f.set(0,2,84,90);f.check(0);f.check(0,2,'r2');
 for(const i of [1,2]){
   f.date('2026-12-'+(13+i));f.context.togglePrayerSkip(i,2);
   assert(f.slot(i).skipped);assert.equal(Object.keys(f.ST.readingLog).length,1);
 }
 f.date('2026-12-16');f.generate();assert.equal(f.slot(3).r1.n,85);assert.equal(f.slot(3).r2.n,91);
 f.check(3);assert.equal(Object.keys(f.ST.readingLog).length,2);
});
test('future regeneration preserves past, explicit choices, partial facts, and ordered alternatives',()=>{
 const f=fixture();f.generate();const past=JSON.stringify(f.ST.week.slice(0,2));
 f.choose(4,2,'r1',84,2,6);f.set(2,2,84,89);f.check(2);f.generate();
 assert.equal(JSON.stringify(f.ST.week.slice(0,2)),past);
 assert.equal(f.slot(2).r1.n,84);assert.equal(f.slot(4).r1.n,84);assert.equal(f.slot(4).r1.from,2);
 assert.notEqual(f.slot(3).r1.n,84);
 assert(f.ST.week.every(d=>d.slots.every(s=>f.context.orderedReadings(s.r1,s.r2))));
});
test('unknown Saturday is a soft preference, skipping releases it, neither is a fact',()=>{
 for(const skip of [true,false]){
   const f=fixture('2026-12-13');f.ST.pools.isha={r1:[84,85,86],r2:[89,90,91]};f.generate();
   f.date('2026-12-19');
   for(let d=0;d<6;d++)f.set(d,2,85,90);
   f.set(6,2,84,89);
   if(skip)f.context.togglePrayerSkip(6,2);
   f.date('2026-12-20');f.generate();
   assert(!Object.keys(f.ST.readingLog).length);
   if(!skip){assert.equal(f.slot(0).r1.n,86);assert.equal(f.slot(0).r2.n,91);}
   assert.equal(f.ST.planTail.some(e=>e.numbers.includes(84)),!skip);
 }
});
test('continuous rotation across absences, weeks, constrained pools and intentional choices',()=>{
 const f=fixture('2026-12-13'),{ST,context:c}=f;
 let seed=23;
 c.crypto={getRandomValues(a){a[0]=seed=(seed*16807)%2147483647;return a;}};
 const pair=d=>[f.slot(d).r1.n,f.slot(d).r2.n];
 const checkBoth=d=>{f.check(d);f.check(d,2,'r2');};
 // 114 and 1 cannot form an ordered pair in these positions.
 ST.pools.isha={r1:[80,81,82,83,84,85,86,114],r2:[1,88,89,90,91,92,93,94]};
 ST.passages=[{id:1,n:84,from:3,to:6,sname:'الانشقاق',prayer:'isha',rakah:'r1'}];
 f.generate();
 const seen=new Set();
 function confirmNew(d){
   const [a,b]=pair(d);
   assert(a<b&&!seen.has(a)&&!seen.has(b),'unexpected repeat '+[a,b]);
   seen.add(a);seen.add(b);checkBoth(d);
 }
 f.choose(0,2,'r1',84,3,6);confirmNew(0);
 f.date('2026-12-14');c.togglePrayerSkip(1,2);
 assert(f.slot(1).skipped);assert.equal(Object.keys(ST.readingLog).length,1);
 for(const d of [2,3,4,5,6]){
   f.date('2026-12-'+(13+d));confirmNew(d);
 }
 assert.deepEqual([f.slot(5,0).r1.n,f.slot(5,0).r2.n],[32,76]);
 assert(f.slot(5,0).locked);
 const history=JSON.stringify(ST.readingLog);
 ST.readingLog=c.cleanReadingLog(JSON.parse(history));
 f.date('2026-12-20');c.autoGenCheck();
 const last=pair(0);assert(last.every(n=>!seen.has(n)));
 f.date('2027-03-07');c.autoGenCheck();c.reroll(0,2);
 assert.deepEqual(pair(0),last);assert.deepEqual(JSON.parse(JSON.stringify(ST.readingLog)),JSON.parse(history));
 confirmNew(0);assert.equal(seen.size,14);
 assert(pair(1).every(n=>!last.includes(n)),'avoid the cycle boundary');
 // Expansion keeps prior facts, including passage 84 as one surah.
 ST.pools.isha.r1.push(87);ST.pools.isha.r2.push(95);
 f.generate();assert.deepEqual(pair(1),[87,95]);
 f.choose(3,2,'r1',84,1,4);f.generate();
 assert.equal(f.slot(3).r1.to,4);assert(f.slot(3).manual.r1);
 assert.deepEqual(pair(0),last);assert.equal(Object.keys(ST.readingLog).length,7);
 // A new prayer pool must not inherit Isha's cycle. Taking 80/95 would
 // strand 94/81, even though two disjoint ordered pairs are possible.
 ST.pools.maghrib={r1:[80,94],r2:[81,95]};f.generate();
 const m=d=>[f.slot(d,1).r1.n,f.slot(d,1).r2.n];
 assert.deepEqual([m(0),m(1)].sort((a,b)=>a[0]-b[0]),[[80,81],[94,95]]);
 // With one side exhausted, preserve the unused partner and reuse the
 // least frequent, then the oldest possible first surah.
 ST.pools.fajr={r1:[50,51],r2:[70,71,72,73,74,75]};
 for(const [i,n] of [50,51].entries()){
   const date='2026-11-'+(10+i);
   ST.readingLog[date+'|fajr']={date,prayer:'fajr',r1:f.item(n),r2:f.item(70+i)};
 }
 f.generate();assert.equal(f.slot(0,0).r1.n,50);assert(f.slot(0,0).r2.n>=72);
 assert.match(f.slot(0,0).notice,/الخيارات/);
 ST.readingLog['2026-11-01|fajr']={date:'2026-11-01',prayer:'fajr',r1:f.item(50),r2:null};
 f.generate();assert.equal(f.slot(0,0).r1.n,51);
 // After a completed cycle a soft reservation must not force an immediate
 // repeat of the last confirmed pair, even after a second long absence.
 const g=fixture('2026-12-18');g.context.crypto=c.crypto;
 g.ST.pools.isha={r1:[84,85],r2:[89,90]};g.generate();
 for(const d of [5,6]){
   g.date('2026-12-'+(13+d));g.set(d,2,79+d,84+d);
   g.check(d);g.check(d,2,'r2');
 }
 g.date('2026-12-20');g.context.autoGenCheck();
 for(let d=0;d<7;d++)g.set(d,2,84,89);
 g.date('2027-03-07');g.context.autoGenCheck();
 assert.deepEqual([g.slot(0).r1.n,g.slot(0).r2.n],[84,89]);
 assert.equal(Object.keys(g.ST.readingLog).length,2);
});
test('Friday remains fixed despite recent confirmations; ordered pool rotates before reuse',()=>{
 const f=fixture('2026-12-13');f.ST.pools.isha={r1:[84,85,86],r2:[89,90,91]};
 f.generate();f.set(0,0,32,76);f.check(0,0);f.check(0,0,'r2');
 assert.equal(f.slot(5,0).locked,true);assert.equal(f.slot(5,0).r1.n,32);assert.equal(f.slot(5,0).r2.n,76);
 for(const k of ['r1','r2'])assert.equal(new Set([0,1,2].map(i=>f.slot(i)[k].n)).size,3);
});
test('future manual choices reserve both surahs before a redraw, even across rakahs',()=>{
 const f=fixture('2026-12-13');f.generate();
 f.choose(4,2,'r1',84,1,4);f.choose(4,2,'r2',89);
 f.generate();
 assert.equal(f.slot(4).r1.to,4);assert.equal(f.slot(4).r2.n,89);
 for(const d of [0,1,2,3]){
   for(const k of ['r1','r2'])assert(![84,89].includes(f.slot(d)[k].n));
 }
 assert.deepEqual(Object.keys(f.ST.readingLog),[]);
});
test('future repair replaces an unpinned passage in the other rakah, but keeps an explicit selection',()=>{
 const f=fixture();f.generate();
 f.set(2,2,84,90);
 f.slot(3,2).r1=f.item(80);f.slot(3,2).r2=f.item(84,1,5);
 f.choose(4,2,'r1',84,1,5);
 f.check(2);
 assert.notEqual(f.slot(3,2).r2.n,84);
 assert.equal(f.slot(4,2).r1.n,84);assert.equal(f.slot(4,2).r1.to,5);
});

