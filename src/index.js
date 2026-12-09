import * as XLSX from "xlsx";

const CASES_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQDPtcbXxjUg1SFE_sW0AiiGcyNZHyeMVm6HAFb4C_KkEi6XjrQ2uNpcAokgsaPhe78XkWHWqDmQwmF/pub?output=xlsx";
const SHEET_ID = "1MAf4zhI47uwgBPvr1rmgO5XxudPkDeHSLLes3p-uTII";
const GIDS = { bites: "445555054", activity: "2088454425", biotopes: "1009228838", incidence: "1502527872" };
const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60, s-maxage=60" }
});
const text = v => v == null ? "" : String(v).replace(/[\u00a0\u202f]/g, " ").trim().replace(/\s+/g, " ");
const key = v => text(v).toLocaleLowerCase("uk").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[’'"]/g, "").replace(/[^a-zа-яіїєґ0-9]+/gu, " ").trim();
const num = v => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const s = text(v).replace(/\s/g, "").replace(/%$/, "").replace(",", ".");
  if (!s || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Number(s); return Number.isFinite(n) ? n : null;
};
const year = v => { const n = num(v); if (Number.isInteger(n) && n >= 1900 && n <= 2200) return n; const m = text(v).match(/(?:^|\D)((?:19|20|21)\d{2})(?:\D|$)/); return m ? +m[1] : null; };
function dateISO(v) {
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = text(v); let m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return new Date(Date.UTC(+m[1], +m[2]-1, +m[3])).toISOString().slice(0,10);
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (m) return new Date(Date.UTC(+m[3], +m[2]-1, +m[1])).toISOString().slice(0,10);
  return null;
}
function field(row, aliases) {
  for (const a of aliases) if (Object.hasOwn(row, a)) return row[a];
  const entries = Object.entries(row);
  for (const a of aliases) { const found = entries.find(([k]) => key(k) === key(a)); if (found) return found[1]; }
  return null;
}
async function workbookFromUrl(url, type = "array") {
  const res = await fetch(url, { headers: { Accept: type === "string" ? "text/csv" : "*/*" }, redirect: "follow" });
  if (!res.ok) throw new Error("Джерело даних повернуло HTTP " + res.status);
  const raw = type === "string" ? await res.text() : new Uint8Array(await res.arrayBuffer());
  if (typeof raw === "string" && /^\s*<!doctype html|^\s*<html/i.test(raw)) throw new Error("Google Sheets повернув HTML замість CSV");
  return XLSX.read(raw, { type, raw: true, cellDates: false });
}
async function csvGrid(gid) {
  const url = new URL("https://docs.google.com/spreadsheets/d/" + SHEET_ID + "/export");
  url.searchParams.set("format", "csv"); url.searchParams.set("gid", gid);
  const wb = await workbookFromUrl(url, "string");
  const sh = wb.Sheets[wb.SheetNames[0]];
  return sh ? XLSX.utils.sheet_to_json(sh, { header: 1, defval: null, raw: true }) : [];
}
async function casesAndIndicators() {
  const wb = await loadCaseWorkbook();
  const casesSheet = wb.Sheets["Випадки"];
  const indicatorSheet = wb.Sheets["Індикаторні"];
  const cases = casesSheet ? XLSX.utils.sheet_to_json(casesSheet, { defval: null }).flatMap(row => {
    if (text(field(row, ["Остаточний діагноз"])).toLocaleLowerCase("uk") !== "хвороба лайма") return [];
    const rawDate = field(row, ["Дата остаточного діагнозу"]);
    const ageValue = num(field(row, ["Вік"]));
    const residence = key(field(row, ["Населений пункт"]));
    return [{
      date: dateISO(rawDate), age: ageValue != null && ageValue >= 0 ? ageValue : null,
      district: text(field(row, ["Район", "Назва району"])) || null,
      community: text(field(row, ["ОТГ", "ТГ", "Територіальна громада", "Назва громади", "Громада"])) || null,
      labResult: text(field(row, ["Лабораторне дослідження 1. Результат тесту"])) || null,
      residenceType: /міст|урбан/.test(residence) ? "Міська" : /сіл|сіль/.test(residence) ? "Сільська" : null
    }];
  }) : [];
  const grid = indicatorSheet ? XLSX.utils.sheet_to_json(indicatorSheet, { header: 1, defval: null, raw: true }) : [];
  return { cases, indicators: parseIndicators(grid) };
}
function parseIndicators(grid) {
  let headerIndex = 0, yearCols = [];
  for (let i=0;i<Math.min(grid.length,6);i++) {
    const cols=[]; const seen=new Set();
    (grid[i]||[]).forEach((v,c)=>{ if(c<2)return; const y=year(v); if(y && !seen.has(y)){seen.add(y);cols.push({col:c,year:y});}});
    if(cols.length>yearCols.length){headerIndex=i;yearCols=cols;}
  }
  const out=[]; let group="Загальні показники",unit="на 100 тис.";
  for(const row of grid.slice(headerIndex+2)){
    const name=text(row[1]); if(!name)continue;
    const marker=text(row[2]).toLocaleLowerCase("uk").replace(/[.:]$/,"");
    if(marker==="абс"){group=name.replace(/:$/,"");unit=text(row[3])==="%"?"%":"на 100 тис.";continue;}
    if(row[0]!=null && text(row[0])){group=name;unit=name.startsWith("Кількість хворих")?"на 100 тис.":"%";}
    for(const {col,year:y} of yearCols){const count=num(row[col]);const reportedValue=num(row[col+1]);if(count==null)continue;out.push({group,name:name.replace(/^[-\s]*/,"").replace(/[, :]$/,""),year:y,count,reportedValue,unit:name.startsWith("Кількість хворих")?"на 100 тис.":unit});}
  }
  return out;
}
let caseWorkbookPromise = null;
let caseWorkbookExpires = 0;
async function loadCaseWorkbook() {
  if (caseWorkbookPromise && Date.now() < caseWorkbookExpires) return caseWorkbookPromise;
  caseWorkbookExpires = Date.now() + 180000;
  caseWorkbookPromise = workbookFromUrl(CASES_URL).catch(error => { caseWorkbookPromise = null; caseWorkbookExpires = 0; throw error; });
  return caseWorkbookPromise;
}
function parseIncidence(grid) {
  const map=new Map();
  for(const row of grid){const y=year(row[2]);if(!y)continue;const v=i=>num(row[i]);const vals=[0,1,3,4,5,6,7,8,9,10,11,12].map(v);if(vals.every(x=>x==null))continue;
    const item={year:y,ukrainePopulationThousands:v(0),oblastPopulation:v(1),ukraineCases:v(3),ukraineRate:v(4),ukraineChangePct:v(5),oblastCases:v(6),oblastRate:v(7),oblastChangePct:v(8),tickCount:v(9),tickCountChangePct:v(10),infectedTicksPct:v(11),infectedTicksChangePct:v(12)};
    const old=map.get(y);if(!old)map.set(y,item);else for(const k of Object.keys(item))if(k!=="year"&&old[k]==null&&item[k]!=null)old[k]=item[k];
  }
  return [...map.values()].sort((a,b)=>a.year-b.year);
}
const MONTHS=["січень","лютий","березень","квітень","травень","червень","липень","серпень","вересень","жовтень","листопад","грудень"];
function parseTicks(bitesGrid,activityGrid) {
  const biteHeader=bitesGrid[0]||[], totalRow=bitesGrid.find(r=>/^всього\s*:?$/i.test(text(r[1]).toLocaleLowerCase("uk")));
  const bites=[],biteYears=[];
  for(let c=2;c<biteHeader.length;c++){const y=year(biteHeader[c]);if(!y)continue;const yr=[];for(const row of bitesGrid.slice(1)){const mi=MONTHS.indexOf(text(row[1]).toLocaleLowerCase("uk"));if(mi<0)continue;const count=num(row[c]);if(count!=null)yr.push({year:y,month:MONTHS[mi],monthIndex:mi,count});}if(yr.length){bites.push(...yr);biteYears.push({year:y,total:num(totalRow?.[c])??yr.reduce((s,r)=>s+r.count,0)});}}
  const h=(activityGrid[0]||[]).map(x=>text(x).toLocaleLowerCase("uk"));
  const yc=Math.max(0,h.findIndex(x=>/^(рік|роки|year)$/.test(x))),fc=Math.max(0,h.findIndex(x=>/перш|початок|first/.test(x))),lc=Math.max(0,h.findIndex(x=>/остан|заверш|кінець|last/.test(x))),dc=Math.max(0,h.findIndex(x=>/тривал|днів|день|duration/.test(x)));
  const activity=activityGrid.slice(1).flatMap(r=>{const y=year(r[yc]);if(!y)return[];const firstAttackDate=text(r[fc||1])||null,lastAttackDate=text(r[lc||2])||null,seasonDays=num(r[dc||3]);return firstAttackDate||lastAttackDate||seasonDays!=null?[{year:y,firstAttackDate,lastAttackDate,seasonDays}]:[];});
  return {bites,biteYears,activity};
}
function parseBiotopes(grid) {
  if(!grid.length)return [];
  let hi=0,best=-1;
  for(let i=0;i<Math.min(grid.length,12);i++){const h=(grid[i]||[]).map(key);const score=(h.some(x=>/широт|latitude|\blat\b/.test(x))?3:0)+(h.some(x=>/довгот|longitude|\blon\b/.test(x))?3:0)+(h.some(x=>/координат|gps|geo point/.test(x))?4:0)+(h.some(x=>/громад|community/.test(x))?2:0)+(h.some(x=>/населен|settlement/.test(x))?2:0);if(score>best){best=score;hi=i;}}
  const h=(grid[hi]||[]).map(key),find=(re,exclude=[])=>h.findIndex((x,i)=>!exclude.includes(i)&&re.test(x));
  const lat=find(/широт|latitude|\blat\b/),lon=find(/довгот|longitude|\blon\b/),pair=find(/координат|gps|geo point/),name=find(/біотоп|name|обєкт|точка|^назва$/),hab=find(/тип.*біотоп|habitat|угід|біотоп/,[name]),sett=find(/населен.*пункт|settlement/),comm=find(/\b(?:отг|тг)\b|територіальн.*громад|community|громад/,[sett]),loc=find(/локац|місц.*розташ|адрес|address|local/,[sett,comm]),date=find(/дата|date|термін/),notes=find(/приміт|опис|comment|note|характерист/);
  return grid.slice(hi+1).flatMap((r,i)=>{const vals=r.map(text);if(!vals.some(Boolean))return[];let a=lat>=0?num(r[lat]):null,b=lon>=0?num(r[lon]):null;if((a==null||b==null)&&pair>=0){const m=text(r[pair]).match(/[+-]?\d{1,3}(?:[.,]\d+)?/g)||[];if(m.length>=2){a=Number(m[0].replace(",","."));b=Number(m[1].replace(",","."));}}
    if(a!=null&&b!=null&&a>=20&&a<=35&&b>=44&&b<=55)[a,b]=[b,a];
    if(a!=null&&(a < 44||a > 55 || b < 20||b > 35)){a=null;b=null;}
    return [{id:String(i+1),name:(name>=0?vals[name]:"")||vals.find(Boolean)||"Біотоп",habitat:hab>=0?vals[hab]||null:null,locality:(loc>=0?vals[loc]:"")||null,settlement:sett>=0?vals[sett]||null:null,community:comm>=0?vals[comm]||null:null,date:date>=0?vals[date]||null:null,notes:notes>=0?vals[notes]||null:null,latitude:a,longitude:b}];});
}
const payloadCache = new Map();
const pendingPayloads = new Map();
async function getPayload(name) {
  const cached = payloadCache.get(name);
  if (cached && Date.now() - cached.time < 60000) return cached.data;
  if (pendingPayloads.has(name)) return pendingPayloads.get(name);
  const pending = (async () => {
    let data;
    if (name === "cases" || name === "indicators") {
      const combined = await casesAndIndicators();
      data = name === "cases" ? combined.cases : combined.indicators;
    } else if (name === "incidence") {
      data = parseIncidence(await csvGrid(GIDS.incidence));
    } else if (name === "ticks") {
      const [bites, activity] = await Promise.all([csvGrid(GIDS.bites), csvGrid(GIDS.activity)]);
      data = parseTicks(bites, activity);
    } else if (name === "biotopes") {
      data = parseBiotopes(await csvGrid(GIDS.biotopes));
    } else {
      throw new Error("UNKNOWN_DATASET");
    }
    payloadCache.set(name, { time: Date.now(), data });
    return data;
  })();
  pendingPayloads.set(name, pending);
  try {
    return await pending;
  } finally {
    pendingPayloads.delete(name);
  }
}
export default { async fetch(request, env) {
  const url=new URL(request.url);
  if(url.pathname==="/api/health")return reply({status:"ok",service:"ternopil-tick-watch",datasets:["cases","indicators","incidence","ticks","biotopes"]});
  if(url.pathname.startsWith("/api/")) {
    const name=url.pathname.slice(5);
    if(!["cases","indicators","incidence","ticks","biotopes"].includes(name))return reply({error:"NOT_FOUND"},404);
    try{return reply({dataset:name,data:await getPayload(name),updatedAt:new Date().toISOString()});}
    catch(error){return reply({error:"DATA_SOURCE_ERROR",message:error instanceof Error?error.message:"Не вдалося завантажити джерело"},502);}
  }
  if(env.ASSETS)return env.ASSETS.fetch(request);
  return reply({error:"NOT_FOUND"},404);
}};
