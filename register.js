// Vietnam webinar registration relay. Keep GHL_WEBHOOK_URL in Vercel server-only environment variables.
// Public website sends name, email, optional phone and chosen UTC timestamp. The relay
// verifies the date against the actual schedule, then sends one webhook event.
const VN = "Asia/Ho_Chi_Minh";
// Fixed announced sessions. Keep this list identical to the website widget.
const ANNOUNCED_SESSIONS = [
  "2027-01-06T00:00:00Z",
  "2027-02-03T00:00:00Z",
  "2027-03-03T00:00:00Z"
];
const MAX_BODY = 8192;

function upcoming(now=new Date()){
  return [...new Set(ANNOUNCED_SESSIONS.map(value=>+new Date(value)))]
    .filter(ms=>Number.isFinite(ms)&&ms>+now)
    .sort((a,b)=>a-b);
}
function vietnamDetails(date){
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-US",{
    timeZone:VN,year:"numeric",month:"2-digit",day:"2-digit"
  }).formatToParts(date).map(p=>[p.type,p.value]));
  const day=parts.year+"-"+parts.month+"-"+parts.day;
  const time=new Intl.DateTimeFormat("en-US",{
    timeZone:VN,hour:"numeric",minute:"2-digit"
  }).format(date);
  return {day,time,label:day+" | "+time+" Vietnam time"};
}
function response(status,origin,data){
  const headers={"Cache-Control":"no-store","Vary":"Origin","X-Content-Type-Options":"nosniff"};
  if(origin)headers["Access-Control-Allow-Origin"]=origin;
  if(status===204){
    headers["Access-Control-Allow-Methods"]="POST, OPTIONS";
    headers["Access-Control-Allow-Headers"]="Content-Type";
    headers["Access-Control-Max-Age"]="600";
    return new Response(null,{status,headers});
  }
  headers["Content-Type"]="application/json; charset=utf-8";
  if(status===429)headers["Retry-After"]="60";
  return new Response(JSON.stringify(data),{status,headers});
}
function fail(code,origin,message){return response(code,origin,{ok:false,message});}

async function boundedJson(request){
  const len=Number(request.headers.get("content-length")||0);
  if(len>MAX_BODY)throw new Error("large");
  if(!request.body)throw new Error("empty");
  const reader=request.body.getReader();
  const decoder=new TextDecoder();
  let total=0,text="";
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>MAX_BODY){await reader.cancel();throw new Error("large");}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
  }finally{reader.releaseLock();}
  const body=JSON.parse(text);
  if(!body||typeof body!=="object"||Array.isArray(body))throw new Error("type");
  return body;
}

export default {
  async fetch(request){
    const env=process.env;
    const origin=request.headers.get("Origin")||"";
    const origins=String(env.ALLOWED_ORIGINS||"https://www.joymariellc.com,https://joymariellc.com").split(",").map(s=>s.trim().replace(/\/$/,"")).filter(Boolean);
    const allowed=origins.includes(origin)&&origin!=="";
    if(!allowed)return fail(403,null,"Registration is not available from this website.");
    if(new URL(request.url).pathname!=="/api/register")return fail(404,origin,"Not found.");
    if(request.method==="OPTIONS")return response(204,origin);
    if(request.method!=="POST")return fail(405,origin,"Method not allowed.");
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||"")){
      return fail(415,origin,"Invalid registration request.");
    }
    let webhook;
    try{
      webhook=new URL(env.GHL_WEBHOOK_URL);
      if(webhook.protocol!=="https:"||webhook.hostname!=="services.leadconnectorhq.com"||
        webhook.port||webhook.username||webhook.password||!/^\/hooks\/[^/]+\/webhook-trigger\/[^/]+$/.test(webhook.pathname)||webhook.search||webhook.hash)throw new Error("invalid");
    }catch(e){return fail(503,origin,"Registration is temporarily unavailable.");}
    // Enable only AFTER publishing a Vercel WAF rate-limit rule.
    // This switch is an administrative safeguard, not a check of the live WAF.
    if(env.REGISTRATION_ENABLED!=="true")
      return fail(503,origin,"Registration is temporarily unavailable.");
    let body;
    try{body=await boundedJson(request);}
    catch(e){return fail(400,origin,"Invalid registration details.");}
    if(typeof body.website!=="string"||body.website.trim()!=="")return fail(400,origin,"Please check your registration details.");
    const fullName=typeof body.full_name==="string"?body.full_name.trim().replace(/\s+/g," "):"";
    const email=typeof body.email==="string"?body.email.trim():"";
    if(!fullName||fullName.length>120||/[\u0000-\u001f\u007f]/.test(fullName)||
      !email||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split("@").length!==2)
      return fail(400,origin,"Please enter a valid name and email address.");
    // Optional phone numbers are normalized to international +country-code format.
    if(body.phone!==undefined&&typeof body.phone!=="string")
      return fail(400,origin,"Please enter a valid international phone number.");
    const phoneRaw=typeof body.phone==="string"?body.phone.trim():"";
    const phone=phoneRaw.replace(/[\s().-]/g,"");
    if(phoneRaw&&(phoneRaw.length>30||!/^\+[1-9]\d{6,14}$/.test(phone)))
      return fail(400,origin,"Please enter your phone number with its country code, or leave it blank.");
    const sessionRaw=typeof body.webinar_datetime_utc==="string"?body.webinar_datetime_utc:"";
    const session=new Date(sessionRaw);
    if(!Number.isFinite(+session)||session.toISOString()!==sessionRaw||!upcoming().includes(+session))
      return fail(409,origin,"That webinar date is no longer available. Please reload the page and select another session.");
    const details=vietnamDetails(session);
    const [firstName,...rest]=fullName.split(" ");
    const id=crypto.randomUUID();
    const payload={
      registration_id:id,
      full_name:fullName,
      first_name:firstName,
      last_name:rest.join(" "),
      email:email,
      ...(phoneRaw?{phone}:{}),
      webinar_schedule:details.label,
      webinar_date:details.day,
      webinar_time_vietnam:details.time,
      webinar_datetime_utc:session.toISOString(),
      webinar_timezone:VN,
      lead_source:"Vietnam Webinar Website"
    };
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    try{
      const result=await fetch(webhook.href,{
        method:"POST",
        headers:{"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify(payload),
        redirect:"error",
        signal:controller.signal
      });
      if(!result.ok)return fail(502,origin,"We couldn't verify your registration. Please check your inbox before trying again.");
      // The upstream HTTP success indicates acceptance, not completion of GHL workflows.
      return response(200,origin,{ok:true,registration_id:id});
    }catch(e){
      return fail(502,origin,"We couldn't verify your registration. Please check your inbox before trying again.");
    }finally{clearTimeout(timer);}
  }
};
