const enc = new TextEncoder();
const b64u = (v) => {
  const b = typeof v === "string" ? enc.encode(v) : v;
  let s = ""; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
};
const reply = (data, status=200) => new Response(JSON.stringify(data), {
  status, headers: {"content-type":"application/json; charset=utf-8","cache-control":"no-store"}
});
async function accessOK(request, env) {
  const domain = env.CF_ACCESS_TEAM_DOMAIN, aud = env.CF_ACCESS_AUD;
  if (!domain || !aud) throw new Error("ACCESS_NOT_CONFIGURED");
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return false;
  const p = token.split("."); if (p.length !== 3) return false;
  let h, c;
  try {
    h = JSON.parse(atob(p[0].replace(/-/g,"+").replace(/_/g,"/")));
    c = JSON.parse(atob(p[1].replace(/-/g,"+").replace(/_/g,"/")));
  } catch { return false; }
  if (h.alg !== "RS256") return false;
  const iss = "https://" + domain, now = Math.floor(Date.now()/1000);
  if (c.iss !== iss || !Array.isArray(c.aud) || !c.aud.includes(aud) || !c.exp || c.exp < now || (c.nbf && c.nbf > now)) return false;
  const cr = await fetch(iss + "/cdn-cgi/access/certs");
  if (!cr.ok) return false;
  const jwks = await cr.json(), jwk = jwks.keys?.find(k => k.kid === h.kid);
  if (!jwk) return false;
  const key = await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  const sig = Uint8Array.from(atob(p[2].replace(/-/g,"+").replace(/_/g,"/")), ch => ch.charCodeAt(0));
  return crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,sig,enc.encode(p[0]+"."+p[1]));
}
function pemBytes(pem) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"");
  const raw = atob(body), out = new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++) out[i]=raw.charCodeAt(i);
  return out.buffer;
}
async function googleToken(env) {
  if (!env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !env.GOOGLE_PRIVATE_KEY) throw new Error("GOOGLE_CREDENTIALS_NOT_CONFIGURED");
  const now = Math.floor(Date.now()/1000);
  const head = b64u(JSON.stringify({alg:"RS256",typ:"JWT"}));
  const claim = b64u(JSON.stringify({iss:env.GOOGLE_SERVICE_ACCOUNT_EMAIL,scope:"https://www.googleapis.com/auth/spreadsheets.readonly",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600}));
  const unsigned = head+"."+claim;
  const key = await crypto.subtle.importKey("pkcs8",pemBytes(env.GOOGLE_PRIVATE_KEY.replace(/\\n/g,"\n")),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(unsigned));
  const assertion = unsigned+"."+b64u(new Uint8Array(sig));
  const res = await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});
  if(!res.ok) throw new Error("GOOGLE_TOKEN_REQUEST_FAILED");
  return (await res.json()).access_token;
}
async function readSheet(env, sheet) {
  const ranges = {cases:env.SHEET_CASES_RANGE,indicators:env.SHEET_INDICATORS_RANGE,ticks:env.SHEET_TICKS_RANGE};
  const range = ranges[sheet];
  if(!range || !env.GOOGLE_SHEET_ID) throw new Error("SHEET_RANGE_NOT_CONFIGURED");
  const token = await googleToken(env);
  const url = "https://sheets.googleapis.com/v4/spreadsheets/"+env.GOOGLE_SHEET_ID+"/values/"+encodeURIComponent(range)+"?valueRenderOption=UNFORMATTED_VALUE";
  const res = await fetch(url,{headers:{authorization:"Bearer "+token}});
  if(!res.ok) throw new Error("GOOGLE_SHEETS_READ_FAILED");
  const data = await res.json();
  return {range:data.range,values:data.values || []};
}
export default {
 async fetch(request,env) {
  const url = new URL(request.url);
  if(url.pathname === "/api/health") return reply({status:"ok",service:"lyme-disease-dashboard-api",configuration:{access:Boolean(env.CF_ACCESS_TEAM_DOMAIN&&env.CF_ACCESS_AUD),google:Boolean(env.GOOGLE_SERVICE_ACCOUNT_EMAIL&&env.GOOGLE_PRIVATE_KEY&&env.GOOGLE_SHEET_ID),ranges:Boolean(env.SHEET_CASES_RANGE&&env.SHEET_INDICATORS_RANGE&&env.SHEET_TICKS_RANGE)}});
  if(url.pathname.startsWith("/api/") && url.pathname !== "/api/data") return reply({error:"NOT_FOUND"},404);
  if(url.pathname.startsWith("/api/")) {
   try { if(!await accessOK(request,env)) return reply({error:"UNAUTHORIZED"},401); }
   catch(e) {
    if(e.message==="ACCESS_NOT_CONFIGURED") return reply({error:"ACCESS_NOT_CONFIGURED",message:"Configure Cloudflare Access before enabling epidemiological data access."},503);
    return reply({error:"ACCESS_VERIFICATION_FAILED"},401);
   }
  }
  if(url.pathname === "/api/data") {
   const sheet = url.searchParams.get("sheet");
   if(!["cases","indicators","ticks"].includes(sheet)) return reply({error:"INVALID_SHEET"},400);
   try { return reply({sheet,...await readSheet(env,sheet)}); }
   catch(e) { return reply({error:e.message || "DATA_READ_FAILED"},e.message?.includes("NOT_CONFIGURED")?503:502); }
  }
  if(env.ASSETS) return env.ASSETS.fetch(request);
  return reply({error:"NOT_FOUND"},404);
 }
};
