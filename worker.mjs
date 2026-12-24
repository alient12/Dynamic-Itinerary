import {createModel,LEGACY_TRIP_ID} from './model-core.mjs';
import {loadCatalog,saveCatalog,editCatalog,findDefinition,slugValid} from './catalog.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
async function authorized(request,env){
 if(typeof env.ADMIN_PASSWORD!=='string'||env.ADMIN_PASSWORD.length<12)return false;
 let provided='';try{provided=decodeURIComponent(request.headers.get('X-Nord-Admin')||'')}catch{return false}
 if(!provided||provided.length>1024)return false;
 const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 const [a,b]=await Promise.all([digest(provided),digest(env.ADMIN_PASSWORD)]);
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let diff=0;
 for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
 return diff===0;
}
async function admin(request,env){
 if(!env.ADMIN_PASSWORD||env.ADMIN_PASSWORD.length<12)return json({error:'Admin access has not been configured.'},503);
 if(!await authorized(request,env))return json({error:'Incorrect password.'},401);
 if(!env.DB)return json({error:'D1 is not configured.'},503);
 try{
  const catalog=await loadCatalog(env.DB);
  if(request.method==='GET')return json(catalog);
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
  const body=await request.text();if(new TextEncoder().encode(body).length>520000)return json({error:'Request too large'},413);
  let command;try{command=JSON.parse(body)}catch{return json({error:'Invalid JSON'},400)}
  let next;try{next=editCatalog(catalog,command)}catch(e){return json({error:e.message},e.status||400)}
  if(!await saveCatalog(env.DB,catalog,next))return json({error:'Catalog changed. Reload the dashboard.'},409);
  return json(next);
 }catch(e){return json({error:'Catalog database unavailable'},503)}
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.pathname==='/api/admin')return admin(request,env);
 if(url.pathname==='/api/config'){
  if(request.method!=='GET')return json({error:'Method not allowed'},405);
  const slug=url.searchParams.get('trip')||'';
  if(slug&&!slugValid(slug))return json({error:'Invalid trip name'},400);
  try{const raw=await findDefinition(request,env,{slug});return raw?json(raw):json({error:'Trip not found'},404)}catch{return json({error:'Catalog database unavailable'},503)}
 }
 if(url.pathname!='/api/trip'){
  if(url.pathname.startsWith('/api/'))return json({error:'Not found'},404);
  return env.ASSETS.fetch(request);
 }
 if(!['GET','PUT'].includes(request.method))return json({error:'Method not allowed'},405);
 const token=request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!token)return json({error:'Missing trip key'},401);
 try {
  const slug=request.headers.get('X-Nord-Config')||'';
  const suppliedId=request.headers.get('X-Nord-Trip');
  if((slug&&!slugValid(slug))||(suppliedId&&!slugValid(suppliedId)))return json({error:'Invalid trip name'},400);
  if(slug&&suppliedId&&slug!==suppliedId)return json({error:'Trip definition mismatch. Reload the site.'},409);
  const rawDefinition=await findDefinition(request,env,{slug:suppliedId||slug||LEGACY_TRIP_ID});
  if(!rawDefinition)return json({error:'Trip definition not found'},404);
  const model=createModel(rawDefinition);
  if((suppliedId&&suppliedId!==model.TRIP.id)||(!suppliedId&&model.TRIP.id!==LEGACY_TRIP_ID))return json({error:'Trip definition mismatch. Reload the site.'},409);
  const {validate,upgradeState}=model;
  const roomIdentity=model.TRIP.id===LEGACY_TRIP_ID?token:model.TRIP.id+':'+token;
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(roomIdentity));
  const id=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  const read=()=>env.DB.prepare('SELECT revision,state FROM trip_rooms WHERE id=?').bind(id).first();
  const response=row=>({revision:row.revision,state:upgradeState(JSON.parse(row.state))});
  if(request.method==='GET'){const row=await read();return row?json(response(row)):json({error:'Trip not found'},404);}
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
  const raw=await request.text(); if(raw.length>40000)return json({error:'Too large'},413);
  let body;try{body=JSON.parse(raw)}catch{return json({error:'Invalid JSON'},400)}
  if(body)body.state=upgradeState(body.state);
  if(!body||!Number.isSafeInteger(body.revision)||body.revision<0||!validate(body.state))return json({error:'Invalid schedule'},400);
  const encoded=JSON.stringify(body.state);
  const change=body.revision===0
   ?await env.DB.prepare('INSERT OR IGNORE INTO trip_rooms (id,revision,state) VALUES (?,1,?)').bind(id,encoded).run()
   :await env.DB.prepare('UPDATE trip_rooms SET state=?, revision=revision+1, updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(encoded,id,body.revision).run();
  if(change.meta.changes===1)return json({revision:body.revision+1,state:body.state});
  const row=await read();return row?json({...response(row),error:'Conflict'},409):json({error:'Trip not found'},404);
 }catch(e){console.error('Trip database error',e.message);return json({error:'Database unavailable'},503);}
}};
