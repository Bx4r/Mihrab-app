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
  const manifestHash='5022c9cde6635c6245a7e47f7e038a84d147b8ac841b6cd680575e32e2815eb3';
  function manifest(){
    if(!manifestPromise)manifestPromise=(async()=>{
      const bytes=await request('./quran/pages.json');
      if(await digest(bytes)!==manifestHash)throw Error('Mushaf manifest integrity');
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
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const keyboard=()=>document.documentElement.dataset.motionInput==='keyboard';
  function icon(name){
    const shapes={
      back:'M6 6l12 12M18 6 6 18',
      list:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14M5 9h4m6 0h4M5 12h4m6 0h4',
      search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5',
      zoom:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
      reset:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
      previous:'M9 5l7 7-7 7',next:'M15 5l-7 7 7 7'
    };
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[name]+'"/></svg>';
  }
  function tool(name,label,fn){
    const b=btn('','q-icon-button',fn);
    b.innerHTML=icon(name);b.setAttribute('aria-label',label);b.title=label;return b;
  }
  // Moving the two toolbars never changes the coordinate system of the page.
  function controls(view,visible){
    view.controlsVisible=visible;
    view.root.classList.toggle('mushaf-controls-hidden',!visible);
    view.head.inert=view.appNav.inert=!visible;
    view.stage.setAttribute('aria-label',visible?'المصحف، المس لإخفاء الأدوات':'المصحف، المس لإظهار الأدوات');
    if(activeView===view)document.body.classList.toggle('mushaf-clean',!visible);
  }
  function activate(view){
    view.suppressTapUntil=0;
    // A saved reader can be revisited after switching roles.
    const calendar=view.appNav.querySelector('[data-destination="cal"]');
    const calendarName=document.getElementById('nav-cal').getAttribute('aria-label');
    calendar.setAttribute('aria-label',calendarName);calendar.lastElementChild.textContent=calendarName;
    if(activeView&&activeView!==view){activeView.run++;resetMotion(activeView);activeView.stage.removeAttribute("aria-busy");}
    activeView=view;document.body.classList.add('mushaf-active');controls(view,false);
    updatePosition(view);
  }
  function leave(){
    if(activeView){activeView.run++;resetMotion(activeView);activeView.stage.removeAttribute('aria-busy');}
    activeView=null;preloadQueue=[];clearTimeout(preloadTimer);
    document.body.classList.remove('mushaf-active','mushaf-clean');
  }
  function routeFrom(view,destination){
    if(view.isMain&&destination==='quran'){controls(view,false);view.stage.focus({preventScroll:true});return;}
    if(!view.isMain)close();goto(destination);
  }
  function setZoom(view,zoom){
    resetMotion(view);
    view.zoom=zoom;view.root.classList.toggle('mushaf-zoomed',zoom);
    const b=view.zoomButton;b.innerHTML=icon(zoom?'reset':'zoom');
    b.title=zoom?'إعادة حجم الصفحة':'تكبير الصفحة';
    b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(zoom));
    fit(view);
    if(zoom){
      view.stage.scrollLeft=(view.stage.scrollWidth-view.stage.clientWidth)/2;
      view.stage.scrollTop=(view.stage.scrollHeight-view.stage.clientHeight)/2;
    }
    updatePosition(view);
  }

  // Each sheet is one unit. When zoomed, measure the lower edge of the visible
  // area within that sheet. This is a viewport position, never a reading record.
  function updatePosition(view){
    const {stage,positionBar,range,page}=view;
    if(!MihrabUI.viewPosition||!page||!view.paper?.isConnected){
      positionBar.hidden=true;return;
    }
    const count=range?range.pages.length:view.manifest.pages.length;
    const index=range?range.pages.indexOf(page):page-1;
    const scrolling=view.zoom&&stage.scrollHeight>stage.clientHeight+1;
    if(index<0||(count===1&&!scrolling)){positionBar.hidden=true;return;}
    const edge=scrolling?Math.min(1,(Math.max(0,stage.scrollTop)+stage.clientHeight)/stage.scrollHeight):1;
    const percent=Number((100*(index+edge)/count).toFixed(3));
    positionBar.hidden=false;
    positionBar.style.setProperty('--view-position',percent+'%');
    positionBar.setAttribute('aria-label',range?'موضع العرض في المقطع':'موضع العرض في المصحف');
    positionBar.setAttribute('aria-valuenow',String(percent));
    positionBar.setAttribute('aria-valuetext','الصفحة '+digits(index+1)+' من '+digits(count)+
      (scrolling?'، حتى '+digits(Math.round(edge*100))+'٪ من الصفحة':''));
  }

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
    // Keep the original page scale and the position of the surah heading.
    const cx=ink.x+ink.width/2,cy=ink.y+ink.height/2;
    const halfW=Math.max(cx-all.x,all.x+all.width-cx)+3,halfH=Math.max(cy-all.y,all.y+all.height-cy)+4;
    view.art={width:halfW*2,height:halfH*2};
    svg.setAttribute('viewBox',[cx-halfW,cy-halfH,view.art.width,view.art.height].join(' '));fit(view);
    // The two opening sheets have a large printed gap between the heading and
    // the seven reading lines. Center those lines together on desktop only.
    if(!view.range && (view.page===1 || view.page===2)){
      const mobile=window.MihrabNative || navigator.userAgentData?.mobile ||
        /Android|iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
      if(mobile || !(window.chrome?.webview || /^Win/.test(navigator.platform) || matchMedia('(hover:hover) and (pointer:fine)').matches))return;
      const lines=[...svg.querySelectorAll('#md-page-inner > :is([data-type="bismillah"],[data-type="text"])')];
      if(!lines.length)return;
      const boxes=lines.map(line=>line.getBBox());
      const top=Math.min(...boxes.map(b=>b.y)),bottom=Math.max(...boxes.map(b=>b.y+b.height));
      const dy=cy-(top+bottom)/2;
      for(const line of lines)line.setAttribute('transform','translate(0 '+dy+')');
    }
  }
  function createView(host,isMain){
    const root=el('section','mushaf-reader');root.setAttribute('aria-label','القرآن الكريم');
    const head=el('header','mushaf-toolbar');
    if(!isMain){const b=tool('back','العودة إلى التطبيق',()=>close());b.id='qReaderBack';head.append(b);}
    const title=el('div','mushaf-title'),heading=el('h1','','القرآن الكريم'),subtitle=el('p','','مصحف المدينة · رواية حفص');
    title.append(heading,subtitle);
    const tools=el('div','mushaf-tools');
    const index=tool('list','فهرس السور',()=>MihrabQuran.showLibrary(view,false));
    const search=tool('search','البحث في القرآن',()=>MihrabQuran.showLibrary(view,true));
    const zoomButton=tool('zoom','تكبير الصفحة',()=>setZoom(view,!view.zoom));zoomButton.setAttribute('aria-pressed','false');
    tools.append(index,zoomButton,search);search.classList.add('mushaf-search-action');
    const stage=el('div','mushaf-stage');stage.tabIndex=0;
    stage.setAttribute('role','region');stage.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight Enter Space');
    const chapter=el('div','mushaf-navigation');
    const previous=tool('previous','الصفحة السابقة',()=>turn(view,-1));previous.dataset.action='previous';
    const next=tool('next','الصفحة التالية',()=>turn(view,1));next.dataset.action='next';
    const form=el('form','mushaf-page-form'),input=el('input');
    input.type='text';input.inputMode='numeric';input.maxLength=3;input.setAttribute('aria-label','رقم الصفحة');
    input.autocomplete='off';input.enterKeyHint='go';input.addEventListener('focus',()=>input.select());
    const folio=el('span','mushaf-folio');
    const badge=el('div','mushaf-page-badge');
    badge.append(folio);
    if(isMain){
      // One stationary label. The input only takes over while editing a page number.
      form.title='انتقل إلى صفحة من ١ إلى ٦٠٤';
      input.setAttribute('aria-description','أدخل رقمًا من ١ إلى ٦٠٤ ثم اضغط انتقال');
      input.addEventListener('blur',()=>{input.value=digits(view.page||1);});
      input.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();stage.focus({preventScroll:true});}
      });
      form.append(input);badge.append(form);
      form.addEventListener('submit',e=>{
        e.preventDefault();
        const page=Number(input.value.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
        if(Number.isInteger(page)&&page>=1&&page<=604){
          input.blur();stage.focus({preventScroll:true});show(view,page);
        }else{
          input.value=digits(view.page||1);input.select();status.textContent='اكتب رقم صفحة من ١ إلى ٦٠٤.';
        }
      });
    }
    const progress=el('span','mushaf-excerpt-progress');progress.hidden=true;
    title.append(progress);chapter.append(previous,title,next);head.append(chapter,tools);
    const status=el('p','mushaf-status');status.setAttribute('role','status');
    const announcement=el('span','q-visually-hidden');announcement.setAttribute('aria-live','polite');
    const appNav=el('nav','mushaf-app-nav');appNav.setAttribute('aria-label','التنقل الرئيسي من المصحف');
    const positionBar=el('div','mushaf-position');positionBar.hidden=true;
    positionBar.setAttribute('role','meter');
    positionBar.setAttribute('aria-valuemin','0');positionBar.setAttribute('aria-valuemax','100');
    root.append(stage,head,status,appNav,badge,positionBar,announcement);host.replaceChildren(root);
    const view={root,stage,head,appNav,input,progress,positionBar,heading,subtitle,index,search,zoomButton,previous,next,status,folio,announcement,isMain,page:0,run:0,zoom:false,selection:null,range:null,controlsVisible:false,suppressTapUntil:0};
    stage.addEventListener('scroll',()=>{
      if(activeView===view&&view.zoom&&MihrabUI.viewPosition)updatePosition(view);
    },{passive:true});
    for(const destination of ['home','cal','quran','settings']){
      const original=document.getElementById('nav-'+destination),b=btn('','mushaf-app-tab',()=>routeFrom(view,destination));b.dataset.destination=destination;
      b.setAttribute('aria-label',original.getAttribute('aria-label'));
      b.append(original.querySelector('.ni-icon').cloneNode(true),el('span','',original.querySelector(':scope > span:not(.ni-icon)').textContent));
      if(destination==='quran')b.setAttribute('aria-current','page');appNav.append(b);
    }
    controls(view,false);
    const resize=new ResizeObserver(()=>{
      if(activeView!==view)return;
      if(view.width!==stage.clientWidth||view.height!==stage.clientHeight){
        view.width=stage.clientWidth;view.height=stage.clientHeight;
        if(view.drag||view.motion)resetMotion(view);
        fit(view);
        updatePosition(view);
      }
    });
    resize.observe(stage);
    stage.addEventListener('keydown',e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turn(view,e.key==='ArrowLeft'?1:-1,false);}
      else if(e.key==='Enter'||e.key===' '){e.preventDefault();controls(view,!view.controlsVisible);}
      else if(e.key==='Escape'&&isMain)controls(view,true);
    });
    root.addEventListener('click',e=>{
      if((e.target!==root&&!stage.contains(e.target))||e.target.closest('button,a,input')||performance.now()<view.suppressTapUntil)return;
      controls(view,!view.controlsVisible);stage.focus({preventScroll:true});
    });
    root.addEventListener('focusin',e=>{if(e.target!==stage&&!stage.contains(e.target))controls(view,true);});
    bindSwipe(view);return view;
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
  function adjacent(view,dir){
    if(!view.page)return null;
    const n=view.range?view.range.pages[view.range.pages.indexOf(view.page)+dir]:view.page+dir;
    return n>=1&&n<=604?n:null;
  }
  function navigation(view){
    view.previous.disabled=!adjacent(view,-1);view.next.disabled=!adjacent(view,1);
    if(!view.page)return;
    const range=view.range,position=range?range.pages.indexOf(view.page)+1:view.page;
    const count=range?range.pages.length:604;
    view.input.value=digits(view.page);
    view.previous.hidden=view.next.hidden=!!range&&count===1;
    view.progress.hidden=!range||count===1;
    if(range){
      view.progress.textContent=digits(position)+' من '+digits(count);
    }else{
      const names=[...new Set(view.manifest.pages[view.page-1].verses.map(([s])=>SUR[s-1].name))];
      const name=view.selection?SUR[view.selection.surah-1].name:names[0];
      view.heading.replaceChildren();
      if(view.selection||names.length===1)view.heading.append(el('span','mushaf-prefix','سورة '),name);
      else view.heading.textContent=name+' – '+names[names.length-1];
      view.heading.title=view.heading.textContent;
      const verses=view.manifest.pages[view.page-1].verses;
      const first=verses[0][1],last=verses[verses.length-1][1];
      view.subtitle.textContent=view.selection?.label||(names.length>1?'مصحف المدينة':first===last?'الآية '+digits(first):'الآيات '+digits(first)+' – '+digits(last));
    }
    const step=view.session?(view.session.selected?'الركعة الثانية، ':'الركعة الأولى، '):'';
    view.announcement.textContent=step+view.heading.textContent+'، صفحة '+digits(view.page)+' من ٦٠٤';
    view.folio.textContent=digits(view.page);
  }
  // A preview is a temporary sibling, never the saved page or an additional reading.
  function prepare(view,page,source,selection){
    const svg=document.importNode(source,true);
    svg.classList.add('mushaf-svg');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
    if(view.range)isolateRange(svg,view.range);
    else if(selection){
      svg.querySelectorAll('[data-surah="'+String(selection.surah).padStart(3,'0')+'"][data-aya]').forEach(g=>{
        const a=Number(g.getAttribute('data-aya'));if(a>=selection.from&&a<=selection.to)g.classList.add('mushaf-selected');
      });
    }
    const paper=el('div','mushaf-paper mushaf-preview');
    paper.setAttribute('aria-hidden','true');paper.append(svg);view.stage.append(paper);
    const prepared={stage:view.stage,paper,page,selection,range:view.range,zoom:view.zoom};
    try{centerArtwork(prepared,svg);}catch(e){paper.remove();throw e;}
    return prepared;
  }
  function commit(view,prepared){
    const {paper,page,selection,art}=prepared;
    // The incoming sheet stays in its original grid cell, including on notched screens.
    for(const child of Array.from(view.stage.children))if(child!==paper)child.remove();
    paper.classList.remove('mushaf-preview');paper.removeAttribute('aria-hidden');
    paper.style.transform='';view.paper=paper;view.art=art;view.page=page;view.selection=selection;
    if(view.zoom){view.stage.scrollTop=0;view.stage.scrollLeft=view.stage.scrollWidth;}
    view.root.dataset.page=String(page);view.status.textContent='';
    if(view.isMain)savePage(page);
    navigation(view);
    updatePosition(view);
    const text=el('div','q-visually-hidden');text.setAttribute('role','document');text.lang='ar';text.dir='rtl';
    text.setAttribute('aria-label','نص الصفحة '+digits(page));paper.append(text);
    const refs=view.manifest.pages[page-1].verses.filter(([s,a])=>!view.range||inRange(s,a,view.range));
    MihrabQuran.pageText(refs).then(t=>{if(view.paper===paper)text.textContent=t;}).catch(()=>{});
    preload(page,view.manifest);
  }
  const shift=x=>'translate3d('+x+'px,0,0)';
  function paint(view,g){
    if(reduce.matches)return;
    const x=g.preview?g.dx:Math.sign(g.dx)*g.width*.12*(1-Math.exp(-Math.abs(g.dx)/(.4*g.width)));
    view.paper.style.transform=shift(x);
    if(g.preview)g.preview.paper.style.transform=shift(x-g.dir*g.width);
  }
  function discard(view,g){
    g?.preview?.paper.remove();
    if(view.paper)view.paper.style.transform='';
    view.stage.classList.remove('mushaf-sliding');
  }
  function resetMotion(view){
    view.motion?.finish();
    if(view.drag){discard(view,view.drag);view.drag=null;}
    view.reveal?.cancel();view.reveal=null;
  }
  // Both sheets follow the same distance curve. Carry the last finger speed into
  // a critically damped settle, clamped to the destination to avoid overshoot.
  function settle(view,g,forward){
    const {stage,paper}=view,other=g.preview?.paper;
    const matrix=getComputedStyle(paper).transform,from=matrix==='none'?0:new DOMMatrix(matrix).m41;
    const to=forward?g.dir*g.width:0;
    const duration=forward?250:180;
    const animations=[];
    if(!reduce.matches&&paper.animate&&Math.abs(to-from)>.25){
      const delta=to-from;
      const speed=Math.min(8,Math.max(0,(g.speed||0)*duration/delta));
      const progress=t=>t===1?1:1-(1+(8-speed)*t)*Math.exp(-8*t);
      const frames=offset=>g.interactive?Array.from({length:25},(_,i)=>({transform:shift(from+offset+delta*progress(i/24))})):
        [{transform:shift(from+offset)},{transform:shift(to+offset)}];
      const timing={duration,easing:g.interactive?'linear':getComputedStyle(view.root).getPropertyValue('--ease-out').trim(),fill:'both'};
      animations.push(paper.animate(frames(0),timing));
      if(other)animations.push(other.animate(frames(-g.dir*g.width),timing));
    }
    return new Promise(resolve=>{
      function finish(take=false){
        if(view.motion?.finish!==finish)return;
        view.motion=null;
        animations.forEach(a=>a.cancel());
        if(!take){
          if(forward){commit(view,g.preview);stage.classList.remove('mushaf-sliding');}
          else discard(view,g);
        }
        stage.removeAttribute('aria-busy');resolve();
      }
      view.motion={g,finish,forward};
      if(!animations.length)finish();
      else Promise.allSettled(animations.map(a=>a.finished)).then(()=>finish());
    });
  }
  function bindSwipe(view){
    const stage=view.stage;
    const cancel=()=>{
      const g=view.drag;if(!g)return;
      view.drag=null;view.suppressTapUntil=performance.now()+320;
      if(g.active)settle(view,g,false);
    };
    stage.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||view.drag){cancel();return;}
      if(e.button!==0||view.zoom||!view.page||!view.paper?.isConnected||activeView!==view||
        (window.visualViewport?.scale||1)>1.01||(!view.motion&&stage.hasAttribute('aria-busy')))return;
      view.suppressTapUntil=0;
      view.drag={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,time:e.timeStamp,width:stage.clientWidth,dir:0,dx:0,speed:0,base:0,interactive:true};
    });
    stage.addEventListener('pointermove',e=>{
      const g=view.drag;if(!g||g.id!==e.pointerId)return;
      const dx=e.clientX-g.x,dy=e.clientY-g.y;
      if(!g.active){
        if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
        if(Math.abs(dx)<Math.abs(dy)*1.25){cancel();return;}
        g.active=true;
        if(!stage.hasPointerCapture(e.pointerId)&&e.isTrusted){try{stage.setPointerCapture(e.pointerId);}catch{cancel();return;}}
        if(view.motion){
          const prev=view.motion;
          const matrix=getComputedStyle(view.paper).transform;g.base=matrix==='none'?0:new DOMMatrix(matrix).m41;
          // Use the nearer sheet as the anchor when a second swipe catches the first.
          if(prev.forward&&Math.abs(g.base)>prev.g.width/2){
            g.base-=prev.g.dir*prev.g.width;prev.finish();
          }else{
            g.preview=prev.g.preview;g.dir=prev.g.dir;prev.finish(true);
          }
        }
        view.reveal?.cancel();stage.classList.add('mushaf-sliding');view.status.textContent='';
      }
      const elapsed=e.timeStamp-g.time;
      if(elapsed>0){g.speed=(e.clientX-g.lastX)/elapsed;g.lastX=e.clientX;g.time=e.timeStamp;}
      g.dx=Math.min(g.width,Math.max(-g.width,g.base+dx));
      const dir=Math.sign(g.dx);
      if(dir!==g.dir){
        g.preview?.paper.remove();g.preview=null;g.dir=dir;
        const target=dir&&adjacent(view,dir);
        if(target&&!reduce.matches){
          const attach=source=>{
            if(view.drag!==g||g.dir!==dir||g.preview||activeView!==view)return;
            try{g.preview=prepare(view,target,source,null);paint(view,g);}
            catch{/* A normal turn will retry and report a missing target. */}
          };
          const source=pageSvg(target,view.manifest);
          if(source instanceof Promise)source.then(attach).catch(()=>{});
          else attach(source);
        }
      }
      paint(view,g);
    });
    stage.addEventListener('pointerup',e=>{
      const g=view.drag;if(!g||g.id!==e.pointerId)return;
      view.drag=null;if(!g.active)return;
      view.suppressTapUntil=performance.now()+300;
      if(e.timeStamp-g.time>100)g.speed=0;
      const distance=Math.abs(g.dx),target=g.dir&&adjacent(view,g.dir);
      const commitTurn=target&&(distance>=Math.min(96,g.width*.21)||distance>24&&g.speed*g.dir>.38);
      if(!commitTurn){settle(view,g,false);return;}
      if(g.preview){stage.setAttribute('aria-busy','true');settle(view,g,true);}
      else{discard(view,g);show(view,target,null,g.dir);}
    });
    for(const type of ['pointercancel','lostpointercapture'])stage.addEventListener(type,e=>{if(e.pointerId===view.drag?.id)cancel();});
    window.addEventListener('blur',cancel);
    reduce.addEventListener?.('change',()=>resetMotion(view));
  }
  async function show(view,page,selection=null,direction=0){
    if(!Number.isInteger(page)||page<1||page>604||(view.range&&!view.range.pages.includes(page)))return;
    resetMotion(view);const run=++view.run;
    const old=view.paper?.isConnected&&view.stage.contains(view.paper)?view.paper:null;
    view.previous.disabled=true;view.next.disabled=true;view.status.textContent='';
    view.stage.setAttribute('aria-busy','true');
    if(!old)view.stage.replaceChildren();
    const loadingTimer=setTimeout(()=>{if(run===view.run)view.status.textContent='جارٍ فتح الصفحة…';},400);
    let prepared;
    try{
      const m=await manifest();if(run!==view.run)return;
      const source=await pageSvg(page,m);if(run!==view.run)return;
      view.manifest=m;
      prepared=prepare(view,page,source,selection);
      clearTimeout(loadingTimer);view.status.textContent='';
      if(old&&direction&&!view.zoom&&!reduce.matches){
        view.stage.classList.add('mushaf-sliding');
        const g={dir:direction,dx:0,preview:prepared,width:view.stage.clientWidth};
        paint(view,g);await settle(view,g,true);
      }else{
        commit(view,prepared);
        if(!direction&&!keyboard()&&!reduce.matches){
          view.reveal=MihrabMotion.animate(view.paper,[{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'scale(1)'}],{duration:250,allowIdle:true});
        }
      }
    }catch(e){
      if(run!==view.run)return;
      if(prepared&&prepared.paper!==view.paper)prepared.paper.remove();
      if(!old){
        view.stage.replaceChildren(el('p','q-error','تعذّر فتح هذه الصفحة. تحقق من الاتصال أو حدّث المتصفح.'));
        view.stage.append(btn('إعادة المحاولة','btn btn-outline',()=>show(view,page,selection)));
      }
      view.status.textContent='لم تُفتح الصفحة. موضع القراءة السابق محفوظ.';navigation(view);
    }finally{clearTimeout(loadingTimer);if(run===view.run)view.stage.removeAttribute('aria-busy');}
  }
  function turn(view,delta,animate=true){
    view.motion?.finish();
    if(view.stage.getAttribute('aria-busy')==='true'||view.drag?.active)return;
    const page=adjacent(view,delta);if(page)show(view,page,null,animate?delta:0);
  }
  async function mount(host){
    if(!main)main=createView(host,true);
    activate(main);
    const page=savedPage();
    if(main.page===page&&main.paper?.isConnected){
      fit(main);preload(page,main.manifest);
      main.reveal=MihrabMotion.animate(main.paper,[{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'scale(1)'}],{duration:250});
    }else await show(main,page);
    if(activeView===main)main.stage.focus({preventScroll:true});
  }
  async function goToAyah(view,n,a){
    try{
      const m=await manifest(),p=m.lookup.get(n+':'+a);if(!p)throw Error('Missing verse');
      if(activeView!==view)return;
      controls(view,false);if(view.zoom)setZoom(view,false);
      await show(view,p,{surah:n,from:a,to:a,label:'الآية '+digits(a)});
      if(activeView===view)view.stage.focus({preventScroll:true});
    }catch(e){view.status.textContent='تعذّر تحديد موضع الآية. أعد المحاولة.';}
  }

  function ensureModal(){
    if(modal)return;modal=el('dialog','mushaf-modal');modal.id='qReader';modal.setAttribute('aria-label','قراءة الصلاة من المصحف');document.body.append(modal);modalView=createView(modal,false);
    modal.addEventListener('cancel',e=>{e.preventDefault();close();});
    window.addEventListener('popstate',()=>{closing=false;if(modal.open&&!history.state?.mihrabQuran)close(false);});
  }
  // One dialog and one browser history entry for both rakahs. State is ephemeral.
  function preparePair(readings,info){
    const session={readings,info,selected:0,places:[]};
    switchRakah(session,0);
  }
  function switchRakah(session,index){
    if(modal?.open){
      if(session!==modalView.session||index===session.selected)return;
      if(modalView.page)session.places[session.selected]=modalView.page;
    }
    session.selected=index;
    const {n,from,to}=session.readings[index];
    open(n,from,to,null,session);
  }
  function configurePair(view,session){
    view.session=session;
    view.root.classList.toggle('paired',!!session);
    view.appNav.querySelectorAll('.pair-step').forEach(b=>b.remove());
    view.head.querySelector('.pair-time')?.remove();
    view.appNav.setAttribute('aria-label',session?'الانتقال بين الركعتين':'التنقل الرئيسي من المصحف');
    if(!session){view.root.setAttribute('aria-label','القرآن الكريم');return;}
    const {info,readings,selected}=session;
    const summary=el('div','pair-time');
    summary.append(el('strong','',info.prayer+' · '+info.day),el('span','',info.timing));
    view.head.append(summary);
    readings.forEach((item,index)=>{
      const title=index?'الركعة الثانية':'الركعة الأولى';
      const step=btn('','pair-step',()=>switchRakah(session,index));
      step.setAttribute('aria-pressed',String(selected===index));
      step.setAttribute('aria-label',title+'، '+item.label);
      step.append(el('span','',title),el('strong','',SUR[item.n-1].name));
      view.appNav.append(step);
    });
    view.root.setAttribute('aria-label','استعداد لصلاة '+info.prayer+'، '+(selected?'الركعة الثانية':'الركعة الأولى'));
    controls(view,true);
  }

  async function open(n,from=1,to,focus=null,session=null){
    n=Number(n);from=Number(from);to=to===undefined?surA(n):Number(to);
    if(closing||!Number.isInteger(n)||n<1||n>114||!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>surA(n))return;
    ensureModal();if(!modal.open){backFocus=document.activeElement;bodyOverflow=document.body.style.overflow;document.body.style.overflow='hidden';modal.showModal();history.pushState({...history.state,mihrabQuran:true},'');}
    resetMotion(modalView);
    modalView.stage.replaceChildren();modalView.paper=null;modalView.art=null;modalView.page=0;
    modalView.range=null;modalView.status.textContent='';
    modalView.suppressTapUntil=0;delete modalView.root.dataset.page;setZoom(modalView,false);
    activate(modalView);configurePair(modalView,session);modalView.stage.focus({preventScroll:true});modalView.root.classList.add('mushaf-excerpt');modalView.progress.hidden=true;modalView.index.hidden=true;modalView.search.hidden=true;
    modalView.heading.textContent='سورة '+SUR[n-1].name;modalView.subtitle.textContent=from===1&&to===surA(n)?'السورة كاملة':'الآيات '+digits(from)+'–'+digits(to);
    modalView.previous.setAttribute('aria-label','المقطع السابق من القراءة');modalView.next.setAttribute('aria-label','متابعة القراءة المحددة');
    modalView.previous.disabled=true;modalView.next.disabled=true;modalView.page=0;modalView.progress.textContent='';
    modalView.stage.setAttribute('aria-busy','true');
    const requestId=++modalView.run;
    try{const m=await manifest();if(!modal.open||requestId!==modalView.run)return;const range={surah:n,from,to,pages:m.pages.filter(p=>p.verses.some(([s,a])=>s===n&&a>=from&&a<=to)).map(p=>p.number)};if(!range.pages.length)throw Error('Missing passage');modalView.range=range;
      const saved=session?.places[session.selected];
      await show(modalView,range.pages.includes(saved)?saved:range.pages[0]);}catch(e){if(modal.open&&requestId===modalView.run){modalView.stage.removeAttribute('aria-busy');modalView.stage.replaceChildren(el('p','q-error','تعذّر فتح القراءة. أعد المحاولة بعد الاتصال بالإنترنت.'));modalView.stage.append(btn('إعادة المحاولة','btn btn-outline',()=>open(n,from,to,focus,session)));}}
  }
  function close(pop=true){if(!modal?.open)return;modalView.run++;resetMotion(modalView);modalView.stage.removeAttribute('aria-busy');modal.close();modalView.session=null;document.body.style.overflow=bodyOverflow;if(curPage==='quran'&&main){activate(main);fit(main);manifest().then(m=>preload(main.page,m)).catch(()=>{});}else leave();backFocus?.focus({preventScroll:true});if(pop&&history.state?.mihrabQuran){closing=true;history.back();}}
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
  function activeCache(worker){
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();resolve(null);},3000);
      channel.port1.onmessage=e=>{
        clearTimeout(timer);channel.port1.close();
        resolve(typeof e.data==='string'&&e.data.startsWith('mihrab-')?e.data:null);
      };
      try{worker.postMessage('mihrab:reading-cache',[channel.port2]);}
      catch(error){clearTimeout(timer);channel.port1.close();reject(error);}
    });
  }
  // Read-only snapshot. Never call manifest(), pageBytes() or caches.open():
  // their normal recovery paths can fetch, store or remove files.
  async function offlineStatus(readings){
    const unknown={state:'unknown',note:'تعذّر فحص النسخة المحفوظة على هذا الجهاز.'};
    const incomplete={state:'incomplete',note:'بعض ملفات القارئ ناقصة أو تالفة. أعد فتح التطبيق عند الاتصال ثم افحص مجددًا.'};
    try{
      const worker=navigator.serviceWorker?.controller;
      if(!worker||worker.state!=='activated'||worker.scriptURL!==new URL('./sw.js',document.baseURI).href||
        !window.caches||!crypto.subtle||typeof DecompressionStream!=='function')return unknown;
      const cacheName=await activeCache(worker);
      if(!cacheName)return unknown;
      const cached=url=>caches.match(url,{cacheName});
      const doc=await cached('./')||await cached('./index.html');
      if(!doc?.ok||!(await doc.text()).includes('id="pg-home"'))return incomplete;
      for(const file of ['reminders.js','notify-store.js','quran.js','mushaf.js','fonts.css','mihrab.css','quran.css','mushaf.css']){
        const r=await cached('./'+file);
        if(!r?.ok)return incomplete;
        const body=(await r.text()).trimStart();
        if(!body||body.startsWith('<'))return incomplete;
      }
      const xml=await cached('./quran/uthmani.xml'),index=await cached('./quran/pages.json');
      if(!xml?.ok||!index?.ok||await digest(await xml.arrayBuffer())!==MihrabQuran.uthmaniHash)return incomplete;
      const bytes=await index.arrayBuffer();
      if(await digest(bytes)!==manifestHash)return incomplete;
      const pages=JSON.parse(new TextDecoder().decode(bytes)).pages;
      const needed=new Set();
      for(const r of readings){
        const matches=pages.filter(p=>p.verses.some(([s,a])=>s===r.n&&a>=r.from&&a<=r.to));
        if(!matches.length)return incomplete;
        matches.forEach(p=>needed.add(p));
      }
      let saved=0;
      for(const page of needed){
        const url=filename(page.number);
        // Same precedence as loadPageBytes and the worker's pages-v1 route.
        const response=await caches.match(url,{cacheName:CACHE})||await caches.match(url);
        if(response?.ok&&await digest(await response.arrayBuffer())===page.sha256)saved++;
      }
      if(!needed.size||navigator.serviceWorker.controller!==worker||worker.state!=='activated')return unknown;
      const count='الصفحات المحفوظة والسليمة '+digits(saved)+' من '+digits(needed.size)+'.';
      return saved===needed.size?{state:'ready',note:count}:
        {state:'incomplete',note:count+' افتح قراءتي الركعتين عند الاتصال، ثم أعد الفحص.'};
    }catch{return unknown;}
  }
  return Object.freeze({mount,open,preparePair,close,goToAyah,download,manifest,leave,offlineStatus});
})();
