const $=s=>document.querySelector(s);
const state={tab:"cases",data:{},year:"",district:"",community:"",month:"",age:"",charts:[],map:null,markers:null,geo:null,caseMapMode:"district",indicatorMode:"absolute",indicatorMetricSelections:{}};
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
function refreshCommunityOptions(){
 const values=[...new Set((state.data.cases||[]).filter(r=>!state.district||r.district===state.district).map(r=>r.community).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"uk"));
 $("#community-filter").innerHTML='<option value="">Усі громади</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");
 $("#community-filter").value=state.community;
}
function currentCases(){return (state.data.cases||[]).filter(r=>(!state.year||yearOf(r.date)===state.year)&&(!state.district||r.district===state.district)&&(!state.community||r.community===state.community)&&(!state.month||r.date?.slice(5,7)===state.month)&&(!state.age||ageGroup(r.age)===state.age));}
function ageGroup(age){if(age==null||!Number.isFinite(Number(age)))return "";const n=Number(age);return n<18?"0-17":n<40?"18-39":n<60?"40-59":"60+";}
async function renderCaseMap(all){
 const host=$("#case-map-svg");if(!host)return;
 if(!state.geo){try{const res=await fetch("/ternopil-reference.geojson");if(!res.ok)throw new Error();state.geo=await res.json();}catch{host.innerHTML='<div class="empty-note">Не вдалося завантажити геометрію районів і громад.</div>';return;}}
 if(!$("#case-map-svg"))return;
 const mode=state.caseMapMode,features=(state.geo.features||[]).filter(f=>f.properties?.kind===mode);
 const mapRows=all.filter(r=>(!state.year||yearOf(r.date)===state.year)&&(!state.month||r.date?.slice(5,7)===state.month)&&(!state.age||ageGroup(r.age)===state.age));
 const counts=new Map(),keyFor=v=>communityKey(v);
 mapRows.forEach(r=>{const name=mode==="district"?r.district:r.community;if(name){const k=keyFor(name);counts.set(k,(counts.get(k)||0)+1);}});
 const max=Math.max(1,...counts.values()),W=760,H=520,coords=features.flatMap(f=>{const c=f.geometry?.coordinates||[];return (f.geometry?.type==="Polygon"?c:[].concat(...c)).flatMap(r=>Array.isArray(r)?r:[]);});
 if(!coords.length){host.innerHTML='<div class="empty-note">Геометрія для карти відсутня.</div>';return;}
 const xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),k=Math.cos((y0+y1)/2*Math.PI/180),scale=Math.min((W-28)/((x1-x0)*k),(H-28)/(y1-y0)),ox=(W-(x1-x0)*k*scale)/2,oy=(H-(y1-y0)*scale)/2,px=x=>ox+(x-x0)*k*scale,py=y=>oy+(y1-y)*scale;
 const color=n=>n<=0?"#eef2ef":densityColors[Math.min(5,Math.max(1,Math.ceil(Math.sqrt(n/max)*5)))];
 const shapes=features.map(f=>{const polys=f.geometry?.type==="Polygon"?[f.geometry.coordinates]:f.geometry?.coordinates||[],d=polys.map(poly=>poly.map(r=>r.map((p,i)=>(i?"L":"M")+px(p[0]).toFixed(1)+","+py(p[1]).toFixed(1)).join("")+"Z").join(" ")).join(" "),ring=polys[0]?.[0]||[],cx=ring.reduce((n,p)=>n+p[0],0)/(ring.length||1),cy=ring.reduce((n,p)=>n+p[1],0)/(ring.length||1),name=f.properties?.name||f.properties?.key||"Територія",key=keyFor(f.properties?.key||name),n=counts.get(key)||0;return{name,key,n,d,cx:px(cx),cy:py(cy)};});
 const selected=mode==="district"?state.district:state.community;
 host.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Карта ${mode==="district"?"районів":"громад"} Тернопільської області">${shapes.map(s=>`<g class="case-map-shape" data-key="${esc(s.key)}" data-name="${esc(s.name)}"><path d="${s.d}" fill="${color(s.n)}" stroke="${selected&&keyFor(selected)===s.key?"#1c3b31":"#87978e"}" stroke-width="${selected&&keyFor(selected)===s.key?3:1.1}"><title>${esc(s.name)}: ${fmt(s.n)} випадків</title></path>${mode==="district"?`<text x="${s.cx}" y="${s.cy-6}" text-anchor="middle">${esc(s.name.replace(/ район$/,""))}</text><text x="${s.cx}" y="${s.cy+12}" text-anchor="middle" class="case-map-count">${fmt(s.n)}</text>`:s.n>0?`<text x="${s.cx}" y="${s.cy}" text-anchor="middle" class="case-map-count">${fmt(s.n)}</text>`:""}</g>`).join("")}</svg>`;
 host.querySelectorAll(".case-map-shape").forEach(el=>el.addEventListener("click",()=>{const key=el.dataset.key;const hit=features.find(f=>keyFor(f.properties?.key||f.properties?.name||"")===key);if(!hit)return;const name=hit.properties?.name||hit.properties?.key||"";if(mode==="district"){const district=(state.data.cases||[]).find(r=>keyFor(r.district||"")===key)?.district||name;state.district=state.district===district?"":district;state.community="";$("#district-filter").value=state.district;$("#community-filter").value="";}else{const community=(state.data.cases||[]).find(r=>keyFor(r.community||"")===key)?.community||name;state.community=state.community===community?"":community;if(state.community){state.district=(state.data.cases||[]).find(r=>r.community===state.community)?.district||"";}$("#community-filter").value=state.community;$("#district-filter").value=state.district;}render();}));
 $("#case-map-districts").classList.toggle("active",mode==="district");$("#case-map-communities").classList.toggle("active",mode==="community");
 $("#case-map-districts").onclick=()=>{state.caseMapMode="district";renderCaseMap(all);};$("#case-map-communities").onclick=()=>{state.caseMapMode="community";renderCaseMap(all);};
}
function renderEpiBrief(all,selected){
 const dated=all.filter(r=>r.date).sort((a,b)=>a.date.localeCompare(b.date));
 const last=dated.at(-1),lastMonth=last?monthOf(last.date):null;
 if(!lastMonth){$("#epi-brief-content").innerHTML='<p>Недостатньо датованих записів для автоматичного аналізу.</p>';return;}
 const selectedYear=state.year?Number(state.year):Number(lastMonth.slice(0,4)),latestYear=Number(lastMonth.slice(0,4));
 const currentYearRows=all.filter(r=>r.date&&Number(r.date.slice(0,4))===selectedYear&&(!state.month||r.date.slice(5,7)===state.month));
 const monthSet=state.month?new Set([state.month]):selectedYear===latestYear?new Set(dated.filter(r=>r.date.startsWith(String(selectedYear))).map(r=>r.date.slice(5,7))):null;
 const prev=all.filter(r=>r.date&&Number(r.date.slice(0,4))===selectedYear-1&&(!monthSet||monthSet.has(r.date.slice(5,7))));
 const yoy=prev.length?((currentYearRows.length-prev.length)/prev.length*100):null;
 const monthly=new Map();dated.forEach(r=>{const m=monthOf(r.date);monthly.set(m,(monthly.get(m)||0)+1);});
 const months=[...monthly.keys()].sort(),current=state.month?String(selectedYear)+"-"+state.month:months.filter(m=>m.startsWith(String(selectedYear))).at(-1),prevMonth=current?addMonth(current,-1):null;
 const currCount=current?monthly.get(current):0,prevCount=prevMonth?monthly.get(prevMonth):0;
 const last12=current?Array.from({length:12},(_,i)=>{const d=new Date(Number(current.slice(0,4)),Number(current.slice(5,7))-1-(11-i),1);return (monthly.get(d.toISOString().slice(0,7))||0);}):[];
 const slope=regressionSlope(last12);
 const byCommunity=new Map();selected.forEach(r=>{if(r.community)byCommunity.set(r.community,(byCommunity.get(r.community)||0)+1);});
 const top=[...byCommunity].sort((a,b)=>b[1]-a[1]).slice(0,3);
 const ageGroups=[{name:"0–17",min:0,max:17},{name:"18–39",min:18,max:39},{name:"40–59",min:40,max:59},{name:"60+",min:60,max:200}].map(g=>({...g,n:selected.filter(r=>r.age!=null&&r.age>=g.min&&r.age<=g.max).length})).sort((a,b)=>b.n-a.n);
 const pct=n=>n==null?"не розраховано":(n>0?"+":"")+n.toFixed(1).replace(".",",")+"%";
 const lines=[
  `<p><b>Період аналізу:</b> ${selectedYear}. У вибірці ${fmt(selected.length)} записів із остаточним діагнозом «Хвороба Лайма».</p>`,
  `<p><b>Рік до року:</b> ${prev.length?(` ${fmt(currentYearRows.length)} проти ${fmt(prev.length)} за ${selectedYear-1} рік — ${pct(yoy)}.`):"немає повної бази для порівняння з попереднім роком."} ${selectedYear===latestYear?"Для неповного року порівняння обмежене місяцями, наявними у поточному наборі.":""}</p>`,
  `<p><b>Останній місяць у джерелі:</b> ${current||"—"} — ${fmt(currCount)} випадків; попередній місяць — ${fmt(prevCount)}. ${prevCount?("Зміна: "+pct((currCount-prevCount)/prevCount*100)+"."):"Відсоткову зміну не розраховано через відсутню або нульову базу."}</p>`,
  `<p><b>Короткостроковий тренд:</b> ${slope==null?"недостатньо даних для оцінювання.":(slope>0?"зростання":slope<0?"зниження":"стабільність")+ " за останні 12 місяців; лінійний нахил "+(slope>0?"+":"")+fmt(slope)+" випадку/місяць."}</p>`,
  `<p><b>Територіальна структура:</b> ${top.length?top.map(([n,v])=>esc(n)+" — "+fmt(v)).join("; "):"територіальні дані не заповнені."}</p>`,
  `<p><b>Вікова структура:</b> ${ageGroups[0]?.n?("найчисельніша група "+ageGroups[0].name+" років — "+fmt(ageGroups[0].n)+" випадків."):"недостатньо заповнених даних про вік."}</p>`,
  `<p class="muted">Це описова аналітика реєстру. Кількість записів не є показником захворюваності на 100 тис. населення; тренд не слід трактувати як причинний зв’язок або офіційний прогноз.</p>`
 ];
 $("#epi-brief-content").innerHTML=lines.join("");
}
function addMonth(ym,offset){const d=new Date(Number(ym.slice(0,4)),Number(ym.slice(5,7))-1+offset,1);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");}
function regressionSlope(values,years=values.map((_,i)=>i)){if(values.length<3||values.length!==years.length)return null;const mx=years.reduce((a,b)=>a+b,0)/years.length,my=values.reduce((a,b)=>a+b,0)/values.length;const den=years.reduce((a,x)=>a+(x-mx)**2,0);return den?values.reduce((a,y,i)=>a+(years[i]-mx)*(y-my),0)/den:null;}
function seasonalForecast(rows,horizon=6){
 const counts=new Map();rows.forEach(r=>{if(r.date){const m=monthOf(r.date);counts.set(m,(counts.get(m)||0)+1);}});
 const last=[...counts.keys()].sort().at(-1);if(!last)return[];
 const firstYear=Math.min(...[...counts.keys()].map(m=>Number(m.slice(0,4)))),out=[];
 for(let k=1;k<=horizon;k++){const ym=addMonth(last,k),y=Number(ym.slice(0,4)),mm=ym.slice(5,7),hist=[];
  for(let yy=firstYear;yy<y;yy++){const key=yy+"-"+mm;if(key<=last)hist.push(counts.get(key)||0);}
  if(hist.length<2)continue;
  const mean=hist.reduce((a,b)=>a+b,0)/hist.length,variance=hist.reduce((a,b)=>a+(b-mean)**2,0)/(hist.length-1),se=Math.sqrt(mean+variance);
  out.push({month:ym,forecast:+mean.toFixed(1),lo:+Math.max(0,mean-1.96*se).toFixed(1),hi:+(mean+1.96*se).toFixed(1)});
 }
 return out;
}
function linearProjection(rows,field,target,window){const points=rows.filter(r=>r[field]!=null&&Number.isFinite(r[field])).sort((a,b)=>a.year-b.year).slice(-window);if(points.length<(window===15?5:3))return null;const slope=regressionSlope(points.map(r=>r[field]),points.map(r=>r.year));if(slope==null)return null;const mx=points.reduce((a,r)=>a+r.year,0)/points.length,my=points.reduce((a,r)=>a+r[field],0)/points.length;const value=Math.max(0,my+slope*(target-mx));return field.toLowerCase().includes("cases")?Math.round(value):value;}
function renderIncidenceTrend(data){
 const usable=(field)=>data.filter(r=>r[field]!=null&&Number.isFinite(r[field])).sort((a,b)=>a.year-b.year);
 const change=(first,last)=>{if(first==null||last==null)return"недостатньо даних";if(first===0)return"базове значення дорівнює нулю";if(last===first)return"без змін";return last>first?`збільшення у ${fmt(last/first)} раза`:`зменшення у ${fmt(first/last)} раза`;};
 const lines=[];
 for(const [field,label] of [["oblastCases","Кількість випадків у Тернопільській області"],["ukraineCases","Кількість випадків в Україні"],["oblastRate","Захворюваність в області на 100 тис."],["ukraineRate","Захворюваність в Україні на 100 тис."],["tickCount","Досліджено кліщів"]]){
  const rows=usable(field);if(rows.length>1)lines.push(`<p><b>${label} (${rows[0].year}–${rows.at(-1).year}):</b> ${change(rows[0][field],rows.at(-1)[field])} (${fmt(rows[0][field])} → ${fmt(rows.at(-1)[field])}).</p>`);
 }
 const shares=usable("infectedTicksPct");if(shares.length>1){const diff=shares.at(-1).infectedTicksPct-shares[0].infectedTicksPct;lines.push(`<p><b>Частка інфікованих кліщів (${shares[0].year}–${shares.at(-1).year}):</b> ${diff>0?"збільшення":diff<0?"зменшення":"без змін"} на ${fmt(Math.abs(diff))} відсоткового пункта (${fmt(shares[0].infectedTicksPct)}% → ${fmt(shares.at(-1).infectedTicksPct)}%).</p>`);}
 const latest=[...data].reverse().find(r=>r.oblastRate!=null&&r.ukraineRate!=null&&r.ukraineRate!==0);if(latest){const ratio=latest.oblastRate/latest.ukraineRate,diff=latest.oblastRate-latest.ukraineRate;lines.push(`<p><b>Порівняння з Україною у ${latest.year} році:</b> обласний показник ${ratio>=1?"у "+fmt(ratio)+" раза вищий":"становить "+fmt(ratio*100)+"% від загальноукраїнського"}; абсолютна різниця — ${diff>0?"+":""}${fmt(diff)} на 100 тис. населення.</p>`);}
 $("#incidence-trends").innerHTML=lines.length?lines.join(""):'<p>Недостатньо річних значень для оцінки довгострокової динаміки.</p>';
}
function renderIncidenceForecast(all,window){
 const valid=all.filter(r=>[r.ukraineCases,r.ukraineRate,r.oblastCases,r.oblastRate].some(v=>v!=null)).sort((a,b)=>a.year-b.year),base=valid.at(-1)?.year;
 if(!base){$("#incidence-forecast-table").innerHTML='<p class="muted">Немає даних для розрахунку проєкції.</p>';return;}
 const fields=[["ukraineCases","Випадки Україна"],["oblastCases","Випадки область"],["ukraineRate","На 100 тис. — Україна"],["oblastRate","На 100 тис. — область"]];
 const rows=[1,2,3].map(k=>[base+k,...fields.map(([f])=>linearProjection(valid,f,base+k,window))]);
 $("#incidence-forecast-table").innerHTML=table(["Рік",...fields.map(x=>x[1])],rows.map(r=>r.map((v,i)=>i?fmt(v):v)))+`<p class="muted">Метод: лінійна регресія за ${window} останніми доступними спостереженнями (мінімум ${window===15?5:3}). Прогноз не враховує зміни діагностики, реєстрації, чисельності населення та інших чинників.</p>`;
}
function renderCases(){
 const all=state.data.cases||[],rows=currentCases(),dated=rows.filter(r=>r.date),communities=[...new Set(rows.map(r=>r.community).filter(Boolean))];
 const months=new Map();dated.forEach(r=>{const m=monthOf(r.date);months.set(m,(months.get(m)||0)+1);});
 const byCommunity=new Map();rows.forEach(r=>{const k=r.community||"Не визначено";byCommunity.set(k,(byCommunity.get(k)||0)+1);});
 const ages={"0–17":0,"18–39":0,"40–59":0,"60+":0,"Не вказано":0};rows.forEach(r=>{const a=Number(r.age);const k=!Number.isFinite(a)?"Не вказано":a<18?"0–17":a<40?"18–39":a<60?"40–59":"60+";ages[k]++;});
 const lab=rows.filter(r=>r.labResult).length;
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.cases}</h3><p>Випадки з остаточним діагнозом «Хвороба Лайма». Відображаються лише знеособлені поля, придатні для агрегованого епідеміологічного аналізу.</p></div><span class="pill">Агреговані дані</span></div>
 <div class="kpi-grid">${kpi("Записів у вибірці",rows.length)}${kpi("Із визначеною датою",dated.length)}${kpi("Територіальних громад",communities.length)}${kpi("Із лабораторним результатом",lab)}</div>
 <section class="chart-card epi-brief"><h4 class="chart-title">Автоматичний епідеміологічний аналіз</h4><div id="epi-brief-content" class="brief-content"></div></section><section class="chart-card case-map-card"><div class="case-map-heading"><h4 class="chart-title">Карта районів і територіальних громад</h4><div><button class="map-action active" id="case-map-districts" type="button">Райони</button><button class="map-action" id="case-map-communities" type="button">Громади</button></div></div><div id="case-map-svg" class="case-map-svg"></div><div class="map-legend">Кількість випадків: 0 <span class="density-scale"></span> більше</div><p class="map-legend">Натисніть на район або громаду, щоб застосувати фільтр. Колір відображає кількість випадків у межах активних фільтрів року, місяця та віку.</p></section>
 <div class="charts-grid">${card("Динаміка за місяцями","cases-month")}${card("Сезонний прогноз на 6 місяців","cases-forecast")}${card("Розподіл за громадами","cases-community")}${card("Вікова структура","cases-age")}${card("Лабораторний результат","cases-lab")}</div>
 <h4 class="table-title">Зведення за громадами</h4>${table(["Громада","Кількість"],[...byCommunity].sort((a,b)=>b[1]-a[1]).map(([k,v])=>[esc(k),fmt(v)]))}
 <p class="note">Кількість записів у реєстрі не слід автоматично трактувати як кількість підтверджених випадків за міжнародним визначенням. У цій панелі відбираються записи з остаточним діагнозом «Хвороба Лайма»; персональні ідентифікатори, адреси та дати народження не передаються в браузер.</p>`;
 destroyCharts();
 const epiScope=all.filter(r=>(!state.district||r.district===state.district)&&(!state.community||r.community===state.community)&&(!state.age||ageGroup(r.age)===state.age));renderEpiBrief(epiScope,rows);
 renderCaseMap(all);
 const sorted=[...months].sort((a,b)=>a[0].localeCompare(b[0]));
 chart("cases-month","line",sorted.map(x=>x[0]),[{label:"Випадки",data:sorted.map(x=>x[1]),borderColor:"#368467",backgroundColor:"#368467"}]);
 const forecast=seasonalForecast(epiScope);
 const actual=epiScope.filter(r=>r.date).reduce((m,r)=>{const k=monthOf(r.date);m.set(k,(m.get(k)||0)+1);return m;},new Map());
 const fLabels=[...new Set([...actual.keys(),...forecast.map(x=>x.month)])].sort();
 chart("cases-forecast","line",fLabels,[{label:"Фактичні випадки",data:fLabels.map(x=>actual.has(x)?actual.get(x):null),borderColor:"#368467"},{label:"Очікуване значення",data:fLabels.map(x=>forecast.find(v=>v.month===x)?.forecast??null),borderColor:"#c27b4f",borderDash:[5,4]},{label:"Верхня межа 95%",data:fLabels.map(x=>forecast.find(v=>v.month===x)?.hi??null),borderColor:"#d7b18f",borderDash:[2,3],pointRadius:0},{label:"Нижня межа 95%",data:fLabels.map(x=>forecast.find(v=>v.month===x)?.lo??null),borderColor:"#d7b18f",borderDash:[2,3],pointRadius:0}]);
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
 <section class="chart-card"><h4 class="chart-title">Довгострокова динаміка</h4><div id="incidence-trends" class="brief-content"></div></section>
 <section class="chart-card"><div class="forecast-heading"><div><h4 class="chart-title">Лінійна проєкція на 3 роки</h4><p class="chart-subtitle">Окрема екстраполяція кількості випадків і показника на 100 тис. населення; не є офіційним прогнозом.</p></div><select id="forecast-window" aria-label="Період для тренду"><option value="5">Останні 5 років</option><option value="15">Останні 15 років</option></select></div><div id="incidence-forecast-table"></div></section>
 <div class="charts-grid">${card("Зареєстровані випадки: Україна та область","inc-cases")}${card("Захворюваність на 100 тис. населення","inc-rate")}${card("Кількість досліджених кліщів","inc-ticks")}${card("Частка інфікованих кліщів, %","inc-infected")}</div>
 <h4 class="table-title">Річні значення джерела</h4>${table(["Рік","Україна: випадки","Україна: на 100 тис.","Область: випадки","Область: на 100 тис.","Досліджено кліщів","Інфіковані, %"],rows.map(r=>[r.year,fmt(r.ukraineCases),fmt(r.ukraineRate),fmt(r.oblastCases),fmt(r.oblastRate),fmt(r.tickCount),fmt(r.infectedTicksPct)]))}
 <p class="note">Річні значення відображаються без перерахунку вихідних показників. Відсоткова зміна чисельності досліджених кліщів і частки інфікованих кліщів — різні метрики; частку не слід ототожнювати з абсолютною кількістю.</p>`;
 destroyCharts();
 renderIncidenceTrend(state.data.incidence||[]);
 renderIncidenceForecast(state.data.incidence||[],5);
 $("#forecast-window")?.addEventListener("change",e=>renderIncidenceForecast(state.data.incidence||[],Number(e.target.value)));
 chart("inc-cases","line",years,[{label:"Україна",data:rows.map(r=>r.ukraineCases),borderColor:"#477b9b"},{label:"Тернопільська область",data:rows.map(r=>r.oblastCases),borderColor:"#3c8a68"}]);
 chart("inc-rate","line",years,[{label:"Україна",data:rows.map(r=>r.ukraineRate),borderColor:"#477b9b"},{label:"Тернопільська область",data:rows.map(r=>r.oblastRate),borderColor:"#3c8a68"}]);
 chart("inc-ticks","bar",years,[{label:"Досліджено кліщів",data:rows.map(r=>r.tickCount),backgroundColor:"#6b9d86"}],{plugins:{legend:{display:false}}});
 chart("inc-infected","line",years,[{label:"Інфіковані кліщі, %",data:rows.map(r=>r.infectedTicksPct),borderColor:"#c27b4f"}],{plugins:{legend:{display:false}}});
}
function indicatorBasis(data,group,year){
 const rows=data.filter(r=>r.group===group&&r.year===year),missing={denominator:null,label:"Знаменник не підтверджено джерелом",validated:false,remainder:0};
 if(!rows.length||rows.some(r=>r.unit!=="%"||r.reportedValue==null))return missing;
 const annual=data.filter(r=>r.year===year),total=annual.find(r=>r.name.startsWith("Кількість хворих та підозрілих")),confirmed=annual.find(r=>r.name==="Підтверджені випадки Хвороби Лайма"),sum=rows.reduce((n,r)=>n+r.count,0);
 const candidates=[{denominator:confirmed?.count??0,label:"Підтверджені випадки"},{denominator:total?.count??0,label:"Хворі та підозрілі за екстреними повідомленнями"},...(rows.length>1?[{denominator:sum,label:"Сума категорій групи"}]:[])];
 const match=candidates.find(c=>c.denominator>0&&sum<=c.denominator&&rows.every(r=>r.reportedValue>=0&&r.reportedValue<=100&&Math.abs(r.count/c.denominator*100-r.reportedValue)<=.11));
 return match?{...match,validated:true,remainder:match.denominator-sum}:missing;
}
function renderIndicators(){
 destroyCharts();
 const all=state.data.indicators||[],rows=all.filter(r=>!state.year||String(r.year)===state.year),groups=[...new Set(rows.map(r=>r.group))],years=[...new Set(all.map(r=>r.year))].sort((a,b)=>a-b);
 const modes=[["absolute","Абсолютні значення"],["structure","Структура"],["trend","Динаміка"],["combined","Кількість і частка / рівень"]];
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.indicators}</h3><p>Річні індикаторні показники. Структурні частки показуються лише після перевірки узгодженості з річним знаменником.</p></div><span class="pill">${groups.length} груп показників</span></div>
 <div class="indicator-modes">${modes.map(([v,l])=>`<button type="button" class="map-action ${state.indicatorMode===v?"active":""}" data-indicator-mode="${v}">${l}</button>`).join("")}</div>
 <div class="kpi-grid">${kpi("Рядків показників",rows.length)}${kpi("Груп показників",groups.length)}${kpi("Років у джерелі",years.length)}${kpi("Унікальних показників",new Set(rows.map(r=>r.name)).size)}</div>
 <div class="indicator-grid">${groups.map((g,i)=>{const names=[...new Set(rows.filter(r=>r.group===g).map(r=>r.name))];return `<article class="chart-card indicator-card"><div class="indicator-card-heading"><h4 class="chart-title">${esc(g)}</h4>${state.indicatorMode==="combined"&&names.length>1?`<select class="indicator-metric" data-indicator-group="${i}">${names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join("")}</select>`:""}</div><div class="chart-wrap"><canvas id="indicator-${i}"></canvas></div><div id="indicator-note-${i}" class="muted"></div></article>`;}).join("")}</div>
 <h4 class="table-title">Деталізація індикаторних показників</h4>${table(["Група","Показник","Рік","Кількість","Значення у джерелі","Одиниця"],rows.map(r=>[esc(r.group),esc(r.name),r.year,fmt(r.count),fmt(r.reportedValue),esc(r.unit)]))}
 <p class="note">Відсотки наведено без перерахунку з таблиці. Кожна група може мати власний знаменник; частки різних груп не порівнюються між собою. Показник на 100 тис. населення не є відсотком. У режимі «Структура» непідтверджені знаменники не використовуються для побудови кругової діаграми.</p>`;
 destroyCharts();
 $("#data-content").querySelectorAll("[data-indicator-mode]").forEach(btn=>btn.addEventListener("click",()=>{state.indicatorMode=btn.dataset.indicatorMode;renderIndicators();}));
 groups.forEach((g,i)=>{const groupRows=rows.filter(r=>r.group===g),names=[...new Set(groupRows.map(r=>r.name))],ys=[...new Set(groupRows.map(r=>r.year))].sort((a,b)=>a-b),selectedYear=state.year?Number(state.year):(ys.at(-1)||0),basis=indicatorBasis(all,g,selectedYear),mode=state.indicatorMode,colors=["#368467","#477b9b","#c27b4f","#8d78a8","#a4a34c","#9b6b54","#5e91a8","#b17c9c"];
  const selectedMetric=names.includes(state.indicatorMetricSelections[g])?state.indicatorMetricSelections[g]:names[0];
  const note=$("#indicator-note-"+i);
  if(mode==="structure"){
   if(names.length>1&&basis.validated){const structure=groupRows.filter(r=>r.year===selectedYear);if(basis.remainder>0)structure.push({name:"Не деталізовано в джерелі",count:basis.remainder,reportedValue:null});const canvas=$("#indicator-"+i);state.charts.push(new Chart(canvas,{type:"doughnut",data:{labels:structure.map(r=>r.name),datasets:[{data:structure.map(r=>r.count),backgroundColor:structure.map((r,j)=>colors[j%colors.length]),borderWidth:1}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom",labels:{font:{size:9},boxWidth:9}},tooltip:{callbacks:{label:ctx=>{const r=structure[ctx.dataIndex];return r.name+": "+fmt(r.count)+(r.reportedValue==null?"":" · "+fmt(r.reportedValue)+"%");}}}}}}));note.textContent=`${selectedYear} · ${basis.label} · N = ${fmt(basis.denominator)}`;}
   else{chart("indicator-"+i,"bar",ys,names.map((n,j)=>({label:n,data:ys.map(y=>groupRows.find(r=>r.year===y&&r.name===n)?.count??null),backgroundColor:colors[j%colors.length]})));note.textContent=names.length===1?"Окремий показник не є структурою взаємовиключних категорій.":"Структуру не побудовано: відсотки не узгоджені з доступним знаменником.";}
  }else if(mode==="combined"){
   const metric=selectedMetric,itemRows=ys.map(y=>groupRows.find(r=>r.year===y&&r.name===metric));
   const canvas=$("#indicator-"+i);
   state.charts.push(new Chart(canvas,{type:"bar",data:{labels:ys,datasets:[{type:"bar",label:"Кількість",data:itemRows.map(r=>r?.count??null),backgroundColor:"#c27b4f",yAxisID:"y"},{type:"line",label:groupRows[0]?.unit==="%"?"Частка, %":"Показник на 100 тис.",data:itemRows.map(r=>r?.reportedValue??null),borderColor:"#368467",backgroundColor:"#368467",yAxisID:"y1",spanGaps:false,tension:.2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom",labels:{font:{size:9},boxWidth:9}}},scales:{x:{ticks:{font:{size:9}}},y:{beginAtZero:true,ticks:{font:{size:9}}},y1:{beginAtZero:true,position:"right",grid:{drawOnChartArea:false},ticks:{font:{size:9}}}}}}));
   note.textContent=`Показник: ${metric} · ${groupRows[0]?.unit||"одиниця не визначена"}`;
  }else{
   const datasets=names.map((n,j)=>({label:n,data:ys.map(y=>groupRows.find(r=>r.year===y&&r.name===n)?.count??null),borderColor:colors[j%colors.length],backgroundColor:colors[j%colors.length]}));
   chart("indicator-"+i,mode==="trend"?"line":"bar",ys,datasets,mode==="trend"?{}:{});
   note.textContent=mode==="trend"?"Кількість за роками; пропуски не трактуються як нуль.":"Абсолютні значення з річного джерела.";
  }
 });
 $("#data-content").querySelectorAll(".indicator-metric").forEach(el=>el.addEventListener("change",e=>{const group=groups[Number(e.target.dataset.indicatorGroup)];state.indicatorMetricSelections[group]=e.target.value;renderIndicators();}));
}

function renderActivity(){
 const data=state.data.ticks||{activity:[]},bio=state.data.biotopes||[],activity=data.activity||[],mapped=bio.filter(r=>r.latitude!=null&&r.longitude!=null);
 const years=activity.map(r=>r.year);
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.activity}</h3><p>Початок і завершення сезонної активності, тривалість сезону та просторовий розподіл зареєстрованих біотопів.</p></div><span class="pill">${mapped.length} точок із координатами</span></div>
 <div class="kpi-grid">${kpi("Років спостереження",activity.length)}${kpi("Біотопів у реєстрі",bio.length)}${kpi("Біотопів із координатами",mapped.length)}${kpi("Громад у реєстрі",new Set(bio.map(r=>r.community).filter(Boolean)).size)}</div>
 <div class="charts-grid">${card("Тривалість сезону активності, днів","activity-duration")}${card("Початок і завершення сезону","activity-period")}</div>
 <section class="map-card"><div class="map-heading"><h4>Інтерактивна карта біотопів кліщів</h4><div class="map-controls"><button class="map-action active" id="base-street" type="button">▤ Вулична</button><button class="map-action" id="base-satellite" type="button">▧ Супутник</button><button class="map-action" id="toggle-mask" type="button">□ Маска області: вимк</button><button class="map-action active" id="show-points" type="button">● Точки біотопів</button><button class="map-action active" id="show-density" type="button">▦ Біотопи по громадах</button><button class="map-action" id="export-map" type="button">↓ PNG</button></div></div><div id="biotope-map" class="map"></div><div class="map-legend" id="map-density-legend">Кількість біотопів у громаді: менше <span class="density-scale"></span> більше · без біотопів — світло-сірий</div><p class="map-legend">На карті показуються точки з валідними координатами. Кількість біотопів за громадами враховує також записи без координат.</p><div class="map-stats" id="map-stats"></div><p class="map-message" id="map-message" hidden></p></section>
 <h4 class="table-title">Річні показники активності</h4>${table(["Рік","Перша реєстрація","Остання реєстрація","Тривалість, днів"],activity.map(r=>[r.year,esc(r.firstAttackDate||"—"),esc(r.lastAttackDate||"—"),fmt(r.seasonDays)]))}
 <h4 class="table-title">Біотопи за громадами</h4>${table(["Назва біотопу","Тип","Населений пункт","Громада","Дата","Примітка","Координати"],bio.map(r=>[esc(r.name),esc(r.habitat||"—"),esc(r.settlement||r.locality||"—"),esc(r.community||"—"),esc(r.date||"—"),esc(r.notes||"—"),r.latitude!=null?`${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`:"—"]))}`;
 destroyCharts();
 chart("activity-duration","bar",activity.map(r=>r.year),[{label:"Тривалість, днів",data:activity.map(r=>r.seasonDays),backgroundColor:"#4d9476"}],{plugins:{legend:{display:false}}});
 chart("activity-period","bar",activity.map(r=>r.year),[{label:"Початок сезону (день року)",data:activity.map(r=>dateOrdinal(r.firstAttackDate)),backgroundColor:"#477b9b"},{label:"Завершення сезону (день року)",data:activity.map(r=>dateOrdinal(r.lastAttackDate)),backgroundColor:"#c27b4f"}]);
 initMap(mapped,bio);
}
function dateOrdinal(v){if(!v)return null;const m=String(v).match(/(\d{1,2})[.\/-](\d{1,2})/);if(!m)return null;return Math.round((Date.UTC(2020,+m[2]-1,+m[1])-Date.UTC(2020,0,0))/86400000);}
function communityKey(value){return key(value).split(" ")[0]||"";}
const densityColors=["#f1f5f9","#e5f5e0","#a1d99b","#fff2a8","#fdae6b","#e65555"];
function densityColor(count,max){if(count<=0||max<=0)return densityColors[0];const cls=Math.min(5,Math.max(1,Math.ceil(Math.sqrt(count/max)*5)));return densityColors[cls];}
function setMapMessage(message){const el=$("#map-message");if(el){el.textContent=message||"";el.hidden=!message;}}
async function exportMapPng(){
 if(!state.map)return;
 if(!window.html2canvas){setMapMessage("Експорт PNG недоступний: бібліотека не завантажилася.");return;}
 const btn=$("#export-map");if(btn){btn.disabled=true;btn.textContent="PNG…";}
 try{
  await new Promise(resolve=>requestAnimationFrame(resolve));
  const canvas=await window.html2canvas(state.map.getContainer(),{useCORS:true,allowTaint:false,backgroundColor:"#ffffff",scale:2,logging:false});
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  if(!blob)throw new Error("PNG не сформовано.");
  const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="ternopil-biotope-map-"+new Date().toISOString().slice(0,10)+".png";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  setMapMessage("");
 }catch(e){setMapMessage("Не вдалося експортувати карту. Можливо, постачальник тайлів обмежує CORS; спробуйте інший базовий шар.");}
 finally{if(btn){btn.disabled=false;btn.textContent="↓ PNG";}}
}
function initMap(points,bio){
 if(!window.L){setTimeout(()=>{if($("#biotope-map"))initMap(points,bio);},400);return;}
 if(state.map){state.map.remove();state.map=null;}
 const L=window.L,map=L.map("biotope-map",{minZoom:6,scrollWheelZoom:true}).setView([49.55,25.55],8);
 state.map=map;
 const tiles={
  street:L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors",crossOrigin:true}),
  satellite:L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Tiles © Esri",crossOrigin:true})
 };
 state.mapBase="street";tiles.street.addTo(map);
 $("#base-street")?.addEventListener("click",()=>{if(state.mapBase!=="street"){map.removeLayer(tiles[state.mapBase]);tiles.street.addTo(map);state.mapBase="street";}$("#base-street").classList.add("active");$("#base-satellite").classList.remove("active");});
 $("#base-satellite")?.addEventListener("click",()=>{if(state.mapBase!=="satellite"){map.removeLayer(tiles[state.mapBase]);tiles.satellite.addTo(map);state.mapBase="satellite";}$("#base-satellite").classList.add("active");$("#base-street").classList.remove("active");});
 state.markers=L.layerGroup().addTo(map);
 const icon=L.divIcon({className:"biotope-tick-marker",html:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="28" height="28"><g fill="none" stroke="#422719" stroke-width="1.8" stroke-linecap="round"><path d="M12 12 7 8 5 9M11 16 6 15 4 17M12 20 7 22 6 25M20 12 25 8 27 9M21 16 26 15 28 17M20 20 25 22 26 25"/></g><ellipse cx="16" cy="18" rx="4.5" ry="7" fill="#834526" stroke="#422719"/><circle cx="16" cy="9.5" r="2.5" fill="#5b3524" stroke="#422719"/></svg>',iconSize:[28,28],iconAnchor:[14,14]});
 points.forEach(r=>L.marker([r.latitude,r.longitude],{icon,title:r.name,alt:r.name}).bindPopup(`<b>${esc(r.name)}</b><br>Населений пункт: ${esc(r.settlement||r.locality||"не вказано")}<br>Громада: ${esc(r.community||"не вказано")}<br>Тип біотопу: ${esc(r.habitat||"—")}<br>Дата: ${esc(r.date||"—")}<br>Примітка: ${esc(r.notes||"—")}<br>Координати: ${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`).bindTooltip(esc(r.settlement||r.locality||r.name),{direction:"top"}).addTo(state.markers));
 $("#show-points")?.addEventListener("click",()=>{if(map.hasLayer(state.markers)){map.removeLayer(state.markers);$("#show-points").classList.remove("active");}else{state.markers.addTo(map);$("#show-points").classList.add("active");}});
 let densityLayer=null,maskLayer=null;
 fetch("/ternopil-reference.geojson").then(r=>{if(!r.ok)throw new Error("Boundary fetch failed");return r.json();}).then(g=>{
  const features=g.features||[],districts=features.filter(f=>f.properties?.kind==="district"),communities=features.filter(f=>f.properties?.kind==="community");
  const bounds=L.geoJSON({type:"FeatureCollection",features:communities});if(bounds.getBounds().isValid())map.fitBounds(bounds.getBounds().pad(.04));
  const counts=new Map();bio.forEach(r=>{if(r.community){const k=communityKey(r.community);counts.set(k,(counts.get(k)||0)+1);}});
  const max=Math.max(0,...counts.values());
  const communityLayer=L.geoJSON({type:"FeatureCollection",features:communities},{style:f=>{const k=communityKey(f.properties?.key||f.properties?.name||""),n=counts.get(k)||0;return{color:"#475569",weight:1,opacity:.9,fillColor:densityColor(n,max),fillOpacity:.72};},onEachFeature:(f,layer)=>{const k=communityKey(f.properties?.key||f.properties?.name||""),n=counts.get(k)||0,name=f.properties?.name||f.properties?.key||"Громада";layer.bindTooltip(esc(name)+": "+fmt(n)+" біотопів",{sticky:true});layer.bindPopup(`<b>${esc(name)}</b><br>Кількість біотопів: ${fmt(n)}`);layer.on("mouseover",()=>{layer.setStyle({weight:2.4,color:"#1e293b",fillOpacity:.9});layer.bringToFront();});layer.on("mouseout",()=>communityLayer.resetStyle(layer));}});
  communityLayer.addTo(map);densityLayer=communityLayer;
  $("#show-density")?.addEventListener("click",()=>{if(map.hasLayer(densityLayer)){map.removeLayer(densityLayer);$("#show-density").classList.remove("active");}else{densityLayer.addTo(map);$("#show-density").classList.add("active");}});
  const exteriorRings=feature=>{const geom=feature.geometry||{},coords=geom.coordinates||[],polys=geom.type==="Polygon"?[coords]:geom.type==="MultiPolygon"?coords:[];return polys.flatMap(poly=>Array.isArray(poly?.[0])?[poly[0].map(([lng,lat])=>[lat,lng])]:[]);};
  const outer=[[45,18],[54,18],[54,34],[45,34],[45,18]],holes=districts.flatMap(exteriorRings);
  maskLayer=L.polygon([outer,...holes],{stroke:false,fillColor:"#fff",fillOpacity:1,fillRule:"evenodd",interactive:false});
  $("#toggle-mask")?.addEventListener("click",()=>{if(map.hasLayer(maskLayer)){map.removeLayer(maskLayer);$("#toggle-mask").textContent="□ Маска області: вимк";$("#toggle-mask").classList.remove("active");}else{maskLayer.addTo(map);$("#toggle-mask").textContent="□ Маска області: увімк";$("#toggle-mask").classList.add("active");}});
  $("#map-stats").innerHTML=`Біотопи на карті: <b>${points.length}</b> із ${bio.length} · Прив’язано до громад: <b>${[...counts.values()].reduce((x,y)=>x+y,0)}</b> · Без громади: <b>${bio.filter(r=>!r.community).length}</b>`;
  setMapMessage("");
 }).catch(()=>setMapMessage("Не вдалося завантажити межі громад. Базова карта та точки біотопів залишаються доступними."));
 $("#export-map")?.addEventListener("click",exportMapPng);
 setTimeout(()=>map.invalidateSize(),150);
}
function renderBites(){
 const data=state.data.ticks||{bites:[],biteYears:[]},rows=data.bites||[],filtered=rows.filter(r=>!state.year||String(r.year)===state.year);
 const totals=data.biteYears||[];
 const byMonth=Array.from({length:12},(_,i)=>filtered.filter(r=>r.monthIndex===i).reduce((s,r)=>s+r.count,0));
 $("#data-content").innerHTML=`<div class="page-head"><div><h3>${tabs.bites}</h3><p>Місячна та річна динаміка звернень/повідомлень щодо присмоктування кліщів у Тернопільській області.</p></div><span class="pill">Звернення населення</span></div>
 <div class="kpi-grid">${kpi("Усього записів за вибраний рік",filtered.reduce((s,r)=>s+r.count,0))}${kpi("Років у джерелі",totals.length)}${kpi("Років із даними",new Set(filtered.map(r=>r.year)).size)}${kpi("Місяців у джерелі",new Set(filtered.map(r=>r.monthIndex)).size)}</div>
 <div class="charts-grid">${card("Річна кількість звернень","bites-years")}${card("Сезонний розподіл за місяцями","bites-months")}${card("Сезонний профіль і багаторічне середнє","bites-profile")}</div>
 <h4 class="table-title">Місячні значення</h4>${table(["Рік","Місяць","Кількість"],filtered.map(r=>[r.year,esc(r.month),fmt(r.count)]))}
 <p class="note">Цей розділ відображає звернення/повідомлення про присмоктування кліщів, а не кількість інфікованих кліщів і не кількість випадків хвороби Лайма.</p>`;
 destroyCharts();
 chart("bites-years","line",totals.map(r=>r.year),[{label:"Звернення за рік",data:totals.map(r=>r.total),borderColor:"#368467",backgroundColor:"#368467"}],{plugins:{legend:{display:false}}});
 chart("bites-months","bar",["Січ","Лют","Бер","Кві","Тра","Чер","Лип","Сер","Вер","Жов","Лис","Гру"],[{label:"Звернення",data:byMonth,backgroundColor:"#6b9d86"}],{plugins:{legend:{display:false}}});
 const monthLabels=["Січ","Лют","Бер","Кві","Тра","Чер","Лип","Сер","Вер","Жов","Лис","Гру"];
 const means=monthLabels.map((_,i)=>{const v=rows.filter(r=>r.monthIndex===i).map(r=>r.count);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;});
 const selectedMonthly=state.year?Array.from({length:12},(_,i)=>filtered.find(r=>r.monthIndex===i)?.count??null):Array(12).fill(null);
 const annualTotals=totals.filter(r=>!state.year||String(r.year)===state.year).map(r=>r.total);
 const annualMean=annualTotals.length?annualTotals.reduce((a,b)=>a+b,0)/annualTotals.length/12:null;
 chart("bites-profile","line",monthLabels,[{label:state.year||"Вибраний рік",data:selectedMonthly,borderColor:"#c27b4f"},{label:"Середнє для календарного місяця",data:means,borderColor:"#368467"},{label:"Середньомісячний рівень за рік",data:Array(12).fill(annualMean),borderColor:"#477b9b",borderDash:[5,4],pointRadius:0}]);
}
function render(){state.charts.forEach(c=>c.destroy());state.charts=[];for(const id of ["district-filter-wrap","community-filter-wrap","month-filter-wrap","age-filter-wrap"])$("#"+id).hidden=state.tab!=="cases";if(state.tab==="cases")renderCases();if(state.tab==="incidence")renderIncidence();if(state.tab==="indicators")renderIndicators();if(state.tab==="activity")renderActivity();if(state.tab==="bites")renderBites();}
function setFilters(){
 const years=new Set(),districts=new Set(),communities=new Set(),months=new Set();
 (state.data.cases||[]).forEach(r=>{if(r.date){years.add(yearOf(r.date));months.add(r.date.slice(5,7));}if(r.district)districts.add(r.district);if(r.community)communities.add(r.community);});
 [...(state.data.incidence||[]),...(state.data.indicators||[])].forEach(r=>years.add(String(r.year)));
 (state.data.ticks?.bites||[]).forEach(r=>years.add(String(r.year)));(state.data.ticks?.activity||[]).forEach(r=>years.add(String(r.year)));
 const ys=[...years].filter(Boolean).sort();
 $("#year-filter").innerHTML='<option value="">Усі роки</option>'+ys.map(y=>`<option value="${esc(y)}">${esc(y)}</option>`).join("");
 $("#district-filter").innerHTML='<option value="">Усі райони</option>'+[...districts].sort((a,b)=>a.localeCompare(b,"uk")).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");
 $("#community-filter").innerHTML='<option value="">Усі громади</option>'+[...communities].sort((a,b)=>a.localeCompare(b,"uk")).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");
 const monthNames=["Січень","Лютий","Березень","Квітень","Травень","Червень","Липень","Серпень","Вересень","Жовтень","Листопад","Грудень"];
 $("#month-filter").innerHTML='<option value="">Усі місяці</option>'+[...months].sort().map(m=>`<option value="${m}">${monthNames[Number(m)-1]}</option>`).join("");
 $("#age-filter").innerHTML='<option value="">Усі вікові групи</option><option value="0-17">0–17 років</option><option value="18-39">18–39 років</option><option value="40-59">40–59 років</option><option value="60+">60+ років</option>';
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
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{state.tab=b.dataset.tab;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));$("#year-filter").value="";state.year="";$("#district-filter").value="";$("#community-filter").value="";$("#month-filter").value="";$("#age-filter").value="";state.district="";state.community="";state.month="";state.age="";render();}));
$("#year-filter").addEventListener("change",e=>{state.year=e.target.value;render();});
$("#district-filter").addEventListener("change",e=>{state.district=e.target.value;state.community="";refreshCommunityOptions();render();});
$("#month-filter").addEventListener("change",e=>{state.month=e.target.value;render();});
$("#age-filter").addEventListener("change",e=>{state.age=e.target.value;render();});
$("#community-filter").addEventListener("change",e=>{state.community=e.target.value;state.district=state.community?((state.data.cases||[]).find(r=>r.community===state.community)?.district||""):"";$("#district-filter").value=state.district;render();});
$("#reset-filters").addEventListener("click",()=>{$("#year-filter").value="";$("#district-filter").value="";$("#community-filter").value="";$("#month-filter").value="";$("#age-filter").value="";state.year="";state.district="";state.community="";state.month="";state.age="";render();});
$("#refresh").addEventListener("click",load);$("#export").addEventListener("click",exportData);
$("#fullscreen").addEventListener("click",async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}});
load();
