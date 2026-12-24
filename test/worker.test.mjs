import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker.mjs';
import {fresh,relocateCandidate,schedule,timelineResize,timelineSegments} from '../model.mjs';
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const env={DB:{prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args),run:async()=>({meta:{changes:db.prepare(sql).run(...args).changes}})}}}}}};
const token='a'.repeat(64);
const call=(method,key=token,payload)=>worker.fetch(new Request('https://test.example/api/trip',{method,headers:{Authorization:'Bearer '+key,...(payload?{'Content-Type':'application/json'}:{})},...(payload?{body:JSON.stringify(payload)}:{})}),env);
test('two devices share revisions, stale writes cannot overwrite, rooms isolated',async()=>{
 assert.equal((await call('GET')).status,404);
 let r=await call('PUT',token,{revision:0,state:fresh()});assert.equal(r.status,200);assert.equal((await r.json()).revision,1);
 const a=await (await call('GET')).json(),b=await (await call('GET')).json();
 a.state.packed.boots=true;r=await call('PUT',token,a);assert.equal(r.status,200);
 b.state.done.slide=true;r=await call('PUT',token,b);assert.equal(r.status,409);
 const conflict=await r.json();assert.equal(conflict.state.packed.boots,true);assert.equal(conflict.revision,2);
 const synced=await(await call('GET')).json();assert.equal(synced.state.packed.boots,true);
 assert.equal((await call('GET','b'.repeat(64))).status,404);
 assert.equal((await call('GET','invalid')).status,401);
 synced.state.durations.slide=5;assert.equal((await call('PUT',token,synced)).status,400);
 const row=db.prepare('SELECT id FROM trip_rooms').get();assert.notEqual(row.id,token);assert.equal(row.id.length,64);
});
test('D1 round-trips custom, hidden and removed activities',async()=>{
 const key='c'.repeat(64),s=fresh();
 s.hidden={slide:true};s.removed={himalaya:true};s.custom={custom_0123456789abcdef:{name:'Hot chocolate',location:'Valcartier',notes:'',minutes:15,after:'tornado'}};
 assert.equal((await call('PUT',key,{revision:0,state:s})).status,200);
 assert.deepEqual((await (await call('GET',key)).json()).state,s);
});

test('D1 round-trips checklist edits and atomic activity time cuts',async()=>{
 const key='d'.repeat(64),s=fresh();s.packCustom={pack_0123456789abcdef:'Hand warmers'};s.packRemoved={boots:true};s.packed.pack_0123456789abcdef=true;s.durations.tornado=30;s.durations.rafting=30;s.custom={custom_0123456789abcdef:{name:'Hot chocolate',location:'Valcartier',notes:'',minutes:30,after:'tornado'}};
 assert.equal((await call('PUT',key,{revision:0,state:s})).status,200);
 assert.deepEqual((await (await call('GET',key)).json()).state,s);
});

test('D1 stores typed and repositioned custom activities',async()=>{
 const key='e'.repeat(64),s=fresh(),id='custom_2222222222222222';
 s.custom={[id]:{name:'Coffee',location:'',notes:'',minutes:15,after:'parl',before:true,rank:0,type:'dining'}};
 assert.equal((await call('PUT',key,{revision:0,state:s})).status,200);
 assert.deepEqual((await (await call('GET',key)).json()).state,s);
});

test('D1 translates an existing pre-split room on read and saves the upgraded plan',async()=>{
 const key='f'.repeat(64),hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)),id=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
 const legacy={durations:{slide:100},orders:{},done:{slide:true},packed:{boots:true}};
 db.prepare('INSERT INTO trip_rooms(id,revision,state) VALUES (?,3,?)').run(id,JSON.stringify(legacy));
 const result=await(await call('GET',key)).json();
 assert.equal(result.revision,3);assert.equal(result.state.stateVersion,2);assert.equal(result.state.durations.chateau,25);assert.equal(result.state.durations.slide,75);assert.equal(result.state.done.chateau,true);
 assert.equal((await call('PUT',key,result)).status,200);
 assert.equal(JSON.parse(db.prepare('SELECT state FROM trip_rooms WHERE id=?').get(id).state).stateVersion,2);
});

test('named trip uses its own schema and independent D1 room even with same key',async()=>{
 const {createModel}=await import('../model-core.mjs');
 const raw=fs.readFileSync(new URL('../public/trips/summer-example.json',import.meta.url),'utf8');
 const sample=createModel(JSON.parse(raw));
 const namedEnv={...env,ASSETS:{fetch:async request=>new URL(request.url).pathname==='/trips/summer-example.json'?new Response(raw):new Response('not found',{status:404})}};
 const named=(method,payload,slug='summer-example',id='summer-example')=>worker.fetch(new Request('https://test.example/api/trip',{method,headers:{Authorization:'Bearer '+token,'X-Nord-Config':slug,'X-Nord-Trip':id,...(payload?{'Content-Type':'application/json'}:{})},...(payload?{body:JSON.stringify(payload)}:{})}),namedEnv);
 const existing=await(await call('GET')).json();
 assert.equal((await named('GET')).status,404);
 const s=sample.fresh();s.packed.sunscreen=true;
 assert.equal((await named('PUT',{revision:0,state:s})).status,200);
 assert.deepEqual((await(await named('GET')).json()).state,s);
 assert.deepEqual((await(await call('GET')).json()),existing);
 assert.equal((await named('GET',undefined,'not-found','not-found')).status,404);
 assert.equal((await named('GET',undefined,'summer-example','wrong-id')).status,409);
 assert.equal((await named('GET',undefined,'../bad')).status,400);
});

test('admin catalog requires a server password, validates and publishes changes, and keeps invites pinned',async()=>{
 const adminEnv={...env,ADMIN_PASSWORD:'unit-test-password-long'};
 const admin=(method='GET',command,password='unit-test-password-long')=>worker.fetch(new Request('https://test.example/api/admin',{method,headers:{'X-Nord-Admin':encodeURIComponent(password),...(command?{'Content-Type':'application/json'}:{})},...(command?{body:JSON.stringify(command)}:{})}),adminEnv);
 const config=(slug='')=>worker.fetch(new Request('https://test.example/api/config'+(slug?'?trip='+slug:'')),adminEnv);
 assert.equal((await admin('GET',undefined,'wrong')).status,401);
 assert.equal((await worker.fetch(new Request('https://test.example/api/admin'),env)).status,503);
 let cat=await(await admin()).json();
 assert.equal(cat.revision,0);assert.equal(cat.defaultId,'quebec-2027-01-04');
 assert.equal((await(await config()).json()).id,cat.defaultId);
 assert.equal((await admin('POST',{revision:0,action:'default',id:'summer-example'},'wrong')).status,401);
 assert.equal((await admin('POST',{revision:0,action:'remove',id:cat.defaultId})).status,400);
 assert.equal((await admin('POST',{revision:0,action:'add',definition:{id:'invalid'}})).status,400);
 const trip=structuredClone(cat.trips.find(t=>t.id==='summer-example'));trip.id='autumn-test';trip.theme='autumn';
 let response=await admin('POST',{revision:cat.revision,action:'add',definition:trip});assert.equal(response.status,200);cat=await response.json();
 assert.equal((await admin('POST',{revision:0,action:'default',id:trip.id})).status,409);
 response=await admin('POST',{revision:cat.revision,action:'default',id:trip.id});assert.equal(response.status,200);cat=await response.json();
 assert.equal((await(await config()).json()).id,trip.id);
 assert.equal((await(await config('quebec-2027-01-04')).json()).id,'quebec-2027-01-04');
 // The original room still works after the public default changes.
 assert.equal((await call('GET')).status,200);
 trip.destination='Autumn example edited';
 response=await admin('POST',{revision:cat.revision,action:'edit',id:trip.id,definition:trip});assert.equal(response.status,200);cat=await response.json();
 assert.equal((await(await config()).json()).destination,'Autumn example edited');
 assert.equal((await admin('POST',{revision:cat.revision,action:'remove',id:trip.id})).status,400);
 response=await admin('POST',{revision:cat.revision,action:'default',id:'quebec-2027-01-04'});cat=await response.json();
 response=await admin('POST',{revision:cat.revision,action:'remove',id:trip.id});assert.equal(response.status,200);
 assert.equal((await config(trip.id)).status,404);
});

test('custom map coordinates persist through D1 room synchronization',async()=>{
 const key='9'.repeat(64),state=fresh(),id='custom_aaaaaaaaaaaaaaaa';
 state.custom={[id]:{name:'Coffee break',location:'New café',minutes:10,notes:'',after:'tornado',type:'dining',coordinates:[46.94275,-71.474]}};
 state.durations.tornado=30;state.durations.rafting=30;
 const put=await call('PUT',key,{revision:0,state});assert.equal(put.status,200);
 assert.deepEqual((await(await call('GET',key)).json()).state.custom[id].coordinates,[46.94275,-71.474]);
 const invalid={...state,custom:{[id]:{...state.custom[id],coordinates:[999,0]}}};
 assert.equal((await call('PUT','0'.repeat(64),{revision:0,state:invalid})).status,400);
});

test('D1 synchronizes engine-generated transfer decisions and accepted movement metadata',async()=>{
 const key='8'.repeat(64),state=fresh(),id='custom_abcdefabcdefabcd';
 state.transferDismissed={'lunch:parl':true};
 state.custom={[id]:{name:'Walk to lunch',location:'Rue Saint-Jean',minutes:10,notes:'Auto suggested transfer',after:'lunch',before:true,rank:0,type:'transport',mapRole:'move',routeMode:'walk',transferKey:'drop:lunch',coordinates:[46.81274,-71.21311]}};
 assert.equal((await call('PUT',key,{revision:0,state})).status,200);
 const stored=(await(await call('GET',key)).json()).state;
 assert.deepEqual(stored.transferDismissed,state.transferDismissed);
 assert.deepEqual(stored.custom[id],state.custom[id]);
});

test('D1 synchronizes validated cross-day relocation and protects shuttle-bound activities',async()=>{
 const key='7'.repeat(64),moved=relocateCandidate(fresh(),'snack','dinner',false);
 assert.ok(moved?.layout);
 assert.equal(schedule(moved).result.find(x=>x.id==='snack').day,0);
 assert.equal((await call('PUT',key,{revision:0,state:moved})).status,200);
 const stored=(await(await call('GET',key)).json()).state;
 assert.deepEqual(stored.layout,moved.layout);
 assert.equal(relocateCandidate(stored,'ice','lunch',false),null);
});

test('D1 preserves explicit timeline gaps and rejects invalid gaps',async()=>{
 const key='6'.repeat(64),s=timelineResize(fresh(),'lunch','right',-10).next;
 assert.equal((await call('PUT',key,{revision:0,state:s})).status,200);
 const r=await (await call('GET',key)).json();
 assert.deepEqual(r.state,s);
 assert.ok(timelineSegments(r.state,0).some(x=>x.kind==='gap'&&x.start===750&&x.end===760));
 assert.equal(schedule(r.state).result.find(x=>x.id==='parl').start,760);
 r.state.gaps.parl=-10;assert.equal((await call('PUT',key,r)).status,400);
});
