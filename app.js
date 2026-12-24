{
// ---------- Hilfen ----------
const $=id=>document.getElementById(id);
const pad=(n,l=2)=>String(n).padStart(l,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=String(s).slice(0,10).split('-').map(Number);return new Date(y,m-1,d)};
const days=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d)};
const fmt=s=>parse(s).toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'});
const fmtShort=s=>parse(s).toLocaleDateString('de-DE',{day:'numeric',month:'short'});
const arNum=n=>String(n).replace(/\d/g,c=>'٠١٢٣٤٥٦٧٨٩'[c]);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>iso(new Date());
const smooth=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const cache={};
const getJSON=u=>cache[u]||(cache[u]=fetch(u).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).catch(e=>{delete cache[u];throw e}));
const streakOf=dates=>{const ds=new Set(dates);let d=today(),n=0;if(!ds.has(d))d=addDays(d,-1);while(ds.has(d)){n++;d=addDays(d,-1)}return n};
const genPw=()=>{const a=new Uint8Array(8);crypto.getRandomValues(a);return Array.from(a,b=>'abcdefghjkmnpqrstuvwxyz23456789'[b%31]).join('')};

// ---------- Konfiguration, Anmeldung ----------
const C=window.LESEPLAN_CONFIG||{};
const api=C.supabaseUrl&&C.supabaseKey?async(fn,body={})=>{
  const r=await fetch(C.supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json',apikey:C.supabaseKey,...(C.supabaseKey.startsWith('eyJ')?{Authorization:'Bearer '+C.supabaseKey}:{})},body:JSON.stringify(body)});
  const txt=await r.text();
  if(!r.ok){let m=txt;try{m=JSON.parse(txt).message||txt}catch(e){}if(/neu anmelden/.test(m))logoutLocal();throw new Error(m)}
  return txt?JSON.parse(txt):null;
}:null;
const KEY='leseplan2';
let A=api?store.get(KEY+'-auth',null):null;   // {token,is_host,username}
const PLAN_DEFAULT={k_start:today(),c_start:today()};
let PL=store.get(KEY+'-plan',PLAN_DEFAULT);
const sKey=()=>KEY+'-s-'+(A?A.username:'solo');
const fresh=()=>({v:2,t:0,k:{d:{},m:{}},c:{d:{},m:{}},w:{cards:{},log:{},m:{}},tm:{},td:{}});
const DEV=store.get(KEY+'-dev',null)||(()=>{const a=new Uint8Array(6);crypto.getRandomValues(a);const id=Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');store.set(KEY+'-dev',id);return id})();
const norm=x=>{const f=fresh(),o=Object.assign(f,x||{});o.k=Object.assign({d:{},m:{}},o.k);o.c=Object.assign({d:{},m:{}},o.c);o.w=Object.assign({cards:{},log:{},m:{}},o.w);o.tm=o.tm||{};o.td=o.td||{};return o};
// Zwei Stände zusammenführen: pro Eintrag gewinnt die jüngere Änderung, Zeiten pro Gerät und Tag das Maximum
function mergeMap(da,ma,db,mb){const d={},m={},ks=new Set([...Object.keys(da),...Object.keys(ma),...Object.keys(db),...Object.keys(mb)]);
  for(const k of ks){const ta=ma[k]??(k in da?0:-1),tb=mb[k]??(k in db?0:-1);
    const useA=ta>tb||(ta===tb&&k in da);const src=useA?da:db;if(k in src)d[k]=src[k];const t=Math.max(ta,tb);if(t>0)m[k]=t}
  return{d,m}}
const maxDays=(a,b)=>{const r={...a};for(const[k,v]of Object.entries(b||{}))if(typeof v==='number'&&!(r[k]>=v))r[k]=v;return r};
function merge(a,b){a=norm(a);b=norm(b);const r=fresh();
  const k=mergeMap(a.k.d,a.k.m,b.k.d,b.k.m),c=mergeMap(a.c.d,a.c.m,b.c.d,b.c.m),w=mergeMap(a.w.cards,a.w.m,b.w.cards,b.w.m);
  r.k={d:k.d,m:k.m};r.c={d:c.d,m:c.m};r.w={cards:w.d,m:w.m,log:(a.t>=b.t?{...b.w.log,...a.w.log}:{...a.w.log,...b.w.log})};
  r.tm=maxDays(a.tm,b.tm);for(const dv of new Set([...Object.keys(a.td),...Object.keys(b.td)]))r.td[dv]=maxDays(a.td[dv]||{},b.td[dv]||{});
  r.t=Math.max(a.t||0,b.t||0);return r}
const tmDays=x=>{const r={...(x?.tm||{})};for(const dv of Object.values(x?.td||{}))for(const[k,v]of Object.entries(dv||{}))if(typeof v==='number')r[k]=(+r[k]||0)+v;return r};
let S=norm(store.get(sKey(),{}));
const P=Object.assign({mode:'both',lang:'de',fs:30,cfs:26,mushaf:'tr',cv:{s:'a',m:1}},store.get(KEY+'-p',{}));
if(!P.cv||!P.cv.s)P.cv={s:P.cv&&!P.cv.a&&P.cv.o?'o':'a',m:1};
const savePrefs=()=>store.set(KEY+'-p',P);
let syncTimer=null,syncMsg='';
function save(){S.t=Date.now();store.set(sKey(),S);renderToday();if(A&&api){clearTimeout(syncTimer);syncTimer=setTimeout(push,1000)}}
let pushing=false,pushAgain=false;
async function push(){
  if(!A||!api)return;if(pushing){pushAgain=true;return}pushing=true;
  try{const me=await api('lp_me',{tok:A.token});
    if(me&&me.data&&me.data.v===2){S=merge(S,me.data);store.set(sKey(),S);renderToday()}
    await api('lp_save',{tok:A.token,d:S});syncMsg='Gespeichert und mit deinem Konto abgeglichen.'}
  catch(e){syncMsg='Speichern auf dem Server fehlgeschlagen: '+e.message}
  pushing=false;if(pushAgain){pushAgain=false;push()}}
async function pull(){
  if(!A||!api)return;
  try{
    const me=await api('lp_me',{tok:A.token});if(!me)return;
    A.is_host=me.is_host;A.username=me.username;store.set(KEY+'-auth',A);
    if(me.plan){const ch=me.plan.k_start!==PL.k_start||me.plan.c_start!==PL.c_start;PL=me.plan;store.set(KEY+'-plan',PL);if(ch){kView=Math.max(1,kToday());cView=Math.max(1,cToday())}}
    const d=me.data;
    const loc=norm(store.get(sKey(),{}));
    S=d&&d.v===2?merge(loc,d):loc;store.set(sKey(),S);
    if(JSON.stringify(S)!==JSON.stringify(norm(d&&d.v===2?d:{})))push();
    syncMsg='Mit deinem Konto abgeglichen.';
    renderTabs();renderToday();route();
  }catch(e){syncMsg='Server gerade nicht erreichbar: '+e.message}
}
const fmtDur=s=>{if(s>0&&s<60)return'< 1 Min';const m=Math.floor(s/60),h=Math.floor(m/60);return h?h+' Std '+(m%60)+' Min':m+' Min'};
function logoutLocal(){A=null;store.set(KEY+'-auth',null);renderTabs();route()}

// ---------- Koran: gemeinsamer Plan, ein Tag = eine Seite ----------
let meta=null,metaFor=null,kView=1,tok=0;
const kToday=()=>days(PL.k_start,today())+1;
const pageOf=d=>((d-1)%604)+1;
const hatimOf=d=>Math.floor((d-1)/604)+1;
const dateOf=(start,d)=>addDays(start,d-1);
const kMissed=()=>{const r=[];for(let d=1;d<kToday();d++)if(!S.k.d[d])r.push(d);return r};
const dataDir=()=>'data/'+(P.mushaf==='md'?'md':'tr')+'/';
async function loadMeta(){if(metaFor!==P.mushaf){meta=await getJSON(dataDir()+'meta.json');metaFor=P.mushaf;fillJump()}document.body.dataset.mushaf=P.mushaf}
function fillJump(){
  let o='';for(let p=1;p<=604;p++)o+='<option value="'+p+'">'+p+'</option>';$('jP').innerHTML=o;
  $('jS').innerHTML=meta.s.map((x,i)=>'<option value="'+(i+1)+'">'+(i+1)+'. '+esc(x[0])+'</option>').join('');
  o='';for(let j=1;j<=30;j++)o+='<option value="'+j+'">'+j+'</option>';$('jJ').innerHTML=o;
}
function kSync(p,s){$('jP').value=p;$('jS').value=s;$('jJ').value=meta.j[p-1]}
function kGoPage(p,s){const h=hatimOf(Math.max(1,kView));kShow((h-1)*604+p,s)}
const getPage=async p=>(await getJSON(dataDir()+pad(Math.floor((p-1)/20))+'.json'))[(p-1)%20];

function kStats(){
  const t=kToday();
  $('kDay').textContent=t<1?'–':t;
  $('kDone').textContent=Object.keys(S.k.d).length;
  $('kStreak').textContent=streakOf(Object.values(S.k.d));
  $('kMiss').textContent=kMissed().length;
  kGrid();
}
function kGrid(){
  if(!meta)return;
  const h=hatimOf(kView),base=(h-1)*604,t=kToday(),rows={};
  $('kGridTitle').textContent='Hatim '+h;
  for(let p=1;p<=604;p++)(rows[meta.j[p-1]]??=[]).push(p);
  $('kGrid').innerHTML=Object.entries(rows).map(([j,ps])=>'<div class="juz"><span>Cüz '+j+'</span><div class="cells">'+ps.map(p=>{const d=base+p,c=S.k.d[d]?'r':d<t?'m':d===t?'t':'';
    return '<button class="cell '+c+(d===kView?' cur':'')+'" data-d="'+d+'" title="Seite '+p+', '+fmtShort(dateOf(PL.k_start,d))+'" aria-label="Seite '+p+', '+fmt(dateOf(PL.k_start,d))+(S.k.d[d]?', gelesen':'')+'"></button>'}).join('')+'</div></div>').join('');
}
async function kShow(d,focus){
  kView=Math.max(1,d||1);
  const my=++tok,t=kToday(),p=pageOf(kView),read=S.k.d[kView],miss=kMissed();
  $('pTitle').textContent='Seite '+p;
  $('kPrev').disabled=kView<=1;
  const m=$('kMark');
  if(read){m.textContent='Als ungelesen markieren';m.disabled=false;m.className=''}
  else if(kView>t){m.textContent='Gelesen';m.disabled=true;m.className='go'}
  else{m.textContent='Gelesen';m.disabled=false;m.className='go'}
  $('kInfo').textContent=read?'Gelesen am '+fmt(read):kView>t?'Ist am '+fmt(dateOf(PL.k_start,kView))+' dran':kView===t?'Die Seite für heute':'Verpasst am '+fmt(dateOf(PL.k_start,kView));
  let note='';
  if(t<1)note='Der gemeinsame Plan beginnt am '+fmt(PL.k_start)+'.';
  else if(miss.length&&(kView===t&&read||!miss.includes(kView)))note='Du hast '+miss.length+' Seite'+(miss.length>1?'n':'')+' verpasst. <button class="link" data-goto-k="'+miss[0]+'">Seite '+pageOf(miss[0])+' nachholen</button>';
  else if(kView===t&&read)note='Deine Seite für heute ist gelesen. Morgen ist Seite '+pageOf(t+1)+' dran.';
  $('kNote').innerHTML=note;
  kGrid();
  $('kText').innerHTML='<div class="loading">Seite wird geladen …</div>';
  try{
    await loadMeta();
    const vs=await getPage(p),ss=[...new Set(vs.map(v=>v[0]))];
    const tr={},wb={};
    await Promise.all(ss.map(async s=>{if(P.mode!=='ar')tr[s]=await getJSON('data/t/'+P.lang+'/'+pad(s,3)+'.json');if(P.mode==='wbw')wb[s]=await getJSON('data/w/'+pad(s,3)+'.json')}));
    let bism='';if(P.mode==='tl')bism=(await getJSON('data/t/'+P.lang+'/001.json'))[0];
    if(my===tok){kRender(vs,tr,wb,bism);kSync(p,focus&&ss.includes(focus)?focus:ss[0]);if(focus){const el=$('su'+focus);if(el)el.scrollIntoView({behavior:smooth(),block:'start'})}$('pSub').textContent='Tag '+kView+' · '+(hatimOf(kView)>1?'Hatim '+hatimOf(kView)+' · ':'')+'Cüz '+meta.j[p-1]+' · '+ss.map(s=>meta.s[s-1][0]).join(', ');kGrid()}
  }catch(e){if(my===tok)$('kText').innerHTML='<div class="loading">Die Seite konnte nicht geladen werden. Bitte prüfe die Verbindung.</div>'}
}
function kRender(vs,tr,wb,bism){
  const m=P.mode,L=' lang="'+P.lang+'"';
  document.documentElement.style.setProperty('--fs',P.fs+'px');
  let h='',run=[];
  const flush=()=>{if(run.length)h+='<div class="arab">'+run.join(' ')+'</div>';run=[]};
  const groups=[];
  for(const x of vs){const[s,v]=x,g=groups[groups.length-1],t=tr[s];
    if(t&&v>1&&t[v-1]===t[v-2]&&g&&g.s===s&&g.vs[g.vs.length-1][1]===v-1)g.vs.push(x);else groups.push({s,vs:[x]})}
  for(const g of groups){
    const s=g.s,v=g.vs[0][1],t=tr[s],tx=t?t[v-1]:'';
    if(v===1){flush();const sm=meta.s[s-1];
      h+='<div class="sura" id="su'+s+'"><div class="ar">'+esc(sm[1])+'</div><small>Sure '+s+' · '+esc(sm[0])+' · '+sm[2]+' Verse</small></div>';
      if(sm[3])h+=m==='tl'?'<p class="tl" style="text-align:center"'+L+'><i>'+esc(bism)+'</i></p>':'<div class="bism">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحٖیمِ</div>';
    }
    let a1=v,a2=g.vs[g.vs.length-1][1];
    if(t){while(a1>1&&t[a1-2]===tx)a1--;while(a2<t.length&&t[a2]===tx)a2++}
    const lbl=a1===a2?''+a1:a1+'–'+a2;
    const arab=g.vs.map(([,vv,ar,sj])=>esc(ar)+(sj?' <span class="n" title="Secde">۩</span>':'')+' <span class="n">﴿'+arNum(vv)+'﴾</span>').join(' ');
    if(m==='ar')run.push(arab);
    else if(m==='tl')h+='<div class="v"><div class="tl"'+L+'><sup>'+s+':'+lbl+'</sup>'+esc(tx)+'</div></div>';
    else if(m==='wbw'){
      h+='<div class="v">'+g.vs.map(([,vv])=>{const ws=(wb[s]&&wb[s][vv-1])||[];return '<div class="wbw"><div class="vn">'+arNum(vv)+'</div>'+ws.map(w=>'<div><b>'+esc(w[0])+'</b><span lang="tr">'+esc(w[1])+'</span><span lang="en">'+esc(w[2])+'</span></div>').join('')+'</div>'}).join('')+'<div class="tl"'+L+'><sup>'+lbl+'</sup>'+esc(tx)+'</div></div>'}
    else h+='<div class="v"><div class="arab">'+arab+'</div><div class="tl"'+L+'><sup>'+lbl+'</sup>'+esc(tx)+'</div></div>';
  }
  flush();
  if(m==='wbw')h='<p class="sub">Unter jedem Wort steht die Bedeutung auf Türkisch und Englisch. Die Wörter sind in Medina-Schreibweise.</p>'+h;
  $('kText').innerHTML=h;
}
function kMark(){
  if(S.k.d[kView])delete S.k.d[kView];
  else{if(kView>kToday())return;S.k.d[kView]=today()}
  S.k.m[kView]=Date.now();save();kStats();
  const miss=kMissed();
  kShow(!S.k.d[kView]?kView:miss.length&&kView!==kToday()?miss[0]:kView);
}
function modeBtns(){
  [['mAr','ar'],['mBoth','both'],['mWbw','wbw'],['mTl','tl']].forEach(([i,m])=>$(i).setAttribute('aria-pressed',P.mode===m));
  ['de','tr','en','ru'].forEach(l=>$('lg-'+l).setAttribute('aria-pressed',P.lang===l));
  $('kMushaf').value=P.mushaf;
}

// ---------- Cevşen: gemeinsamer Plan, ein Tag = fünf Bâb ----------
let cev=null,cView=1;
const cToday=()=>days(PL.c_start,today())+1;
const babsOf=d=>{const s=((d-1)*5)%100+1;return[s,s+1,s+2,s+3,s+4]};
const roundOf=d=>Math.floor((d-1)/20)+1;
const cMissed=()=>{const r=[];for(let d=1;d<cToday();d++)if(!S.c.d[d])r.push(d);return r};
function cBab(x,title,id,ref){
  const n=x.a.length,body=ref?n-1:n,ar=P.cv.s==='a',src=ar?x.a:x.o,cls=ar?'arab':'ok',L=ar?'':' lang="tr"';
  const mk='<span class="mk" aria-hidden="true">٭</span>',cut=t=>t.replace(/[\s,،.;:٭]+$/,'');
  const flow=arr=>arr.map(t=>esc(cut(t))+'\u00a0'+mk).join(' ');
  let h='<div class="bab"'+(id?' id="'+id+'"':'')+'><h4><span>'+title+'</span></h4><div class="cb">';
  h+='<p class="'+cls+' flow"'+L+'>'+flow(src.slice(0,body))+'</p>';
  if(ref)h+='<p class="'+cls+' ref"'+L+'>'+esc(src[n-1])+'</p>';
  if(P.cv.m){h+='<div class="meal" lang="tr"><b>Bedeutung</b><p>'+flow(x.m.slice(0,body))+'</p>';if(ref)h+='<p class="ref">'+esc(x.m[n-1])+'</p>';h+='</div>'}
  return h+'</div></div>'}
async function cShow(d){
  cView=Math.max(1,d||cView||1);
  const t=cToday(),bs=babsOf(cView),read=S.c.d[cView],miss=cMissed();
  $('cRound').textContent=roundOf(Math.max(1,t));$('cDayN').textContent=t<1?'–':((t-1)%20)+1;
  $('cStreak').textContent=streakOf(Object.values(S.c.d));$('cMiss').textContent=miss.length;
  $('cTitle').textContent='Bâb '+bs[0]+'–'+bs[4];
  $('cSub').textContent='Tag '+cView+' · Durchgang '+roundOf(cView)+' · '+fmt(dateOf(PL.c_start,cView));
  $('cPrev').disabled=cView<=1;
  const m=$('cMark');
  if(read){m.textContent='Als ungelesen markieren';m.disabled=false;m.className=''}
  else{m.textContent='5 Bâb gelesen';m.disabled=cView>t;m.className='go'}
  $('cInfo').textContent=read?'Gelesen am '+fmt(read):cView>t?'Ist am '+fmt(dateOf(PL.c_start,cView))+' dran':cView===t?'Die Bâb für heute':'Verpasst';
  $('cNote').innerHTML=t<1?'Der gemeinsame Cevşen-Plan beginnt am '+fmt(PL.c_start)+'.':miss.length&&(read||!miss.includes(cView))?'Du hast '+miss.length+' Tag'+(miss.length>1?'e':'')+' verpasst. <button class="link" data-goto-c="'+miss[0]+'">Bâb '+babsOf(miss[0])[0]+'–'+babsOf(miss[0])[4]+' nachholen</button>':cView===t&&read?'Deine 5 Bâb für heute sind gelesen.':'';
  $('cvA').setAttribute('aria-pressed',P.cv.s==='a');$('cvO').setAttribute('aria-pressed',P.cv.s==='o');$('cvM').setAttribute('aria-pressed',!!P.cv.m);
  if(!$('jB').options.length){let o='';for(let b=1;b<=100;b++)o+='<option value="'+b+'">'+b+'</option>';$('jB').innerHTML=o}
  if(!bs.includes(+$('jB').value))$('jB').value=bs[0];
  document.documentElement.style.setProperty('--cfs',P.cfs+'px');
  cGrid();
  try{if(!cev)cev=await getJSON('data/cevsen.json')}catch(e){$('cText').innerHTML='<div class="loading">Cevşen konnte nicht geladen werden.</div>';return}
  $('cText').innerHTML=bs.map(b=>{const x=cev[b-1],len=x.a.length;
    return cBab(x,'Bâb '+b,'bab'+b,true)}).join('')+(bs.includes(100)&&cev[100]?cBab(cev[100],'Schlussgebet','',false):'');
}
function cGrid(){
  const r=roundOf(cView),base=(r-1)*20,t=cToday();
  $('cGridTitle').textContent='Durchgang '+r;
  let h='';for(let i=1;i<=20;i++){const d=base+i,b=babsOf(d),c=S.c.d[d]?'r':d<t?'m':d===t?'t':'';
    h+='<button class="day '+c+(d===cView?' cur':'')+'" data-d="'+d+'"><b>'+b[0]+'–'+b[4]+'</b><span>'+fmtShort(dateOf(PL.c_start,d))+'</span></button>'}
  $('cGrid').innerHTML=h;
}
function cMark(){
  if(S.c.d[cView])delete S.c.d[cView];
  else{if(cView>cToday())return;S.c.d[cView]=today()}
  S.c.m[cView]=Date.now();save();
  const miss=cMissed();
  cShow(S.c.d[cView]&&miss.length&&cView!==cToday()?miss[0]:cView);
  $('v-cevsen').scrollIntoView({behavior:smooth()});
}

// ---------- Wörter: persönlich ----------
let voc=null,queue=[],cur=null,shown=false;
const IV=[0,1,3,7,16,35,90];
const newToday=()=>S.w.log[today()]||0;
function buildQueue(){
  const t=today(),due=Object.entries(S.w.cards).filter(([i,c])=>c[1]<=t).sort((a,b)=>a[1][1]<b[1][1]?-1:1).map(([i])=>+i);
  const nw=[];for(let i=0;i<voc.length&&nw.length<5-newToday();i++)if(!S.w.cards[i])nw.push(i);
  queue=[...due,...nw];
}
async function wShow(){
  try{if(!voc)voc=await getJSON('data/vocab.json')}catch(e){$('wCard').innerHTML='<div class="loading">Wörter konnten nicht geladen werden.</div>';return}
  if(!queue.length)buildQueue();
  wStats();wList();
  cur=queue[0];shown=false;
  if(cur==null){$('wCard').innerHTML='<div class="card"><div class="mean">Für heute fertig</div><div class="meta">Morgen kommen 5 neue Wörter und deine Wiederholungen.</div><div class="btns"><button id="wMore">5 weitere neue Wörter</button></div></div>';return}
  wCardRender();
}
function wCardRender(){
  const v=voc[cur],isNew=!S.w.cards[cur];
  $('wCard').innerHTML='<div class="card"><div class="meta">'+(isNew?'Neues Wort':'Wiederholung')+' · noch '+queue.length+' heute</div><div class="big">'+esc(v[0])+'</div>'+
  (shown?'<div class="mean">'+esc(v[5])+'</div><div class="en" lang="tr">TR: '+esc(v[1])+'</div><div class="en" lang="en">EN: '+esc(v[2])+'</div><div class="meta">Kommt '+v[3]+'-mal im Koran vor, zuerst in Sure '+esc(v[4].split(':').slice(0,2).join(':'))+'</div><div class="btns"><button class="bad" id="wNo">Wusste ich nicht</button><button class="good" id="wYes">Wusste ich</button></div>':
  '<div class="btns"><button class="go" id="wShow">Bedeutung zeigen</button></div>')+'</div>';
}
function wAnswer(ok){
  const t=today(),c=S.w.cards[cur];
  if(!c)S.w.log[t]=(S.w.log[t]||0)+1;
  let box=c?c[0]:0;box=ok?Math.min(box+1,6):1;
  S.w.cards[cur]=[box,ok?addDays(t,IV[box]):t];S.w.m[cur]=Date.now();
  queue.shift();if(!ok)queue.push(cur);
  save();wShow();
}
const wKnownOf=w=>Object.entries(w?.cards||{}).filter(([i,c])=>c[0]>=1);
function wStats(){
  const known=wKnownOf(S.w);
  $('wKnown').textContent=known.length;
  $('wCover').textContent=voc?(known.reduce((s,[i])=>s+(voc[i]?voc[i][3]:0),0)/77432*100).toFixed(1).replace('.',',')+' %':'0 %';
  $('wDue').textContent=Object.values(S.w.cards).filter(c=>c[1]<=today()).length;
}
function wList(){
  if(!$('v-woerter2').querySelector('details').open)return;
  const st=i=>{const c=S.w.cards[i];return !c?'neu':c[0]>=4?'sicher':'gelernt'};
  $('wList').innerHTML=voc.map((v,i)=>'<tr><td>'+(i+1)+'</td><td class="ar">'+esc(v[0])+'</td><td>'+esc(v[5])+'</td><td lang="tr">'+esc(v[1])+'</td><td lang="en">'+esc(v[2])+'</td><td class="num">'+v[3]+'</td><td>'+st(i)+'</td></tr>').join('');
}

// ---------- Verwaltung (Host) ----------
let users=[],lastCreated=null;
function progressOf(d){
  const kt=kToday(),ct=cToday(),kd=d?.k?.d||{},cd=d?.c?.d||{};
  const kDue=Math.max(0,kt),cDue=Math.max(0,ct);
  const kRead=Object.keys(kd).filter(x=>+x<=kt).length,cRead=Object.keys(cd).filter(x=>+x<=ct).length;
  const tm=tmDays(d);
  return{kToday:!!kd[kt],kRead,kDue,cToday:!!cd[ct],cRead,cDue,w:wKnownOf(d?.w).length,tToday:tm[today()]||0,tWeek:Object.entries(tm).filter(([x])=>x>addDays(today(),-7)).reduce((a,[,v])=>a+v,0),tAll:Object.values(tm).reduce((a,v)=>a+v,0)};
}
async function aShow(){
  const b=$('aBody');
  if(!A?.is_host){b.innerHTML='<p>Nur der Host sieht diese Seite.</p>';return}
  try{users=await api('lp_admin_users',{tok:A.token})||[]}catch(e){b.innerHTML='<p class="err">'+esc(e.message)+'</p>';return}
  const rows=users.map(u=>({...u,p:progressOf(u.data)}));
  const members=rows.filter(u=>u.active),kOk=members.filter(u=>u.p.kToday).length,cOk=members.filter(u=>u.p.cToday).length;
  const yes='<span class="yes">gelesen</span>',no='<span class="no">offen</span>';
  b.innerHTML=
  '<div class="row big-row"><div><div class="big2">'+kOk+' von '+members.length+'</div><span class="sub">haben heute Seite '+pageOf(Math.max(1,kToday()))+' gelesen</span></div><div><div class="big2">'+cOk+' von '+members.length+'</div><span class="sub">haben heute ihre 5 Bâb gelesen</span></div></div>'+
  '<h3>Fortschritt</h3><div class="scroll"><table class="stack"><thead><tr><th>Benutzer</th><th>Koran heute</th><th class="num">Koran gesamt</th><th>Cevşen heute</th><th class="num">Cevşen gesamt</th><th class="num">Wörter</th><th class="num">Zeit heute</th><th class="num">Zeit 7 Tage</th><th class="num">Zeit gesamt</th><th>Zuletzt aktiv</th></tr></thead><tbody>'+
  rows.map(u=>'<tr'+(u.active?'':' class="off"')+'><td><b>'+esc(u.username)+'</b>'+(u.is_host?' (Host)':'')+(u.active?'':' · gesperrt')+'</td><td>'+(u.p.kToday?yes:no)+'</td><td class="num">'+u.p.kRead+' / '+u.p.kDue+'</td><td>'+(u.p.cToday?yes:no)+'</td><td class="num">'+u.p.cRead+' / '+u.p.cDue+'</td><td class="num">'+u.p.w+'</td><td class="num nw">'+fmtDur(u.p.tToday)+'</td><td class="num nw">'+fmtDur(u.p.tWeek)+'</td><td class="num nw">'+fmtDur(u.p.tAll)+'</td><td>'+(u.last_seen?esc(fmt(u.last_seen.slice(0,10))):'noch nie')+'</td></tr>').join('')+'</tbody></table></div>'+
  '<p class="sub">„Koran gesamt“: gelesene Seiten von den bisher fälligen. „Cevşen gesamt“: gelesene Tage (je 5 Bâb) von den bisher fälligen. „Zeit“: wie lange die Person angemeldet auf der Seite war. Gezählt wird nur, solange die Seite offen und sichtbar ist. Nach 15 Minuten ohne Tippen, Scrollen oder Tastendruck hört die Zählung auf. Die Zeit wird etwa jede Minute gespeichert.</p>'+
  '<h3>Neuen Benutzer anlegen</h3><form id="aNew" class="row"><label>Benutzername <input type="text" id="aNU" maxlength="30" autocapitalize="none" spellcheck="false" placeholder="z. B. ayse"></label><label>Passwort <input type="text" id="aNP" maxlength="100" value="'+genPw()+'"></label><button class="go" type="submit">Anlegen</button></form><p class="err" id="aErr" role="alert"></p>'+
  (lastCreated?'<div class="note">Zugang für <b>'+esc(lastCreated.u)+'</b> angelegt. Schicke diese Daten an die Person:<div class="copy"><code id="aCred">'+esc('Seite: '+location.origin+location.pathname+'\nBenutzername: '+lastCreated.u+'\nPasswort: '+lastCreated.p)+'</code><button data-copy="aCred">Kopieren</button></div></div>':'')+
  '<h3>Benutzer verwalten</h3>'+rows.map(u=>'<details class="usr"><summary>'+esc(u.username)+(u.is_host?' (Host)':'')+(u.active?'':' · gesperrt')+(u.locked?' · nach Fehlversuchen kurz gesperrt':'')+'</summary><form data-uid="'+u.id+'" class="uform"><label>Benutzername <input type="text" name="u" maxlength="30" autocapitalize="none" spellcheck="false" value="'+esc(u.username)+'"></label><label>Neues Passwort <input type="text" name="p" maxlength="100" placeholder="leer lassen = unverändert"></label>'+(u.is_host?'<input type="hidden" name="a" value="1">':'<label class="chk"><input type="checkbox" name="a"'+(u.active?' checked':'')+'> Zugang aktiv</label>')+'<div class="row"><button class="go" type="submit">Speichern</button>'+(u.is_host?'':'<button type="button" class="danger" data-del="'+u.id+'">Löschen</button>')+'</div><p class="err"></p></form></details>').join('')+
  '<h3>Gemeinsamer Plan</h3><p class="sub">An diesem Tag ist für alle Seite 1 bzw. Bâb 1–5 dran. Danach geht es jeden Tag eine Seite und fünf Bâb weiter.</p><form id="aPlan" class="row"><label>Start Koran <input type="date" id="aK" value="'+esc(PL.k_start)+'" required></label><label>Start Cevşen <input type="date" id="aC" value="'+esc(PL.c_start)+'" required></label><button type="submit">Plan speichern</button></form><p class="sub" id="aPlanMsg"></p>';
}
async function aCreate(e){
  e.preventDefault();const u=$('aNU').value.trim().toLowerCase(),p=$('aNP').value;
  try{await api('lp_admin_create',{tok:A.token,u,p});lastCreated={u,p};aShow()}catch(err){$('aErr').textContent=err.message}
}
async function aUpdate(f){
  const id=+f.dataset.uid,el=f.querySelector('.err');
  try{await api('lp_admin_update',{tok:A.token,uid:id,u:f.u.value.trim().toLowerCase(),p:f.p.value,act:f.a.type==='hidden'?true:f.a.checked});
    if(users.find(x=>x.id===id)?.is_host){A.username=f.u.value.trim().toLowerCase();store.set(KEY+'-auth',A)}
    aShow()}catch(err){el.textContent=err.message}
}

// ---------- Konto ----------
function oShow(){
  const b=$('oBody');
  if(!api){$('oTitle').textContent='Einstellungen';$('oSub').textContent='Ohne Server: Dein Fortschritt bleibt in diesem Browser.';
    b.innerHTML='<form id="oPlan"><label>Start Koran <input type="date" id="oK" value="'+esc(PL.k_start)+'"></label><label>Start Cevşen <input type="date" id="oC" value="'+esc(PL.c_start)+'"></label><button type="submit">Speichern</button></form><p class="sub">Für den gemeinsamen Plan mit Host und Benutzern braucht die Seite eine Supabase-Datenbank. Wie das geht, steht in ANLEITUNG.md.</p>';return}
  $('oTitle').textContent='Konto';$('oSub').textContent='Angemeldet als '+(A?.username||'')+(A?.is_host?' (Host)':'');
  b.innerHTML='<h3>Passwort ändern</h3><form id="oPw"><label>Altes Passwort <input type="password" id="oOld" autocomplete="current-password"></label><label>Neues Passwort <input type="password" id="oNew" autocomplete="new-password" minlength="4"></label><button type="submit">Passwort ändern</button><p class="sub" id="oMsg"></p></form><h3>Abmelden</h3><p class="sub">'+esc(syncMsg)+'</p><button class="danger" id="oOut">Abmelden</button>';
}

// ---------- Kopf, Navigation ----------
function renderToday(){
  const kt=kToday(),ct=cToday();
  const kd=kt>=1&&S.k.d[kt],cd=ct>=1&&S.c.d[ct],km=kMissed().length,cm=cMissed().length;
  $('tK').className=kd?'ok':'';$('tK').querySelector('span').textContent=kt<1?'Beginnt am '+fmtShort(PL.k_start):(kd?'Seite '+pageOf(kt)+' gelesen':'Heute: Seite '+pageOf(kt))+(km?' · '+km+' nachholen':'');
  const b=babsOf(Math.max(1,ct));
  $('tC').className=cd?'ok':'';$('tC').querySelector('span').textContent=ct<1?'Beginnt am '+fmtShort(PL.c_start):(cd?'Bâb '+b[0]+'–'+b[4]+' gelesen':'Heute: Bâb '+b[0]+'–'+b[4])+(cm?' · '+cm+' nachholen':'');
  const due=Object.values(S.w.cards).filter(c=>c[1]<=today()).length,nw=Math.max(0,5-newToday()),wt=!due&&!nw;
  $('tW').className=wt?'ok':'';$('tW').querySelector('span').textContent=wt?'Heute geübt':nw+' neu'+(due?', '+due+' wiederholen':'');
}
const loggedIn=()=>!api||!!A;
function renderTabs(){
  $('tabAdmin').hidden=!(A&&A.is_host);
  $('tabs').hidden=$('today').hidden=!loggedIn();
}
// ---------- Start: Gebetszeiten ----------
const CITIES=[['Berlin',52.520,13.405,'Europe/Berlin'],['Hamburg',53.551,9.994,'Europe/Berlin'],['München',48.137,11.575,'Europe/Berlin'],['Köln',50.938,6.960,'Europe/Berlin'],['Frankfurt am Main',50.110,8.682,'Europe/Berlin'],['Stuttgart',48.776,9.183,'Europe/Berlin'],['Düsseldorf',51.228,6.773,'Europe/Berlin'],['Dortmund',51.514,7.468,'Europe/Berlin'],['Essen',51.456,7.012,'Europe/Berlin'],['Duisburg',51.435,6.763,'Europe/Berlin'],['Bochum',51.482,7.216,'Europe/Berlin'],['Gelsenkirchen',51.518,7.086,'Europe/Berlin'],['Wuppertal',51.256,7.151,'Europe/Berlin'],['Bielefeld',52.030,8.533,'Europe/Berlin'],['Bonn',50.737,7.098,'Europe/Berlin'],['Münster',51.961,7.626,'Europe/Berlin'],['Hannover',52.376,9.732,'Europe/Berlin'],['Bremen',53.079,8.802,'Europe/Berlin'],['Leipzig',51.340,12.375,'Europe/Berlin'],['Dresden',51.050,13.737,'Europe/Berlin'],['Nürnberg',49.452,11.077,'Europe/Berlin'],['Mannheim',49.487,8.466,'Europe/Berlin'],['Karlsruhe',49.007,8.404,'Europe/Berlin'],['Augsburg',48.371,10.898,'Europe/Berlin'],['Wiesbaden',50.078,8.240,'Europe/Berlin'],['Mainz',49.993,8.247,'Europe/Berlin'],['Kiel',54.323,10.123,'Europe/Berlin'],['Aachen',50.776,6.084,'Europe/Berlin'],['Wien',48.208,16.373,'Europe/Vienna'],['Linz',48.306,14.286,'Europe/Vienna'],['Salzburg',47.809,13.055,'Europe/Vienna'],['Zürich',47.377,8.541,'Europe/Zurich'],['Basel',47.560,7.589,'Europe/Zurich'],['Amsterdam',52.368,4.904,'Europe/Amsterdam'],['Rotterdam',51.924,4.478,'Europe/Amsterdam'],['Brüssel',50.850,4.352,'Europe/Brussels'],['Paris',48.857,2.352,'Europe/Paris'],['London',51.507,-0.128,'Europe/London'],['İstanbul',41.008,28.978,'Europe/Istanbul'],['Ankara',39.933,32.860,'Europe/Istanbul'],['İzmir',38.423,27.143,'Europe/Istanbul'],['Bursa',40.188,29.061,'Europe/Istanbul'],['Konya',37.871,32.485,'Europe/Istanbul'],['Kayseri',38.720,35.487,'Europe/Istanbul'],['Trabzon',41.003,39.717,'Europe/Istanbul'],['Erzurum',39.904,41.268,'Europe/Istanbul'],['Gaziantep',37.066,37.383,'Europe/Istanbul'],['Diyarbakır',37.914,40.231,'Europe/Istanbul'],['Antalya',36.897,30.713,'Europe/Istanbul'],['Adana',37.000,35.321,'Europe/Istanbul'],['Samsun',41.280,36.336,'Europe/Istanbul'],['Sivas',39.750,37.015,'Europe/Istanbul'],['Mekke',21.389,39.858,'Asia/Riyadh'],['Medine',24.467,39.611,'Asia/Riyadh'],['Moskau',55.756,37.617,'Europe/Moscow'],['Kasan',55.796,49.106,'Europe/Moscow']];
const G=Object.assign({method:'Turkey',madhab:'shafi'},store.get(KEY+'-g',{}));
const saveG=()=>store.set(KEY+'-g',G);
const PRN=[['fajr','İmsak','Morgengebet'],['sunrise','Güneş','Sonnenaufgang'],['dhuhr','Öğle','Mittagsgebet'],['asr','İkindi','Nachmittagsgebet'],['maghrib','Akşam','Abendgebet'],['isha','Yatsı','Nachtgebet']];
const gTz=()=>G.tz||Intl.DateTimeFormat().resolvedOptions().timeZone;
function gDateIn(ms){const p={};new Intl.DateTimeFormat('en-US',{timeZone:gTz(),year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date(ms)).forEach(x=>{p[x.type]=x.value});return new Date(+p.year,+p.month-1,+p.day)}
function gCalc(date){const ad=window.adhan,c=new ad.Coordinates(G.lat,G.lng),p=(ad.CalculationMethod[G.method]||ad.CalculationMethod.Turkey)();
  p.madhab=G.madhab==='hanafi'?ad.Madhab.Hanafi:ad.Madhab.Shafi;p.highLatitudeRule=ad.HighLatitudeRule.recommended(c);return new ad.PrayerTimes(c,date,p)}
const gFmt=d=>d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:gTz()});
const gIn=ms=>{const m=Math.max(1,Math.round(ms/60000)),h=Math.floor(m/60);return 'in '+(h?h+' Std '+(m%60)+' Min':m+' Min')};
const HMON=['Muharram','Safar','Rabi al-awwal','Rabi al-achir','Dschumada al-ula','Dschumada al-achira','Radschab','Schaban','Ramadan','Schawwal','Dhul-Qada','Dhul-Hiddscha'];
function hijri(ms){try{const f=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'numeric',year:'numeric',timeZone:gTz()});
  if(!/^islamic/.test(f.resolvedOptions().calendar))return '';
  const p={};f.formatToParts(new Date(ms)).forEach(x=>{p[x.type]=x.value});
  const d=parseInt(p.day,10),m=parseInt(p.month,10),y=parseInt(p.year||p.relatedYear,10);
  if(!(d>=1&&d<=30&&m>=1&&m<=12&&y>1400&&y<1600))return '';
  return d+'. '+HMON[m-1]+' '+y+' n. H.'}catch(e){return ''}}
function gShow(){
  if(!$('gCity').options.length)$('gCity').innerHTML='<option value="">Stadt wählen …</option>'+CITIES.map((c,i)=>'<option value="'+i+'">'+esc(c[0])+'</option>').join('');
  $('gCity').value=G.city!=null?String(G.city):'';$('gMethod').value=G.method;$('gMadhab').value=G.madhab;
  $('gLoc').textContent=G.city==null&&G.lat!=null?'Standort aktualisieren':'Meinen Standort verwenden';
  const b=$('gBody');
  if(G.lat==null){$('gSub').textContent='Standort wählen';b.innerHTML='<p>Tippe auf <b>„Meinen Standort verwenden“</b> oder wähle oben eine Stadt. Dann siehst du hier die Gebetszeiten für heute.</p>';return}
  if(!window.adhan){b.innerHTML='<p class="err">Die Gebetszeiten konnten nicht geladen werden.</p>';return}
  const now=Date.now(),t=gCalc(gDateIn(now));
  let next=PRN.find(([k])=>t[k].getTime()>now),when;
  if(next)when=t[next[0]].getTime();else{const tm=gCalc(gDateIn(now+864e5));next=PRN[0];when=tm.fajr.getTime()}
  const name=G.city!=null?CITIES[G.city][0]:'Dein Standort';
  const hd=hijri(now),hij=hd?' · '+hd:'';
  $('gSub').textContent=name+' · '+new Date(now).toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long',timeZone:gTz()})+hij;
  b.innerHTML='<div class="gnext">Nächste Zeit: <b>'+next[1]+'</b> um <b>'+gFmt(new Date(when))+'</b> <span>('+gIn(when-now)+')</span></div><div class="ptimes">'+
    PRN.map(([k,tr,de])=>{const ms=t[k].getTime(),c=k===next[0]&&when===ms?' next':ms<now?' past':'';return '<div class="pt'+c+'"><span lang="tr">'+tr+'</span><b>'+gFmt(t[k])+'</b><small>'+de+'</small></div>'}).join('')+'</div>'+
    (G.city!=null&&G.tz!==Intl.DateTimeFormat().resolvedOptions().timeZone?'<p class="sub">Zeiten in Ortszeit von '+esc(name)+'.</p>':'');
}
$('gLoc').onclick=()=>{
  if(!navigator.geolocation){$('gBody').innerHTML='<p class="err">Dein Gerät kann den Standort nicht bestimmen. Bitte wähle oben eine Stadt.</p>';return}
  $('gLoc').disabled=true;$('gLoc').textContent='Standort wird bestimmt …';
  navigator.geolocation.getCurrentPosition(p=>{G.lat=+p.coords.latitude.toFixed(3);G.lng=+p.coords.longitude.toFixed(3);G.tz=Intl.DateTimeFormat().resolvedOptions().timeZone;G.city=null;saveG();$('gLoc').disabled=false;gShow()},
    e=>{$('gLoc').disabled=false;gShow();$('gBody').insertAdjacentHTML('afterbegin','<p class="err">'+(e.code===1?'Der Zugriff auf den Standort wurde nicht erlaubt. Du kannst ihn in den Einstellungen des Browsers erlauben oder oben eine Stadt wählen.':'Der Standort konnte nicht bestimmt werden. Bitte versuche es noch einmal oder wähle oben eine Stadt.')+'</p>')},
    {enableHighAccuracy:false,timeout:15000,maximumAge:36e5})};
$('gCity').onchange=e=>{const i=e.target.value;if(i==='')return;const c=CITIES[+i];Object.assign(G,{city:+i,lat:c[1],lng:c[2],tz:c[3]});saveG();gShow()};
$('gMethod').onchange=e=>{G.method=e.target.value;saveG();gShow()};
$('gMadhab').onchange=e=>{G.madhab=e.target.value;saveG();gShow()};
setInterval(()=>{if(lastView==='start'&&document.visibilityState==='visible')gShow()},30000);

// ---------- Start: Hadith des Tages ----------
const H_START='2026-12-19';
const BOOK_TR=["Vahyin Başlangıcı","İman","İlim","Abdest","Gusül","Hayız","Teyemmüm","Namaz","Namaz Vakitleri","Ezan","Cuma","Korku Namazı","İki Bayram","Vitir","Yağmur Duası","Güneş Tutulması","Kur'an Secdeleri","Namazı Kısaltma","Teheccüd","Mekke ve Medine Mescidlerinde Namaz","Namazda Yapılan İşler","Namazda Yanılma","Cenazeler","Zekât","Hac","Umre","Muhsar","Av Cezası","Medine'nin Faziletleri","Oruç","Teravih","Kadir Gecesi","İtikâf","Alışveriş","Selem","Şuf'a","Kiralama","Havâle","Kefâlet","Vekâlet","Ziraat","Su Paylaşımı","Borçlar","Davalar","Lukata","Zulümler","Ortaklık","Rehin","Köle Azadı","Mükâteb","Hibe","Şahitlikler","Sulh","Şartlar","Vasiyetler","Cihad","Humus","Cizye","Yaratılışın Başlangıcı","Peygamberler","Menâkıb","Sahabenin Faziletleri","Ensâr'ın Faziletleri","Gazveler","Tefsir","Kur'an'ın Faziletleri","Nikâh","Talâk","Nafakalar","Yiyecekler","Akîka","Av ve Kesim","Kurbanlar","İçecekler","Hastalar","Tıp","Elbise","Edep","İzin İsteme","Dualar","Rikâk","Kader","Yeminler ve Adaklar","Yemin Kefâreti","Ferâiz","Hudûd","Diyetler","Mürtedler","İkrah","Hileler","Rüya Tabiri","Fitneler","Ahkâm","Temenni","Haber-i Vâhid","Kitap ve Sünnete Sarılma","Tevhid"];
const BOOK_DE=["Beginn der Offenbarung","Glaube","Wissen","Gebetswaschung","Ganzkörperwaschung","Menstruation","Tayammum","Gebet","Gebetszeiten","Gebetsruf","Freitagsgebet","Gebet in Gefahr","Die zwei Feste","Witr-Gebet","Bittgebet um Regen","Finsternisse","Niederwerfung beim Koranlesen","Verkürzung des Gebets","Nachtgebet","Gebet in Mekka und Medina","Handlungen im Gebet","Vergesslichkeit im Gebet","Beerdigungen","Zakat","Hadsch","Umra","Verhinderte Pilger","Jagd während der Pilgerfahrt","Vorzüge Medinas","Fasten","Tarawih","Nacht der Bestimmung","I'tikaf","Handel","Vorauszahlung (Salam)","Vorkaufsrecht","Miete","Schuldübertragung","Bürgschaft","Vollmacht","Landwirtschaft","Wasserrechte","Darlehen","Streitigkeiten","Fundsachen","Unrecht","Partnerschaft","Pfand","Freilassung von Sklaven","Freikauf (Mukataba)","Geschenke","Zeugenaussagen","Versöhnung","Bedingungen","Testamente","Einsatz auf dem Weg Allahs","Ein Fünftel der Beute","Dschizya","Beginn der Schöpfung","Propheten","Vorzüge des Propheten","Gefährten des Propheten","Vorzüge der Ansar","Feldzüge","Koranauslegung","Vorzüge des Korans","Ehe","Scheidung","Unterhalt der Familie","Speisen","Aqiqa","Jagd und Schlachten","Opfertiere","Getränke","Kranke","Medizin","Kleidung","Gutes Benehmen","Um Erlaubnis bitten","Bittgebete","Herzerweichendes","Vorherbestimmung","Eide und Gelübde","Sühne für Eide","Erbrecht","Strafen","Blutgeld","Abtrünnige","Zwang","Listen","Traumdeutung","Prüfungen und Endzeit","Urteile","Wünsche","Nachrichten einzelner Personen","Festhalten an Koran und Sunna","Einheit Allahs"];
let hMeta=null,hDay=null;
const hToday=()=>days(H_START,today())+1;
async function hShow(d){
  hDay=d??hDay??hToday();if(hDay<1)hDay=1;
  const lg=P.hl||(P.lang==='en'||P.lang==='ru'?P.lang:'tr');
  ['tr','en','ru'].forEach(l=>$('hl-'+l).setAttribute('aria-pressed',l===lg));
  if(hDay>hToday())hDay=Math.max(1,hToday());
  $('hPrev').disabled=hDay<=1;$('hNext').disabled=hDay>=hToday();
  $('hInfo').textContent=hDay===hToday()?'Heute':'Hadith vom '+fmt(dateOf(H_START,hDay));
  try{
    if(!hMeta)hMeta=await getJSON('data/h/meta.json');
    const i=(hDay-1)%hMeta.n,arr=await getJSON('data/h/'+pad(Math.floor(i/100),3)+'.json'),x=arr[i%100];
    let tx=x[{tr:3,en:4,ru:5}[lg]],note='';
    if(!tx){tx=x[4]||x[3];note='<p class="sub">Für diesen Hadith gibt es keine Übersetzung in der gewählten Sprache. Hier steht eine andere.</p>'}
    const b=x[1]-1;
    $('hSub').textContent='Sahih al-Buhari, Nr. '+x[0]+(BOOK_TR[b]?' · '+BOOK_TR[b]+' ('+BOOK_DE[b]+')':'');
    $('hText').innerHTML=note+'<div class="hadith" lang="'+(x[{tr:3,en:4,ru:5}[lg]]?lg:'en')+'">'+tx.split(/\n+/).map(p=>'<p>'+esc(p)+'</p>').join('')+'</div>'+
      '<details class="har"><summary>Arabischer Text</summary><div class="arab">'+esc(x[2])+'</div></details>';
  }catch(e){$('hText').innerHTML='<div class="loading">Der Hadith konnte nicht geladen werden. Bitte prüfe die Verbindung.</div>'}
}
['tr','en','ru'].forEach(l=>$('hl-'+l).onclick=()=>{P.hl=l;savePrefs();hShow()});
$('hPrev').onclick=()=>hShow(hDay-1);$('hNext').onclick=()=>hShow(hDay+1);$('hToday').onclick=()=>hShow(hToday());

const VIEWS=['start','koran','cevsen','woerter','verwaltung','konto'];
let lastView='';
function route(){
  let v=VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):'start';
  if(v==='verwaltung'&&!(A&&A.is_host))v='start';
  if(!loggedIn())v='login';
  ['login',...VIEWS].forEach(x=>{$('v-'+x).hidden=x!==v;const y=$('v-'+x+'2');if(y)y.hidden=x!==v});
  document.querySelectorAll('nav.tabs a').forEach(a=>{if(a.getAttribute('href')==='#'+v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const first=v!==lastView;lastView=v;
  if(v==='login')showLogin();
  if(v==='start'){gShow();hShow(first?hToday():hDay)}
  if(v==='koran'){kStats();kShow(first&&!kView?Math.max(1,kToday()):kView)}
  if(v==='cevsen')cShow(cView);
  if(v==='woerter')wShow();
  if(v==='verwaltung')aShow();
  if(v==='konto')oShow();
}
let setupMode=false;
async function showLogin(){
  $('lErr').textContent='';
  try{const st=await api('lp_status');setupMode=!st.has_host}catch(e){$('lErr').textContent='Server nicht erreichbar: '+e.message}
  $('lTitle').textContent=setupMode?'Host einrichten':'Anmelden';
  $('lSub').textContent=setupMode?'Noch gibt es keinen Host. Lege jetzt deinen eigenen Zugang an. Damit verwaltest du später alle Benutzer.':'Mit dem Benutzernamen und Passwort, die du vom Host bekommen hast.';
  $('lPass2Row').hidden=!setupMode;$('lBtn').textContent=setupMode?'Host anlegen':'Anmelden';
  $('lPass').autocomplete=setupMode?'new-password':'current-password';
}

// ---------- Ereignisse ----------
const setMode=m=>{P.mode=m;savePrefs();modeBtns();kShow(kView)};
$('mAr').onclick=()=>setMode('ar');$('mBoth').onclick=()=>setMode('both');$('mWbw').onclick=()=>setMode('wbw');$('mTl').onclick=()=>setMode('tl');
['de','tr','en','ru'].forEach(l=>$('lg-'+l).onclick=()=>{P.lang=l;savePrefs();modeBtns();kShow(kView)});
$('kMushaf').onchange=e=>{P.mushaf=e.target.value;savePrefs();kShow(kView)};
const fs=d=>{P.fs=Math.min(48,Math.max(20,P.fs+d));savePrefs();document.documentElement.style.setProperty('--fs',P.fs+'px')};
$('fMinus').onclick=()=>fs(-3);$('fPlus').onclick=()=>fs(3);
const cfs=d=>{P.cfs=Math.min(44,Math.max(18,P.cfs+d));savePrefs();document.documentElement.style.setProperty('--cfs',P.cfs+'px')};
$('cMinus').onclick=()=>cfs(-3);$('cPlus').onclick=()=>cfs(3);
$('kPrev').onclick=()=>kShow(kView-1);$('kNext').onclick=()=>kShow(kView+1);$('kToday').onclick=()=>kShow(Math.max(1,kToday()));
$('kMark').onclick=kMark;
$('kGrid').onclick=e=>{const b=e.target.closest('.cell');if(b){kShow(+b.dataset.d);$('v-koran').scrollIntoView({behavior:smooth()})}};
$('cPrev').onclick=()=>cShow(cView-1);$('cNext').onclick=()=>cShow(cView+1);$('cToday').onclick=()=>cShow(Math.max(1,cToday()));
$('cMark').onclick=cMark;
$('cGrid').onclick=e=>{const b=e.target.closest('.day');if(b){cShow(+b.dataset.d);$('v-cevsen').scrollIntoView({behavior:smooth()})}};
$('cvA').onclick=()=>{P.cv.s='a';savePrefs();cShow(cView)};$('cvO').onclick=()=>{P.cv.s='o';savePrefs();cShow(cView)};$('cvM').onclick=()=>{P.cv.m=P.cv.m?0:1;savePrefs();cShow(cView)};
$('jB').onchange=async e=>{const b=+e.target.value,r=roundOf(Math.max(1,cView));await cShow((r-1)*20+Math.ceil(b/5));$('jB').value=b;const el=$('bab'+b);if(el)el.scrollIntoView({behavior:smooth(),block:'start'})};
$('jP').onchange=e=>kGoPage(+e.target.value);
$('jS').onchange=e=>{const x=+e.target.value;kGoPage(meta.sp[x-1],x)};
$('jJ').onchange=e=>{const j=+e.target.value;kGoPage(meta.j.indexOf(j)+1)};
document.addEventListener('click',e=>{const k=e.target.closest('[data-goto-k]'),c=e.target.closest('[data-goto-c]');if(k)kShow(+k.dataset.gotoK);if(c)cShow(+c.dataset.gotoC)});
$('wCard').onclick=e=>{const id=e.target.id;
  if(id==='wShow'){shown=true;wCardRender()}else if(id==='wYes')wAnswer(true);else if(id==='wNo')wAnswer(false);
  else if(id==='wMore'){S.w.log[today()]=(S.w.log[today()]||0)-5;queue=[];save();wShow()}};
$('v-woerter2').querySelector('details').ontoggle=()=>{if(voc)wList()};
$('lForm').onsubmit=async e=>{
  e.preventDefault();const u=$('lUser').value.trim().toLowerCase(),p=$('lPass').value;$('lErr').textContent='';
  if(setupMode&&p!==$('lPass2').value){$('lErr').textContent='Die Passwörter sind nicht gleich.';return}
  $('lBtn').disabled=true;
  try{const r=await api(setupMode?'lp_setup':'lp_login',{u,p});
    if(r&&r.error)throw new Error(r.error);
    A={token:r.token,is_host:r.is_host,username:u};store.set(KEY+'-auth',A);PL=PLAN_DEFAULT;$('lPass').value=$('lPass2').value='';
    S=norm(store.get(sKey(),{}));queue=[];renderTabs();await pull();location.hash='#start';route();
  }catch(err){$('lErr').textContent=err.message}
  $('lBtn').disabled=false;
};
$('aRefresh').onclick=aShow;
$('aBody').addEventListener('submit',e=>{e.preventDefault();const f=e.target;
  if(f.id==='aNew')aCreate(e);
  else if(f.id==='aPlan'){api('lp_admin_plan',{tok:A.token,k:$('aK').value,c:$('aC').value}).then(()=>{PL={k_start:$('aK').value,c_start:$('aC').value};store.set(KEY+'-plan',PL);renderToday();kView=Math.max(1,kToday());cView=Math.max(1,cToday());$('aPlanMsg').textContent='Plan gespeichert.'}).catch(err=>$('aPlanMsg').textContent=err.message)}
  else if(f.classList.contains('uform'))aUpdate(f)});
let delArm=null;
$('aBody').addEventListener('click',async e=>{const d=e.target.closest('[data-del]');if(!d)return;
  if(delArm!==d.dataset.del){delArm=d.dataset.del;d.textContent='Wirklich löschen? Nochmal tippen';return}
  try{await api('lp_admin_delete',{tok:A.token,uid:+d.dataset.del});delArm=null;aShow()}catch(err){d.closest('form').querySelector('.err').textContent=err.message}});
$('oBody').addEventListener('submit',async e=>{e.preventDefault();
  if(e.target.id==='oPlan'){PL={k_start:$('oK').value||today(),c_start:$('oC').value||today()};store.set(KEY+'-plan',PL);kView=Math.max(1,kToday());cView=Math.max(1,cToday());renderToday();oShow();return}
  try{await api('lp_password',{tok:A.token,old_p:$('oOld').value,new_p:$('oNew').value});$('oMsg').textContent='Passwort geändert.';$('oOld').value=$('oNew').value=''}catch(err){$('oMsg').textContent=err.message}});
$('oBody').addEventListener('click',async e=>{if(e.target.id!=='oOut')return;try{await api('lp_logout',{tok:A.token})}catch(err){}logoutLocal();location.hash='';});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-copy]');if(!b)return;
  try{await navigator.clipboard.writeText($(b.dataset.copy).textContent);b.textContent='Kopiert'}catch(err){const r=document.createRange();r.selectNodeContents($(b.dataset.copy));getSelection().removeAllRanges();getSelection().addRange(r);b.textContent='Markiert, bitte kopieren'}
  setTimeout(()=>b.textContent='Kopieren',2500)});
addEventListener('hashchange',route);

// ---------- Start ----------
modeBtns();
document.documentElement.style.setProperty('--fs',P.fs+'px');
document.documentElement.style.setProperty('--cfs',P.cfs+'px');
document.body.dataset.mushaf=P.mushaf;
kView=Math.max(1,kToday());cView=Math.max(1,cToday());
renderTabs();renderToday();route();pull();
let last=today();
setInterval(()=>{if(today()!==last){last=today();queue=[];hDay=null;kView=Math.max(1,kToday());cView=Math.max(1,cToday());renderToday();route()}},60000);
addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&A)pull()});
// ---------- Zeit auf der Seite zählen (sieht der Host) ----------
{let pend=0,last=Date.now(),act=Date.now(),who=null;const IDLE=15*60e3;
 ['pointerdown','keydown','scroll','touchstart','wheel'].forEach(e=>addEventListener(e,()=>{act=Date.now()},{passive:true,capture:true}));
 const tick=()=>{const n=Date.now(),dt=n-last;last=n;const u=A?A.username:null;if(u!==who){who=u;pend=0}if(document.visibilityState==='visible'&&A&&api&&n-act<IDLE&&dt>0&&dt<5000)pend+=dt};
 const flush=()=>{const sec=Math.floor(pend/1000);if(sec<1||!A)return;pend-=sec*1000;S.td=S.td||{};const dv=S.td[DEV]=S.td[DEV]||{},d=today();dv[d]=(dv[d]||0)+sec;save()};
 setInterval(tick,1000);setInterval(flush,60000);
 addEventListener('visibilitychange',()=>{tick();if(document.visibilityState==='hidden')flush();else{last=Date.now();act=Date.now()}});
 addEventListener('pagehide',()=>{tick();flush()});}
// ---------- Uhr: Zeit auf der Seite ----------
{const t0=Date.now(),el=$('clock');
 const tick=()=>{const s=Math.floor((Date.now()-t0)/1000),h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=s%60;
  el.textContent=(h?h+':'+pad(m):m)+':'+pad(x)};
 tick();setInterval(tick,1000)}
}
