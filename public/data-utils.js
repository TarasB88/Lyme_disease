export function norm(s){return String(s??"").toLocaleLowerCase("uk-UA").replace(/[іїє]/g,c=>({"і":"и","ї":"и","є":"е"}[c])).replace(/[^a-zа-я0-9]+/g,"")}
export function pick(headers,patterns){return headers.findIndex(h=>patterns.some(p=>p.test(norm(h))))}
export function validDate(y,m,d){const x=new Date(y,m-1,d);return x.getFullYear()===y&&x.getMonth()===m-1&&x.getDate()===d?x:null}
export function parseDate(v){
 if(v instanceof Date)return Number.isNaN(v.getTime())?null:validDate(v.getFullYear(),v.getMonth()+1,v.getDate());
 if(typeof v==="number"&&Number.isFinite(v)&&v>=20000&&v<=80000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);return validDate(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate())}
 const s=String(v??"").trim();if(!s)return null;
 let m=s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:$|[Tt\s])/);if(m)return validDate(+m[1],+m[2],+m[3]);
 m=s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:$|\s)/);if(m)return validDate(+m[3],+m[2],+m[1]);
 return null;
}
export function rowsFor(payload){
 const values=Array.isArray(payload?.values)?payload.values:[];if(!values.length)return {headers:[],rows:[]};
 const used=new Map();const headers=values[0].map((x,i)=>{const base=String(x??"").trim()||"Field "+(i+1);const n=(used.get(base)||0)+1;used.set(base,n);return n===1?base:base+" ("+n+")"});
 const rows=values.slice(1).filter(r=>Array.isArray(r)&&r.some(v=>String(v??"").trim()!=="")).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]??""])));
 return {headers,rows};
}
export function isoWeekKey(value){
 const d=value instanceof Date?validDate(value.getFullYear(),value.getMonth()+1,value.getDate()):parseDate(value);if(!d)return null;
 const x=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));const day=x.getUTCDay()||7;x.setUTCDate(x.getUTCDate()+4-day);
 const year=x.getUTCFullYear();const week=Math.ceil((((x-new Date(Date.UTC(year,0,1)))/86400000)+1)/7);
 return {year,week,key:year+" · W"+String(week).padStart(2,"0")};
}
export function csvCell(value){let x=String(value??"");if(/^[\s]*[=+@\-\t\r]/.test(x))x="\x27"+x;return '"'+x.replace(/"/g,'""')+'"'}
