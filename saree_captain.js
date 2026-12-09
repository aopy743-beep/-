<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>سريع كابتن</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@500;600;700&display=swap" rel="stylesheet">
<style>
:root{--ink:#0F172A;--org:#FF7A1A;--org2:#FFEBDB;--mint:#10B981;--bg:#F4F6FA;--mut:#64748B;--line:#E2E8F0;--red:#E11D48}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;overflow:hidden;font-family:"IBM Plex Sans Arabic",system-ui,sans-serif;color:var(--ink);background:#cbd5e1}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
#app{position:fixed;inset:0;max-width:520px;margin:auto;background:var(--bg);overflow:hidden}
#map{position:absolute;inset:0;z-index:1}
.f{position:absolute;z-index:500}
.glass{background:#fffffff0;backdrop-filter:blur(10px);box-shadow:0 8px 28px #0f172a26}
#top{top:max(12px,env(safe-area-inset-top));right:12px;left:12px;display:flex;gap:8px;align-items:center}
.av{width:48px;height:48px;border-radius:16px;display:grid;place-items:center;font-size:22px;background:var(--ink);color:#fff;flex:none}
#st{flex:1;border-radius:16px;padding:8px 14px;display:flex;align-items:center;gap:10px;height:48px;font-weight:700}
.dot{width:10px;height:10px;border-radius:50%;background:#94A3B8}.on .dot{background:var(--mint);box-shadow:0 0 0 5px #10B98133}
#inc{border-radius:16px;height:48px;padding:0 14px;font-weight:700;display:flex;flex-direction:column;justify-content:center;line-height:1.2;flex:none}
#inc small{color:var(--mut);font-size:11px;font-weight:500}
#chips{top:calc(max(12px,env(safe-area-inset-top)) + 60px);right:12px;left:12px;display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}
.ch{white-space:nowrap;border-radius:99px;padding:9px 14px;font-weight:600;font-size:14px;flex:none}
.ch.sel{background:var(--ink);color:#fff}
#loc{left:12px;bottom:calc(270px + env(safe-area-inset-bottom));width:48px;height:48px;border-radius:50%;font-size:22px}
#home{left:0;right:0;bottom:calc(66px + env(safe-area-inset-bottom));padding:0 12px;z-index:550}
.card{background:#fff;border-radius:24px;padding:18px 16px;box-shadow:0 -4px 30px #0f172a22}
#go{width:88px;height:88px;border-radius:50%;margin:-62px auto 8px;display:grid;place-items:center;background:var(--org);color:#fff;font-weight:700;font-size:20px;border:6px solid #fff;box-shadow:0 10px 24px #ff7a1a66}
.on #go{background:var(--ink);box-shadow:0 0 0 0 #10B981aa;animation:p 1.8s infinite}
@keyframes p{70%{box-shadow:0 0 0 18px #10B98100}}
@media(prefers-reduced-motion:reduce){.on #go{animation:none}}
.stats{display:flex;text-align:center}.stats div{flex:1;font-weight:700;font-size:20px}.stats small{display:block;color:var(--mut);font-size:12px;font-weight:500}
.stats div+div{border-right:1px solid var(--line)}
#nav{position:absolute;z-index:900;bottom:0;left:0;right:0;background:#fff;border-top:1px solid var(--line);display:flex;padding:6px 4px calc(6px + env(safe-area-inset-bottom))}
.nb{flex:1;display:flex;flex-direction:column;align-items:center;gap:1px;font-size:12px;font-weight:600;color:var(--mut);padding:4px}
.nb span:first-child{font-size:20px;padding:2px 16px;border-radius:99px}.nb.act{color:var(--ink)}.nb.act span:first-child{background:var(--org2)}
#page{position:absolute;z-index:800;inset:0 0 calc(62px + env(safe-area-inset-bottom)) 0;background:var(--bg);overflow-y:auto;padding:max(16px,env(safe-area-inset-top)) 14px 20px;display:none}
#page.show{display:block}
h2{margin:6px 2px 14px;font-size:22px}
.box{background:#fff;border-radius:20px;padding:14px;margin-bottom:12px}
.kv{display:flex;justify-content:space-between;align-items:center;padding:7px 0;font-weight:600}
.mut{color:var(--mut);font-size:13px}
.btn{background:var(--org);color:#fff;border-radius:16px;padding:14px;font-weight:700;font-size:16px;width:100%}
.btn.k{background:var(--ink)}.btn.l{background:#EEF2F7;color:var(--ink)}.btn.r{background:#FFE4EA;color:var(--red)}
.row{display:flex;gap:8px}
.bar{height:8px;border-radius:9px;background:var(--line);overflow:hidden;margin:8px 0}.bar i{display:block;height:100%;background:var(--org);border-radius:9px}
.chart{display:flex;align-items:flex-end;gap:8px;height:120px;margin:10px 0 4px}
.chart div{flex:1;text-align:center;font-size:11px;color:var(--mut)}.chart i{display:block;background:var(--org);border-radius:8px 8px 3px 3px;min-height:4px;margin-bottom:4px}
.tg{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--line);font-weight:600}
.sw{width:50px;height:28px;border-radius:99px;background:#CBD5E1;position:relative;transition:.2s;flex:none}
.sw::after{content:"";position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:.2s}
.sw.on{background:var(--mint)}.sw.on::after{right:25px}
.mi{display:flex;justify-content:space-between;width:100%;padding:15px 4px;font-weight:600;border-bottom:1px solid var(--line)}.mi.dis{opacity:.5}
#modal{position:absolute;z-index:1000;inset:0;background:#0f172a88;display:none;align-items:flex-end}
#modal.show{display:flex}
#mb{background:#fff;width:100%;max-height:86%;overflow-y:auto;border-radius:26px 26px 0 0;padding:20px 16px calc(20px + env(safe-area-inset-bottom))}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.chip{background:#EEF2F7;padding:10px 16px;border-radius:12px;font-weight:600}.chip.sel{background:var(--ink);color:#fff}
input,textarea{width:100%;padding:13px;border:1.5px solid var(--line);border-radius:14px;font:inherit;outline:0}
.rq{display:flex;gap:14px}
.ring{width:64px;height:64px;flex:none;position:relative;display:grid;place-items:center;font-weight:700;font-size:20px}
.ring svg{position:absolute;inset:0;transform:rotate(-90deg)}
.fare{font-size:30px;font-weight:700}
.tl{margin:12px 0;position:relative;padding-right:22px}
.tl::before{content:"";position:absolute;right:5px;top:10px;bottom:10px;border-right:2px dashed var(--line)}
.tl p{margin:0 0 12px;position:relative;font-weight:600}.tl p::before{content:"";position:absolute;right:-22px;top:6px;width:12px;height:12px;border-radius:50%;background:var(--org)}
.tl p:last-child::before{background:var(--ink);border-radius:3px}.tl small{display:block;color:var(--mut);font-weight:500}
.steps{display:flex;gap:6px;margin:10px 0}.steps i{flex:1;height:5px;border-radius:9px;background:var(--line)}.steps i.d{background:var(--mint)}
#toast{position:absolute;z-index:1100;top:80px;left:50%;transform:translate(-50%,-16px);background:var(--ink);color:#fff;padding:10px 18px;border-radius:14px;font-weight:600;opacity:0;pointer-events:none;transition:.25s;max-width:88%;text-align:center}
#toast.show{opacity:1;transform:translate(-50%,0)}
button:focus-visible{outline:3px solid var(--org);outline-offset:2px}
</style>
</head>
<body>
<div id="app">
<div id="map"></div>
<div class="f" id="top">
  <button class="av" id="avBtn" aria-label="حسابي">👤</button>
  <div class="glass" id="st"><span class="dot"></span><span id="stTx">غير متصل</span></div>
  <button class="glass" id="inc"><b id="incV">0</b><small>أرباح اليوم</small></button>
</div>
<div class="f" id="chips">
  <button class="glass ch" id="chDest">⭐ نقطة الوصول</button>
  <button class="glass ch" id="chGov">🛣️ بين المحافظات</button>
  <button class="glass ch" id="chSet">⚙️ إعدادات الرحلة</button>
</div>
<button class="f glass" id="loc" aria-label="موقعي">🎯</button>
<div class="f" id="home"></div>
<div id="page"></div>
<nav id="nav">
  <button class="nb act" data-p="home"><span>🏠</span><span>الرئيسية</span></button>
  <button class="nb" data-p="trips"><span>🧾</span><span>رحلاتي</span></button>
  <button class="nb" data-p="earn"><span>💰</span><span>الأرباح</span></button>
  <button class="nb" data-p="bonus"><span>🎁</span><span>الحوافز</span></button>
  <button class="nb" data-p="more"><span>☰</span><span>المزيد</span></button>
</nav>
<div id="modal"><div id="mb"></div></div>
<div id="toast"></div>
</div>

<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script>
(function(){
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const fmt=n=>Number(n).toLocaleString('en-US'),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KEY='cap2_state',FEE=.12,GOVS=['بغداد','البصرة','نينوى','أربيل','النجف','كربلاء','السليمانية','الأنبار','ديالى','كركوك','بابل','ذي قار'];
const AREAS=['المنصور','الكرادة','الجادرية','الأعظمية','زيونة','الكاظمية','اليرموك','الدورة','بغداد الجديدة','العلاوي'];
const D={balance:57750,limit:-10000,online:false,onMs:0,trips:[],gov:null,dest:null,claimed:[],profile:{name:'امير احسان علي',phone:'07764210063'},set:{cash:true,wallet:true,sound:true}};
let S=D;try{S=Object.assign({},D,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
let tt;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2300)};
const beep=()=>{if(!S.set.sound)return;try{const c=new(window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.frequency.value=880;g.gain.value=.2;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.3)}catch(e){}};

/* الخريطة */
const map=L.map('map',{zoomControl:false,attributionControl:false}).setView([33.3152,44.3661],15);
L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{maxZoom:19}).addTo(map);
let pos=[33.3152,44.3661],pick=false,dmk=null;
const me=L.marker(pos,{icon:L.divIcon({className:'',html:'<div style="font-size:30px;filter:drop-shadow(0 2px 3px #0006)">🚕</div>',iconSize:[34,34],iconAnchor:[17,17]})}).addTo(map);
const locate=c=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>{pos=[p.coords.latitude,p.coords.longitude];me.setLatLng(pos);if(c)map.setView(pos,16)},()=>toast('تعذر تحديد الموقع، فعّل الـ GPS'),{enableHighAccuracy:true,timeout:6000}):toast('المتصفح لا يدعم تحديد الموقع');
map.on('click',e=>{if(!pick)return;pick=false;S.dest=[+e.latlng.lat.toFixed(5),+e.latlng.lng.toFixed(5)];save();drawDest();toast('تم تحديد نقطة الوصول')});
function drawDest(){if(dmk){map.removeLayer(dmk);dmk=null}if(S.dest)dmk=L.marker(S.dest).addTo(map);$('#chDest').classList.toggle('sel',!!S.dest);$('#chDest').textContent=S.dest?'⭐ إلغاء نقطة الوصول':'⭐ نقطة الوصول';$('#chGov').classList.toggle('sel',!!S.gov);$('#chGov').textContent='🛣️ '+(S.gov?'إلى '+S.gov:'بين المحافظات')}
$('#chDest').onclick=()=>{if(S.dest){S.dest=null;save();drawDest();return toast('تم الإلغاء')}pick=true;go('home');toast('اضغط على الخريطة لتحديد الوجهة')};
$('#loc').onclick=()=>{map.setView(pos,16);locate(true)};

/* نوافذ */
const modal=(h,b)=>{$('#mb').innerHTML=h;$('#modal').classList.add('show');if(b)b($('#mb'))};
const closeM=()=>$('#modal').classList.remove('show');
$('#modal').onclick=e=>{if(e.target.id==='modal'&&!lock)closeM()};
let lock=false;

/* الحساب المالي */
const now=Date.now(),DAY=864e5;
const net=t=>t.fare-t.fee;
const today=()=>S.trips.filter(t=>now-t.ts<DAY||new Date(t.ts).toDateString()===new Date().toDateString());
function topup(){let a=25000;modal(`<h2>زيادة الحساب</h2><div class="mut">اختر المبلغ</div><div class="chips">${[10000,25000,50000,100000].map(v=>`<button class="chip ${v==a?'sel':''}" data-v="${v}">${fmt(v)}</button>`).join('')}</div><input id="tu" type="number" inputmode="numeric" placeholder="مبلغ آخر"><div class="row" style="margin-top:12px"><button class="btn" id="tg">تأكيد</button></div>`,b=>{
 b.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{a=+c.dataset.v;b.querySelectorAll('.chip').forEach(x=>x.classList.toggle('sel',x===c));$('#tu').value=''});
 $('#tg').onclick=()=>{const v=+$('#tu').value||a;if(v<1000)return toast('الحد الأدنى 1,000 د.ع');S.balance+=v;save();draw();closeM();toast('تمت إضافة '+fmt(v)+' د.ع');if(curP)go(curP)}})}
$('#inc').onclick=()=>go('earn');$('#avBtn').onclick=()=>go('more');

/* الطلبات */
let req=null,ct=null,active=null,rid=0,spawnT=null;
const jit=()=>[pos[0]+(Math.random()-.5)*.03,pos[1]+(Math.random()-.5)*.03];
function spawn(){if(!S.online||active||req||$('#modal').classList.contains('show'))return;
 let a=AREAS[Math.random()*10|0],b;do{b=AREAS[Math.random()*10|0]}while(a===b);
 const pay=Math.random()>.4?'نقداً':'المحفظة';if(pay==='نقداً'&&!S.set.cash||pay!=='نقداً'&&!S.set.wallet)return;
 CaptainApp.pushRequest({from:a,to:b,fare:(3+Math.random()*9|0)*1000,km:+(1+Math.random()*7).toFixed(1),min:3+Math.random()*9|0,pay,pickLL:jit(),dropLL:jit(),name:'زبون سريع',phone:'07700000000'})}
function showReq(){
 const r=req;let left=20;lock=true;
 const C=2*Math.PI*28;
 modal(`<div class="rq"><div class="ring"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="#E2E8F0" stroke-width="6"/><circle id="rc" cx="32" cy="32" r="28" fill="none" stroke="#FF7A1A" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg><span id="rn">20</span></div><div style="flex:1"><div class="mut">طلب جديد · ${r.pay}</div><div class="fare">${fmt(r.fare)} <small style="font-size:15px">د.ع</small></div></div></div>
 <div class="tl"><p>${esc(r.from)}<small>يبعد ${r.min} دقيقة</small></p><p>${esc(r.to)}<small>${r.km} كم</small></p></div>
 <div class="row"><button class="btn r" id="rj" style="flex:.6">رفض</button><button class="btn" id="ra">قبول الطلب</button></div>`,()=>{
  beep();
  ct=setInterval(()=>{left--;$('#rn').textContent=left;$('#rc').style.strokeDashoffset=C*(1-left/20);if(left<=0){dismiss();toast('انتهى وقت الطلب')}},1000);
  $('#rj').onclick=dismiss;$('#ra').onclick=()=>{const r0=req;dismiss(true);start(r0)}});
}
function dismiss(k){clearInterval(ct);lock=false;if(!k)req=null;closeM();if(k)req=null}
function start(r){active={r,step:0};draw();map.fitBounds([r.pickLL,r.dropLL],{padding:[60,60]});toast('تم قبول الطلب')}
const STEPS=['وصلت إلى الزبون','بدء الرحلة','إنهاء الرحلة'],LBL=['بالطريق إلى الزبون','بانتظار الزبون','الرحلة جارية'];
function finish(){const r=active.r,fee=Math.round(r.fare*FEE);
 S.balance+=r.pay==='نقداً'?-fee:r.fare-fee;S.trips.push({from:r.from,to:r.to,fare:r.fare,fee,pay:r.pay,ts:Date.now()});save();active=null;draw();
 lock=true;modal(`<h2 style="text-align:center">اكتملت الرحلة ✓</h2><div class="box"><div class="kv"><span>الأجرة</span><b>${fmt(r.fare)}</b></div><div class="kv"><span>عمولة التطبيق (12%)</span><b>-${fmt(fee)}</b></div><div class="kv"><span>صافي ربحك</span><b style="color:var(--mint)">${fmt(r.fare-fee)}</b></div></div>${r.pay==='نقداً'?'<div class="mut" style="text-align:center;margin-bottom:10px">استلم الأجرة نقداً من الزبون</div>':''}<button class="btn" id="ok">تم</button>`,()=>{$('#ok').onclick=()=>{lock=false;closeM()}})}

/* الرئيسية */
function draw(){
 const T=today(),earn=T.reduce((a,t)=>a+net(t),0),hrs=((S.onMs+(S.online&&S.since?Date.now()-S.since:0))/36e5).toFixed(1);
 $('#incV').textContent=fmt(earn);$('#app').classList.toggle('on',S.online);
 $('#st').classList.toggle('on',S.online);$('#stTx').textContent=active?'في رحلة':S.online?'متصل · تستقبل الطلبات':'غير متصل';
 $('#chips').style.display=active?'none':'flex';$('#loc').style.bottom=active?'300px':'290px';
 drawDest();
 if(active){const r=active.r;$('#home').innerHTML=`<div class="card"><div class="rq"><div style="flex:1"><div class="mut">${LBL[active.step]} · ${r.pay}</div><div class="fare">${fmt(r.fare)} <small style="font-size:15px">د.ع</small></div></div><a href="tel:${r.phone}" class="btn l" style="width:52px;padding:14px 0;text-align:center;text-decoration:none">📞</a></div><div class="steps">${[0,1,2].map(i=>`<i class="${i<active.step?'d':''}"></i>`).join('')}</div><div class="tl"><p>${esc(r.from)}</p><p>${esc(r.to)}</p></div><div class="row"><button class="btn l" id="tc" style="flex:.5">إلغاء</button><button class="btn l" id="tn" style="flex:.6">🧭 تنقل</button><button class="btn" id="tx">${STEPS[active.step]}</button></div></div>`;
  $('#tx').onclick=()=>{if(active.step<2){active.step++;draw()}else finish()};
  $('#tn').onclick=()=>{const p=active.step<1?r.pickLL:r.dropLL;window.open('https://www.google.com/maps/dir/?api=1&destination='+p[0]+','+p[1],'_blank','noopener')};
  $('#tc').onclick=()=>{lock=true;modal('<h2>إلغاء الرحلة؟</h2><p class="mut">كثرة الإلغاء تؤثر على تقييمك.</p><div class="row"><button class="btn l" id="n">تراجع</button><button class="btn r" id="y">نعم، إلغاء</button></div>',()=>{$('#n').onclick=()=>{lock=false;closeM()};$('#y').onclick=()=>{lock=false;active=null;closeM();draw();toast('تم إلغاء الرحلة')}})};
  return}
 $('#home').innerHTML=`<div class="card"><button id="go">${S.online?'إيقاف':'ابدأ'}</button><div class="stats"><div>${T.length}<small>رحلات</small></div><div>${fmt(earn)}<small>أرباح اليوم</small></div><div>${hrs}<small>ساعات</small></div></div></div>`;
 $('#go').onclick=toggle;
}
function toggle(){
 if(!S.online&&S.balance<=S.limit)return toast('رصيدك تحت الحد، زد رصيدك أولاً');
 S.online=!S.online;if(S.online)S.since=Date.now();else{S.onMs+=Date.now()-S.since;S.since=null}save();
 clearInterval(spawnT);if(S.online)spawnT=setInterval(spawn,10000);else{req=null}
 draw();toast(S.online?'أنت متصل الآن':'أنت غير متصل')}

/* الصفحات */
let curP='home';
function go(p){
 curP=p;$$('.nb').forEach(b=>b.classList.toggle('act',b.dataset.p===p));pick=pick&&p==='home';
 const pg=$('#page');if(p==='home'){pg.classList.remove('show');return}
 pg.classList.add('show');pg.scrollTop=0;pg.innerHTML=({trips,earn,bonus,more}[p])();bind(p)}
$$('.nb').forEach(b=>b.onclick=()=>go(b.dataset.p));
function trips(){return '<h2>رحلاتي</h2>'+(S.trips.length?S.trips.slice().reverse().map(t=>`<div class="box"><div class="kv"><b>${esc(t.from)} ← ${esc(t.to)}</b><b style="color:var(--mint)">${fmt(net(t))}</b></div><div class="mut">${new Date(t.ts).toLocaleString('ar-IQ')} · ${t.pay}</div></div>`).join('')+'<button class="btn r" id="clr">مسح السجل</button>':'<div class="box mut" style="text-align:center;padding:36px">لا توجد رحلات بعد. اضغط «ابدأ» في الرئيسية لاستقبال الطلبات.</div>')}
function earn(){
 const days=[...Array(7)].map((_,i)=>{const d=new Date(Date.now()-(6-i)*DAY);return{l:d.toLocaleDateString('ar-IQ',{weekday:'short'}),v:S.trips.filter(t=>new Date(t.ts).toDateString()===d.toDateString()).reduce((a,t)=>a+net(t),0)}});
 const mx=Math.max(1,...days.map(d=>d.v)),wk=days.reduce((a,d)=>a+d.v,0),fees=S.trips.reduce((a,t)=>a+t.fee,0);
 return `<h2>الأرباح</h2><div class="box"><div class="mut">آخر 7 أيام</div><div class="fare">${fmt(wk)} <small style="font-size:15px">د.ع</small></div><div class="chart">${days.map(d=>`<div><i style="height:${d.v/mx*100}px"></i>${d.l}</div>`).join('')}</div></div>
 <div class="box"><div class="kv"><span>رصيد الحساب</span><b style="color:var(--mint)">${fmt(S.balance)} د.ع</b></div><div class="bar"><i style="width:${Math.max(2,Math.min(100,(S.balance-S.limit)/160000*100))}%"></i></div><div class="kv mut"><span>الحد المتاح</span><span>${fmt(S.limit)}-</span></div><div class="kv"><span>إجمالي العمولة</span><b>${fmt(fees)}</b></div><button class="btn" id="tp">زيادة الحساب</button></div>`}
const GOALS=[{id:'a',n:5,b:5000,t:'أكمل 5 رحلات اليوم'},{id:'b',n:10,b:15000,t:'أكمل 10 رحلات اليوم'},{id:'c',n:20,b:40000,t:'أكمل 20 رحلة اليوم'}];
function bonus(){const n=today().length,dk=new Date().toDateString();return '<h2>الحوافز</h2>'+GOALS.map(g=>{const ok=n>=g.n,cl=S.claimed.includes(g.id+dk);return `<div class="box"><div class="kv"><b>${g.t}</b><b style="color:var(--org)">+${fmt(g.b)}</b></div><div class="bar"><i style="width:${Math.min(100,n/g.n*100)}%"></i></div><div class="kv mut"><span>${Math.min(n,g.n)} / ${g.n}</span>${ok?`<button class="chip ${cl?'':'sel'}" data-c="${g.id}" ${cl?'disabled':''}>${cl?'تم الاستلام':'استلام'}</button>`:'<span>قيد التقدم</span>'}</div></div>`}).join('')}
function more(){const tg=(k,l)=>`<div class="tg"><span>${l}</span><button class="sw ${S.set[k]?'on':''}" data-k="${k}" aria-label="${l}"></button></div>`;
 return `<div class="box" style="display:flex;gap:14px;align-items:center"><div class="av" style="width:60px;height:60px;font-size:28px">👤</div><div><b style="font-size:19px">${esc(S.profile.name)}</b><div class="mut">${esc(S.profile.phone)} · ⭐ 4.9</div></div></div>
 <div class="box">${tg('cash','قبول الدفع نقداً')}${tg('wallet','قبول الدفع بالمحفظة')}${tg('sound','تنبيه صوتي للطلبات')}</div>
 <div class="box"><button class="mi" id="mSup"><span>🎧 الدعم والمساعدة</span><span>‹</span></button><button class="mi dis"><span>⚙️ اعدادات الحساب</span><span>‹</span></button><button class="mi" id="mExit" style="border:0"><span>🏠 العودة إلى الرئيسية</span><span>‹</span></button></div><div class="mut" style="text-align:center">سريع كابتن · إصدار 4.0.0</div>`}
function bind(p){const q=s=>$('#page '+s);
 if(p==='trips'&&q('#clr'))q('#clr').onclick=()=>{S.trips=[];save();draw();go('trips');toast('تم مسح السجل')};
 if(p==='earn')q('#tp').onclick=topup;
 if(p==='bonus')$$('#page [data-c]').forEach(x=>x.onclick=()=>{const g=GOALS.find(z=>z.id===x.dataset.c);S.claimed.push(g.id+new Date().toDateString());S.balance+=g.b;save();go('bonus');toast('أُضيف '+fmt(g.b)+' د.ع إلى رصيدك')});
 if(p==='more'){$$('#page .sw').forEach(s=>s.onclick=()=>{S.set[s.dataset.k]=!S.set[s.dataset.k];s.classList.toggle('on');save()});
  q('#mSup').onclick=support;q('#mExit').onclick=()=>{go('home');CaptainApp.onExit()}}}
function support(){modal(`<h2>الدعم</h2><div class="row" style="flex-direction:column"><a class="btn k" style="text-align:center;text-decoration:none" href="tel:07700000000">📞 اتصال بالدعم</a><a class="btn" style="text-align:center;text-decoration:none;background:var(--mint)" target="_blank" rel="noopener" href="https://wa.me/9647700000000">💬 واتساب</a></div><div class="box" style="margin:14px 0 0;background:var(--bg)"><b>الإبلاغ عن مشكلة</b><textarea id="hp" rows="3" style="margin:8px 0" placeholder="اشرح المشكلة…"></textarea><button class="btn k" id="hs">إرسال</button></div>`,()=>{$('#hs').onclick=()=>{if(!$('#hp').value.trim())return toast('اكتب وصف المشكلة');closeM();toast('تم إرسال البلاغ')}})}

/* المحافظات والإعدادات من الرئيسية */
$('#chGov').onclick=()=>modal(`<h2>بين المحافظات</h2><div class="mut">اختر المحافظة التي تريد رحلات إليها</div><div class="chips">${GOVS.map(g=>`<button class="chip ${S.gov===g?'sel':''}" data-g="${g}">${g}</button>`).join('')}</div><button class="btn l" id="go0">إلغاء الاختيار</button>`,b=>{
 b.querySelectorAll('[data-g]').forEach(c=>c.onclick=()=>{S.gov=c.dataset.g;save();drawDest();closeM();toast('رحلات إلى '+S.gov)});$('#go0').onclick=()=>{S.gov=null;save();drawDest();closeM()}});
$('#chSet').onclick=()=>go('more');

/* واجهة الربط */
const CaptainApp=window.CaptainApp={
 onExit(){toast('العودة إلى الصفحة الرئيسية')},
 setProfile(p){Object.assign(S.profile,p);save()},
 pushRequest(r){if(req||active)return;r.id=++rid;req=r;showReq()}
};
draw();locate(true);if(S.online){S.since=Date.now();spawnT=setInterval(spawn,10000)}
})();
</script>
</body>
</html>
