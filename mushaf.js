/* Exact, unmodified Mushaf Database SVG pages. Search text is supplied separately by Tanzil. */
const MushafReader = (() => {
  'use strict';
  const ROOT='./quran/pages-v1/', CACHE='mushaf-pages-v1', PLACE='mihrabQuranPlace';
  const digits=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const btn=(label,cls,fn)=>{const n=el('button',cls,label);n.type='button';n.addEventListener('click',fn);return n;};
  let manifestPromise, main, modal, modalView, backFocus, bodyOverflow, closing=false, activeView;
  let downloadRunning=false, downloadCancelled=false;
  const svgMemory=new Map(), byteRequests=new Map(), svgRequests=new Map();
  let preloadQueue=[], preloadWorkers=0, preloadCenter=1, preloadTimer;
  function shared(requests,page,load){
    if(!requests.has(page))requests.set(page,load().finally(()=>requests.delete(page)));
    return requests.get(page);
  }
  function preload(page,m){
    preloadCenter=page;preloadQueue=[];clearTimeout(preloadTimer);
    // Nearest pages first; a new position replaces stale queued work, not useful in-flight requests.
    for(let distance=1;distance<=10;distance++)for(const p of [page+distance,page-distance])if(p>=1&&p<=604&&!svgMemory.has(p))preloadQueue.push(p);
    async function worker(){
      preloadWorkers++;
      try{while(preloadQueue.length){const p=preloadQueue.shift();try{await pageSvg(p,m);}catch(e){/* A missing neighbour must never interrupt reading. */}await new Promise(resolve=>setTimeout(resolve,0));}}
      finally{preloadWorkers--;}
    }
    // Let the visible page paint before preparing neighbours. Two workers bound memory/network pressure.
    preloadTimer=setTimeout(()=>{while(preloadWorkers<2&&preloadQueue.length)void worker();},50);
  }
  async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
  async function request(url,refresh=false){const c=new AbortController(),timer=setTimeout(()=>c.abort(),20000);try{const r=await fetch(url,{signal:c.signal,cache:refresh?'reload':'default'});if(!r.ok)throw Error('Asset unavailable');return await r.arrayBuffer();}finally{clearTimeout(timer);}}
  function manifest(){
    if(!manifestPromise)manifestPromise=(async()=>{
      const bytes=await request('./quran/pages.json');
      if(await digest(bytes)!=='5022c9cde6635c6245a7e47f7e038a84d147b8ac841b6cd680575e32e2815eb3')throw Error('Mushaf manifest integrity');
      const m=JSON.parse(new TextDecoder().decode(bytes));
      if(m.pages.length!==604||m.pages.some((p,i)=>p.number!==i+1||!p.verses.length))throw Error('Incomplete mushaf');
      m.lookup=new Map();m.pages.forEach(p=>p.verses.forEach(([s,a])=>{if(!m.lookup.has(s+':'+a))m.lookup.set(s+':'+a,p.number);}));
      if(m.lookup.size!==6236)throw Error('Incomplete verse map');return m;
    })().catch(e=>{manifestPromise=null;throw e;});return manifestPromise;
  }
  function filename(page){return ROOT+String(page).padStart(3,'0')+'.bin';}
  function pageBytes(page,m){return shared(byteRequests,page,()=>loadPageBytes(page,m));}
  async function loadPageBytes(page,m){
    const url=filename(page),info=m.pages[page-1];let cache;
    try{cache=await caches.open(CACHE);const saved=await cache.match(url);if(saved){const bytes=await saved.arrayBuffer();if(await digest(bytes)===info.sha256)return bytes;await cache.delete(url);}}catch(e){}
    let bytes=await request(url);
    if(await digest(bytes)!==info.sha256)bytes=await request(url,true);
    if(await digest(bytes)!==info.sha256)throw Error('Mushaf page integrity');
    if(cache)try{await cache.put(url,new Response(bytes,{headers:{'Content-Type':'application/octet-stream'}}));}catch(e){}
    return bytes;
  }
  function pageSvg(page,m){
    if(svgMemory.has(page))return svgMemory.get(page);
    return shared(svgRequests,page,()=>loadPageSvg(page,m));
  }
  async function loadPageSvg(page,m){
    if(typeof DecompressionStream==='undefined')throw Error('Please update browser');
    const bytes=await pageBytes(page,m);
    const decoded=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    const doc=new DOMParser().parseFromString(decoded,'image/svg+xml'),svg=doc.documentElement;
    if(doc.querySelector('parsererror')||svg.localName!=='svg'||Number(svg.querySelector('#md-page')?.getAttribute('data-page-number'))!==page)throw Error('Invalid mushaf page');
    // Reject executable or external content even though every source file is hash-verified.
    const tags=new Set(['svg','g','path','title','desc']);
    for(const n of [svg,...svg.querySelectorAll('*')]){
      if(!tags.has(n.localName))throw Error('Unexpected SVG element');
      for(const a of n.attributes)if(/^on/i.test(a.name)||/href/i.test(a.name)||/url\s*\(/i.test(a.value))throw Error('Unsafe SVG attribute');
    }
    svgMemory.set(page,svg);
    // Keep the 21-page reading window and room for in-flight requests; never retain all 604 DOM trees.
    while(svgMemory.size>23){const farthest=[...svgMemory.keys()].sort((a,b)=>Math.abs(b-preloadCenter)-Math.abs(a-preloadCenter))[0];svgMemory.delete(farthest);}
    return svg;
  }
  function savedPage(){try{const p=JSON.parse(localStorage.getItem(PLACE))?.page;return Number.isInteger(p)&&p>=1&&p<=604?p:1;}catch(e){return 1;}}
  function savePage(page){try{localStorage.setItem(PLACE,JSON.stringify({page,updatedAt:Date.now()}));}catch(e){}}
  function controls(view,visible){
    view.controlsVisible=visible;view.root.classList.toggle('mushaf-controls-hidden',!visible);
    for(const bar of [view.head,view.footer,view.appNav])bar.inert=!visible;
    view.stage.setAttribute('aria-label',visible?'المصحف؛ المس لإخفاء الأدوات':'المصحف؛ المس لإظهار الأدوات');
    if(activeView===view)document.body.classList.toggle('mushaf-clean',!visible);
  }
  function activate(view){activeView=view;document.body.classList.add('mushaf-active');controls(view,false);}
  function leave(){if(activeView){activeView.run++;activeView.cancelSlide?.();activeView.stage.removeAttribute('aria-busy');}activeView=null;preloadQueue=[];clearTimeout(preloadTimer);document.body.classList.remove('mushaf-active','mushaf-clean');}
  function routeFrom(view,destination){if(!view.isMain)close();goto(destination);}
  function fit(view){
    if(!view.art||!view.paper||!view.stage.clientWidth||!view.stage.clientHeight)return;
    const style=getComputedStyle(view.stage),w=view.stage.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight),h=view.stage.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
    const scale=Math.min(w/view.art.width,h/view.art.height,view.range?3.5:Infinity)*(view.zoom?1.7:1);
    view.paper.style.width=view.art.width*scale+'px';view.paper.style.height=view.art.height*scale+'px';
  }
  function centerArtwork(view,svg){
    // Printing headers and marginal page labels should not shrink the reading column.
    // Quranic text, verse ornaments and recitation signs inside the column stay intact.
    const outer=svg.querySelector('#md-page-outer');if(outer)outer.style.display='none';
    const ink=svg.querySelector('#md-page-inner').getBBox(),all=svg.querySelector('#md-page').getBBox();
    // Center the actual Quran column, removing unequal printing margins without moving any glyph.
    const cx=ink.x+ink.width/2,cy=ink.y+ink.height/2;
    const halfW=Math.max(cx-all.x,all.x+all.width-cx)+3,halfH=Math.max(cy-all.y,all.y+all.height-cy)+4;
    view.art={width:halfW*2,height:halfH*2};
    svg.setAttribute('viewBox',[cx-halfW,cy-halfH,view.art.width,view.art.height].join(' '));fit(view);
  }
  function createView(host,isMain){
    const root=el('section','mushaf-reader');root.setAttribute('aria-label','القرآن الكريم');
    const head=el('header','mushaf-toolbar');
    if(!isMain){const b=btn('→','q-icon-button',close);b.setAttribute('aria-label','العودة إلى التطبيق');b.id='qReaderBack';head.append(b);}
    const title=el('div','mushaf-title'),heading=el('h1','','القرآن الكريم'),subtitle=el('p','','مصحف المدينة · رواية حفص');title.append(heading,subtitle);head.append(title);
    const tools=el('div','mushaf-tools');
    const index=btn('☷','q-icon-button',()=>MihrabQuran.showLibrary(view,false));index.setAttribute('aria-label','فهرس السور');
    const search=btn('','q-icon-button',()=>MihrabQuran.showLibrary(view,true));search.setAttribute('aria-label','البحث في القرآن');search.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>';
    const zoom=btn('+','q-icon-button',()=>{view.zoom=!view.zoom;root.classList.toggle('mushaf-zoomed',view.zoom);zoom.textContent=view.zoom?'−':'+';zoom.setAttribute('aria-label',view.zoom?'إعادة حجم الصفحة':'تكبير الصفحة');zoom.setAttribute('aria-pressed',String(view.zoom));fit(view);});zoom.setAttribute('aria-label','تكبير الصفحة');zoom.setAttribute('aria-pressed','false');
    tools.append(index,search,zoom);head.append(tools);
    const note=el('p','mushaf-selection-note');note.hidden=true;
    const stage=el('div','mushaf-stage');stage.tabIndex=0;stage.setAttribute('aria-label','صفحة المصحف؛ استخدم السهمين للتنقل');
    const footer=el('footer','mushaf-navigation');
    const previous=btn('→','q-icon-button',()=>turn(view,-1));previous.setAttribute('aria-label','الصفحة السابقة');previous.dataset.action='previous';
    const next=btn('←','q-icon-button',()=>turn(view,1));next.setAttribute('aria-label','الصفحة التالية');next.dataset.action='next';
    const form=el('form','mushaf-page-form');const input=el('input');input.type='text';input.inputMode='numeric';input.maxLength=3;input.setAttribute('aria-label','رقم الصفحة');input.autocomplete='off';
    form.append(el('span','','صفحة'),input,el('span','','من ٦٠٤'));form.addEventListener('submit',e=>{e.preventDefault();const p=Number(input.value.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)));if(Number.isInteger(p)&&p>=1&&p<=604){show(view,p);input.blur();}else{input.value=digits(view.page||1);toast('اكتب رقم صفحة من ١ إلى ٦٠٤.');}});
    const progress=el('span','mushaf-excerpt-progress');progress.hidden=true;
    footer.append(previous,form,progress,next);const status=el('p','mushaf-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const appNav=el('nav','mushaf-app-nav');appNav.setAttribute('aria-label','التنقل الرئيسي من المصحف');
    root.append(stage,head,note,status,footer,appNav);host.replaceChildren(root);
    const view={root,stage,head,footer,appNav,note,input,form,progress,heading,subtitle,index,search,previous,next,status,isMain,page:0,run:0,zoom:false,selection:null,range:null,controlsVisible:false,suppressTapUntil:0};
    for(const destination of ['home','cal','quran','settings']){
      const original=document.getElementById('nav-'+destination),b=btn('','mushaf-app-tab',()=>routeFrom(view,destination));b.dataset.destination=destination;
      b.setAttribute('aria-label',original.getAttribute('aria-label'));b.append(original.querySelector('.ni-icon').cloneNode(true),el('span','',original.querySelector(':scope > span:not(.ni-icon)').textContent));
      if(destination==='quran')b.setAttribute('aria-current','page');appNav.append(b);
    }
    controls(view,false);new ResizeObserver(()=>fit(view)).observe(stage);
    stage.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turn(view,e.key==='ArrowLeft'?1:-1,false);}else if(e.key==='Enter'||e.key===' '){e.preventDefault();controls(view,!view.controlsVisible);}else if(e.key==='Escape'){controls(view,true);}});
    stage.addEventListener('click',e=>{if(e.target.closest('button,a,input')||Date.now()<view.suppressTapUntil)return;controls(view,!view.controlsVisible);stage.focus({preventScroll:true});});
    root.addEventListener('focusin',e=>{if(e.target!==stage&&!stage.contains(e.target))controls(view,true);});
    let touch=null;
    stage.addEventListener('touchstart',e=>{touch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;},{passive:true});
    stage.addEventListener('touchend',e=>{if(!touch||e.changedTouches.length!==1){touch=null;view.suppressTapUntil=Date.now()+400;return;}const dx=e.changedTouches[0].clientX-touch.x,dy=e.changedTouches[0].clientY-touch.y;touch=null;if(Math.abs(dx)>10||Math.abs(dy)>10)view.suppressTapUntil=Date.now()+400;if(!view.zoom&&(window.visualViewport?.scale||1)<=1&&Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.7)turn(view,dx>0?1:-1);},{passive:true});
    stage.addEventListener('touchcancel',()=>{touch=null;},{passive:true});return view;
  }
  function inRange(s,a,range){return s===range.surah&&a>=range.from&&a<=range.to;}
  function isolateRange(svg,range){
    const inner=svg.querySelector('#md-page-inner'),lines=Array.from(inner.children);
    const matches=g=>inRange(Number(g.getAttribute('data-surah')),Number(g.getAttribute('data-aya')),range);
    const first=lines.findIndex(line=>Array.from(line.children).some(matches)),headings=new Set();
    if(first<0)throw Error('Passage not present on page');
    // Keep only the source heading/basmala immediately before this surah's first ayah.
    if(range.from===1){for(let i=first-1;i>=0;i--){const type=lines[i].getAttribute('data-type');if(type==='text')break;if(type==='surah-name'||type==='bismillah')headings.add(lines[i]);}}
    svg.querySelector('#md-page-outer')?.remove();
    for(const line of lines){
      if(headings.has(line))continue;
      for(const child of Array.from(line.children))if(!matches(child))child.remove();
      if(!line.children.length)line.remove();
    }
    // Paths and their positions are untouched. Only unrelated groups are omitted.
    return inner;
  }
  function navigation(view){
    if(view.range){const i=view.range.pages.indexOf(view.page);view.previous.disabled=i<=0;view.next.disabled=i<0||i===view.range.pages.length-1;view.progress.textContent='المقطع '+digits(i+1)+' من '+digits(view.range.pages.length);}
    else{view.previous.disabled=view.page<=1;view.next.disabled=view.page>=604;}
  }
  async function slide(view,old,paper,direction){
    if(!old||!direction||view.zoom||matchMedia('(prefers-reduced-motion: reduce)').matches){old?.remove();return;}
    const stage=view.stage;old.setAttribute('aria-hidden','true');
    stage.classList.add('mushaf-sliding');
    const distance=stage.clientWidth*direction,style=getComputedStyle(view.root);
    const timing={duration:parseFloat(style.getPropertyValue('--motion-state'))||250,easing:style.getPropertyValue('--ease-out').trim()||'cubic-bezier(0.23,1,0.32,1)',fill:'both'};
    const animations=[old.animate([{transform:'translateX(0)'},{transform:'translateX('+distance+'px)'}],timing),paper.animate([{transform:'translateX('+(-distance)+'px)'},{transform:'translateX(0)'}],timing)];
    let cleaned=false;
    const cleanup=()=>{if(cleaned)return;cleaned=true;animations.forEach(a=>a.cancel());old.remove();stage.classList.remove('mushaf-sliding');if(view.cancelSlide===cleanup)view.cancelSlide=null;};
    view.cancelSlide=cleanup;
    try{await Promise.all(animations.map(a=>a.finished));}catch(e){/* Closing or navigating interrupts the transition safely. */}finally{cleanup();}
  }
  async function show(view,page,selection=null,direction=0){
    if(!Number.isInteger(page)||page<1||page>604||(view.range&&!view.range.pages.includes(page)))return;
    view.cancelSlide?.();const run=++view.run;view.previous.disabled=true;view.next.disabled=true;view.status.textContent='';view.stage.setAttribute('aria-busy','true');
    const old=view.paper?.isConnected&&view.stage.contains(view.paper)?view.paper:null;
    if(!old)view.stage.replaceChildren(el('p','q-loading','جارٍ تحميل صفحة المصحف…'));view.note.hidden=true;
    const loadingTimer=setTimeout(()=>{if(run===view.run)view.status.textContent='جارٍ فتح الصفحة…';},500);
    try{
      const m=await manifest(),source=await pageSvg(page,m);if(run!==view.run)return;
      const svg=document.importNode(source,true);svg.classList.add('mushaf-svg');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
      const excerpt=view.range?isolateRange(svg,view.range):null;
      if(selection&&!excerpt){
        const selected=svg.querySelectorAll('[data-surah="'+String(selection.surah).padStart(3,'0')+'"][data-aya]');
        selected.forEach(g=>{const a=Number(g.getAttribute('data-aya'));if(a>=selection.from&&a<=selection.to)g.classList.add('mushaf-selected');});
        view.note.textContent=selection.label;view.note.hidden=false;
      }
      const paper=el('div','mushaf-paper');paper.append(svg);
      // Keep the outgoing artwork in place; only transforms move the two pages during a turn.
      if(old&&direction){const box=old.getBoundingClientRect(),bounds=view.stage.getBoundingClientRect();old.style.position='absolute';old.style.left=box.left-bounds.left+view.stage.scrollLeft+'px';old.style.top=box.top-bounds.top+view.stage.scrollTop+'px';view.stage.append(paper);}else view.stage.replaceChildren(paper);
      view.stage.scrollTop=0;view.stage.scrollLeft=0;view.paper=paper;
      centerArtwork(view,svg);
      const text=el('div','q-visually-hidden');text.setAttribute('role','document');text.setAttribute('aria-label','نص الصفحة '+digits(page));paper.append(text);
      const refs=m.pages[page-1].verses.filter(([s,a])=>!view.range||inRange(s,a,view.range));
      MihrabQuran.pageText(refs).then(t=>{if(run===view.run)text.textContent=t;}).catch(()=>{});
      clearTimeout(loadingTimer);view.status.textContent='';
      await slide(view,old,paper,direction);if(run!==view.run)return;
      view.page=page;view.selection=selection;view.input.value=digits(page);view.root.dataset.page=String(page);
      view.status.textContent='';savePage(page);
      navigation(view);preload(page,m);
    }catch(e){
      if(run!==view.run)return;
      if(!old){view.stage.replaceChildren(el('p','q-error','تعذّر فتح هذه الصفحة. اتصل بالإنترنت لتنزيلها، أو حدّث متصفحك إذا كان قديمًا.'));view.stage.append(btn('إعادة المحاولة','btn btn-outline',()=>show(view,page,selection)));}
      view.status.textContent='لم تُفتح الصفحة؛ موضع القراءة السابق محفوظ. تحقق من الاتصال وأعد المحاولة.';
      navigation(view);
    }finally{clearTimeout(loadingTimer);if(run===view.run)view.stage.removeAttribute('aria-busy');}
  }
  function turn(view,delta,animate=true){if(view.stage.getAttribute('aria-busy')==='true')return;const page=view.range?view.range.pages[view.range.pages.indexOf(view.page)+delta]:view.page+delta;show(view,page,view.selection,animate?delta:0);}
  async function mount(host){if(!main)main=createView(host,true);activate(main);await show(main,savedPage());main.stage.focus({preventScroll:true});}
  async function goToAyah(view,n,a){try{const m=await manifest(),p=m.lookup.get(n+':'+a);if(!p)throw Error('Missing verse');await show(view,p,{surah:n,from:a,to:a,label:'سورة '+SUR[n-1].name+' · الآية '+digits(a)});}catch(e){view.status.textContent='تعذّر تحديد موضع الآية. أعد المحاولة.';}}
  function ensureModal(){
    if(modal)return;modal=el('dialog','mushaf-modal');modal.id='qReader';modal.setAttribute('aria-label','قراءة الصلاة من المصحف');document.body.append(modal);modalView=createView(modal,false);
    modal.addEventListener('cancel',e=>{e.preventDefault();close();});
    window.addEventListener('popstate',()=>{closing=false;if(modal.open&&!history.state?.mihrabQuran)close(false);});
  }
  async function open(n,from=1,to,focus=null){
    n=Number(n);from=Number(from);to=to===undefined?surA(n):Number(to);
    if(closing||!Number.isInteger(n)||n<1||n>114||!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>surA(n))return;
    ensureModal();if(!modal.open){backFocus=document.activeElement;bodyOverflow=document.body.style.overflow;document.body.style.overflow='hidden';modal.showModal();history.pushState({...history.state,mihrabQuran:true},'');}
    activate(modalView);modalView.range=null;modalView.root.classList.add('mushaf-excerpt');modalView.form.hidden=true;modalView.progress.hidden=false;modalView.index.hidden=true;modalView.search.hidden=true;
    modalView.heading.textContent='سورة '+SUR[n-1].name;modalView.subtitle.textContent=from===1&&to===surA(n)?'السورة كاملة':'الآيات '+digits(from)+'–'+digits(to);
    modalView.previous.setAttribute('aria-label','المقطع السابق من القراءة');modalView.next.setAttribute('aria-label','متابعة القراءة المحددة');
    modalView.previous.disabled=true;modalView.next.disabled=true;modalView.page=0;modalView.progress.textContent='';
    modalView.stage.replaceChildren(el('p','q-loading','جارٍ تحديد موضع القراءة…'));
    const requestId=++modalView.run;
    try{const m=await manifest();if(!modal.open||requestId!==modalView.run)return;const range={surah:n,from,to,pages:m.pages.filter(p=>p.verses.some(([s,a])=>s===n&&a>=from&&a<=to)).map(p=>p.number)};if(!range.pages.length)throw Error('Missing passage');modalView.range=range;await show(modalView,range.pages[0]);}catch(e){if(modal.open&&requestId===modalView.run){modalView.stage.replaceChildren(el('p','q-error','تعذّر فتح القراءة. أعد المحاولة بعد الاتصال بالإنترنت.'));modalView.stage.append(btn('إعادة المحاولة','btn btn-outline',()=>open(n,from,to,focus)));}}
  }
  function close(pop=true){if(!modal?.open)return;modalView.run++;modalView.cancelSlide?.();modalView.stage.removeAttribute('aria-busy');modal.close();document.body.style.overflow=bodyOverflow;if(curPage==='quran'&&main){activate(main);manifest().then(m=>preload(main.page,m)).catch(()=>{});}else leave();backFocus?.focus({preventScroll:true});if(pop&&history.state?.mihrabQuran){closing=true;history.back();}}
  async function download(button,status){
    if(downloadRunning){downloadCancelled=true;button.disabled=true;status.textContent='جارٍ إيقاف التنزيل…';return;}
    downloadRunning=true;downloadCancelled=false;button.textContent='إيقاف التنزيل';status.textContent='جارٍ تجهيز المصحف…';
    let count=0;
    try{
      const m=await manifest(),cache=await caches.open(CACHE);let cursor=1;
      async function worker(){while(cursor<=604&&!downloadCancelled){const page=cursor++;const bytes=await pageBytes(page,m);await cache.put(filename(page),new Response(bytes));count++;status.textContent='تم حفظ '+digits(count)+' من ٦٠٤ صفحة';}}
      const results=await Promise.allSettled([worker,worker,worker].map(fn=>fn().catch(e=>{downloadCancelled=true;throw e;})));
      if(results.some(r=>r.status==='rejected'))throw Error('Download interrupted');
      if(!downloadCancelled){const keys=await cache.keys();if(keys.length<604)throw Error('Incomplete offline download');status.textContent='المصحف كامل محفوظ للقراءة دون إنترنت.';}else status.textContent='توقف التنزيل. يمكنك استكماله لاحقًا؛ الصفحات المحفوظة باقية.';
    }catch(e){downloadCancelled=true;status.textContent='لم يكتمل التنزيل. تحقق من الاتصال والمساحة المتاحة، ثم استكمل التنزيل.';}
    finally{downloadRunning=false;button.disabled=false;button.textContent='تنزيل المصحف كاملًا دون إنترنت';}
  }
  return Object.freeze({mount,open,close,goToAyah,download,manifest,leave});
})();
