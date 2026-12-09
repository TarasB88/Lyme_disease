const $=s=>document.querySelector(s);
const state={tab:"cases",data:{},year:"",community:"",charts:[],map:null,markers:null};
const tabs={cases:"Епідеміологічний огляд",incidence:"Захворюваність",indicators:"Індикаторні показники",activity:"Активність кліщів і біотопи",bites:"Присмоктування кліщів"};
const fmt=n=>n==null||!Number.isFinite(Number(n))?"—":Number(n).toLocaleString("uk-UA",{maximumFractionDigits:2});
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const yearOf=d=>d?String(d).slice(0,4):"";
const monthOf=d=>d?String(d).slice(0,7):"";
function chart(id,type,labels,datasets,options={}){const node=document.getElementById(id);if(!node||!window.Chart)return;state.charts.push(new Chart(node,{type,data:{labels,datasets:datasets.map((d,i)=>({borderWidth:2,tension:.25,fill:false,pointRadius:2,...d}))},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:datasets.length>1,position:"bottom",labels:{boxWidth:9,font:{size:9}}}},scales:{x:{ticks:{font:{size:9},maxRotation:0,autoSkip:true},grid:{display:false}},y:{beginAtZero:true,ticks:{font:{size:9}},grid:{color:"#edf1ee"}}},...options}}));}
function destroyCharts(){state.charts.forEach(c=>c.destroy());state.charts=[];}
function kpi(label,value,note=""){return `<div class="kpi"><span>${label}</span><strong>${fmt(value)}</strong><small>${note}</small></div>`;}
function card(title,id,subtitle=""){return `<article class="chart-card"><h4 class="chart-title">${title}</h4>${subtitle?`<p class="chart-subtitle">${subtitle}</p>`:""}<div class="chart-wrap"><canvas id="${id}"></canvas></div></article>`;}
function table(headers,rows){if(!rows.length)return '<div class="empty-note">Немає даних для відображення.</div>';return `<div class="table-wrap"><table class="summary-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v??"—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;}
function currentCases(){return (state.data.cases||[]).filter(r=>(!state.year||yearOf(r.date)===state.year)&&(!state.community||r.community===state.community));}
function renderCases(){
 const all=state.data.cases||[],rows=currentCases(),dated=rows.filter(r=>r.date),communities=[...new Set(rows.map(r=>r.community).filter(Boolean))];
 const months=new Map();dated.forEach(r=>{const m=monthOf(r.date);months.set(m,(months.get(m)||0)+1);});
 const byCommunity=new Map();rows.forEach(r=>{const k=r.community||"Не визначено";byCommunity.set(k,(byCommunity.get(k)||0)+1);});
 const ages={"0–17":0,"18–29":0,"30–44":0,"45–59":0,"60+":0,"Не вказано":0};rows.forEach(r=>{const a=Number(r.age);const k=!Number.isFinite(a)?"Не вказано":a<18?"0–17":a<30?"18–29":a<45?"30–44":a<60?"45–59":"60+";ages[k]++;});
 const lab=rows.filter(r=>r.labResult).length;
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.cases}</h3><p>Випадки з остаточним діагнозом «Хвороба Лайма». Відображаються лише знеособлені поля, придатні для агрегованого епідеміологічного аналізу.</p></div><span class="pill">Агреговані дані</span></div>
 <div class="kpi-grid">${kpi("Записів у вибірці",rows.length)}${kpi("Із визначеною датою",dated.length)}${kpi("Територіальних громад",communities.length)}${kpi("Із лабораторним результатом",lab)}</div>
 <div class="charts-grid">${card("Динаміка за місяцями","cases-month")}${card("Розподіл за громадами","cases-community")}${card("Вікова структура","cases-age")}${card("Лабораторний результат","cases-lab")}</div>
 <h4 class="table-title">Зведення за громадами</h4>${table(["Громада","Кількість"],[...byCommunity].sort((a,b)=>b[1]-a[1]).map(([k,v])=>[esc(k),fmt(v)]))}
 <p class="note">Кількість записів у реєстрі не слід автоматично трактувати як кількість підтверджених випадків за міжнародним визначенням. У цій панелі відбираються записи з остаточним діагнозом «Хвороба Лайма»; персональні ідентифікатори, адреси та дати народження не передаються в браузер.</p>`;
 destroyCharts();
 const sorted=[...months].sort((a,b)=>a[0].localeCompare(b[0]));
 chart("cases-month","line",sorted.map(x=>x[0]),[{label:"Випадки",data:sorted.map(x=>x[1]),borderColor:"#368467",backgroundColor:"#368467"}]);
 const comm=[...byCommunity].sort((a,b)=>b[1]-a[1]).slice(0,12);
 chart("cases-community","bar",comm.map(x=>x[0]),[{label:"Випадки",data:comm.map(x=>x[1]),backgroundColor:"#4d9476"}],{indexAxis:"y",plugins:{legend:{display:false}}});
 chart("cases-age","doughnut",Object.keys(ages),[{data:Object.values(ages),backgroundColor:["#4d9476","#76a99a","#e1b45d","#d58a61","#a65e56","#d8dfda"]}],{plugins:{legend:{position:"bottom"}}});
 const labCounts=new Map();rows.forEach(r=>{const k=r.labResult||"Не зазначено";labCounts.set(k,(labCounts.get(k)||0)+1);});
 const labTop=[...labCounts].sort((a,b)=>b[1]-a[1]).slice(0,8);
 chart("cases-lab","bar",labTop.map(x=>x[0]),[{data:labTop.map(x=>x[1]),backgroundColor:"#6b9d86"}],{indexAxis:"y",plugins:{legend:{display:false}}});
}
function renderIncidence(){
 const rows=(state.data.incidence||[]).filter(r=>!state.year||String(r.year)===state.year);
 const last=rows.at(-1),years=rows.map(r=>r.year);
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.incidence}</h3><p>Річна динаміка захворюваності в Україні та Тернопільській області, а також кількості досліджених кліщів і частки інфікованих.</p></div><span class="pill">Річні показники</span></div>
 <div class="kpi-grid">${kpi("Випадки в області · останній рік",last?.oblastCases)}${kpi("Показник в області на 100 тис.",last?.oblastRate)}${kpi("Випадки в Україні · останній рік",last?.ukraineCases)}${kpi("Досліджено кліщів · останній рік",last?.tickCount)}</div>
 <div class="charts-grid">${card("Зареєстровані випадки: Україна та область","inc-cases")}${card("Захворюваність на 100 тис. населення","inc-rate")}${card("Кількість досліджених кліщів","inc-ticks")}${card("Частка інфікованих кліщів, %","inc-infected")}</div>
 <h4 class="table-title">Річні значення джерела</h4>${table(["Рік","Україна: випадки","Україна: на 100 тис.","Область: випадки","Область: на 100 тис.","Досліджено кліщів","Інфіковані, %"],rows.map(r=>[r.year,fmt(r.ukraineCases),fmt(r.ukraineRate),fmt(r.oblastCases),fmt(r.oblastRate),fmt(r.tickCount),fmt(r.infectedTicksPct)]))}
 <p class="note">Річні значення відображаються без перерахунку вихідних показників. Відсоткова зміна чисельності досліджених кліщів і частки інфікованих кліщів — різні метрики; частку не слід ототожнювати з абсолютною кількістю.</p>`;
 destroyCharts();
 chart("inc-cases","line",years,[{label:"Україна",data:rows.map(r=>r.ukraineCases),borderColor:"#477b9b"},{label:"Тернопільська область",data:rows.map(r=>r.oblastCases),borderColor:"#3c8a68"}]);
 chart("inc-rate","line",years,[{label:"Україна",data:rows.map(r=>r.ukraineRate),borderColor:"#477b9b"},{label:"Тернопільська область",data:rows.map(r=>r.oblastRate),borderColor:"#3c8a68"}]);
 chart("inc-ticks","bar",years,[{label:"Досліджено кліщів",data:rows.map(r=>r.tickCount),backgroundColor:"#6b9d86"}],{plugins:{legend:{display:false}}});
 chart("inc-infected","line",years,[{label:"Інфіковані кліщі, %",data:rows.map(r=>r.infectedTicksPct),borderColor:"#c27b4f"}],{plugins:{legend:{display:false}}});
}
function renderIndicators(){
 const all=state.data.indicators||[],rows=all.filter(r=>(!state.year||String(r.year)===state.year));
 const groups=[...new Set(rows.map(r=>r.group))];
 const selected=groups.slice(0,8);
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.indicators}</h3><p>Структура, річна динаміка та абсолютні значення індикаторних показників із вихідного аркуша «Індикаторні».</p></div><span class="pill">${groups.length} груп показників</span></div>
 <div class="kpi-grid">${kpi("Рядків показників",rows.length)}${kpi("Груп показників",groups.length)}${kpi("Років у вибірці",new Set(rows.map(r=>r.year)).size)}${kpi("Унікальних показників",new Set(rows.map(r=>r.name)).size)}</div>
 <div class="charts-grid">${selected.map((g,i)=>card(esc(g),"indicator-"+i)).join("")}</div>
 <h4 class="table-title">Деталізація індикаторних показників</h4>${table(["Група","Показник","Рік","Кількість","Значення у джерелі","Одиниця"],rows.map(r=>[esc(r.group),esc(r.name),r.year,fmt(r.count),fmt(r.reportedValue),esc(r.unit)]))}
 <p class="note">Відсотки наведено без перерахунку з таблиці. Кожна група може мати власний знаменник; частки різних груп не порівнюються між собою. Показник на 100 тис. населення не є відсотком.</p>`;
 destroyCharts();
 selected.forEach((g,i)=>{const vals=rows.filter(r=>r.group===g);const years=[...new Set(vals.map(r=>r.year))].sort();const names=[...new Set(vals.map(r=>r.name))].slice(0,5);chart("indicator-"+i,"line",years,names.map((n,j)=>({label:n,data:years.map(y=>vals.find(r=>r.year===y&&r.name===n)?.count??null),borderColor:["#368467","#477b9b","#c27b4f","#8d78a8","#a4a34c"][j%5]})));});
}
function renderActivity(){
 const data=state.data.ticks||{activity:[]},bio=state.data.biotopes||[],activity=data.activity||[],mapped=bio.filter(r=>r.latitude!=null&&r.longitude!=null);
 const years=activity.map(r=>r.year);
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.activity}</h3><p>Початок і завершення сезонної активності, тривалість сезону та просторовий розподіл зареєстрованих біотопів.</p></div><span class="pill">${mapped.length} точок із координатами</span></div>
 <div class="kpi-grid">${kpi("Років спостереження",activity.length)}${kpi("Біотопів у реєстрі",bio.length)}${kpi("Біотопів із координатами",mapped.length)}${kpi("Громад у реєстрі",new Set(bio.map(r=>r.community).filter(Boolean)).size)}</div>
 <div class="charts-grid">${card("Тривалість сезону активності, днів","activity-duration")}${card("Початок і завершення сезону","activity-period")}</div>
 <section class="map-card"><h4>Інтерактивна карта біотопів кліщів</h4><div class="map-controls"><label><input type="checkbox" id="show-points" checked> Показати точки біотопів</label><label><input type="checkbox" id="cluster-toggle"> Кластеризація точок (групування)</label></div><div id="biotope-map" class="map"></div><p class="map-legend">Точки відображають записи з валідними координатами. Записи без координат зберігаються в загальному підрахунку та таблиці.</p></section>
 <h4 class="table-title">Річні показники активності</h4>${table(["Рік","Перша реєстрація","Остання реєстрація","Тривалість, днів"],activity.map(r=>[r.year,esc(r.firstAttackDate||"—"),esc(r.lastAttackDate||"—"),fmt(r.seasonDays)]))}
 <h4 class="table-title">Біотопи за громадами</h4>${table(["Назва біотопу","Тип","Населений пункт","Громада","Дата","Координати"],bio.map(r=>[esc(r.name),esc(r.habitat||"—"),esc(r.settlement||"—"),esc(r.community||"—"),esc(r.date||"—"),r.latitude!=null?`${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`:"—"]))}`;
 destroyCharts();
 chart("activity-duration","bar",activity.map(r=>r.year),[{label:"Тривалість, днів",data:activity.map(r=>r.seasonDays),backgroundColor:"#4d9476"}],{plugins:{legend:{display:false}}});
 chart("activity-period","bar",activity.map(r=>r.year),[{label:"Початок сезону (день року)",data:activity.map(r=>dateOrdinal(r.firstAttackDate)),backgroundColor:"#477b9b"},{label:"Завершення сезону (день року)",data:activity.map(r=>dateOrdinal(r.lastAttackDate)),backgroundColor:"#c27b4f"}]);
 initMap(mapped);
}
function dateOrdinal(v){if(!v)return null;const m=String(v).match(/(\d{1,2})[.\/-](\d{1,2})/);if(!m)return null;return Math.round((Date.UTC(2020,+m[2]-1,+m[1])-Date.UTC(2020,0,0))/86400000);}
function initMap(points){
 if(!window.L){setTimeout(()=>{if($("#biotope-map"))initMap(points);},400);return;}
 if(state.map){state.map.remove();state.map=null;}
 state.map=L.map("biotope-map").setView([49.45,25.6],8);
 L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:18,attribution:"© OpenStreetMap"}).addTo(state.map);
 fetch("/ternopil-reference.geojson").then(r=>r.ok?r.json():null).then(g=>{if(g)L.geoJSON(g,{style:{color:"#477b68",weight:1.2,fillColor:"#9bb9a6",fillOpacity:.05}}).addTo(state.map);}).catch(()=>{});
 state.markers=L.layerGroup().addTo(state.map);
 points.forEach(r=>L.circleMarker([r.latitude,r.longitude],{radius:5,color:"#1d624a",weight:1,fillColor:"#4d9476",fillOpacity:.8}).bindPopup(`<b>${esc(r.name)}</b><br>${esc(r.habitat||"")}<br>${esc(r.settlement||"")} · ${esc(r.community||"")}<br>${esc(r.date||"")}`).addTo(state.markers));
 $("#show-points")?.addEventListener("change",e=>{if(e.target.checked)state.map.addLayer(state.markers);else state.map.removeLayer(state.markers);});
 setTimeout(()=>state.map.invalidateSize(),100);
}
function renderBites(){
 const data=state.data.ticks||{bites:[],biteYears:[]},rows=data.bites||[],filtered=rows.filter(r=>!state.year||String(r.year)===state.year);
 const totals=data.biteYears||[];
 const byMonth=Array.from({length:12},(_,i)=>filtered.filter(r=>r.monthIndex===i).reduce((s,r)=>s+r.count,0));
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.bites}</h3><p>Місячна та річна динаміка звернень/повідомлень щодо присмоктування кліщів у Тернопільській області.</p></div><span class="pill">Звернення населення</span></div>
 <div class="kpi-grid">${kpi("Усього записів за вибраний рік",filtered.reduce((s,r)=>s+r.count,0))}${kpi("Років у джерелі",totals.length)}${kpi("Років із даними",new Set(filtered.map(r=>r.year)).size)}${kpi("Місяців у джерелі",new Set(filtered.map(r=>r.monthIndex)).size)}</div>
 <div class="charts-grid">${card("Річна кількість звернень","bites-years")}${card("Сезонний розподіл за місяцями","bites-months")}</div>
 <h4 class="table-title">Місячні значення</h4>${table(["Рік","Місяць","Кількість"],filtered.map(r=>[r.year,esc(r.month),fmt(r.count)]))}
 <p class="note">Цей розділ відображає звернення/повідомлення про присмоктування кліщів, а не кількість інфікованих кліщів і не кількість випадків хвороби Лайма.</p>`;
 destroyCharts();
 chart("bites-years","bar",totals.filter(r=>!state.year||String(r.year)===state.year).map(r=>r.year),[{label:"Звернення",data:totals.filter(r=>!state.year||String(r.year)===state.year).map(r=>r.total),backgroundColor:"#4d9476"}],{plugins:{legend:{display:false}}});
 chart("bites-months","bar",["Січ","Лют","Бер","Кві","Тра","Чер","Лип","Сер","Вер","Жов","Лис","Гру"],[{label:"Звернення",data:byMonth,backgroundColor:"#6b9d86"}],{plugins:{legend:{display:false}}});
}
function render(){state.charts.forEach(c=>c.destroy());state.charts=[];if(state.tab==="cases")renderCases();if(state.tab==="incidence")renderIncidence();if(state.tab==="indicators")renderIndicators();if(state.tab==="activity")renderActivity();if(state.tab==="bites")renderBites();}
function setFilters(){
 const years=new Set(),communities=new Set();
 (state.data.cases||[]).forEach(r=>{if(r.date)years.add(yearOf(r.date));if(r.community)communities.add(r.community);});
 [...(state.data.incidence||[]),...(state.data.indicators||[])].forEach(r=>years.add(String(r.year)));
 (state.data.ticks?.bites||[]).forEach(r=>years.add(String(r.year)));(state.data.ticks?.activity||[]).forEach(r=>years.add(String(r.year)));
 const ys=[...years].filter(Boolean).sort();
 $("#year-filter").innerHTML='<option value="">Усі роки</option>'+ys.map(y=>`<option value="${esc(y)}">${esc(y)}</option>`).join("");
 $("#community-filter").innerHTML='<option value="">Усі громади</option>'+[...communities].sort((a,b)=>a.localeCompare(b,"uk")).map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");
}
function exportData(){
 let rows=[],name=state.tab;
 if(name==="cases")rows=currentCases().map(r=>[r.date,r.age,r.district,r.community,r.labResult,r.residenceType]);
 if(name==="incidence")rows=(state.data.incidence||[]).filter(r=>!state.year||String(r.year)===state.year).map(r=>Object.values(r));
 if(name==="indicators")rows=(state.data.indicators||[]).filter(r=>!state.year||String(r.year)===state.year).map(r=>Object.values(r));
 if(name==="activity")rows=(state.data.ticks?.activity||[]).map(r=>Object.values(r));
 if(name==="bites")rows=(state.data.ticks?.bites||[]).filter(r=>!state.year||String(r.year)===state.year).map(r=>Object.values(r));
 const header={cases:["Дата","Вік","Район","Громада","Лабораторний результат","Тип місцевості"],incidence:["Рік","Населення України, тис.","Населення області","Випадки Україна","Показник Україна","Зміна Україна","Випадки область","Показник область","Зміна область","Досліджено кліщів","Зміна кліщів","Інфіковані кліщі, %","Зміна інфікованих, %"],indicators:["Група","Показник","Рік","Кількість","Значення","Одиниця"],activity:["Рік","Перший день сезону","Останній день сезону","Тривалість"],bites:["Рік","Місяць","Номер місяця","Кількість"]}[name];
 const csv=[header,...rows].map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
 const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="tick-watch-"+name+".csv";a.click();URL.revokeObjectURL(url);
}
async function load(){
 $("#connection-label").textContent="Завантаження даних";$("#connection").className="status";
 const names=["cases","indicators","incidence","ticks","biotopes"];
 const results=await Promise.allSettled(names.map(async n=>{const res=await fetch("/api/"+n,{cache:"no-store"});if(!res.ok)throw new Error(n+": HTTP "+res.status);return [n,(await res.json()).data];}));
 const errors=[];
 results.forEach((r,i)=>{if(r.status==="fulfilled")state.data[r.value[0]]=r.value[1];else errors.push(names[i]);});
 if(!state.data.cases)state.data.cases=[];if(!state.data.indicators)state.data.indicators=[];if(!state.data.incidence)state.data.incidence=[];if(!state.data.ticks)state.data.ticks={bites:[],biteYears:[],activity:[]};if(!state.data.biotopes)state.data.biotopes=[];
 setFilters();$("#connection").className="status "+(errors.length?"error":"ok");$("#connection-label").textContent=errors.length?"Часткове завантаження":"Дані синхронізовано";
 const now=new Date().toLocaleString("uk-UA");$("#sync-time").textContent=now;$("#updated-at").textContent=now;$("#year").textContent=new Date().getFullYear();
 render();
 if(errors.length)$("#data-content").insertAdjacentHTML("afterbegin",`<p class="note">Не вдалося завантажити джерела: ${errors.join(", ")}. Перевірте доступність Google Таблиць або повторіть оновлення.</p>`);
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{state.tab=b.dataset.tab;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));$("#year-filter").value="";state.year="";$("#community-filter").value="";state.community="";render();}));
$("#year-filter").addEventListener("change",e=>{state.year=e.target.value;render();});
$("#community-filter").addEventListener("change",e=>{state.community=e.target.value;render();});
$("#reset-filters").addEventListener("click",()=>{$("#year-filter").value="";$("#community-filter").value="";state.year="";state.community="";render();});
$("#refresh").addEventListener("click",load);$("#export").addEventListener("click",exportData);
$("#fullscreen").addEventListener("click",async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}});
load();
