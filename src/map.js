// OpenStreetMap map, live street geometry and itinerary navigation.
// Coordinates [latitude, longitude]. OSRM returns GeoJSON [longitude, latitude].
const mapSeedFor=trip=>[EMBEDDED_TRIP,EMBEDDED_SAMPLE].find(t=>t.id===trip.id);
const mapCenterFor=trip=>trip.mapCenter||mapSeedFor(trip)?.mapCenter;
function mapPointFor(x,trip=TRIP,overrides={}){
 if(validCoords(x.coordinates))return x.coordinates;
 const points=trip.mapCoordinates||{};
 if(Object.hasOwn(points,x.place)&&validCoords(points[x.place]))return points[x.place];
 const address=Object.hasOwn(trip.locations||{},x.place)?trip.locations[x.place]:x.place;
 for(const [key,value] of Object.entries(trip.locations||{}))if(value===address&&validCoords(points[key]))return points[key];
 if(Object.hasOwn(overrides,address)&&validCoords(overrides[address]))return overrides[address];
 // Older dashboard catalogs may predate the map fields. Fill only unchanged seed addresses.
 const seed=mapSeedFor(trip);
 if(seed)for(const [key,value] of Object.entries(seed.locations||{}))if(value===address&&validCoords(seed.mapCoordinates?.[key]))return seed.mapCoordinates[key];
 return null;
}
const pointKey=p=>p.map(n=>n.toFixed(5)).join(',');
const routeModeFor=x=>x.routeMode||(x.type==='transport'&&x.icon==='bus'?'drive':'walk');
// Transport is a destination-based movement unless explicitly stationary.
function mapSamePlace(a,b,trip){
 if(!a||!b)return false;
 if(a.point&&b.point)return pointKey(a.point)===pointKey(b.point);
 const address=x=>String(trip.locations?.[x.place]||x.place||'').trim().toLowerCase();
 return !!address(a)&&address(a)===address(b);
}
function mapMovement(x,previous,trip){
 if(x.mapRole)return x.mapRole==='move';
 if(x.type!=='transport'&&x.icon!=='walk')return false;
 if(/\b(board(?:ing)?|wait(?:ing)?|buffer|check[ -]?in|safety margin)\b/i.test(x.name)&&!/[→]|\bwalk\b/i.test(x.name))return false;
 if(mapSamePlace(previous,x,trip))return false;
 return x.routeMode!=='none';
}
function makeMapPlan(items,trip,overrides={},scope='all'){
 const all=items.map(x=>({...x,point:mapPointFor(x,trip,overrides)}));
 const groups=new Map(),legs=[],unlinked=[];let previous=null;
 for(const x of all){
  x.movement=mapMovement(x,previous,trip);
  if(x.dur===0)continue;
  const same=mapSamePlace(previous,x,trip);
  if(!x.movement&&x.point&&(scope==='all'||x.day===Number(scope))){
   const key=pointKey(x.point);if(!groups.has(key))groups.set(key,{key,point:x.point,items:[]});groups.get(key).items.push(x);
  }
  if(previous&&!same){
   const from=previous,to=x,mode=routeModeFor(x),key=from.point&&to.point&&mode!=='none'?mode+'|'+pointKey(from.point)+'|'+pointKey(to.point):null;
   if(scope==='all'||x.day===Number(scope))legs.push({id:from.id+':'+to.id,from,to,mode,key,activity:x.movement?x:null,suggested:!x.movement});
  }else if(x.movement&&(scope==='all'||x.day===Number(scope)))unlinked.push(x);
  previous=x;
 }
 const stops=all.filter(x=>scope==='all'||x.day===Number(scope));
 return {stops,groups:[...groups.values()],legs,unlinked,missing:stops.filter(x=>!x.point)};
}
function transferSuggestions(items=schedule(state).result){
 return makeMapPlan(items,TRIP,mapCoordOverrides()).legs.filter(l=>l.suggested&&!state.transferDismissed?.[l.id]);
}
function suggestionById(id){return transferSuggestions().find(l=>l.id===id)}
function transferEstimate(leg){
 const r=leg.key?getStreetCache()[leg.key]:null;return validRoute(r)?r:null;
}
function suggestionTitle(leg){return (leg.mode==='drive'?'Travel to ':leg.mode==='bike'?'Cycle to ':'Walk to ')+leg.to.name}
function suggestionHTML(leg,compact=false){
 const r=transferEstimate(leg),eta=r?mapTimeText(r.seconds)+' estimated':leg.mode==='none'?'No street route requested':!leg.key?'Location coordinates needed':'Travel time not yet verified';
 return '<article id="'+(compact?'overview-':'')+'suggestion-'+esc(leg.id)+'" class="transfer-suggestion '+(compact?'compact':'')+(leg.mode==='walk'?' walk-suggestion':'')+'"><div class="suggestion-copy"><span class="suggestion-tag">Auto suggested</span><strong>'+esc(suggestionTitle(leg))+'</strong><small>From '+esc(leg.from.name)+' · '+esc(eta)+' · not scheduled</small></div><div class="suggestion-actions"><button data-action="reviewTransfer" data-id="'+esc(leg.id)+'">Keep</button><button data-action="dismissTransfer" data-id="'+esc(leg.id)+'" aria-label="Remove suggested transfer">Remove</button></div></article>';
}
function jumpToSuggestion(id){
 const leg=suggestionById(id);if(!leg)return;day=leg.to.day;autoDay=false;
 switchView('timeline');render();scrollToActivity(null,{smooth:true,explicit:true,anchorId:'suggestion-'+id});
}
function dismissTransfer(id){
 if(!suggestionById(id))return;const next=clone(state);next.transferDismissed??={};next.transferDismissed[id]=true;
 if(updateState(next)){if($('sheet').open)$('sheet').close();toast('Suggestion removed · map connection retained')}
}
function suggestionAnchor(leg){
 // Prefer the destination's flexible section. At a fixed boundary (or
 // overnight), use the preceding flexible activity instead.
 const before=leg.to.day===leg.from.day&&!leg.to.fixed;
 const x=before?leg.to:!leg.from.fixed?leg.from:null;
 if(!x)return null;
 if(x.custom){
  const c=state.custom[x.id];if(!c)return null;
  const peers=Object.entries(state.custom).filter(([id,v])=>!state.removed?.[id]&&v.after===c.after&&!!v.before===!!c.before).sort((a,b)=>(a[1].rank??100)-(b[1].rank??100));
  return {after:c.after,before:!!c.before,rank:peers.findIndex(([id])=>id===x.id)+(before?0:1),peers};
 }
 const peers=Object.entries(state.custom||{}).filter(([id,v])=>!state.removed?.[id]&&v.after===x.id&&!!v.before===before).sort((a,b)=>(a[1].rank??100)-(b[1].rank??100));
 return {after:x.id,before,rank:before?peers.length:0,peers};
}
let transferReview=null;
function reviewTransfer(id){
 const leg=suggestionById(id);if(!leg)return;
 const r=transferEstimate(leg),anchor=suggestionAnchor(leg);
 transferReview={id,customId:randomId('custom_'),cuts:{},anchor};
 const estimate=r?Math.max(5,Math.ceil(r.seconds/300)*5):'';
 showSheet(sheetHead(suggestionTitle(leg))+'<p>Auto suggested · '+esc(leg.from.name)+' → '+esc(leg.to.name)+'</p><p>'+(r?esc(mapTimeText(r.seconds))+' street estimate, rounded up to a five-minute slot.':'No street ETA yet. Enter your own travel allowance or open the map to find the estimate.')+'</p>'+(anchor?'<label class="activity-field" for="transferMinutes">Reserve minutes</label><input id="transferMinutes" class="activity-input" type="number" min="5" max="240" step="5" value="'+estimate+'"><div id="transferBudget"></div><button class="primary" id="transferKeep" data-action="saveTransfer">Keep in itinerary</button>':'<p>No adjacent flexible section. A new timed activity cannot be inserted without changing fixed bookings. Leave this suggestion visible or remove it.</p>')+'<button class="secondary" data-action="dismissTransfer" data-id="'+esc(id)+'">Remove suggestion</button>');
 if(anchor)refreshTransferBudget();
}
function transferDraft(){
 const leg=suggestionById(transferReview?.id),anchor=leg&&suggestionAnchor(leg),minutes=Number($('transferMinutes')?.value);
 if(!leg||!anchor||!Number.isInteger(minutes)||minutes<5||minutes>240||minutes%5)return {valid:false,error:'Enter 5–240 minutes in five-minute increments.'};
 if(Object.keys(state.custom||{}).length>=20)return {valid:false,error:'Maximum 20 custom activities.'};
 if(leg.mode==='none')return {valid:false,error:'This link has no street route mode. Add a suitable transfer manually if needed.'};
 const base=clone(state);base.custom??={};
 // Preserve exact order within a custom slot, not just append to the block.
 anchor.peers.forEach(([id],i)=>{base.custom[id].rank=i>=anchor.rank?i+1:i});
 const activity={after:anchor.after,before:anchor.before,rank:anchor.rank,name:suggestionTitle(leg).slice(0,100),minutes,location:placeName(leg.to.place).slice(0,180),...(validCoords(leg.to.point)?{coordinates:leg.to.point}:{}),type:'transport',mapRole:'move',routeMode:leg.mode,transferKey:leg.id,notes:('Auto suggested transfer from '+leg.from.name).slice(0,400)};
 const draft=insertionDraft(base,transferReview.customId,activity,transferReview.cuts,timeNow());
 if(draft.newItem){
  const ordered=draft.plan.result.filter(x=>x.dur>0),i=ordered.findIndex(x=>x.id===transferReview.customId);
  if(ordered[i-1]?.id!==leg.from.id||ordered[i+1]?.id!==leg.to.id)return {...draft,valid:false,error:'This exact gap cannot be scheduled without moving another activity.'};
 }
 return draft;
}
function refreshTransferBudget(){
 const d=transferDraft(),out=$('transferBudget'),save=$('transferKeep');if(!out||!save)return;
 const leg=suggestionById(transferReview?.id),anchor=leg&&suggestionAnchor(leg);
 const candidates=anchor?insertionCandidates(state,anchor.after,timeNow()):[];
 let html='<div class="budget-summary '+(d.valid?'':'need')+'"><strong>'+(d.valid?'Time fits ✓':d.required?'Need '+d.required+' more min':'Review time')+'</strong><small>'+esc(d.valid?fmt(d.newItem.start)+'–'+fmt(d.newItem.end)+' · Fixed bookings unchanged':d.error||'Shorten upcoming activities to make space.')+'</small></div>';
 if(!d.valid||Object.keys(transferReview.cuts).length)html+=candidates.map(x=>{const cut=transferReview.cuts[x.id]||0;return '<div class="budget-row"><div class="label">'+esc(x.name)+'<small>'+fmt(x.start)+'–'+fmt(x.end)+' · '+x.dur+'m → '+(x.dur-cut)+'m</small></div><div class="stepper"><button data-action="transferCut" data-id="'+esc(x.id)+'" data-dir="5" '+(cut+5>x.dur-x.min?'disabled':'')+'>−</button><output>−'+cut+'m</output><button data-action="transferCut" data-id="'+esc(x.id)+'" data-dir="-5" '+(!cut?'disabled':'')+'>+</button></div></div>'}).join('');
 out.innerHTML=html;save.disabled=!d.valid;
}
function handleTransferAction(action,id,dir){
 if(action==='reviewTransfer')return reviewTransfer(id);
 if(action==='dismissTransfer')return dismissTransfer(id);
 if(action==='transferCut'&&transferReview){
  const x=schedule(state).result.find(v=>v.id===id);if(!x)return;
  const n=Math.min(x.dur-x.min,Math.max(0,(transferReview.cuts[id]||0)+Number(dir)));
  if(n)transferReview.cuts[id]=n;else delete transferReview.cuts[id];refreshTransferBudget();return
 }
 if(action==='saveTransfer'&&transferReview){const d=transferDraft();if(!d.valid)return refreshTransferBudget();if(updateState(d.next)){$('sheet').close();transferReview=null;toast('Transfer added · fixed bookings protected')}}
}
let pathAuditTimer=null,pathAuditGeneration=0,pathAuditFingerprint='',pathAuditBusy=false,pathAuditFailures=new Map(),pathAuditTrip=null,pathAuditDone=false,pathAuditProgress={total:0,done:0},pathAuditCheckedAt=null,pathAuditReportContent=null;
function pathAuditPlan(){return makeMapPlan(schedule(state).result,TRIP,mapCoordOverrides())}
function pathAuditKey(plan=pathAuditPlan()){return JSON.stringify([TRIP.id,plan.stops.map(x=>[x.id,x.day,x.start,x.dur,x.point,x.movement,x.place,x.routeMode])])}
function pathAuditResult(plan=pathAuditPlan()){
 const cache=getStreetCache(),missing=plan.missing.length,unlinked=plan.unlinked.length;
 const gaps=plan.legs.filter(l=>l.suggested&&!state.transferDismissed?.[l.id]);
 const unknown=plan.legs.filter(l=>!l.key||!validRoute(cache[l.key]));
 const tooShort=plan.legs.filter(l=>l.activity&&l.key&&validRoute(cache[l.key])&&Math.ceil(cache[l.key].seconds/60)>l.activity.dur);
 return {plan,missing,unlinked,gaps,unknown,tooShort,verified:plan.legs.length-unknown.length};
}
function pathAuditReportHTML(r=pathAuditResult()){
 const rows=(items,fn)=>items.map(x=>'<div class="verify-report-row">'+fn(x)+'</div>').join('');
 const progress=pathAuditProgress.total?Math.round(100*pathAuditProgress.done/pathAuditProgress.total):100;
 return '<div class="budget-summary" role="status" aria-live="polite"><strong>'+(pathAuditBusy?'<i class="verify-spin" aria-hidden="true"></i>Verifying…':pathAuditDone?'Verification complete':'Ready to verify')+'</strong><small>'+r.verified+' / '+r.plan.legs.length+' verified street links · '+r.unknown.length+' unverified</small>'+(pathAuditDone&&pathAuditCheckedAt?'<small>Checked at '+esc(pathAuditCheckedAt)+'</small>':'')+'<small>'+r.gaps.length+' unscheduled transfers · '+r.tooShort.length+' travel slots shorter than street estimate.</small>'+(pathAuditBusy?'<div class="verify-progress"><i style="width:'+progress+'%"></i></div>':'')+'</div>'+rows(r.gaps,l=>esc(l.from.name)+' → '+esc(l.to.name)+'<small>Auto suggested · review in itinerary</small>')+rows(r.tooShort,l=>esc(l.activity.name)+'<small>Scheduled '+l.activity.dur+'m · route '+esc(mapTimeText(getStreetCache()[l.key].seconds))+'</small>')+rows(r.plan.missing,x=>esc(x.name)+'<small>Location coordinates missing</small>')+rows(r.plan.unlinked,x=>esc(x.name)+'<small>Travel origin or distinct destination missing</small>')+rows(r.unknown,l=>esc(l.from.name)+' → '+esc(l.to.name)+'<small>'+(!l.key?'No routable endpoints or mode':pathAuditFailures.has(l.key)?'Street route unavailable':'Not yet verified')+'</small>');
}
function renderPathAudit(){
 if(!appReady)return;
 const r=pathAuditResult(),label=(pathAuditBusy?'Verifying · ':pathAuditDone?'Complete · ':'')+r.verified+'/'+r.plan.legs.length+' street links · '+r.gaps.length+' suggestions'+(r.tooShort.length?' · '+r.tooShort.length+' short travel slots':'')+(r.missing||r.unlinked?' · '+(r.missing+r.unlinked)+' location issues':'')+(r.unknown.length&&!pathAuditBusy?' · '+r.unknown.length+' unverified':'');
 $('verifyStatus').textContent=label;
 for(const b of document.querySelectorAll('[data-action="mapVerify"]')){
  b.dataset.verifyLabel||=b.textContent.trim()||'Verify';
  const busy=String(pathAuditBusy);
  if(b.dataset.verifyBusy!==busy){b.dataset.verifyBusy=busy;b.innerHTML=pathAuditBusy?'<i class="verify-spin" aria-hidden="true"></i>Verifying…':esc(b.dataset.verifyLabel);b.setAttribute?.('aria-busy',busy)}
  if(b.dataset.verifyLabel==='Verify again')b.disabled=pathAuditBusy;
 }
 if($('sheet').open&&$('sheet').innerHTML.includes('id="pathVerificationReport"')){
  const report=pathAuditReportHTML(r);
  if(report!==pathAuditReportContent){$('pathVerificationReport').innerHTML=report;pathAuditReportContent=report}
 }
}
function showPathAudit(){
 if($('sheet').open&&$('sheet').innerHTML.includes('id="pathVerificationReport"')){renderPathAudit();return}
 pathAuditReportContent=pathAuditReportHTML();
 showSheet(sheetHead('Verify itinerary paths')+'<div class="sheet-actions verify-actions"><button type="button" class="primary" data-action="mapVerify" data-verify-label="Verify again" '+(pathAuditBusy?'disabled':'')+'>'+(pathAuditBusy?'<i class="verify-spin" aria-hidden="true"></i>Verifying…':'Verify again')+'</button></div><p>Every consecutive location is checked. Street estimates are not traffic, weather or boarding guarantees.</p><div id="pathVerificationReport">'+pathAuditReportContent+'</div>');
}
function queuePathAuditAfterEdit(){
 const signature=pathAuditKey();if(signature===pathAuditFingerprint)return;
 pathAuditFingerprint=signature;pathAuditGeneration++;pathAuditBusy=false;pathAuditDone=false;clearTimeout(pathAuditTimer);renderPathAudit();
 pathAuditTimer=setTimeout(()=>verifyTripPaths(false),350);
}
async function verifyTripPaths(manual=false){
 if(!appReady)return;
 clearTimeout(pathAuditTimer);
 if(pathAuditTrip!==TRIP.id){pathAuditFailures.clear();pathAuditTrip=TRIP.id}
 if(manual&&pathAuditBusy){showPathAudit();return}
 if(manual)pathAuditFailures.clear();
 const plan=pathAuditPlan(),generation=++pathAuditGeneration,trip=TRIP.id,cache=getStreetCache();
 pathAuditFingerprint=pathAuditKey(plan);pathAuditBusy=true;pathAuditDone=false;
 const needed=()=>generation===pathAuditGeneration&&TRIP.id===trip;
 const candidates=plan.legs.filter(l=>l.key&&!validRoute(cache[l.key])&&(manual||!pathAuditFailures.has(l.key)||Date.now()-pathAuditFailures.get(l.key)>300000));
 pathAuditProgress={total:candidates.length,done:0};renderPathAudit();if(manual)showPathAudit();
 // Request independently of the map viewport, keeping the shared rate-limited
 // queue and cache; no map tiles are loaded by this check.
 for(const batch of routeBatches(candidates,cache)){
  if(!needed())return;
  try{await queueStreetBatch(batch,needed);if(!needed())return;for(const l of batch)pathAuditFailures.delete(l.key)}
  catch(e){if(!needed())return;
   if(e.routeData&&batch.length>1){for(const l of batch){if(!needed())return;try{await queueStreetBatch([l],needed);if(needed())pathAuditFailures.delete(l.key)}catch{if(needed())pathAuditFailures.set(l.key,Date.now())}}}
   else for(const l of batch)pathAuditFailures.set(l.key,Date.now());
  }
  if(needed()){pathAuditProgress.done+=batch.length;renderPathAudit();}
 }
 if(needed()){
  pathAuditBusy=false;pathAuditDone=true;pathAuditCheckedAt=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});renderPathAudit();
  if(manual)toast('Verification complete · '+pathAuditResult().unknown.length+' unverified links');
  if(view==='map'&&mapPlan&&mapLines){
   for(const l of mapPlan.legs)if(l.key&&validRoute(cache[l.key])){mapFailed.delete(l.key);if(!mapLayerByLeg.has(l.id))showMapRoute(l,cache[l.key])}
   else if(l.key&&pathAuditFailures.has(l.key))mapFailed.add(l.key);
   renderMapTransferList();
  }
 }
}
function routeBatches(legs,cache){
 const batches=[];let batch=null;
 for(const leg of legs){
  if(!leg.key||cache[leg.key]){batch=null;continue}
  if(!batch||batch[0].mode!==leg.mode||batch.length>=8||pointKey(batch.at(-1).to.point)!==pointKey(leg.from.point)){batch=[];batches.push(batch)}
  batch.push(leg);
 }
 return batches;
}
function parseStreetRoute(data,count){
 const legs=data?.routes?.[0]?.legs;
 if(data?.code!=='Ok'||!Array.isArray(legs)||legs.length!==count)throw Error('Street route unavailable');
 return legs.map(leg=>{
  const path=(leg.steps||[]).flatMap(step=>step.geometry?.coordinates||[]).map(p=>[p[1],p[0]]);
  if(path.length<2||!path.every(validCoords)||!Number.isFinite(leg.duration)||leg.duration<0||!Number.isFinite(leg.distance)||leg.distance<0)throw Error('Incomplete street geometry');
  return {path,seconds:leg.duration,meters:leg.distance};
 });
}
const MAP_CACHE='nord-osrm-routes-v1',MAP_COORD_PREFIX='nord-map-coordinates-v1:';
const mapModeLabels={walk:'Walk',drive:'Road',bike:'Cycle',none:'No street route'};
let streetCache=null,lastStreetRequest=0,streetQueue=Promise.resolve();
const validRoute=r=>r&&Array.isArray(r.path)&&r.path.length>=2&&r.path.every(validCoords)&&Number.isFinite(r.seconds)&&r.seconds>=0&&Number.isFinite(r.meters)&&r.meters>=0;
function getStreetCache(){
 if(streetCache===null){streetCache=read(MAP_CACHE,{});if(!streetCache||typeof streetCache!=='object'||Array.isArray(streetCache))streetCache={};for(const [key,r] of Object.entries(streetCache))if(!validRoute(r)||Date.now()-(r.at||0)>30*86400000)delete streetCache[key]}
 return streetCache;
}
function saveStreetCache(){
 const cache=getStreetCache(),entries=Object.entries(cache).sort((a,b)=>(b[1].at||0)-(a[1].at||0)).slice(0,80);
 while(entries.length&&JSON.stringify(entries).length>1600000)entries.pop();
 // Limit persistent cache without dropping any routes currently displayed in memory.
 write(MAP_CACHE,Object.fromEntries(entries));
}
const sleepMap=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function queueStreetBatch(batch,stillNeeded){
 const task=streetQueue.catch(()=>{}).then(async()=>{
  if(!stillNeeded())return null;
  const cache=getStreetCache();
  if(batch.every(leg=>cache[leg.key]))return batch.map(leg=>cache[leg.key]);
  const wait=Math.max(0,1100-(Date.now()-lastStreetRequest));if(wait)await sleepMap(wait);
  if(!stillNeeded())return null;
  lastStreetRequest=Date.now();
  const service={walk:'foot',drive:'car',bike:'bike'}[batch[0].mode];
  const coords=[batch[0].from.point,...batch.map(x=>x.to.point)].map(p=>p[1]+','+p[0]).join(';');
  const url='https://routing.openstreetmap.de/routed-'+service+'/route/v1/driving/'+coords+'?steps=true&overview=false&geometries=geojson&alternatives=false';
  const response=await fetch(url,{referrerPolicy:'strict-origin-when-cross-origin',...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(20000)}:{})});
  if(!response.ok)throw Error('Routing service unavailable ('+response.status+')');
  let routes;try{routes=parseStreetRoute(await response.json(),batch.length)}catch(e){e.routeData=true;throw e}
  routes.forEach((r,i)=>{cache[batch[i].key]={...r,at:Date.now()}});
  saveStreetCache();return routes;
 });
 streetQueue=task.catch(()=>{});return task;
}
let mapInstance=null,mapTiles=null,mapMarkers=null,mapLines=null,mapTripId=null,mapScope='all',mapViewportMode='destination',mapSignature='',mapProgressSignature='',mapRenderer=null,mapMarkerByGroup=new Map(),mapPlan=null,mapGeneration=0,mapLibPromise=null,mapFailed=new Set(),mapLayerByLeg=new Map(),mapLoading=false,mapTileError=false,mapSelectedLeg=null;
// OpenFreeMap is an independent OSM-data provider, not a proxy for OSMF tiles.
const NORD_VECTOR_STYLE='https://tiles.openfreemap.org/styles/liberty';
// Cartographic roles, not a global invert/hue filter. Keep the travel overlays
// visually dominant. Every season has independently chosen map colors.
const NORD_MAP_PALETTES={
 winter:{land:'#152936',district:'#1b303e',park:'#25433f',wood:'#203b3c',grass:'#294747',wet:'#203b49',sand:'#34454c',ice:'#3c5864',water:'#183b52',stream:'#355b72',building:'#263d4b',outline:'#334b59',casing:'#172a36',minor:'#3c5362',path:'#647b82',major:'#526b77',motorway:'#687f88',rail:'#526671',boundary:'#47616d',text:'#e1ecec',street:'#b5c8d0',poi:'#a4c6bf',waterText:'#83aeca',halo:'#152936'},
 spring:{land:'#22342c',district:'#293d33',park:'#3c5540',wood:'#304c38',grass:'#465d43',wet:'#30474b',sand:'#555445',ice:'#526969',water:'#203f4c',stream:'#426474',building:'#354a3f',outline:'#415749',casing:'#24372f',minor:'#475e51',path:'#789179',major:'#617563',motorway:'#818c71',rail:'#647567',boundary:'#536b59',text:'#e9f0e3',street:'#c2d2c0',poi:'#bcd5b2',waterText:'#9dc0cc',halo:'#22342c'},
 summer:{land:'#16333a',district:'#204048',park:'#2b4f46',wood:'#25483e',grass:'#385d4b',wet:'#234a53',sand:'#5a5847',ice:'#46626a',water:'#123b51',stream:'#356278',building:'#294750',outline:'#365661',casing:'#17333d',minor:'#406273',path:'#719297',major:'#587d86',motorway:'#78949a',rail:'#526f78',boundary:'#4c7079',text:'#f4f3e6',street:'#c1d5d4',poi:'#c4dfb5',waterText:'#8dbfce',halo:'#16333a'},
 autumn:{land:'#302724',district:'#392f2b',park:'#444838',wood:'#3d4333',grass:'#514b35',wet:'#374644',sand:'#514235',ice:'#4c5559',water:'#273e4c',stream:'#475c69',building:'#483a34',outline:'#57483e',casing:'#332924',minor:'#62524b',path:'#918071',major:'#7c6552',motorway:'#987e60',rail:'#75685d',boundary:'#6c5b4e',text:'#f4e9dc',street:'#d4c3b4',poi:'#d8c696',waterText:'#9ebbc3',halo:'#302724'}
};
function themeNordMapStyle(base,theme){
 const p=NORD_MAP_PALETTES[theme]||NORD_MAP_PALETTES.winter;
 const style=JSON.parse(JSON.stringify(base));
 for(const layer of style.layers){
  const id=layer.id.toLowerCase(),source=layer['source-layer'],paint=layer.paint??={};
  if(layer.type==='background'){paint['background-color']=p.land;continue}
  // The low-zoom daytime shaded raster would clash with the vector palette.
  if(layer.type==='raster'&&id==='natural_earth'){layer.layout={...layer.layout,visibility:'none'};continue}
  if(layer.type==='fill'){
   let color=p.district;
   if(source==='water')color=p.water;
   else if(source==='park'||id.includes('cemetery'))color=p.park;
   else if(source==='building')color=p.building;
   else if(id.includes('wood'))color=p.wood;
   else if(id.includes('grass')||id.includes('pitch')||id.includes('track'))color=p.grass;
   else if(id.includes('wetland'))color=p.wet;
   else if(id.includes('ice'))color=p.ice;
   else if(id.includes('sand'))color=p.sand;
   else if(source==='transportation'||source==='aeroway')color=p.minor;
   delete paint['fill-pattern'];paint['fill-color']=color;
   if('fill-outline-color' in paint)paint['fill-outline-color']=source==='building'?p.outline:color;
   continue;
  }
  if(layer.type==='fill-extrusion'){paint['fill-extrusion-color']=p.building;continue}
  if(layer.type==='line'){
   let color=p.minor;
   if(source==='waterway')color=p.stream;
   else if(source==='park')color=p.wood;
   else if(source==='boundary')color=p.boundary;
   else if(id.includes('rail'))color=p.rail;
   else if(id.includes('casing'))color=p.casing;
   else if(id.includes('motorway'))color=p.motorway;
   else if(/trunk|primary|secondary|tertiary|_link/.test(id))color=p.major;
   else if(id.includes('path'))color=p.path;
   paint['line-color']=color;continue;
  }
  if(layer.type==='symbol'&&layer.layout?.['text-field']&&!id.includes('shield')){
   const isWater=source==='waterway'||source==='water_name';
   paint['text-color']=isWater?p.waterText:source==='place'?p.text:source==='poi'||source==='aerodrome_label'?p.poi:p.street;
   paint['text-halo-color']=p.halo;
   // Minor street names in the provider style lack a halo color.
   paint['text-halo-width']=source==='place'?1.5:1.2;
   paint['text-halo-blur']=.2;
  }
 }
 return style;
}
let nordBaseStylePromise=null,mapTilesTheme=null;
function loadNordBaseStyle(){
 if(!nordBaseStylePromise)nordBaseStylePromise=(async()=>{
  const r=await fetch(NORD_VECTOR_STYLE,{...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(10000)}:{})});
  if(!r.ok)throw Error('Map style unavailable');
  const style=await r.json();
  if(style.version!==8||!Array.isArray(style.layers)||!style.sources)throw Error('Invalid map style');
  return style;
 })().catch(e=>{nordBaseStylePromise=null;throw e});
 return nordBaseStylePromise;
}
const NORD_MAP_ATTRIBUTION='© <a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · © <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">OSRM / FOSSGIS</a>';
function loadMapCSS(href){
 if(document.querySelector('link[href="'+href+'"]'))return;
 const css=document.createElement('link');css.rel='stylesheet';css.href=href;document.head.append(css);
}
function loadMapScript(src,ready,integrity){
 if(ready())return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=src;script.async=true;script.crossOrigin='anonymous';
  if(integrity)script.integrity=integrity;
  const fail=()=>{clearTimeout(timer);script.remove();reject(Error('Map library unavailable. Check your internet connection.'))};
  const timer=setTimeout(fail,20000);
  script.onload=()=>{clearTimeout(timer);if(ready())resolve();else fail()};
  script.onerror=fail;document.head.append(script);
 });
}
function loadMapLibrary(){
 if(window.L?.map&&window.L?.maplibreGL)return Promise.resolve(window.L);
 if(mapLibPromise)return mapLibPromise;
 mapLibPromise=(async()=>{
  // Load only when opening Map. No background map requests or tile prefetching.
  loadMapCSS('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
  loadMapCSS('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css');
  await loadMapScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',()=>window.L?.map,'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=');
  await loadMapScript('https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js',()=>window.maplibregl?.Map);
  await loadMapScript('https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js',()=>window.L?.maplibreGL);
  return window.L;
 })().catch(e=>{mapLibPromise=null;throw e});
 return mapLibPromise;
}
function mountVectorBasemap(L,style,theme){
 if(mapTiles){try{mapInstance.removeLayer(mapTiles)}catch{}mapTiles=null}
 // WebGL layer lives in Leaflet's tile pane; routes/markers stay native Leaflet layers.
 $('nordMap').dataset.basemapStyle=typeof style==='string'?'fallback':'seasonal';
 const layer=L.maplibreGL({style,pane:'tilePane',attribution:NORD_MAP_ATTRIBUTION,interactive:false,attributionControl:false});
 mapTiles=layer;mapTilesTheme=theme;
 try{layer.addTo(mapInstance)}catch(e){try{mapInstance.removeLayer(layer)}catch{}mapTiles=null;mapTilesTheme=null;throw e}
 const gl=layer.getMaplibreMap?.();
 if(gl){
  const error=()=>{if(mapTiles!==layer)return;mapTileError=true;$('mapError').textContent='Basemap unavailable. Check your internet or WebGL settings and tap Retry.';renderMapTransferList()};
  const ready=()=>{if(mapTiles!==layer)return;mapTileError=false;$('mapError').textContent='';renderMapTransferList()};
  gl.on('error',error);gl.on('load',ready);gl.on('idle',()=>{if(gl.isStyleLoaded?.()&&gl.areTilesLoaded?.()&&!mapTileError)ready()});
 }
}
function mapStatusOf(x){return x.id===activeId?'current':x.dur===0?'skipped':isDone(x)?'past':'future'}
function mapProgressText(status){return {current:'In progress',past:'Completed',future:'Upcoming',skipped:'Skipped'}[status]}
function mapTimeText(seconds){if(seconds<60)return '<1 min';const n=Math.max(1,Math.round(seconds/60));return n>=60?Math.floor(n/60)+'h '+(n%60)+'m':n+' min'}
function mapDistanceText(meters){return meters>=1000?(meters/1000).toFixed(meters>=10000?0:1)+' km':Math.round(meters)+' m'}
function mapTag(leg){return mapModeLabels[leg.mode]||'Transfer'}
function legNote(leg){return leg.mode==='drive'?'Road estimate, not the booked bus or shuttle timetable.':leg.mode==='walk'?'Walking estimate · weather and queues not included.':leg.mode==='bike'?'Cycling estimate · conditions may vary.':'Street estimate not available.'}
function mapRouteHTML(leg,r){
 const x=leg.activity,type=x?cardType(x):'transport',status=mapLegStatus(leg),suggested=!x&&leg.suggested&&!state.transferDismissed?.[leg.id],clickable=!!x||suggested;
 const name=x?.name||suggestionTitle(leg),tag=clickable?'button':'div',attrs=x?' data-map-id="'+esc(x.id)+'"':suggested?' data-transfer-jump="'+esc(leg.id)+'"':'';
 return '<'+tag+' class="map-preview-card map-route-card type-'+esc(type)+' '+status+'"'+attrs+'><span class="map-preview-nophoto"><span class="map-preview-status">'+esc(mapProgressText(status))+'</span><span class="map-preview-category">'+esc(mapTag(leg))+'</span></span><span class="map-preview-copy">'+(x?'<span class="map-preview-time">Day '+(x.day+1)+' · '+fmt(x.start)+' – '+fmt(x.end)+'</span>':suggested?'<span class="map-preview-time">Auto suggested transfer</span>':'')+'<strong>'+esc(name)+'</strong><small class="route-endpoints">'+esc(leg.from.name)+' → '+esc(leg.to.name)+'</small><span class="map-route-stats"><span><b>'+esc(mapTimeText(r.seconds))+'</b><small>Street estimate</small></span><span><b>'+esc(mapDistanceText(r.meters))+'</b><small>Distance</small></span></span><small>'+esc(legNote(leg))+'</small>'+(clickable?'<span class="map-preview-link">'+(suggested?'Review in itinerary':'View in itinerary')+' <span aria-hidden="true">↗</span></span>':'')+'</span></'+tag+'>';
}
function mapRoutePopup(leg,r){
 const el=document.createElement('div');el.className='map-popup-single';
 el.innerHTML=mapRouteHTML(leg,r);
 el.addEventListener('click',e=>{const button=e.target.closest('[data-map-id],[data-transfer-jump]');if(!button)return;e.preventDefault();e.stopPropagation();if(button.dataset.mapId)jumpTo(button.dataset.mapId);else jumpToSuggestion(button.dataset.transferJump)});return el;
}
function mapActivityPreview(x){
 const status=mapStatusOf(x),photo=photoFor(x),type=cardType(x);
 return '<button class="map-preview-card type-'+esc(type)+' '+status+'" data-map-id="'+esc(x.id)+'" aria-label="Open itinerary activity: '+esc(x.name)+'">'+
  (photo?'<span class="map-preview-image"><img src="'+esc(photo)+'" alt="" loading="lazy"><span class="map-preview-shade"></span><span class="map-preview-status">'+esc(mapProgressText(status))+'</span></span>':'<span class="map-preview-nophoto"><span class="map-preview-status">'+esc(mapProgressText(status))+'</span><span class="map-preview-category">'+esc(ACTIVITY_TYPES[type]?.label||'Activity')+'</span></span>')+
  '<span class="map-preview-copy"><span class="map-preview-time">Day '+(x.day+1)+' · '+fmt(x.start)+' – '+fmt(x.end)+'</span><strong>'+esc(x.name)+'</strong>'+(x.subtitle?'<small>'+esc(x.subtitle)+'</small>':'')+
  '<span class="map-preview-link">View in itinerary <span aria-hidden="true">↗</span></span></span></button>';
}
function mapPopupForGroup(group,onChange=()=>{}){
 const el=document.createElement('div'),single=group.items.length===1;let listScroll=0;
 const showList=()=>{
  el.className='map-popup-group';
  el.innerHTML='<div class="map-popup-kicker">'+group.items.length+' activities at this location</div>'+group.items.map(x=>'<button class="map-popup-item '+mapStatusOf(x)+'" data-map-preview-id="'+esc(x.id)+'" aria-label="Preview '+esc(x.name)+'"><span class="pin-mini">'+(mapStatusOf(x)==='past'?'✓':mapStatusOf(x)==='current'?'●':'•')+'</span><span><strong>'+esc(x.name)+'</strong><small>Day '+(x.day+1)+' · '+fmt(x.start)+' · '+mapProgressText(mapStatusOf(x))+'</small></span><span>›</span></button>').join('');
 };
 const showPreview=x=>{
  el.className='map-popup-single';
  el.innerHTML=(!single?'<button class="map-preview-back" data-map-back="true" aria-label="Back to activities at this location"><span aria-hidden="true">‹</span> All activities</button>':'')+mapActivityPreview(x);
 };
 if(single)showPreview(group.items[0]);else showList();
 el.addEventListener('click',e=>{
  const button=e.target.closest('[data-map-preview-id],[data-map-back],[data-map-id]');if(!button)return;
  // Leaflet handles clicks at the map container. Replacing the clicked row
  // detaches its DOM ancestors before Leaflet can recognize a popup click.
  // Stop the event here, before rebuilding any popup content.
  e.preventDefault();e.stopPropagation();
  if(button.dataset.mapBack){
   showList();onChange();if(el.parentElement)el.parentElement.scrollTop=listScroll;
  }else if(button.dataset.mapPreviewId){
   const x=group.items.find(item=>item.id===button.dataset.mapPreviewId);if(!x)return;
   listScroll=el.parentElement?.scrollTop||0;showPreview(x);onChange();if(el.parentElement)el.parentElement.scrollTop=0;
  }else if(button.dataset.mapId)jumpTo(button.dataset.mapId);
 });
 return el;
}
function mapMarkerAppearance(group){
 const states=group.items.map(mapStatusOf),current=states.includes('current'),past=states.every(s=>s==='past'||s==='skipped');
 const cls=current?'current':past?'past':'future',count=group.items.length,label=count>1?String(count):past?'✓':current?'●':'';
 return {cls,z:current?1000:past?0:200,icon:window.L.divIcon({className:'nord-map-marker '+cls,html:'<span class="nord-pin '+(label?'has-label':'')+'"><b>'+esc(label)+'</b></span>',iconSize:[42,48],iconAnchor:[21,42],popupAnchor:[0,-37]})};
}
function showMapMarker(group){
 const L=window.L,{icon,z,cls}=mapMarkerAppearance(group),count=group.items.length;
 const name=count===1?group.items[0].name:count+' activities at '+placeName(group.items[0].place);
 const marker=L.marker(group.point,{icon,title:name,alt:name,zIndexOffset:z,riseOnHover:true,keyboard:true});
 let popupContent=null;
 marker.bindPopup(()=>popupContent??=mapPopupForGroup(group,()=>marker.getPopup?.()?.update?.()),{maxWidth:count===1?250:290,minWidth:205,autoPanPaddingTopLeft:[14,54],autoPanPaddingBottomRight:[14,20]});
 marker.on('popupclose',()=>{popupContent=null});
 marker.addTo(mapMarkers);mapMarkerByGroup.set(group.key,{marker,group,cls});
}
// A moving card occupies the transfer to its stated destination. Other
// activities represent arrival: their incoming transfer is over at start.
function mapLegStatus(leg,t=timeNow()){
 const x=leg.to,arrived=DAYS[x.day]<t.date||(DAYS[x.day]===t.date&&t.min>=x.start);
 const ended=DAYS[x.day]<t.date||(DAYS[x.day]===t.date&&t.min>=x.end);
 const moving=!!leg.activity;
 if(x.dur===0||state.done[x.id]===true||ended)return 'past';
 if(moving&&arrived&&leg.mode!=='none')return 'current';
 return arrived?'past':'future';
}
function mapLegStyle(leg,selected=false){
 const status=mapLegStatus(leg),past=status==='past',current=status==='current';
 const colors={winter:['#8ad7df','#ffc581'],spring:['#9cd3a5','#f0baac'],summer:['#8ce4d1','#ffcd78'],autumn:['#d4be8a','#ffaf70']},palette=colors[TRIP.theme]||colors.winter;
 return {color:past?'#89949b':current?palette[1]:palette[0],weight:current?(selected?7:5.5):past?(selected?4:2.8):(selected?6:4),opacity:past?.38:current?1:.9,dashArray:leg.mode==='walk'&&!current?'7 5':null,lineCap:'round'};
}
function mapRouteCasing(leg,style){
 const status=mapLegStatus(leg),current=status==='current',past=status==='past';
 return {weight:style.weight+(current?14:past?1.5:3),color:current?style.color:past?'#424b50':'#13232a',opacity:current?.21:past?.32:.75,interactive:false,lineCap:'round'};
}
function refreshRouteStyles(){
 for(const [id,l] of mapLayerByLeg){
  const style=mapLegStyle(l.leg,mapSelectedLeg===id),current=mapLegStatus(l.leg)==='current';
  l.line.setStyle(style);l.casing.setStyle(mapRouteCasing(l.leg,style));
  l.line.getElement?.()?.classList.toggle('nord-route-current',current);
 }
 // Overlapping roads: completed segments underneath upcoming and live
 // segments. Preserve one click target for each complete route.
 const order={past:0,future:1,current:2};
 for(const l of [...mapLayerByLeg.values()].sort((a,b)=>order[mapLegStatus(a.leg)]-order[mapLegStatus(b.leg)])){
  l.casing.bringToFront?.();l.line.bringToFront?.();l.hit.bringToFront?.();
 }
}
function updateMapProgress(){
 for(const entry of mapMarkerByGroup.values()){
  const {icon,z,cls}=mapMarkerAppearance(entry.group);
  if(cls!==entry.cls){entry.marker.setIcon?.(icon);entry.marker.setZIndexOffset?.(z);entry.cls=cls}
 }
 refreshRouteStyles();renderMapTransferList();
}
function showMapRoute(leg,r){
 if(!mapLines||!validRoute(r))return;
 const L=window.L,style=mapLegStyle(leg,mapSelectedLeg===leg.id);
 // Keep the full itinerary geometry mounted. A padded SVG gives the
 // existing paths room to pan offscreen without viewport-edge clipping.
 const geometry={renderer:mapRenderer||undefined,noClip:true,smoothFactor:0.8};
 const casing=L.polyline(r.path,{...geometry,...mapRouteCasing(leg,style)}).addTo(mapLines);
 const line=L.polyline(r.path,{...geometry,...style}).addTo(mapLines);
 const hit=L.polyline(r.path,{...geometry,weight:21,color:'#ffffff',opacity:0,interactive:true}).addTo(mapLines);
 hit.bindPopup(()=>mapRoutePopup(leg,r),{maxWidth:285});
 line.bindPopup(()=>mapRoutePopup(leg,r),{maxWidth:285});
 const select=()=>{mapSelectedLeg=leg.id;refreshRouteStyles();renderMapTransferList()};
 hit.on('click',select);line.on('click',select);
 mapLayerByLeg.set(leg.id,{line,casing,hit,leg,r});refreshRouteStyles();
}
function syncMapViewportButtons(){
 const city=!!mapCenterFor(TRIP)&&mapViewportMode==='destination';
 $('mapCity').hidden=!mapCenterFor(TRIP);
 $('mapCity').classList.toggle('chosen',city);$('mapFit').classList.toggle('chosen',!city);
 $('mapCity').setAttribute?.('aria-pressed',String(city));$('mapFit').setAttribute?.('aria-pressed',String(!city));
}
function fitNordMap(city=mapViewportMode==='destination',{animate=true}={}){
 if(!mapInstance||!mapPlan)return;
 const center=mapCenterFor(TRIP);mapViewportMode=city&&center?'destination':'all';syncMapViewportButtons();
 if(city&&center){mapInstance.setView(center.coordinates,center.zoom,{animate});return}
 const points=[...mapPlan.groups.map(g=>g.point),...mapPlan.legs.flatMap(l=>[l.from.point,l.to.point]).filter(Boolean)];
 if(points.length===1)mapInstance.setView(points[0],16);else if(points.length>1)mapInstance.fitBounds(window.L.latLngBounds(points),{padding:[35,40],maxZoom:16,animate:false});
 else if(center)mapInstance.setView(center.coordinates,center.zoom);else mapInstance.setView([20,0],2);
}
function mapCoordOverrides(){return read(MAP_COORD_PREFIX+TRIP.id,{})||{}}
function mapFilters(){
 const list=[['all','All days'],...TRIP.days.map((d,i)=>[String(i),d.shortLabel])];
 $('mapFilters').innerHTML=list.map(([id,label])=>'<button class="map-filter '+(mapScope===id?'chosen':'')+'" data-action="mapScope" data-id="'+esc(id)+'" aria-pressed="'+(mapScope===id)+'">'+esc(label)+'</button>').join('');
 syncMapViewportButtons();
}
function renderMapTransferList(){
 if(!mapPlan)return;
 const cache=getStreetCache();
 const ready=mapPlan.legs.filter(l=>l.key&&validRoute(cache[l.key])).length;
 $('mapCounts').textContent=mapPlan.stops.length+' activities · '+mapPlan.groups.length+' locations'+(preview?' · Preview':'');
 $('mapRouteCount').textContent=ready+' / '+mapPlan.legs.filter(l=>l.key).length+' routed';
 const fail=mapPlan.legs.filter(l=>l.key&&mapFailed.has(l.key)).length;
 $('mapLoading').textContent=mapLoading?'Finding street routes…':fail?fail+' routes unavailable · retry when online':ready?'Tap a path to see travel time':'No street routes available';
 const basicStyle=!!mapTiles&&$('nordMap').dataset.basemapStyle==='fallback';
 if(mapTileError)$('mapLoading').textContent+=' · map tiles unavailable';
 else if(basicStyle)$('mapLoading').textContent+=' · basic map style';
 $('mapRetry').hidden=!fail&&!mapTileError&&!basicStyle;
 $('mapTransfers').innerHTML=mapPlan.legs.map(l=>{
  const r=l.key?cache[l.key]:null;
  const text=r?mapTimeText(r.seconds)+' · '+mapDistanceText(r.meters):!l.key?'No street route / location missing':mapFailed.has(l.key)?'Route unavailable':'Getting route…';
  return '<button class="map-transfer '+mapLegStatus(l)+' '+(mapSelectedLeg===l.id?'selected':'')+'" data-action="mapLeg" data-id="'+esc(l.id)+'" '+(!r&&!l.suggested&&!l.activity?'disabled':'')+'><span><strong>'+esc(l.from.name)+' → '+esc(l.to.name)+'</strong><small>'+esc(mapTag(l))+' · '+esc(text)+(l.suggested&&!state.transferDismissed?.[l.id]?' · Auto suggested':'')+'</small></span><span>›</span></button>';
 }).join('')||'<p class="map-small">No transfers between different known locations.</p>';
 $('mapStops').innerHTML=mapPlan.stops.map(x=>'<div class="map-stop-row '+mapStatusOf(x)+'"><button data-action="mapJump" data-id="'+esc(x.id)+'"><span class="pin-mini">'+(mapStatusOf(x)==='past'?'✓':mapStatusOf(x)==='current'?'●':'•')+'</span><span><strong>'+esc(x.name)+'</strong><small>Day '+(x.day+1)+' · '+fmt(x.start)+'</small></span><span>›</span></button>'+(!x.point?'<button class="map-locate" data-action="mapLocate" data-id="'+esc(x.id)+'">Locate</button>':'')+'</div>').join('');
 const unrouted=mapPlan.legs.filter(l=>!l.key||mapFailed.has(l.key)).length;
 const pending=mapPlan.legs.filter(l=>l.suggested&&!state.transferDismissed?.[l.id]).length;
 $('mapMissing').textContent=[mapPlan.missing.length?mapPlan.missing.length+' activities need coordinates · locate them below.':'',mapPlan.unlinked.length?mapPlan.unlinked.length+' movement activities lack distinct endpoints.':'',unrouted?unrouted+' links have no verified street route. Check the transfer list or retry.':'',pending?pending+' unscheduled transfers · review their suggested cards in Itinerary.':''].filter(Boolean).join(' ');
 renderPathAudit();$('mapNote').textContent=TRIP.mapNote||mapSeedFor(TRIP)?.mapNote||'Route estimates use the street network and do not include waiting times.';
}
async function routeMapPlan(plan,generation){
 const cache=getStreetCache(),stillNeeded=()=>generation===mapGeneration&&view==='map';
 mapLoading=true;renderMapTransferList();
 for(const batch of routeBatches(plan.legs,cache)){
  if(!stillNeeded())return;
  try{
   const result=await queueStreetBatch(batch,stillNeeded);
   if(!stillNeeded())return;
   if(result)for(const leg of batch){mapFailed.delete(leg.key);if(!mapLayerByLeg.has(leg.id))showMapRoute(leg,cache[leg.key])}
  }catch(e){
   if(!stillNeeded())return;
   // One inaccessible segment must not erase all the other legs in a batch.
   if(e.routeData&&batch.length>1){
    for(const leg of batch){
     if(!stillNeeded())return;
     try{const result=await queueStreetBatch([leg],stillNeeded);if(!stillNeeded())return;if(result&&!mapLayerByLeg.has(leg.id)){mapFailed.delete(leg.key);showMapRoute(leg,cache[leg.key])}}
     catch{if(stillNeeded())mapFailed.add(leg.key)}
     if(stillNeeded())renderMapTransferList();
    }
   }else for(const leg of batch)mapFailed.add(leg.key)
  }
  if(stillNeeded())renderMapTransferList();
 }
 if(stillNeeded()){mapLoading=false;renderMapTransferList()}
}
async function refreshNordMap({fit=false,retry=false}={}){
 if(view!=='map'||!appReady)return;
 if(mapTripId!==TRIP.id){mapTripId=TRIP.id;mapScope='all';mapViewportMode='destination';mapSignature='';mapSelectedLeg=null;fit=true}
 const plan=makeMapPlan(schedule(state).result,TRIP,mapCoordOverrides(),mapScope);
 const signature=JSON.stringify([TRIP.id,TRIP.theme,mapScope,plan.stops.map(x=>[x.id,x.day,x.start,x.dur,x.point,x.name,x.subtitle,x.place,x.type,x.icon,x.routeMode,x.mapRole])]);
 const progressSignature=JSON.stringify([plan.stops.map(mapStatusOf),plan.legs.map(l=>[mapLegStatus(l),!!state.transferDismissed?.[l.id]])]);
 if(!retry&&signature===mapSignature&&mapInstance&&mapTiles&&mapTilesTheme===TRIP.theme){
  if(progressSignature!==mapProgressSignature){mapProgressSignature=progressSignature;updateMapProgress()}
  if(fit){mapInstance.invalidateSize({pan:false});fitNordMap(undefined,{animate:false})}
  return
 }
 mapSignature=signature;mapProgressSignature=progressSignature;mapPlan=plan;mapFilters();mapLoading=true;renderMapTransferList();
 const generation=++mapGeneration;
 try{
  const L=await loadMapLibrary();if(generation!==mapGeneration||view!=='map')return;
  if(!mapInstance){
   mapInstance=L.map('nordMap',{zoomControl:false,attributionControl:true,scrollWheelZoom:false,minZoom:2,maxZoom:19}).setView([20,0],2);
   L.control.zoom({position:'bottomright'}).addTo(mapInstance);
   mapMarkers=L.layerGroup().addTo(mapInstance);mapLines=L.layerGroup().addTo(mapInstance);
   mapRenderer=L.svg?.({padding:1.0})||null;fit=true;
  }
  if(retry){mapFailed.clear();mapTileError=false}
  $('mapError').textContent='';$('nordMap').classList.remove('map-unavailable');
  if(!mapTiles||retry||mapTilesTheme!==TRIP.theme){
   const theme=TRIP.theme;
   let style=NORD_VECTOR_STYLE;
   try{style=themeNordMapStyle(await loadNordBaseStyle(),theme)}catch{/* keep the provider URL and fallback filter */}
   if(generation!==mapGeneration||view!=='map')return;
   try{mountVectorBasemap(L,style,theme)}catch(e){mapTileError=true;$('mapError').textContent='Basemap unavailable. WebGL may be disabled. Activities and routes are still accessible.'}
  }else if(mapTileError)$('mapError').textContent='Basemap unavailable. Tap Retry.';

  mapInstance.closePopup();mapMarkers.clearLayers();mapLines.clearLayers();mapLayerByLeg.clear();mapMarkerByGroup.clear();
  for(const g of plan.groups)showMapMarker(g);
  const cache=getStreetCache();for(const l of plan.legs)if(l.key&&validRoute(cache[l.key]))showMapRoute(l,cache[l.key]);
  mapInstance.invalidateSize({pan:false});if(fit)fitNordMap(undefined,{animate:false});
  renderMapTransferList();routeMapPlan(plan,generation);
 }catch(e){if(generation!==mapGeneration||view!=='map')return;$('mapError').textContent='Map unavailable. '+(e.message||'Check your internet connection.');$('nordMap').classList.add('map-unavailable');$('mapRetry').hidden=false;$('mapLoading').textContent='Activity list still works';mapLoading=false;mapSignature='';}
}
function leaveNordMap(){mapGeneration++;mapSignature='';mapLoading=false;mapViewportMode='destination';if(mapInstance)mapInstance.closePopup()}
function selectMapLeg(id){
 const layer=mapLayerByLeg.get(id);
 if(!layer){const leg=mapPlan?.legs.find(l=>l.id===id);if(leg?.suggested&&!state.transferDismissed?.[id])jumpToSuggestion(id);else if(leg?.activity)jumpTo(leg.activity.id);else toast('Street route unavailable.');return}
 mapSelectedLeg=id;refreshRouteStyles();
 const mid=layer.r.path[Math.floor(layer.r.path.length/2)];
 mapInstance.fitBounds(window.L.latLngBounds(layer.r.path),{padding:[35,50],maxZoom:16,animate:false});layer.line.openPopup(mid);renderMapTransferList();
}
let mapLocateId=null,lastGeoRequest=0,geoResults=[];
function mapLocate(id){
 const x=schedule(state).result.find(v=>v.id===id);if(!x)return;
 mapLocateId=id;geoResults=[];
 showSheet(sheetHead('Locate activity')+'<p>'+esc(x.name)+'</p><label class="activity-field">Search address</label><input id="mapSearch" class="activity-input" value="'+esc(placeName(x.place))+'"><button class="secondary" data-action="mapSearch">Search OpenStreetMap</button><div id="mapGeoResults"></div><p class="map-small">Or enter coordinates from OpenStreetMap (latitude, longitude).</p><input id="mapLat" class="activity-input" type="number" step="any" placeholder="Latitude"><input id="mapLng" class="activity-input" type="number" step="any" placeholder="Longitude"><div id="mapGeoError" class="admin-error" role="status"></div><button class="primary" data-action="mapSavePoint">Save location</button>');
}
async function searchMapLocation(){
 const q=$('mapSearch').value.trim();if(!q)return;
 if(location.protocol==='file:'){$('mapGeoError').textContent='Address search needs the hosted app. Use coordinates to test this downloaded version.';return}
 if(Date.now()-lastGeoRequest<1100)return;
 lastGeoRequest=Date.now();const id=mapLocateId;
 $('mapGeoError').textContent='Searching…';
 try{
  const r=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=4&q='+encodeURIComponent(q),{referrerPolicy:'strict-origin-when-cross-origin'});
  if(!r.ok)throw Error('Search unavailable');const data=await r.json();if(mapLocateId!==id||!$('sheet').open)return;
  geoResults=data.filter(v=>validCoords([Number(v.lat),Number(v.lon)]));
  $('mapGeoResults').innerHTML=geoResults.map((v,i)=>'<button class="secondary" data-action="mapGeoPick" data-id="'+i+'">'+esc(v.display_name)+'</button>').join('');
  $('mapGeoError').textContent=geoResults.length?'Choose the correct result.':'No match. Enter coordinates manually.';
 }catch(e){if(mapLocateId===id&&$('sheet').open)$('mapGeoError').textContent=e.message}
}
function saveMapLocation(){
 const x=schedule(state).result.find(v=>v.id===mapLocateId);
 const a=$('mapLat').value.trim(),b=$('mapLng').value.trim(),p=[Number(a),Number(b)];
 if(!x||!a||!b||!validCoords(p)){$('mapGeoError').textContent='Enter valid latitude and longitude.';return}
 if(x.custom){const next=clone(state);next.custom[x.id].coordinates=p;if(!updateState(next))return}
 else{const next={...mapCoordOverrides(),[placeName(x.place)]:p};if(!write(MAP_COORD_PREFIX+TRIP.id,next)){$('mapGeoError').textContent='Could not save location in this browser.';return}}
 $('sheet').close();mapSignature='';queuePathAuditAfterEdit();refreshNordMap({fit:true});
}
function handleMap(action,id){
 if(action==='mapVerify')return verifyTripPaths(true);
 if(action==='mapVerifyReport')return showPathAudit();
 if(action==='mapScope'){if(id!=='all'&&(!/^\d+$/.test(id)||Number(id)>=DAYS.length))return;mapScope=id;mapSelectedLeg=null;refreshNordMap({fit:true});return}
 if(action==='mapFit')return fitNordMap(false);
 if(action==='mapCity')return fitNordMap(true);
 if(action==='mapRetry')return refreshNordMap({retry:true});
 if(action==='mapJump')return jumpTo(id);
 if(action==='mapLeg')return selectMapLeg(id);
 if(action==='mapLocate')return mapLocate(id);
 if(action==='mapSearch')return searchMapLocation();
 if(action==='mapGeoPick'){const v=geoResults[Number(id)];if(v){$('mapLat').value=v.lat;$('mapLng').value=v.lon;$('mapGeoError').textContent='Check coordinates, then save.'}return}
 if(action==='mapSavePoint')return saveMapLocation();
}
