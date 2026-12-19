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
 section('function toggleReadingCheck','/* ===== HOME'),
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
 f.check(2);misses(f,84);assert.equal(f.slot(3).r1.n,0);assert.equal(f.slot(3).r2.n,90);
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
test('Saturday carries over to Sunday and expires seven calendar days later',()=>{
 const f=fixture('2026-12-19');f.ST.pools.isha={r1:[84],r2:[89]};f.generate();f.check(6);
 f.date('2026-12-20');f.generate();
 for(let d=0;d<6;d++)assert.equal(f.slot(d).r1.n,0);
 assert.equal(f.slot(6).r1.n,84);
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
 f.check(2,0);assert.equal(f.slot(3,0).r1.n,0);assert.equal(f.slot(3,0).r2.n,0);
 f.ST.pools.maghrib={r1:[114],r2:[113]};f.generate();assert(!(f.slot(3,1).r1.n&&f.slot(3,1).r2.n));
});

