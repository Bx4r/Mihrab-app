/* Quran text is loaded verbatim from the bundled Tanzil XML files.
 * Normalization is used ONLY for the search index, never for rendered ayahs.
 * Source and copyright notices remain in the original XML files. */
const MihrabQuran = (() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const digits = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const normalize = s => String(s).normalize('NFKD').replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/\s+/g, ' ').trim();
  let dataPromise, searchPromise, data, searchIndex, fontPromise;
  let query = '', searchOpen = false, limit = 40, searchTimer, searchRun = 0;
  let library, libraryView, libraryFocus, libraryClosing=false;
  const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const searchIcon = icon('M21 21L16 16M10.5 3A7.5 7.5 0 1 0 10.5 18A7.5 7.5 0 1 0 10.5 3');
  const bookIcon = icon('M12 5C8 2 4 3 2 4V20C6 18 9 19 12 21M12 5C16 2 20 3 22 4V20C18 18 15 19 12 21M12 5V21');
  function node(tag, cls, text) { const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el; }
  function button(label, cls, action) {const el=node('button',cls,label);el.type='button';el.addEventListener('click',action);return el;}
  function sourceNote() {
    const box=node('p','q-source');box.append('صفحات مصحف المدينة: ');
    const source=node('a','','قواعد بيانات المصحف الشريف');source.href='https://mushafdatabase.com/';source.target='_blank';source.rel='noopener noreferrer';box.append(source,node('br'),'فهرس البحث ونص الوصول: ');
    const link=node('a','','مشروع تنزيل');link.href='https://tanzil.net/';link.target='_blank';link.rel='noopener noreferrer';box.append(link);return box;
  }
  async function xmlFile(file, expectedHash) {
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000);
    try {
      const res=await fetch('./quran/'+file,{signal:controller.signal});
      if(!res.ok)throw Error('Quran asset unavailable');
      const bytes=await res.arrayBuffer();
      if(!crypto.subtle)throw Error('Secure context required for Quran integrity');
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), b=>b.toString(16).padStart(2,'0')).join('');
      if(hash!==expectedHash)throw Error('Quran source integrity mismatch');
      const xml=new DOMParser().parseFromString(new TextDecoder('utf-8',{fatal:true}).decode(bytes),'application/xml');
      if(xml.querySelector('parsererror')||xml.documentElement.tagName!=='quran')throw Error('Invalid Quran document');
      const surahs=Array.from(xml.documentElement.children).map((s,i)=>{
        const number=Number(s.getAttribute('index')), expected=SUR[i];
        if(number!==i+1||!expected)throw Error('Invalid surah order');
        const verses=Array.from(s.children).map((a,j)=>{
          const text=a.getAttribute('text');
          if(Number(a.getAttribute('index'))!==j+1||!text)throw Error('Invalid ayah');
          return Object.freeze({n:j+1,text});
        });
        if(verses.length!==expected.a)throw Error('Invalid ayah count');
        return Object.freeze({n:number,name:number===78?'النبأ':s.getAttribute('name'),verses:Object.freeze(verses),bismillah:s.firstElementChild.getAttribute('bismillah')||''});
      });
      if(surahs.length!==114||surahs.reduce((n,s)=>n+s.verses.length,0)!==6236)throw Error('Incomplete Quran');
      return Object.freeze(surahs);
    } finally {clearTimeout(timer);}
  }
  const uthmaniHash='c5052534d63d3856ce25413ff464d0b609f90169a202a1615aa8707efec81244';
  function load() {
    if(!dataPromise)dataPromise=xmlFile('uthmani.xml',uthmaniHash).then(d=>(data=d)).catch(e=>{dataPromise=null;throw e;});
    return dataPromise;
  }
  function loadSearch() {
    if(!searchPromise)searchPromise=Promise.all([load(),xmlFile('search.xml','140787b7c399b11d54bfa72c237075916084232efa8a4cddf704cc8a2a74b1fe')]).then(([full,simple])=>{
      searchIndex=full.flatMap((s,i)=>s.verses.map((a,j)=>({surah:s.n,ayah:a.n,text:a.text,key:normalize(simple[i].verses[j].text),uthmaniKey:normalize(a.text)})));
      return searchIndex;
    }).catch(e=>{searchPromise=null;throw e;});
    return searchPromise;
  }
  function loadFont() {
    if(!fontPromise)fontPromise=Promise.race([
      document.fonts.load('32px MihrabQuranHafs').then(fonts=>{if(!fonts.length)throw Error('Quran font unavailable');}),
      new Promise((_,reject)=>setTimeout(()=>reject(Error('Quran font timeout')),12000))
    ]).catch(e=>{fontPromise=null;throw e;});
    return fontPromise;
  }
  function errorBox(target,retry) {
    target.replaceChildren(node('p','q-error','تعذّر تحميل المصحف أو التحقق من ملفاته. اتصل بالإنترنت وأعد المحاولة.'));
    target.append(button('إعادة المحاولة','btn btn-outline',retry));
  }
  function initPage() {
    const host=$('qLibraryContent');if(host.children.length)return;
    const header=node('div','q-heading');const title=node('div');title.append(node('h1','','فهرس السور'),node('p','','١١٤ سورة · ٦٠٤ صفحات'));
    const toggle=button('','q-icon-button',()=>toggleSearch());toggle.id='qSearchToggle';toggle.innerHTML=searchIcon;toggle.setAttribute('aria-label','البحث عن سورة أو آية');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','qSearchForm');header.append(title);library.querySelector('.q-library-top').append(toggle);
    const form=node('form','q-search');form.id='qSearchForm';form.hidden=true;form.setAttribute('role','search');
    const label=node('label','sr-only','ابحث باسم السورة أو نص الآية');label.htmlFor='qSearchInput';
    const input=node('input');input.id='qSearchInput';input.type='search';input.placeholder='اسم سورة أو كلمات من آية';input.autocomplete='off';input.spellcheck=false;input.enterKeyHint='search';
    input.addEventListener('input',()=>{query=input.value;limit=40;searchRun++;clearTimeout(searchTimer);searchTimer=setTimeout(()=>showResults(),150);});
    const close=button('إغلاق','q-text-button',()=>toggleSearch(false));form.append(label,input,close);form.addEventListener('submit',e=>{e.preventDefault();clearTimeout(searchTimer);showResults();input.blur();});
    const count=node('p','q-result-count');count.id='qResultCount';count.setAttribute('role','status');count.setAttribute('aria-live','polite');
    const results=node('div','q-index');results.id='qResults';host.append(header,form,count,results,sourceNote());
  }
  function toggleSearch(force) {
    searchOpen=typeof force==='boolean'?force:!searchOpen;$('qSearchForm').hidden=!searchOpen;$('qSearchToggle').setAttribute('aria-expanded',String(searchOpen));
    library.scrollTop=0;if(searchOpen){$('qSearchInput').focus();loadSearch().catch(()=>{});}else{query='';$('qSearchInput').value='';limit=40;searchRun++;clearTimeout(searchTimer);showResults();$('qSearchToggle').focus();}
  }
  async function render() {await MushafReader.mount($('quranContent'));}
  async function showResults() {
    const run=++searchRun, results=$('qResults'), count=$('qResultCount'), q=normalize(query);
    if(!data)count.textContent='جارٍ تحميل المصحف…';
    try {
      const surahs=await load();if(run!==searchRun)return;
      let matched=surahs, verses=[];
      if(q){
        const cleaned=q.replace(/^سور[ةه]\s+/,'');
        matched=surahs.filter(s=>normalize(s.name).includes(cleaned)||normalize(SUR[s.n-1].name).includes(cleaned)||String(s.n)===q);
        const index=await loadSearch();if(run!==searchRun)return;
        const reference=q.match(/^(\d{1,3})\s*[:：]\s*(\d{1,3})$/);
        verses=index.filter(v=>reference?(v.surah===Number(reference[1])&&v.ayah===Number(reference[2])):(v.key.includes(q)||v.uthmaniKey.includes(q)));
        if(verses.length)await loadFont();if(run!==searchRun)return;
      }
      results.replaceChildren();results.className=q?'q-results':'q-index';
      count.textContent=q?`${digits(matched.length)} سورة · ${digits(verses.length)} آية تطابق البحث`:'';count.hidden=!q;
      if(matched.length){
        const grid=node('div','q-surah-grid');
        for(const s of matched){
          const b=button('','q-surah',()=>choose(s.n,1));b.dataset.surah=String(s.n);
          b.append(node('span','q-surah-number',digits(s.n)));
          const info=node('span','q-surah-info');info.append(node('strong','',s.name),node('small','',digits(s.verses.length)+' آية'));b.append(info);
          const mark=node('span','q-surah-open');mark.innerHTML=bookIcon;b.append(mark);grid.append(b);
        }results.append(grid);
      }
      if(verses.length){
        results.append(node('h2','q-results-title','الآيات'));
        for(const v of verses.slice(0,limit)){
          const b=button('','q-verse-result',()=>choose(v.surah,v.ayah));b.dataset.verse=`${v.surah}:${v.ayah}`;
          b.append(node('span','q-result-ref',data[v.surah-1].name+' · الآية '+digits(v.ayah)),node('span','q-uthmani q-result-text',v.text));results.append(b);
        }
        if(verses.length>limit)results.append(button('عرض المزيد من الآيات','btn btn-outline q-more',()=>{limit+=40;showResults();}));
      }
      if(!matched.length&&!verses.length)results.append(node('p','q-empty','لم نجد نتيجة. جرّب اسم سورة أو كلمات أقل من الآية، ويمكنك البحث مثل ٢:٢٥٥.'));
    }catch(e){if(run!==searchRun)return;count.hidden=false;count.textContent='المصحف غير متاح الآن';errorBox(results,showResults);}
  }
  function ensureLibrary() {
    if(library)return;
    library=node('dialog','q-library-dialog');library.id='qLibraryDialog';library.setAttribute('aria-label','فهرس القرآن والبحث');
    const top=node('div','q-library-top');
    const back=button('','btn btn-ghost q-library-back',()=>closeLibrary());back.id='qLibraryBack';
    back.innerHTML=icon('M4 12h16m-7-7 7 7-7 7');back.append('العودة للمصحف');top.append(back);
    const host=node('div');host.id='qLibraryContent';
    const offline=node('section','q-offline');offline.append(node('h2','','المصحف دون إنترنت'),node('p','','تُحفظ الصفحات التي تفتحها تلقائيًا. نزّل جميع الصفحات لتقرأ المصحف كاملًا دون اتصال.'));
    const status=node('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const download=button('تنزيل المصحف كاملًا دون إنترنت','btn btn-outline',()=>MushafReader.download(download,status));download.id='qDownloadMushaf';offline.append(download,status);
    library.append(top,host,offline);document.body.append(library);
    library.addEventListener('cancel',e=>{e.preventDefault();closeLibrary();});
    window.addEventListener('popstate',()=>{libraryClosing=false;if(library.open&&!history.state?.mihrabQuranLibrary)closeLibrary(false);});
    initPage();
    MushafReader.manifest().then(m=>offline.querySelector('p').append(' حجم التنزيل نحو '+digits(Math.ceil(m.bytes/1048576))+' م.ب.')).catch(()=>{});
  }
  async function showLibrary(view,withSearch) {
    if(libraryClosing)return;
    ensureLibrary();libraryView=view;libraryFocus=document.activeElement;library.showModal();history.pushState({...history.state,mihrabQuranLibrary:true},'');
    searchOpen=withSearch;$('qSearchForm').hidden=!searchOpen;$('qSearchToggle').setAttribute('aria-expanded',String(searchOpen));
    if(!withSearch){query='';$('qSearchInput').value='';limit=40;}
    library.scrollTop=0;
    if(withSearch){$('qSearchInput').focus({preventScroll:true});loadSearch().catch(()=>{});}
    else $('qLibraryBack').focus({preventScroll:true});
    await showResults();
  }
  function closeLibrary(pop=true){if(!library?.open)return;clearTimeout(searchTimer);searchRun++;library.close();libraryFocus?.focus({preventScroll:true});if(pop&&history.state?.mihrabQuranLibrary){libraryClosing=true;history.back();}}
  async function choose(n,ayah){const view=libraryView;closeLibrary();await MushafReader.goToAyah(view,n,ayah);}
  async function pageText(refs){const d=await load();return refs.map(([s,a])=>d[s-1].verses[a-1].text+' ('+digits(a)+')').join(' ');}
  function open(n,from,to,focus){return MushafReader.open(n,from,to,focus);}
  function close(){return MushafReader.close();}
  function openReading(di,si,rakah){const item=ST.week[di]?.slots[si]?.[rakah];if(item?.n)open(item.n,item.from,item.to);else toast('لم تُحدّد قراءة لهذه الركعة.');}
  return Object.freeze({render,open,close,openReading,showLibrary,pageText,uthmaniHash});
})();
