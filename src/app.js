
const $=id=>document.getElementById(id);
const ICON={bus:'🚌',walk:'↗',bag:'▣',food:'🍴',landmark:'🏛',sled:'🛷',camera:'📷',hotel:'🏨',pool:'♒',spark:'✧',skate:'⛸',ticket:'🎟',ice:'❄'};

const glyphs={
 share:'<path d="M12 15V3m-4 4 4-4 4 4M8 9H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-3"/>',
 homeadd:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8m-4-4h8"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 list:'<path d="M10 6h10M10 12h10M10 18h10M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
 bag:'<rect x="5" y="7" width="14" height="14" rx="2"/><path d="M9 7V4h6v3M9 11v6M15 11v6"/>',
 ticket:'<path d="M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4V5Z"/><path d="M13 5v3m0 2v4m0 2v3"/>',
 map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
 pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
 time:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2M5 3l-2 2M19 3l2 2"/>',
 check:'<path d="m5 12 4 4 10-10"/>',
 grip:'<circle cx="9" cy="5" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="19" r="1"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};
function glyph(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(glyphs[name]||glyphs.more)+'</svg>'}
let {TRIP,DAYS,PLACES,BLOCKS,ITEMS,PACKING,ACTIVITY_TYPES,REMOVABLE,packingItems,packingLabel,itemFor,mayRemove,blockItems,customMoveCandidate,relocateCandidate,moveScope,fresh,upgradeState,schedule,validate,futureAt,insertionCandidates,insertionDraft,timelineSegments,timelineResize,timelineAllocate,timelineCreate}=createModel(EMBEDDED_TRIP);
let PHOTO=Object.fromEntries(Object.values(ITEMS).filter(x=>x.image).map(x=>[x.id,x.image]));
function selectModel(raw){const model=createModel(raw);({TRIP,DAYS,PLACES,BLOCKS,ITEMS,PACKING,ACTIVITY_TYPES,REMOVABLE,packingItems,packingLabel,itemFor,mayRemove,blockItems,customMoveCandidate,relocateCandidate,moveScope,fresh,upgradeState,schedule,validate,futureAt,insertionCandidates,insertionDraft,timelineSegments,timelineResize,timelineAllocate,timelineCreate}=model);PHOTO=Object.fromEntries(Object.values(ITEMS).filter(x=>x.image).map(x=>[x.id,x.image]));}
const photoFor=x=>x.image||null;
function isDone(x,t=timeNow()){if(Object.hasOwn(state.done,x.id))return state.done[x.id];return x.dur>0&&(DAYS[x.day]<t.date||(DAYS[x.day]===t.date&&x.end<=t.min))}
function checkButton(x,done){return '<button data-action="check" data-id="'+x.id+'" class="check '+(done?'yes':'')+'" aria-label="'+(done?'Mark not completed: ':'Complete: ')+esc(x.name)+'" aria-pressed="'+done+'">'+glyph('check')+'</button>'}

const clone=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const fmt=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const placeName=place=>Object.hasOwn(PLACES,place)?PLACES[place]:place;
const maps=place=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(placeName(place));
const displayDur=m=>m>=60?Math.floor(m/60)+'h '+(m%60?m%60+'m':''):m+'m';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const write=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v));return true}catch{return false}};
const validToken=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const configSlug=new URL('https://local.invalid/'+(location.search||'')).searchParams.get('trip')||'';
let localKey,roomKey,roomPrefix,token=null,state,rev=0,dirty=false,conflict=null,syncing=false,syncStatus='Local only',seq=0,tz,appReady=false;
let hideWalks=false;
let view='timeline',day=0,autoDay=true,preview=null,toastTimer,activeId=null,drag=null,renderPending=false,lastMinute="",suppressGripClick=0;
const seasonMark={winter:'❄',spring:'✿',summer:'☀',autumn:'◆'};
function configureKeys(){
 const suffix=TRIP.id===LEGACY_TRIP_ID?'':':'+TRIP.id;
 localKey='nord-trip-local-v1'+suffix;roomKey='nord-trip-room-v1'+suffix;roomPrefix='nord-room-'+(suffix?suffix+':':'');
}
function roomStorageKey(){return token?roomPrefix+token:localKey}
function applyPresentation(){
 document.documentElement.dataset.theme=TRIP.theme;
 document.title=TRIP.title;
 $('themeColor').content=({winter:'#101f2a',spring:'#18211f',summer:'#10242a',autumn:'#251c1b'})[TRIP.theme];
 $('brandMark').textContent=seasonMark[TRIP.theme];$('brandSubtitle').textContent=TRIP.brandSubtitle;
 $('heroEyebrow').textContent=TRIP.hero.eyebrow;$('heroTitle').innerHTML=esc(TRIP.hero.greeting)+'<br><em>'+esc(TRIP.hero.heading)+'</em>';
 $('heroMeta').innerHTML=[TRIP.hero.route,...TRIP.hero.details].map(esc).join(' <span>·</span> ');
 $('tripHero').style.setProperty?.('--hero-image',TRIP.hero.image?'url('+JSON.stringify(TRIP.hero.image)+')':'none');
 $('bookings').innerHTML=TRIP.bookings.map(x=>'<div class="booking"><span class="tile-icon">'+glyph(x.icon)+'</span><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.detail||'')+'</small></div><div class="booking-side">'+(x.status?'<span class="tag"'+(x.highlight?' style="color:var(--gold)"':'')+'>'+esc(x.status)+'</span>':'')+(x.website?'<a class="booking-site" href="'+esc(x.website)+'" target="_blank" rel="noopener noreferrer">Website ↗</a>':'')+'</div></div>').join('');
 $('bookingNote').textContent=TRIP.bookingNote;
}
function activateTrip(raw,{useHash=false}={}){
 selectModel(raw);configureKeys();const hashToken=useHash&&location.protocol!=='file:'?location.hash.match(/^#trip=([a-f0-9]{64})$/)?.[1]:null;
 const storedToken=read(roomKey,null);token=location.protocol==='file:'?null:hashToken||(validToken(storedToken)?storedToken:null);
 if(token&&hashToken){write(roomKey,token);history.replaceState(null,'',location.pathname+(location.search||''));}
 document.documentElement.dataset.room=token?'true':'false';
 const record=read(roomStorageKey(),{state:fresh(),revision:0,dirty:false}),upgraded=upgradeState(record.state);
 state=validate(upgraded)?upgraded:fresh();rev=Number.isSafeInteger(record.revision)&&record.revision>=0?record.revision:0;dirty=!!record.dirty;conflict=null;syncing=false;syncStatus=token?'Connecting…':'Local only';seq++;
 tz=new Intl.DateTimeFormat('en-CA',{timeZone:TRIP.timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 day=0;autoDay=true;preview=null;drag=null;activeId=null;lastMinute='';openSwipe=null;overviewSwipe=null;renderPending=false;
 applyPresentation();switchView('timeline');appReady=true;render();clearTimeout(pathAuditTimer);pathAuditGeneration++;pathAuditBusy=false;pathAuditDone=false;pathAuditCheckedAt=null;pathAuditFingerprint=pathAuditKey();renderPathAudit();focusItinerary();setSync(syncStatus,token?'warn':'');if(token)sync();
 if(record.state&&!validate(upgraded))toast('Saved edits do not match this trip definition. The original schedule is shown; the saved copy was not overwritten.');
}
function timeNow(){if(preview)return {date:DAYS[preview.day],min:preview.min,sec:0};const p=Object.fromEntries(tz.formatToParts(new Date()).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,min:+p.hour*60 + +p.minute,sec:+p.second}}
function saveLocal(){if(!write(roomStorageKey(),{state,revision:rev,dirty}))toast('Local saving is unavailable in this browser.');}
function updateState(next){if(!validate(next)){toast('That change would break a fixed time.');return false} state=next;seq++;dirty=!!token;saveLocal();render();queuePathAuditAfterEdit();if(token)sync();return true}
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3800)}
function setSync(msg,kind=''){syncStatus=msg;$('syncText').textContent=msg;$('syncDot').className='dot '+kind}
async function api(method,payload,room=token){const r=await fetch('/api/trip',{method,headers:{Authorization:'Bearer '+room,'X-Nord-Trip':TRIP.id,'X-Nord-Config':TRIP.id,...(payload?{'Content-Type':'application/json'}:{})},...(payload?{body:JSON.stringify(payload)}:{}),cache:'no-store'});let data;try{data=await r.json()}catch{throw new Error('Sync server not configured')}return {status:r.status,data}}
async function sync(){
 if(!token||syncing||conflict||drag)return;
 if(location.protocol==='file:'){setSync('Offline preview','warn');return}
 syncing=true;const currentToken=token;const sentSeq=seq;
 try{
  if(dirty){
   setSync('Syncing…','warn');
   const r=await api('PUT',{revision:rev,state:clone(state)},currentToken);
   if(token!==currentToken)return;
   if(r.status===409 && validate(r.data.state)){conflict=r.data;setSync('Resolve conflict','warn');toast('Another device changed the trip. Open Sync to resolve.');return}
   if(r.status!==200)throw Error(r.data.error||'Sync failed');
   rev=r.data.revision;dirty=seq!==sentSeq;saveLocal();
  } else {
   const r=await api('GET',undefined,currentToken);
   if(token!==currentToken)return;
   if(r.status===404){setSync('Trip not found','warn');return}
   if(r.status!==200||!validate(r.data.state))throw Error(r.data.error||'Sync failed');
   if(seq===sentSeq&&r.data.revision!==rev){state=r.data.state;rev=r.data.revision;seq++;saveLocal();render();queuePathAuditAfterEdit();}
  }
  setSync(dirty?'Pending changes':'Synced',dirty?'warn':'live');
 }catch(e){if(token===currentToken)setSync('Offline · saved','warn')}
 finally{syncing=false;if(dirty&&!conflict&&token===currentToken&&seq!==sentSeq)setTimeout(sync,0)}
}
function mapLink(place,label='Map'){return '<a class="mapbtn" href="'+esc(maps(place))+'" target="_blank" rel="noopener noreferrer" aria-label="Open '+esc(placeName(place))+' in Google Maps">'+glyph("pin")+esc(label)+'</a>'}
function showSheet(html){const sheet=$('sheet');sheet.innerHTML=html;if(!sheet.open)sheet.showModal();sheet.scrollTop=0}
const sheetHead=title=>'<div class="sheethead"><h2>'+esc(title)+'</h2><button class="close" data-action="close" aria-label="Close">×</button></div>';
function syncSheet(){
 let content=sheetHead('Shared trip');
 if(token){
  const url=location.origin+location.pathname+'?trip='+encodeURIComponent(TRIP.id)+'#trip='+token;
  content+='<p>Both travellers can edit this same trip. Anyone with the private link can view and change it; only share it with your travel companion.</p><div class="info-row"><span>Status</span><strong>'+esc(syncStatus)+'</strong></div><label style="margin-top:12px">Private invitation link</label><input type="text" readonly id="invite" value="'+esc(url)+'"><button class="primary" data-action="share">Share invitation</button><button class="secondary" data-action="copy">Copy link</button><button class="secondary" data-action="retry">Sync now</button>';
  if(conflict)content+='<div class="conflict"><h3>Changes on another device</h3><p>Your edits are still saved locally. Choose which version to keep.</p><button class="primary" data-action="remote">Use shared version</button><button class="secondary" data-action="mine">Keep my changes (replace shared)</button></div>';
  content+='<button class="secondary" data-action="disconnect">Disconnect this device</button>';
 }else{
  content+='<p>Use the same itinerary, checkmarks and time changes on both phones via Cloudflare D1. Local mode works without the database.</p><button class="primary" data-action="create" '+(location.protocol==='file:'?'disabled':'')+'>Create shared trip</button><label style="margin-top:18px">Or join using your companion’s link</label><input type="text" id="joinKey" placeholder="Paste invitation link"><button class="secondary" data-action="join" '+(location.protocol==='file:'?'disabled':'')+'>Join shared trip</button>';
  if(location.protocol==='file:')content+='<div class="alert">This downloaded preview works locally. Deploy the included Cloudflare project to enable shared sync.</div>';
 }
 if(location.protocol==='file:')content+='<label class="activity-field" for="tripFile">Open a trip JSON</label><input id="tripFile" class="activity-input" type="file" accept=".json,application/json"><button class="secondary" data-action="defaultTrip">Return to bundled trip</button>';
 content+='<button class="secondary admin-entry" data-action="adminOpen">'+glyph('lock')+' Trip dashboard</button>';
 showSheet(content);
}
async function createRoom(){
 if(syncing)return;let newToken;try{newToken=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');}catch{toast('Use the deployed HTTPS site.');return}
 syncing=true;try{const r=await api('PUT',{revision:0,state},newToken);if(r.status!==200)throw Error(r.data.error);token=newToken;rev=r.data.revision;dirty=false;write(roomKey,token);saveLocal();setSync('Synced','live');syncSheet();toast('Shared trip created. Share the link!')}catch(e){toast('Could not create shared trip. Check the D1 setup.')}finally{syncing=false}
}
async function joinRoom(){
 if(syncing)return;const raw=$('joinKey')?.value.trim()||'';const newToken=validToken(raw)?raw:raw.match(/#trip=([a-f0-9]{64})$/)?.[1];if(!validToken(newToken)){toast('Paste a valid private invitation link.');return}
 if(!validToken(raw)){try{const inviteUrl=new URL(raw);if((inviteUrl.searchParams.get('trip')||TRIP.id)!==TRIP.id){toast('Open the full invitation link to load that trip first.');return}}catch{toast('Paste a valid private invitation link.');return}}
 syncing=true;try{const r=await api('GET',undefined,newToken);if(r.status!==200||!validate(r.data.state))throw Error('Trip not found');token=newToken;rev=r.data.revision;state=r.data.state;seq++;dirty=false;conflict=null;write(roomKey,token);saveLocal();setSync('Synced','live');render();queuePathAuditAfterEdit();syncSheet();toast('Joined shared trip.')}catch(e){toast('Could not join. Check the link and connection.')}finally{syncing=false}
}
function disconnect(){if(syncing){toast('Wait until synchronization finishes.');return}if(!confirm('Disconnect? A local copy of this trip will stay on this device.'))return;token=null;conflict=null;dirty=false;rev=0;try{localStorage.removeItem(roomKey)}catch{}saveLocal();setSync('Local only');syncSheet();}

function cardType(x){
 if(Object.hasOwn(ACTIVITY_TYPES,x.type))return x.type;
 return ({bus:'transport',walk:'transport',food:'dining',hotel:'stay',spark:'stay',bag:'logistics',ticket:'logistics',pool:'leisure',skate:'leisure',sled:'leisure',ice:'leisure',camera:'sightseeing',landmark:'sightseeing'})[x.icon]||'other';
}
function walkingCard(x){return (x.mapRole!=='stop')&&(x.type==='transport'||x.icon==='walk')&&(x.routeMode==='walk'&&(x.icon==='walk'||/\bwalk\b/i.test(x.name))||x.icon==='walk'||x.mapRole==='move'&&x.routeMode==='walk')}
function eventHTML(x,t=timeNow()){
 const done=isDone(x,t),current=x.id===activeId,photo=photoFor(x),movable=moveScope(x)!=='locked';
 const meta=(current?'<span class="live-label">NOW</span> · ':'')+(x.fixed?glyph('lock')+' Fixed · ':'')+displayDur(x.dur)+(x.dur===0?' · skipped':'')+(x.queue?' · <span class="queue-mini">'+x.queue+'m queue</span>':'');
 return '<article id="task-'+x.id+'" data-task="'+x.id+'" data-group="'+esc(movable?(x.group||'flexible'):'')+'" data-block="'+esc(x.block||'')+'" class="event '+(current?'current ':'')+(done?'done ':'')+(x.dur===0?'skipped':'')+(walkingCard(x)?' walk-event':'')+'"><div class="time">'+fmt(x.start)+'<small>'+fmt(x.end)+'</small></div><div class="event-card '+(photo?'scenic':'type-'+cardType(x))+'">'+(photo?'<div class="event-photo" style="--photo:url(\''+esc(photo)+'\')"><div class="photo-focus"></div></div>':'')+'<div class="event-copy"><div class="event-meta">'+meta+'</div><button class="event-title" data-action="details" title="'+esc(x.name)+'" data-id="'+x.id+'">'+esc(x.name)+'</button>'+(x.subtitle?'<div class="event-sub">'+esc(x.subtitle)+'</div>':'')+'<div class="event-controls">'+mapLink(x.place)+(x.fixed?'':'<button class="smallbtn" data-action="duration" data-id="'+x.id+'" aria-label="Adjust duration for '+esc(x.name)+'">'+glyph('time')+' Time</button>')+'<button class="detailbtn" data-action="details" data-id="'+x.id+'" aria-label="Details for '+esc(x.name)+'">'+glyph('more')+'</button></div></div><div class="event-side">'+checkButton(x,done)+(movable?'<button class="drag-grip" data-action="grip" data-id="'+x.id+'" aria-label="Drag to reorder '+esc(x.name)+'; tap for position menu" title="Drag to reorder">'+glyph('grip')+'</button>':'')+'</div></div></article>';
}
let openSwipe=null,overviewSwipe=null;
function overviewRow(x,time){
 const done=isDone(x,time),removable=mayRemove(state,x.id),side=openSwipe?.kind==='overview'&&openSwipe.id===x.id?openSwipe.side:'';
 return '<div class="swipe-row" data-swipe-kind="overview" data-overview-id="'+x.id+'" data-reveal="'+side+'"><button class="swipe-tray left" data-action="'+(removable?'removeActivity':'activityActions')+'" data-id="'+x.id+'" aria-label="'+(removable?'Remove ':'Protected ')+esc(x.name)+'">'+(removable?'Remove':'Protected')+'</button><button class="swipe-tray right" data-action="'+(removable?'removeActivity':'activityActions')+'" data-id="'+x.id+'">'+(removable?'Remove':'Protected')+'</button><div class="swipe-content todo-row '+(done?'checked':'')+'">'+checkButton(x,done)+'<div class="todo-text">'+esc(x.name)+'<small>'+fmt(x.start)+' – '+fmt(x.end)+(x.fixed?' · Fixed':'')+'</small></div>'+mapLink(x.place,'Map')+'<button class="swipe-more" data-action="activityActions" data-id="'+x.id+'" aria-label="Actions for '+esc(x.name)+'">⋯</button></div></div>';
}
function packingRow(id,label){
 const done=!!state.packed[id],side=openSwipe?.kind==='packing'&&openSwipe.id===id?openSwipe.side:'';
 return '<div class="swipe-row" data-swipe-kind="packing" data-packing-id="'+id+'" data-reveal="'+side+'"><button class="swipe-tray left" data-action="removePacking" data-id="'+id+'" aria-label="Remove checklist item '+esc(label)+'">Remove</button><button class="swipe-tray right" data-action="removePacking" data-id="'+id+'" aria-label="Remove checklist item '+esc(label)+'">Remove</button><div class="swipe-content todo-row pack-row '+(done?'checked':'')+'"><button data-action="pack" data-id="'+id+'" class="check '+(done?'yes':'')+'" aria-label="Toggle '+esc(label)+'" aria-pressed="'+done+'">'+glyph('check')+'</button><div class="todo-text">'+esc(label)+'</div><button class="swipe-more" data-action="packingActions" data-id="'+id+'" aria-label="Actions for '+esc(label)+'">⋯</button></div></div>';
}
function renderDayControls(){
 const daysElement=$('days'),previousDayScroll=daysElement.scrollLeft||0;daysElement.classList.toggle('many-days',DAYS.length>2);daysElement.style.gridTemplateColumns=DAYS.length===1?'1fr':'';
 const dayMarkup=TRIP.days.map((d,i)=>'<button class="day '+(day===i?'selected':'')+'" data-action="day" data-id="'+i+'" aria-pressed="'+(day===i)+'"><span>'+esc(d.shortLabel)+'</span><strong>'+esc(d.label)+'</strong></button>').join('');
 if(daysElement.innerHTML!==dayMarkup)daysElement.innerHTML=dayMarkup;
 daysElement.scrollLeft=previousDayScroll;$('dayTitle').textContent='Itinerary';$('timelineHint').innerHTML=glyph('grip')+' Drag to reorder';$('walkFilter').textContent=hideWalks?'Show walks':'Hide walks';$('walkFilter').setAttribute?.('aria-pressed',String(hideWalks));$('timeline').classList.toggle('hide-walks',hideWalks);
 if(DAYS.length>2){const selected=daysElement.querySelector?.('.day.selected');if(selected?.getBoundingClientRect){const r=selected.getBoundingClientRect(),outer=daysElement.getBoundingClientRect();if(r.left<outer.left)daysElement.scrollLeft+=r.left-outer.left;else if(r.right>outer.right)daysElement.scrollLeft+=r.right-outer.right}}
}
function renderOverview(s=schedule(state),time=timeNow()){
 const list=s.result.filter(x=>x.day===day&&x.dur>0),suggestions=transferSuggestions(s.result);$('overviewCount').textContent=list.filter(x=>isDone(x,time)).length+' / '+list.length;
 $('todos').innerHTML=list.map(x=>suggestions.filter(l=>l.to.id===x.id).map(l=>suggestionHTML(l,true)).join('')+overviewRow(x,time)).join('')||'<div class="empty-overview">No visible activities. Use Manage to restore them.</div>';
}
function dayFromScroll(){
 if(!appReady||view!=='timeline'||drag||$('sheet').open||programmaticScroll!==null)return;
 const head=$('masthead').getBoundingClientRect?.();if(!head)return;
 const line=Math.max(0,head.bottom)+28;let selected=0;
 for(let i=1;i<DAYS.length;i++){const r=$('timeline-day-'+i)?.getBoundingClientRect?.();if(r&&r.top<=line)selected=i;}
 const root=document.scrollingElement,last=$('timeline-day-'+(DAYS.length-1))?.getBoundingClientRect?.();
 if(root&&last&&root.scrollHeight>root.clientHeight&&root.scrollTop>=root.scrollHeight-root.clientHeight-3&&last.top<root.clientHeight)selected=DAYS.length-1;
 autoDay=false;
 if(day!==selected){day=selected;renderDayControls();renderOverview()}
}
let scrollQueued=false;
window.addEventListener('scroll',()=>{if(scrollQueued||programmaticScroll!==null)return;scrollQueued=true;const generation=scrollGeneration;const tick=()=>{scrollQueued=false;if(generation===scrollGeneration)dayFromScroll()};if(typeof requestAnimationFrame==='function')requestAnimationFrame(tick);else tick()},{passive:true});
function render(){
 if(drag||overviewSwipe){renderPending=true;return}
 const s=schedule(state),time=timeNow(),di=DAYS.indexOf(time.date);lastMinute=time.date+':'+time.min;activeId=s.result.find(x=>x.day===di&&x.dur>0&&time.min>=x.start&&time.min<x.end)?.id||null;
 if(autoDay&&di>=0)day=di;else if(autoDay&&di<0){const next=DAYS.findIndex(d=>d>time.date);day=next<0?DAYS.length-1:next}
 renderDayControls();renderOverview(s,time);
 let html='';const suggestions=transferSuggestions(s.result);
 for(let i=0;i<DAYS.length;i++){
  html+='<section class="timeline-day" id="timeline-day-'+i+'" data-timeline-day="'+i+'">'+'<div class="day-divider"><span>DAY '+(i+1)+'</span><strong>'+esc(TRIP.days[i].title)+'</strong><small>'+esc(TRIP.days[i].label)+'</small></div>';
  const dayBlocks=BLOCKS.filter(b=>b.day===i);
  let count=0;
  for(const b of dayBlocks){for(const x of s.result.filter(x=>x.block===b.id)){const priorGap=state.gaps?.[x.id]||0;if(priorGap)html+='<div class="itinerary-free">'+priorGap+'m · Nothing</div>';html+=suggestions.filter(l=>l.to.id===x.id).map(l=>suggestionHTML(l)).join('')+eventHTML(x,time);count++}if(b.start!==undefined&&s.slacks[b.id]>0&&b.showSlack!==false)html+='<div class="spare">+'+s.slacks[b.id]+' min before next fixed section</div>';}
  if(!count)html+='<div class="empty-overview">No activities planned.</div>';
  html+='</section>';
 }
 if($('timeline').innerHTML!==html)$('timeline').innerHTML=html;
 const archived=Object.keys(state.removed||{}).filter(id=>state.removed[id]).length;
 $('manageActivities').textContent=archived?'Manage · '+archived:'Manage';
 const pack=packingItems(state),n=pack.filter(x=>state.packed[x[0]]).length;$('packingCount').textContent=n+' / '+pack.length;$('packProgress').style.width=(pack.length?n/pack.length*100:0)+'%';
 $('managePacking').textContent=Object.values(state.packRemoved||{}).filter(Boolean).length?'Manage · '+Object.values(state.packRemoved||{}).filter(Boolean).length:'Manage';
 $('packing').innerHTML=pack.map(([id,label])=>packingRow(id,label)).join('')||'<div class="empty-overview">Add an item using +.</div>';
 renderClock();renderPathAudit();
 if(view==='map')refreshNordMap();
}
function renderClock(){
 const t=timeNow(),s=schedule(state),di=DAYS.indexOf(t.date),current=s.result.find(x=>x.day===di&&x.dur>0&&t.min>=x.start&&t.min<x.end);
 $('clock').textContent=fmt(t.min)+(preview?'':'');$('clockdate').textContent=(preview?'Preview · ':TRIP.clockLabel+' · ')+t.date;$('previewLabel').classList.toggle('show',!!preview);
 
 const future=s.result.find(x=>x.dur>0&&(DAYS[x.day]>t.date||(x.day===di&&x.start>t.min)));
 let name,detail,badge,progress,icon=seasonMark[TRIP.theme],target;
 if(current){name=current.name;detail='Until '+fmt(current.end)+' · '+Math.max(0,current.end-t.min)+' min left';badge='IN PROGRESS';progress=Math.max(0,Math.min(100,(t.min-current.start+t.sec/60)/current.dur*100));icon=ICON[current.icon];target=current.id}
 else if(future){const before=t.date<DAYS[0],departure=s.result.find(x=>x.id===TRIP.departureActivity)||future;name=before?'Your adventure awaits':future.name;detail='Next · '+fmt(future.start)+' · '+(future.day===di?Math.max(0,future.start-t.min)+' min away':DAYS[future.day]);badge=before?'UPCOMING':'UP NEXT';progress=0;icon=before?seasonMark[TRIP.theme]:ICON[future.icon];target=future.id;if(before){const days=Math.round((Date.parse(DAYS[0])-Date.parse(t.date))/86400000);detail=days+' day'+(days===1?'':'s')+' until departure · '+TRIP.days[departure.day].previewLabel+', '+fmt(departure.start)}}
 else{name='Until next time, '+TRIP.destination+'.';detail='Your adventure is complete.';badge='TRIP COMPLETE';progress=100}
 $('tripPhase').textContent=di>=0?'Day '+(di+1)+' of '+DAYS.length:t.date<DAYS[0]?TRIP.tripLabel:'Trip ended';
 $('now').innerHTML='<div class="nowcard"'+(target?' data-jump-id="'+target+'"':'')+'><div class="now-icon">'+icon+'</div><div class="now-content"><div class="now-badge">'+badge+'</div><h3>'+esc(name)+'</h3><p>'+esc(detail)+'</p><div class="progress"><span style="width:'+progress+'%"></span></div></div>'+(target?'<button class="chev" data-action="jump" data-id="'+target+'" aria-label="View activity">›</button>':'')+'</div>';
}
function switchView(v){if(view==='map'&&v!=='map')leaveNordMap();document.documentElement.dataset.view=v;cancelScroll();for(const row of document.querySelectorAll('.swipe-row[data-reveal]:not([data-reveal=""])'))setReveal(row,'');openSwipe=null;view=v;for(const x of document.querySelectorAll('.screen'))x.classList.toggle('active',x.id===v+'Screen');for(const x of document.querySelectorAll('.nav button'))x.classList.toggle('active',x.dataset.view===v)}

function itineraryFocus(t=timeNow(),selectedDay=day){
 if(DAYS[selectedDay]!==t.date)return null;
 const items=schedule(state).result.filter(x=>x.day===selectedDay&&x.dur>0);
 return items.find(x=>t.min>=x.start&&t.min<x.end)?.id||
        items.find(x=>x.start>t.min&&(!hideWalks||!walkingCard(x)))?.id||null;
}
// A deliberate jump owns the active day until the last scroll event settles.
let scrollGeneration=0,programmaticScroll=null;
function cancelScroll(){scrollGeneration++;programmaticScroll=null}
function finishScroll(generation){
 const release=()=>{if(programmaticScroll===generation)programmaticScroll=null};
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(release));else release();
}
function scrollToActivity(id,{smooth=false,topWhenMissing=false,explicit=false,anchorId=null}={}){
 const generation=++scrollGeneration;programmaticScroll=generation;
 const perform=()=>{
  if(generation!==scrollGeneration)return;
  if(view!=='timeline'||drag||$('sheet').open){finishScroll(generation);return;}
  const card=anchorId?$(anchorId):id?$('task-'+id):null;
  if(!card?.getBoundingClientRect){if(topWhenMissing)window.scrollTo?.({top:0,behavior:'instant'});finishScroll(generation);return;}
  const clearance=Math.max(0,$('masthead').getBoundingClientRect().bottom)+12;
  const root=document.scrollingElement,from=root?.scrollTop??window.scrollY??0,unclamped=Math.max(0,from+card.getBoundingClientRect().top-clearance);
  const top=root?Math.min(unclamped,Math.max(0,root.scrollHeight-root.clientHeight)):unclamped;
  const moveTo=y=>{if(root)root.scrollTop=y;else window.scrollTo?.({top:y,behavior:'instant'})};
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const arrive=()=>{if(!reduced&&smooth&&!anchorId){card.classList.remove('jump-arrival');card.classList.add('jump-arrival');setTimeout(()=>card.classList.remove('jump-arrival'),1300)}finishScroll(generation)};
  if(!smooth||(reduced&&!explicit)||typeof requestAnimationFrame!=='function'||Math.abs(top-from)<3){moveTo(top);arrive();return}
  const duration=reduced?350:Math.min(1250,650+Math.sqrt(Math.abs(top-from))*15);let start;
  const tick=now=>{if(generation!==scrollGeneration)return;if(view!=='timeline'||drag||$('sheet').open){finishScroll(generation);return;}start??=now;const t=Math.min(1,(now-start)/duration),e=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;moveTo(from+(top-from)*e);if(t<1)requestAnimationFrame(tick);else arrive()};
  requestAnimationFrame(tick);
 };
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(perform));else perform();
}
window.addEventListener('wheel',cancelScroll,{passive:true});
document.addEventListener('pointerdown',e=>{if(!e.target.closest?.('#days [data-action="day"]'))cancelScroll()},{passive:true});
window.addEventListener('keydown',e=>{if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown',' '].includes(e.key))cancelScroll()});
function jumpTo(id){
 const x=schedule(state).result.find(v=>v.id===id);if(!x)return;
 const same=view==='timeline';day=x.day;autoDay=false;if(hideWalks&&walkingCard(x))hideWalks=false;
 if(!same){switchView('timeline');render()}else{renderDayControls();renderOverview()}
 scrollToActivity(id,{smooth:true,explicit:true});
}
function focusItinerary({smooth=false}={}){
 const target=itineraryFocus();scrollToActivity(target,{smooth,topWhenMissing:day===0,anchorId:!target&&day>0?'timeline-day-'+day:null});
}
function openItinerary(){
 autoDay=true;
 const tripDay=DAYS.indexOf(timeNow().date);if(tripDay>=0)day=tripDay;
 switchView('timeline');render();focusItinerary({smooth:true});
}
let timeEdit=null,timeDrag=null,timeClickUntil=0;
function durationSheet(id){
 const x=schedule(state).result.find(v=>v.id===id);if(!x||x.fixed)return;
 timeEdit={id,originalId:id,base:clone(state),draft:clone(state),baseSeq:seq,day:x.day,px:Math.max(1.1,Math.min(10,190/Math.max(15,x.dur))),gap:null};
 drawDurations(true);
}
function timeEditSource(){return timeEdit&&schedule(timeEdit.draft).result.find(x=>x.id===timeEdit.id)}
function buildTimeDraft(){
 if(!timeEdit)return {valid:false,error:'No open edit.'};
 if(seq!==timeEdit.baseSeq)return {valid:false,error:'The itinerary changed on another device. Reopen the editor.'};
 const next=timeEdit.draft,plan=schedule(next);return {next,plan,valid:validate(next),error:plan.errors.join(' ')||'Time does not fit the protected schedule.'};
}
function timeEditorParts(){return timelineSegments(timeEdit.draft,timeEdit.day)}
function timeEditorGap(){return timeEditorParts().find(x=>x.kind==='gap'&&x.id===timeEdit.gap)}
function timeEditorFocus(id,center=true){
 const x=schedule(timeEdit.draft).result.find(v=>v.id===id);if(!x)return;
 timeEdit.id=id;timeEdit.day=x.day;timeEdit.gap=null;
 refreshTimeEditor(center);
}
function timeEditorDay(d){
 const x=schedule(timeEdit.draft).result.find(v=>v.day===d);if(!x)return;
 timeEditorFocus(x.id);
}
function timeEditorZoom(factor){
 timeEdit.px=Math.max(.55,Math.min(14,timeEdit.px*factor));refreshTimeEditor(true);
}
function timeEditorTrim(id,edge,delta,base=timeEdit.draft){
 const r=timelineResize(base,id,edge,delta);if(!r)return 0;
 timeEdit.draft=r.next;timeEdit.id=id;timeEdit.gap=null;$('timeEditorMessage').textContent='';refreshTimeEditor(false);return r.change;
}
function timeEditorAllocate(gapId,id){
 const r=timelineAllocate(timeEdit.draft,gapId,id);
 if(!r){$('timeEditorMessage').textContent='That time cannot be assigned in this section without moving a protected activity.';return false}
 timeEdit.draft=r.next;timeEdit.id=id;timeEdit.gap=null;refreshTimeEditor(true);$('timeEditorMessage').textContent=r.amount+' min assigned.';return true;
}
function timeEditorCreate(){
 const gap=timeEditorGap(),name=($('timeNewName').value||'').trim(),location=($('timeNewPlace').value||'').trim(),type=$('timeNewType').value||'other';
 if(!gap||!name){$('timeEditorMessage').textContent='Select a Nothing block and enter a name.';return}
 const id=randomId('custom_'),next=timelineCreate(timeEdit.draft,gap.id,timeEdit.day,id,{name,location,type});
 if(!next){$('timeEditorMessage').textContent='Cannot fit a new activity in this slot.';return}
 timeEdit.draft=next;timeEdit.id=id;timeEdit.gap=null;$('timeNewName').value='';$('timeNewPlace').value='';refreshTimeEditor(true);
}
function resetTimeEditor(){
 if(!timeEdit)return;
 // If another device saved while this sheet was open, reset to the current saved state.
 const changed=seq!==timeEdit.baseSeq;
 if(changed){timeEdit.base=clone(state);timeEdit.baseSeq=seq}
 timeEdit.draft=clone(timeEdit.base);timeEdit.gap=null;timeDrag=null;
 const items=schedule(timeEdit.draft).result;
 const x=items.find(v=>v.id===timeEdit.originalId)||items.find(v=>v.id===timeEdit.id)||items.find(v=>v.day===timeEdit.day&&!v.fixed)||items[0];
 if(x){timeEdit.id=x.id;timeEdit.day=x.day}
 $('timeNewName').value='';$('timeNewPlace').value='';
 refreshTimeEditor(true);
 $('timeEditorMessage').textContent=changed?'Reset to the latest saved itinerary.':'Edit reset · Unsaved changes discarded.';
}
function drawDurations(center=false){
 showSheet(sheetHead('Edit timeline')+'<div class="tl-editor"><div class="tl-toolbar"><div id="timeEditorDays" class="tl-days"></div><div class="tl-zoom"><button data-action="timeZoom" data-id="out" aria-label="Zoom out">−</button><button data-action="timeZoom" data-id="in" aria-label="Zoom in">+</button></div></div><div class="tl-focus" id="timeFocus"></div><div class="tl-scroll" id="timeClipScroll" tabindex="0" aria-label="Scrollable activity timeline"><div class="tl-track" id="timeClipTrack"></div></div><div class="tl-caption"><span>Drag either edge to trim / extend</span><span id="timeScale"></span></div></div><div class="sheet-actions time-actions"><button type="button" class="secondary" data-action="defaultDuration">Reset this edit</button><button type="button" class="primary" data-action="saveDuration" id="saveTimeEdit">Save changes</button></div><div id="timeEditorMessage" role="status" class="tl-message"></div><div id="timeEditStatus" class="budget-summary" aria-live="polite"></div><div id="timeGapPanel" hidden><div id="timeGapInfo"></div><p>Drag the Nothing block onto a compatible activity, or create a new one here.</p><label class="activity-field">Name</label><input id="timeNewName" class="activity-input" maxlength="100" placeholder="New activity"><label class="activity-field">Location</label><input id="timeNewPlace" class="activity-input" maxlength="180" placeholder="Location (optional)">'+typeSelect('timeNewType','other')+'<button class="secondary" data-action="timeCreate">Create in this free slot</button></div>');
 refreshTimeEditor(center);
}
function timeClipMarkup(v,origin,px){
 const left=(v.start-origin)*px,width=v.dur*px,active=v.id===timeEdit.id,selectedGap=v.id===timeEdit.gap;
 const attrs='style="left:'+left+'px;width:'+Math.max(0,width)+'px"';
 if(v.kind==='gap')return '<button class="tl-clip tl-gap '+(selectedGap?'selected':'')+'" '+attrs+' data-action="timeGap" data-id="'+esc(v.id)+'" data-gap-id="'+esc(v.id)+'" '+(!v.block?'disabled':'')+' title="Nothing · '+v.dur+' minutes"><strong>Nothing</strong><small>'+v.dur+'m</small></button>';
 const tag=v.fixed?'Fixed · ':'',clip='<span class="tl-clip-label"><strong>'+esc(v.name)+'</strong><small>'+tag+v.dur+'m</small></span>';
 const handle=side=>'<button class="tl-edge '+side+'" data-time-edge="'+side+'" data-id="'+esc(v.id)+'" aria-label="Trim '+side+' edge of '+esc(v.name)+'" title="Drag to trim or extend"></button>';
 return '<div class="tl-clip tl-activity type-'+esc(cardType(v))+' '+(active?'selected':'')+(v.fixed?' fixed':'')+(v.dur===0?' zero':'')+'" '+attrs+' data-clip-id="'+esc(v.id)+'"><button class="tl-clip-body" data-action="timeFocus" data-id="'+esc(v.id)+'" title="'+esc(v.name)+' · '+v.dur+' minutes">'+clip+'</button>'+(active&&!v.fixed?handle('left')+handle('right'):'')+'</div>';
}
function refreshTimeEditor(center=false){
 if(!timeEdit)return;
 const x=timeEditSource(),parts=timeEditorParts(),scroll=$('timeClipScroll'),track=$('timeClipTrack'),old=scroll.scrollLeft||0;
 if(!parts.length)return;
 const origin=parts[0].start,end=parts.at(-1).end,px=timeEdit.px,pad=14;
 $('timeEditorDays').innerHTML=TRIP.days.map((d,i)=>'<button class="'+(i===timeEdit.day?'chosen':'')+'" data-action="timeDay" data-id="'+i+'">'+esc(d.shortLabel)+'</button>').join('');
 const g=timeEditorGap(),headline=g?'Nothing':x?.name||'Timeline',duration=g?g.dur:x?.dur||0;
 $('timeFocus').innerHTML='<div><small>'+esc(TRIP.days[timeEdit.day].label)+' · '+(g?fmt(g.start)+'–'+fmt(g.end):x?fmt(x.start)+'–'+fmt(x.end):'')+'</small><strong>'+esc(headline)+'</strong><small>'+(g?'Unassigned time':x?.fixed?'Fixed reservation':x?'Minimum '+x.min+'m'+(x.queue?' · '+x.queue+'m queue':''):'')+'</small></div><output>'+duration+'m</output>';
 const interval=px<1.2?60:px<2.6?30:15;
 let marks='';for(let t=Math.ceil(origin/interval)*interval;t<=end;t+=interval)marks+='<span class="tl-tick" style="left:'+((t-origin)*px)+'px">'+fmt(t)+'</span>';
 track.style.width=((end-origin)*px+2*pad)+'px';
 track.innerHTML='<div class="tl-ruler" style="left:'+pad+'px;width:'+((end-origin)*px)+'px">'+marks+'</div><div class="tl-lane" style="left:'+pad+'px;width:'+((end-origin)*px)+'px">'+parts.map(v=>timeClipMarkup(v,origin,px)).join('')+'</div>';
 scroll.scrollLeft=old;
 if(center){const p=g||(x&&parts.find(v=>v.id===x.id));if(p)scroll.scrollLeft=Math.max(0,(p.start-origin+p.dur/2)*px+pad-(scroll.clientWidth||330)/2)}
 $('timeScale').textContent=interval+' min / tick';
 $('timeGapPanel').hidden=!g?.block;
 if(g)$('timeGapInfo').textContent=g.dur+' minutes available · '+fmt(g.start)+'–'+fmt(g.end);
 const d=buildTimeDraft();$('saveTimeEdit').disabled=!d.valid;
 $('timeEditStatus').className='budget-summary '+(d.valid?'':'need');
 const free=parts.filter(v=>v.kind==='gap'&&v.block).reduce((n,v)=>n+v.dur,0);
 $('timeEditStatus').innerHTML='<strong>'+(d.valid?'Schedule fits ✓':'Review time')+'</strong><small>'+esc(d.valid?free+'m unassigned on this day · Fixed bookings unchanged':d.error)+'</small>';
}
function timeSelectGap(id){
 if(timeClickUntil>Date.now())return;timeEdit.gap=id;refreshTimeEditor(false);
}
document.addEventListener('pointerdown',e=>{
 if(!timeEdit||!$('sheet').open||!e.target.closest?.('#timeClipScroll')||e.button!==0)return;
 const edge=e.target.closest('[data-time-edge]'),gap=e.target.closest('[data-gap-id]');
 if(!edge&&!gap||gap?.disabled)return;
 const scroll=$('timeClipScroll');timeDrag={pointer:e.pointerId,x:e.clientX,y:e.clientY,scroll:scroll.scrollLeft||0,base:clone(timeEdit.draft),edge:edge?.dataset.timeEdge,id:edge?.dataset.id||gap?.dataset.gapId,moved:false};
 scroll.setPointerCapture?.(e.pointerId);
 if(edge)e.preventDefault();
});
document.addEventListener('pointermove',e=>{
 if(!timeDrag||timeDrag.pointer!==e.pointerId)return;const d=timeDrag;
 if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;
 d.moved=true;e.preventDefault();
 const scroll=$('timeClipScroll');
 if(d.edge){const delta=(e.clientX-d.x+(scroll.scrollLeft||0)-d.scroll)/timeEdit.px;timeEditorTrim(d.id,d.edge,delta,d.base)}
 else{
  const bounds=scroll.getBoundingClientRect?.();if(bounds){if(e.clientX<bounds.left+25)scroll.scrollLeft-=12;else if(e.clientX>bounds.right-25)scroll.scrollLeft+=12}
  const target=document.elementFromPoint?.(e.clientX,e.clientY)?.closest?.('[data-clip-id]');for(const el of document.querySelectorAll?.('.tl-drop')||[])el.classList.remove('tl-drop');if(target)target.classList.add('tl-drop');
 }
},{passive:false});
document.addEventListener('pointerup',e=>{
 if(!timeDrag||timeDrag.pointer!==e.pointerId)return;
 const d=timeDrag;timeDrag=null;
 const scroll=$('timeClipScroll');if(scroll.hasPointerCapture?.(e.pointerId))scroll.releasePointerCapture(e.pointerId);
 for(const el of document.querySelectorAll?.('.tl-drop')||[])el.classList.remove('tl-drop');
 if(d.moved){timeClickUntil=Date.now()+350;if(!d.edge){const target=document.elementFromPoint?.(e.clientX,e.clientY)?.closest?.('[data-clip-id]');if(target)timeEditorAllocate(d.id,target.dataset.clipId)}}
 else if(!d.edge)timeSelectGap(d.id);
});
document.addEventListener('pointercancel',e=>{if(timeDrag?.pointer!==e.pointerId)return;timeDrag=null;for(const el of document.querySelectorAll?.('.tl-drop')||[])el.classList.remove('tl-drop')});
document.addEventListener('keydown',e=>{
 const edge=e.target.closest?.('[data-time-edge]');if(!edge||!timeEdit||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();timeEditorTrim(edge.dataset.id,edge.dataset.timeEdge,e.key==='ArrowLeft'?-5:5);$('timeClipTrack').querySelector?.('[data-time-edge="'+edge.dataset.timeEdge+'"]')?.focus();
});
function reorderCandidate(id,targetId,after=false){return relocateCandidate(state,id,targetId,after)}
function reorder(id,targetId,after){const next=reorderCandidate(id,targetId,after);if(!next){toast('That placement would conflict with the schedule.');return false}updateState(next);toast('Activity moved · times updated');return true}
function compatibleOrder(id){
 const plan=schedule(state).result,x=plan.find(v=>v.id===id);if(!x||moveScope(x)==='locked')return [];
 return plan.filter(v=>v.id===id||!v.fixed&&(reorderCandidate(id,v.id,false)||reorderCandidate(id,v.id,true))).map(v=>v.id);
}
function move(id,dir){const order=compatibleOrder(id),target=order[order.indexOf(id)+dir];if(target)reorder(id,target,dir>0)}
function reorderSheet(id){
 const plan=schedule(state).result,x=plan.find(v=>v.id===id);if(!x||moveScope(x)==='locked')return;
 let choices='<button class="reorder-choice selected" disabled><span>Current position · '+fmt(x.start)+'</span><span>✓</span></button>';
 for(let d=0;d<DAYS.length;d++){const rows=plan.filter(v=>v.day===d&&v.id!==id&&!v.fixed).flatMap(v=>[false,true].filter(after=>reorderCandidate(id,v.id,after)).map(after=>'<button class="reorder-choice" data-action="place" data-id="'+esc(id)+'" data-target="'+esc(v.id)+'" data-after="'+after+'"><span>'+(after?'After ':'Before ')+esc(v.name)+' <small>'+fmt(v.start)+'</small></span><span>›</span></button>'));if(rows.length)choices+='<div class="budget-head">'+esc(TRIP.days[d].label)+'</div>'+rows.join('')}
 showSheet(sheetHead('Move activity')+'<p>'+esc(x.name)+' · Choose any compatible position. Fixed bookings and location restrictions stay protected.</p>'+choices);
}
function detailsSheet(id){const x=schedule(state).result.find(v=>v.id===id);if(!x)return;const photo=photoFor(x),manual=Object.hasOwn(state.done,id);
 showSheet(sheetHead(x.name)+(photo?'<div class="hero-detail" style="--photo:url(\''+esc(photo)+'\')"></div>':'')+'<div class="detail-meta">'+fmt(x.start)+' – '+fmt(x.end)+' · '+displayDur(x.dur)+'</div><p>'+esc(x.desc)+'</p>'+(x.photoNote&&photo?'<p>'+esc(x.photoNote)+'</p>':'')+'<div class="detail-links">'+mapLink(x.place,'Google Maps')+(x.secondary?mapLink(x.secondary,x.secondaryLabel||'More locations'):'')+'</div>'+(x.fixed?'<p>Fixed reservation or protected boarding margin.</p>':'<button class="primary" data-action="duration" data-id="'+id+'">Adjust duration</button>')+(moveScope(x)!=='locked'?'<button class="secondary" data-action="grip" data-id="'+esc(id)+'">Move activity</button>':'')+(x.custom?'<label class="activity-field" for="editType">Activity type</label>'+typeSelect('editType',cardType(x))+'<button class="secondary" data-action="saveType" data-id="'+id+'">Save activity type</button>':'')+(manual?'<button class="secondary" data-action="auto" data-id="'+id+'">Restore automatic completion</button>':'<p>Completion follows the trip clock until you manually override the checkmark.</p>'));
}
function creditsSheet(){showSheet(sheetHead('Photo credits')+(TRIP.credits.length?'<ul class="credits-list">'+TRIP.credits.map(parts=>'<li>'+parts.map(p=>p.url?'<a target="_blank" rel="noopener noreferrer" href="'+esc(p.url)+'">'+esc(p.text)+'</a>':esc(p.text)).join('')+'</li>').join('')+'</ul><p>Photos are displayed cropped and tinted for the interface; original images are linked.</p>':'<p>No photo credits provided in this trip file.</p>'))}
let dragFrame=0;
function clearDrop(){for(const el of document.querySelectorAll('.drop-before,.drop-after'))el.classList.remove('drop-before','drop-after')}
function dragTarget(){
 if(!drag?.started)return;clearDrop();drag.target=null;
 drag.allowed??=new Map(schedule(state).result.filter(v=>v.id!==drag.id&&!v.fixed).map(v=>[v.id,{before:!!reorderCandidate(drag.id,v.id,false),after:!!reorderCandidate(drag.id,v.id,true)}]));
 const cards=[...document.querySelectorAll('#timeline .event')].filter(el=>{const a=drag.allowed.get(el.dataset.task);return el.getBoundingClientRect().height>0&&(a?.before||a?.after)});
 if(!cards.length)return;
 const y=drag.y,first=cards[0].getBoundingClientRect(),last=cards[cards.length-1].getBoundingClientRect();const source=drag.source.getBoundingClientRect();
 if(y<Math.min(first.top,source.top)-25||y>Math.max(last.bottom,source.bottom)+25)return;
 let target=cards.find(el=>y<el.getBoundingClientRect().top+el.getBoundingClientRect().height/2),after=false;
 if(!target){target=cards[cards.length-1];after=true}
 const options=drag.allowed.get(target.dataset.task);if(!(after?options?.after:options?.before)){if(after?options?.before:options?.after)after=!after;else return}
 drag.target={id:target.dataset.task,after};target.classList.add(after?'drop-after':'drop-before');
}
function dragTick(){
 if(!drag?.started)return;const top=$('masthead').getBoundingClientRect().bottom+20,bottom=window.innerHeight-65;
 const speed=drag.y<top+45?-Math.min(12,Math.ceil((top+45-drag.y)/5)):drag.y>bottom-45?Math.min(12,Math.ceil((drag.y-bottom+45)/5)):0;
 if(speed){window.scrollBy(0,speed);dragTarget()}dragFrame=requestAnimationFrame(dragTick);
}
function pointerStart(e){
 if(drag||e.button!==0)return;
 const grip=e.target.closest('.drag-grip'),source=e.target.closest('#timeline .event[data-group]');
 if(!source?.dataset.group||(!grip&&(e.pointerType!=='mouse'||e.target.closest('button,a'))))return;
 const rect=source.getBoundingClientRect();drag={id:source.dataset.task,group:source.dataset.group,block:source.dataset.block,source,handle:grip||source,pointer:e.pointerId,x:e.clientX,y:e.clientY,initialX:e.clientX,initialY:e.clientY,offsetY:e.clientY-rect.top,offsetX:e.clientX-rect.left,rect,started:false,target:null};
}
function pointerMove(e){
 if(!drag||e.pointerId!==drag.pointer)return;
 drag.x=e.clientX;drag.y=e.clientY;
 if(!drag.started&&Math.hypot(drag.x-drag.initialX,drag.y-drag.initialY)<5)return;
 e.preventDefault();
 if(!drag.started){drag.started=true;drag.handle.setPointerCapture?.(e.pointerId);const ghost=drag.source.cloneNode(true);ghost.removeAttribute('id');ghost.setAttribute('aria-hidden','true');ghost.inert=true;ghost.classList.add('drag-ghost');ghost.style.width=drag.rect.width+'px';document.body.appendChild(ghost);drag.ghost=ghost;drag.source.classList.add('drag-source');document.body.style.userSelect='none';dragFrame=requestAnimationFrame(dragTick);}
 drag.ghost.style.left=drag.rect.left+'px';drag.ghost.style.top=(drag.y-drag.offsetY)+'px';dragTarget();
}
function pointerEnd(e,cancel=false){
 if(!drag||e.pointerId!==drag.pointer)return;const d=drag;drag=null;
 if(d.started){cancelAnimationFrame(dragFrame);d.ghost?.remove();d.source.classList.remove('drag-source');clearDrop();document.body.style.userSelect='';suppressGripClick=Date.now()+450;if(d.handle.hasPointerCapture?.(e.pointerId))d.handle.releasePointerCapture(e.pointerId);if(!cancel&&d.target)reorder(d.id,d.target.id,d.target.after);}
 if(renderPending){renderPending=false;render()}
}
document.addEventListener('pointerdown',pointerStart);
document.addEventListener('pointermove',pointerMove,{passive:false});
document.addEventListener('pointerup',e=>pointerEnd(e));
document.addEventListener('pointercancel',e=>pointerEnd(e,true));
window.addEventListener('blur',()=>{if(drag)pointerEnd({pointerId:drag.pointer},true)});
function setReveal(row,side){row.dataset.reveal=side||'';row.style.removeProperty('--swipe');const kind=row.dataset.swipeKind||'overview';openSwipe=side?{kind,id:kind==='packing'?row.dataset.packingId:row.dataset.overviewId,side}:null}
function overviewStart(e){
 if(!['overview','packing'].includes(view)||e.button!==0||e.target.closest('button,a,input,select'))return;
 const row=e.target.closest('.swipe-row');if(!row||(row.dataset.swipeKind||'overview')!==view)return;
 const old=document.querySelectorAll('.swipe-row[data-reveal]:not([data-reveal=""])');for(const r of old)if(r!==row)setReveal(r,'');
 const side=row.dataset.reveal;overviewSwipe={row,pointer:e.pointerId,x:e.clientX,y:e.clientY,base:side==='left'?88:side==='right'?-88:0,started:false};
}
function overviewMove(e){
 const g=overviewSwipe;if(!g||e.pointerId!==g.pointer)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.started){if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){overviewEnd(e,true);return}if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(dy)*1.25)return;g.started=true;g.row.setPointerCapture?.(e.pointerId);g.row.classList.add('dragging')}
 e.preventDefault();g.pos=Math.max(-100,Math.min(100,g.base+dx));g.row.dataset.reveal=g.pos>0?'left':g.pos<0?'right':'';g.row.style.setProperty('--swipe',g.pos+'px');
}
function overviewEnd(e,cancel=false){
 const g=overviewSwipe;if(!g||e.pointerId!==g.pointer)return;overviewSwipe=null;
 if(g.started){g.row.classList.remove('dragging');const pos=cancel?g.base:g.pos;setReveal(g.row,pos>44?'left':pos< -44?'right':'');if(g.row.hasPointerCapture?.(e.pointerId))g.row.releasePointerCapture(e.pointerId)}
 if(renderPending){renderPending=false;render()}
}
document.addEventListener('pointerdown',overviewStart);
document.addEventListener('pointermove',overviewMove,{passive:false});
document.addEventListener('pointerup',overviewEnd);
document.addEventListener('pointercancel',e=>overviewEnd(e,true));
window.addEventListener('blur',()=>{if(overviewSwipe)overviewEnd({pointerId:overviewSwipe.pointer},true)});
function activityActions(id){
 const x=itemFor(state,id);if(!x)return;
 showSheet(sheetHead(x.name)+'<button class="primary danger-action" data-action="removeActivity" data-id="'+id+'" '+(mayRemove(state,id)?'':'disabled')+'>Remove from itinerary</button><p>'+(mayRemove(state,id)?'Removing frees up scheduled time. Restore it in Manage.':'This activity protects reservations or essential logistics.')+'</p>'+(x.custom?'<button class="secondary" data-action="grip" data-id="'+id+'">Move activity</button><button class="secondary" data-action="details" data-id="'+id+'">Change type</button>':''));
}
function manageActivitySheet(){
 const ids=Object.keys(state.removed||{}).filter(id=>state.removed[id]);
 showSheet(sheetHead('Removed activities')+(ids.length?ids.map(id=>'<div class="manage-row"><div>'+esc(itemFor(state,id).name)+'</div><button data-action="restoreActivity" data-id="'+id+'">Restore</button></div>').join(''):'<p>No removed activities.</p>'));
}
function changeActivity(act,id){
 const x=itemFor(state,id);if(!x)return;
 const next=clone(state);next.removed??={};next.hidden??={};
 if(act==='removeActivity'){if(!mayRemove(state,id)||!confirm('Remove '+x.name+' from the itinerary? You can restore it in Manage.'))return;next.removed[id]=true;delete next.hidden[id];if(x.transferKey){next.transferDismissed??={};next.transferDismissed[x.transferKey]=true}}
 else if(act==='restoreActivity'){delete next.removed[id];delete next.hidden[id];if(x.transferKey&&next.transferDismissed)delete next.transferDismissed[x.transferKey];if(!validate(next)){toast('Not enough time to restore this activity. Shorten other activities first.');return}}
 else return;
 openSwipe=null;
 if(updateState(next)){if(act==='restoreActivity')manageActivitySheet();else if($('sheet').open)$('sheet').close();toast(act==='removeActivity'?'Removed · schedule updated':'Activity restored')}
}
const randomId=prefix=>prefix+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,'0')).join('');
let addId=null,addCuts={};
function typeSelect(id,selected='other'){
 return '<div class="type-select-wrap"><span id="'+id+'Preview" class="type-selector-preview type-'+selected+'" aria-hidden="true"></span><select id="'+id+'" class="activity-input">'+Object.entries(ACTIVITY_TYPES).map(([key,t])=>'<option value="'+key+'" '+(key===selected?'selected':'')+'>'+esc(t.label)+'</option>').join('')+'</select></div>';
}
function refreshTypePreview(id){const type=$(id)?.value;if(Object.hasOwn(ACTIVITY_TYPES,type))$(id+'Preview').className='type-selector-preview type-'+type}
function saveType(id){const type=$('editType').value;if(!Object.hasOwn(state.custom||{},id)||!Object.hasOwn(ACTIVITY_TYPES,type))return;const next=clone(state);next.custom[id].type=type;if(updateState(next)){$('sheet').close();toast('Activity type updated')}}

function addActivitySheet(){
 const now=timeNow(),anchors=schedule(state).result.filter(x=>x.day===day&&!x.fixed&&!x.custom&&futureAt(x,now,true));
 if(!anchors.length){toast('No upcoming flexible section on this day.');return}
 addId=randomId('custom_');addCuts={};
 showSheet(sheetHead('Add activity')+'<label class="activity-field" for="newName">Activity name</label><input class="activity-input" id="newName" maxlength="100" placeholder="e.g. Hot chocolate"><label class="activity-field" for="newType">Activity type</label>'+typeSelect('newType','other')+'<label class="activity-field" for="newLocation">Google Maps location (optional)</label><input class="activity-input" id="newLocation" maxlength="180" placeholder="Place name or address"><label class="activity-field" for="newMinutes">Duration (minutes)</label><input class="activity-input" id="newMinutes" type="number" min="5" max="240" step="5" value="15"><label class="activity-field" for="newAfter">Insert after</label><select class="activity-input" id="newAfter">'+anchors.map(x=>'<option value="'+x.id+'">'+fmt(x.end)+' · '+esc(x.name)+'</option>').join('')+'</select><label class="activity-field" for="newNotes">Notes (optional)</label><textarea class="activity-input" id="newNotes" maxlength="400" rows="2"></textarea><div id="addBudget" aria-live="polite"></div><div id="addError" role="alert"></div><button class="primary" id="saveActivityBtn" data-action="saveActivity">Add to itinerary</button>');
 refreshAddBudget();
}
function readActivity(){
 return {name:($('newName')?.value||'').trim(),location:($('newLocation')?.value||'').trim(),notes:($('newNotes')?.value||'').trim(),minutes:Number($('newMinutes')?.value),after:$('newAfter')?.value,type:Object.hasOwn(ACTIVITY_TYPES,$('newType')?.value)?$('newType').value:'other'};
}
function refreshAddBudget(){
 const c=readActivity(),out=$('addBudget'),save=$('saveActivityBtn');if(!out||!save)return;
 if(!Number.isInteger(c.minutes)||c.minutes<5||c.minutes>240||c.minutes%5||!c.after){out.innerHTML='<p>Choose a duration in five-minute increments.</p>';save.disabled=true;return}
 const stamp=timeNow(),draft=insertionDraft(state,addId,{...c,name:c.name||'New activity'},addCuts,stamp),candidates=insertionCandidates(state,c.after,stamp);
 const reclaimed=Object.values(addCuts).reduce((a,b)=>a+b,0);
 if(draft.required===null){out.innerHTML='<div class="budget-summary need"><small>'+esc(draft.error)+'</small></div><button class="secondary" data-action="resetCuts">Reset time adjustments</button>';save.disabled=true;return}
 let html='<div class="budget-summary '+(draft.valid?'':'need')+'"><strong>'+(draft.valid?'Time fits ✓':draft.required?draft.required+' more min needed':'Adjust this placement')+'</strong><small>'+fmt(draft.newItem.start)+'–'+fmt(draft.newItem.end)+' · '+reclaimed+' min reclaimed'+(draft.error?' · '+esc(draft.error):' · Fixed bookings unchanged')+'</small></div>';
 if(!draft.valid||reclaimed){
  html+='<div class="budget-head">Shorten upcoming activities</div><p>Only unstarted activities in this section can supply time. The minimum times are protected.</p>';
  html+=candidates.map(x=>{const cut=addCuts[x.id]||0;return '<div class="budget-row"><div class="label">'+esc(x.name)+'<small>'+fmt(x.start)+'–'+fmt(x.end)+' · '+x.dur+'m → '+(x.dur-cut)+'m (min '+x.min+'m)</small></div><div class="stepper"><button data-action="cutTime" data-id="'+x.id+'" data-dir="5" aria-label="Shorten '+esc(x.name)+'" '+(cut+5>x.dur-x.min?'disabled':'')+'>−</button><output>−'+cut+'m</output><button data-action="cutTime" data-id="'+x.id+'" data-dir="-5" aria-label="Restore five minutes to '+esc(x.name)+'" '+(cut===0?'disabled':'')+'>+</button></div></div>'}).join('')||'<p>No eligible activities have spare time. Choose a different insertion point or a shorter duration.</p>';
  if(reclaimed)html+='<button class="secondary" data-action="resetCuts">Reset time adjustments</button>';
 }
 out.innerHTML=html;save.disabled=!draft.valid;
}
function saveActivity(){
 const c=readActivity(),error=m=>{$('addError').textContent=m};
 if(!c.name)return error('Enter an activity name.');
 if(!Number.isInteger(c.minutes)||c.minutes<5||c.minutes>240||c.minutes%5)return error('Choose 5–240 minutes in multiples of five.');
 if(Object.keys(state.custom||{}).length>=20)return error('Maximum 20 custom activities.');
 const draft=insertionDraft(state,addId,c,addCuts,timeNow());
 if(!draft.valid){refreshAddBudget();return error(draft.error||'Choose a valid time allocation.')}
 if(updateState(draft.next)){$('sheet').close();toast('Activity added · schedule updated')}
}
function addPackingSheet(){showSheet(sheetHead('Add checklist item')+'<label class="activity-field" for="packName">Item</label><input id="packName" class="activity-input" maxlength="120" placeholder="e.g. Hand warmers"><button class="primary" data-action="savePacking">Add item</button>')}
function savePacking(){
 const label=($('packName').value||'').trim();if(!label){toast('Enter an item.');return}
 const next=clone(state);next.packCustom??={};if(Object.keys(next.packCustom).length>=80){toast('Maximum 80 custom items.');return}
 next.packCustom[randomId('pack_')]=label;if(updateState(next)){$('sheet').close();toast('Checklist item added')}
}
function managePackingSheet(){const ids=Object.keys(state.packRemoved||{}).filter(id=>state.packRemoved[id]);showSheet(sheetHead('Removed checklist items')+(ids.length?ids.map(id=>'<div class="manage-row"><div>'+esc(packingLabel(state,id))+'</div><button data-action="restorePacking" data-id="'+id+'">Restore</button></div>').join(''):'<p>No removed checklist items.</p>'))}
function packingActions(id){
 const label=packingLabel(state,id);if(!label)return;
 showSheet(sheetHead(label)+'<button class="primary danger-action" data-action="removePacking" data-id="'+id+'">Remove from checklist</button><p>Restore removed items in Manage.</p>');
}
function changePacking(act,id){
 const label=packingLabel(state,id);if(!label)return;
 const next=clone(state);next.packRemoved??={};
 if(act==='removePacking'){if(!confirm('Remove '+label+' from the checklist? You can restore it in Manage.'))return;next.packRemoved[id]=true}else delete next.packRemoved[id];
 openSwipe=null;
 if(updateState(next)){if(act==='restorePacking')managePackingSheet();else if($('sheet').open)$('sheet').close();toast(act==='removePacking'?'Item removed · restore in Manage':'Item restored')}
}
function previewSheet(){
 const d=preview?.day??day,m=Math.max(TRIP.previewRange.start,Math.min(TRIP.previewRange.end,preview?.min??TRIP.days[d].previewTime));
 showSheet(sheetHead('Preview the trip')+'<p>Simulate any time without changing your real plan or shared trip. The live card will follow this time.</p><div class="days '+(DAYS.length>2?'many-days':'')+'">'+TRIP.days.map((x,i)=>'<button class="day '+(d===i?'selected':'')+'" data-action="previewDay" data-id="'+i+'">'+esc(x.previewLabel)+'</button>').join('')+'</div><div class="info-row"><span>Simulated '+esc(TRIP.destination)+' time</span><strong id="previewTime">'+fmt(m)+'</strong></div><input aria-label="Preview time" class="range" id="previewRange" type="range" min="'+TRIP.previewRange.start+'" max="'+TRIP.previewRange.end+'" step="5" value="'+m+'" data-day="'+d+'"><button class="primary" data-action="previewApply">Use preview time</button><button class="secondary" data-action="previewOff">Return to live clock</button>');
}
$('sheet').addEventListener('input',e=>{if(e.target.id==='previewRange'){$('previewTime').textContent=fmt(+e.target.value);preview={day:+e.target.dataset.day,min:+e.target.value};day=preview.day;autoDay=true;render()}});
$('sheet').addEventListener('input',e=>{if(e.target.id==='transferMinutes'){refreshTransferBudget();return}if(e.target.id==='newType'||e.target.id==='editType'){refreshTypePreview(e.target.id);if(e.target.id==='newType')refreshAddBudget()}if(e.target.id==='newAfter'||e.target.id==='newMinutes'){if(e.target.id==='newAfter')addCuts={};$('addError').textContent='';refreshAddBudget()}});
$('sheet').addEventListener('change',async e=>{
 if(e.target.id!=='tripFile'||location.protocol!=='file:')return;
 const file=e.target.files?.[0];if(!file)return;
 try{if(file.size>500000)throw Error('Trip JSON is too large.');const raw=JSON.parse(await file.text());createModel(raw);write('nord-local-active-definition',raw);$('sheet').close();activateTrip(raw);toast('Trip loaded');}catch(error){toast(error.message||'Could not load the trip JSON.')}
});
document.addEventListener('click',async e=>{
 const el=e.target.closest('button');const live=e.target.closest('[data-jump-id]');
 if(!el){if(live)jumpTo(live.dataset.jumpId);return}
 if(el.disabled)return;const act=el.dataset.action,id=el.dataset.id;
 if(act==='defaultTrip'&&location.protocol==='file:'){try{localStorage.removeItem('nord-local-active-definition')}catch{}$('sheet').close();activateTrip(EMBEDDED_TRIP);return}
 if(['reviewTransfer','dismissTransfer','transferCut','saveTransfer'].includes(act)){handleTransferAction(act,id,el.dataset.dir);return}
 if(act?.startsWith('map')){await handleMap(act,id);return}
 if(act?.startsWith('admin')){await handleAdmin(act,id);return}
 if(!appReady&&act!=='close')return;
 if(act==='addActivity'){addActivitySheet();return}
 if(act==='saveActivity'){saveActivity();return}
 if(act==='saveType'){saveType(id);return}
 if(act==='manageActivities'){manageActivitySheet();return}
 if(act==='activityActions'){activityActions(id);return}
 if(act==='removeActivity'||act==='restoreActivity'){changeActivity(act,id);return}
 if(act==='cutTime'){const x=insertionCandidates(state,$('newAfter').value,timeNow()).find(v=>v.id===id);if(x){addCuts[id]=Math.min(x.dur-x.min,Math.max(0,(addCuts[id]||0)+Number(el.dataset.dir)));if(!addCuts[id])delete addCuts[id];refreshAddBudget()}return}
 if(act==='resetCuts'){addCuts={};refreshAddBudget();return}
 if(act==='addPacking'){addPackingSheet();return}
 if(act==='savePacking'){savePacking();return}
 if(act==='managePacking'){managePackingSheet();return}
 if(act==='packingActions'){packingActions(id);return}
 if(act==='removePacking'||act==='restorePacking'){changePacking(act,id);return}
 if(el.dataset.view){if(el.dataset.view==='timeline')openItinerary();else{switchView(el.dataset.view);window.scrollTo?.({top:0,behavior:'instant'});if(el.dataset.view==='map')refreshNordMap({fit:true});}return}
 if(el.id==='syncButton'){syncSheet();return}if(el.id==='previewBtn'){previewSheet();return}
 if(el.id==='resetBtn'){if(confirm('Restore all original durations and ordering? Completion and packing checkmarks will stay.'))(()=>{const next={...state,durations:{},orders:{}};delete next.layout;delete next.gaps;return updateState(next)})();return}
 if(act==='close'){$('sheet').close();return}
 if(act==='day'){day=+id;autoDay=false;renderDayControls();renderOverview();if(view==='timeline')scrollToActivity(null,{smooth:true,explicit:true,anchorId:'timeline-day-'+day});else window.scrollTo?.({top:0,behavior:'instant'});return}
 if(act==='check'||act==='pack'){const next=clone(state),key=act==='check'?'done':'packed';const x=schedule(state).result.find(v=>v.id===id);next[key][id]=act==='check'?!isDone(x):!next[key][id];updateState(next);return}
 if(act==='grip'){if(Date.now()>=suppressGripClick)reorderSheet(id);return}
 if(act==='place'){if(reorder(id,el.dataset.target,el.dataset.after==='true'))$('sheet').close();return}
 if(act==='details'){detailsSheet(id);return}
 if(act==='credits'){creditsSheet();return}
 if(act==='auto'){const next=clone(state);delete next.done[id];updateState(next);detailsSheet(id);return}
 if(act==='walkFilter'){hideWalks=!hideWalks;renderDayControls();return}
 if(act==='timeFocus'){if(Date.now()>=timeClickUntil)timeEditorFocus(id);return}
 if(act==='timeDay'){timeEditorDay(+id);return}
 if(act==='timeZoom'){timeEditorZoom(id==='in'?1.5:1/1.5);return}
 if(act==='timeGap'){timeSelectGap(id);return}
 if(act==='timeCreate'){timeEditorCreate();return}
 if(act==='duration'){durationSheet(id);return}
 if(act==='defaultDuration'){resetTimeEditor();return}
 if(act==='saveDuration'){if(!timeEdit)return;const d=buildTimeDraft();if(d.valid&&updateState(d.next)){$('sheet').close();timeEdit=null;toast('Itinerary updated.')}else refreshTimeEditor();return}
 if(act==='jump'){jumpTo(id);return}
 if(act==='previewDay'){preview={day:+id,min:preview?.min??TRIP.days[+id].previewTime};day=+id;autoDay=true;render();previewSheet();return}
 if(act==='previewApply'){const r=$('previewRange');preview={day:+r.dataset.day,min:+r.value};day=preview.day;autoDay=true;$('sheet').close();switchView('timeline');render();focusItinerary({smooth:true});return}
 if(act==='previewOff'){preview=null;autoDay=true;$('sheet').close();render();if(view==='timeline')focusItinerary({smooth:true});return}
 if(act==='create'){await createRoom();return}
 if(act==='join'){await joinRoom();return}
 if(act==='disconnect'){disconnect();return}
 if(act==='retry'){await sync();syncSheet();return}
 if(act==='share'||act==='copy'){const url=$('invite').value;try{if(act==='share'&&navigator.share){await navigator.share({title:TRIP.title,url})}else if(navigator.clipboard){await navigator.clipboard.writeText(url);toast('Private link copied.')}else{$('invite').select();toast('Select and copy the private link.')}}catch(e){if(e.name!=='AbortError'){$('invite').select();toast('Select and copy the private link.')}}return}
 if(act==='remote'&&conflict){state=clone(conflict.state);rev=conflict.revision;dirty=false;conflict=null;seq++;saveLocal();render();queuePathAuditAfterEdit();setSync('Synced','live');syncSheet();return}
 if(act==='mine'&&conflict&&confirm('Replace the other device’s shared edits with your local version?')){rev=conflict.revision;conflict=null;dirty=true;seq++;saveLocal();await sync();syncSheet();return}
});
for(const el of document.querySelectorAll('[data-nav-icon]'))el.innerHTML=glyph(el.dataset.navIcon);

// Install guidance: no desktop nag, no automatic system prompt, and no trip data changes.
const INSTALL_DISMISS_KEY='nord-install-dismiss-until';
const INSTALL_DISMISS_MS=24*60*60*1000;
function installPlatform(nav=navigator){
 const ua=nav.userAgent||'';
 if(/iPad|iPhone|iPod/i.test(ua)||(/Mac/i.test(nav.platform||'')&&nav.maxTouchPoints>1))return 'ios';
 if(/Android/i.test(ua))return 'android';
 return nav.userAgentData?.mobile||/Mobi/i.test(ua)?'mobile':null;
}
function installedDisplay(){
 return navigator.standalone===true||['standalone','fullscreen','minimal-ui','window-controls-overlay'].some(mode=>window.matchMedia?.('(display-mode: '+mode+')')?.matches);
}
let installEvent=null,installSeen=false,installCompleted=false,installTimer;
const installDevice=installPlatform();
function installAllowed(){return !!installDevice&&window.isSecureContext===true&&location.protocol!=='file:'&&!installedDisplay()&&!installCompleted}
function installStep(icon,title,detail){return '<li><span class="install-step-icon">'+glyph(icon)+'</span><div><strong>'+title+'</strong><small>'+detail+'</small></div></li>'}
function renderInstallGuide(){
 const ios=installDevice==='ios';
 $('installSteps').innerHTML=ios?
  installStep('share','Tap Share','In Safari’s toolbar or page menu.')+
  installStep('homeadd','Add to Home Screen','Choose this option from the Share menu.')+
  installStep('check','Tap Add','Enable Open as Web App if shown.'):
  installStep('more','Open the browser menu','Tap the three dots near the address bar.')+
  installStep('homeadd','Install app / Add to Home screen','Select the available option and confirm.');
 $('installPlatformNote').textContent=ios?'If you don’t see Add to Home Screen, open NORD in Safari or edit the Share actions.':'You can also install manually from your browser menu.';
 $('installNative').hidden=ios||!installEvent;
 $('installSharedNote').hidden=!token;
}
function openInstallGuide(force=false){
 if(!installAllowed()||!appReady)return false;
 if($('installGuide').open)return true;
 if($('sheet').open)return false;
 if(!force&&(installSeen||Number(read(INSTALL_DISMISS_KEY,0))>Date.now()))return false;
 renderInstallGuide();
 $('installGuide').showModal();
 installSeen=true;
 return true;
}
function dismissInstallGuide(){
 write(INSTALL_DISMISS_KEY,Date.now()+INSTALL_DISMISS_MS);
 if($('installGuide').open)$('installGuide').close();
}
function scheduleInstallGuide(){
 if(!installAllowed())return;
 $('installGuideLink').hidden=false;
 clearTimeout(installTimer);
 installTimer=setTimeout(()=>openInstallGuide(),850);
}
if(installDevice&&window.isSecureContext===true&&location.protocol!=='file:'){
 const guide=$('installGuide');
 window.addEventListener('beforeinstallprompt',event=>{
  if(!installAllowed()||installDevice==='ios')return;
  event.preventDefault();installEvent=event;
  if(guide.open)renderInstallGuide();
 });
 window.addEventListener('appinstalled',()=>{
  installCompleted=true;installEvent=null;
  $('installGuideLink').hidden=true;
  if(guide.open)guide.close();
 });
 $('installGuideOpen').addEventListener('click',()=>openInstallGuide(true));
 $('installLater').addEventListener('click',dismissInstallGuide);
 guide.addEventListener('cancel',event=>{event.preventDefault();dismissInstallGuide()});
 $('sheet').addEventListener('close',()=>{if(!installSeen&&installAllowed())scheduleInstallGuide()});
 $('installNative').addEventListener('click',async()=>{
  const pending=installEvent;if(!pending)return;
  installEvent=null;$('installNative').disabled=true;
  try{
   await pending.prompt();
   const choice=await pending.userChoice;
   if(choice?.outcome==='accepted'){
    installCompleted=true;$('installGuideLink').hidden=true;
    if(guide.open)guide.close();
   }else dismissInstallGuide();
  }catch{if(guide.open)renderInstallGuide()}
  finally{$('installNative').disabled=false;$('installNative').hidden=true}
 });
}

async function boot(){
 if(location.protocol==='file:'){
  const localCatalog=read('nord-preview-catalog',null);const stored=localCatalog?.trips?.find(t=>t.id===localCatalog.defaultId)||read('nord-local-active-definition',null);
  try{activateTrip(stored||EMBEDDED_TRIP)}catch{activateTrip(EMBEDDED_TRIP)}
  return;
 }
 try{
  if(configSlug&&!/^[a-z0-9][a-z0-9-]{0,63}$/.test(configSlug))throw Error('Invalid trip name.');
  const res=await fetch('/api/config'+(configSlug?'?trip='+encodeURIComponent(configSlug):''),{cache:'no-cache'});
  if(!res.ok)throw Error('Trip JSON was not found.');
  const raw=await res.json();if(configSlug&&raw.id!==configSlug)throw Error('Named trip ID must match its filename.');activateTrip(raw,{useHash:true});scheduleInstallGuide();
  if(location.protocol==='https:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(reg=>reg.active?.postMessage({type:'cache-trip',path:'/api/config'+(configSlug?'?trip='+encodeURIComponent(configSlug):'')})).catch(()=>{});
 }catch(error){$('dayTitle').textContent='Unable to load trip';showSheet(sheetHead('Trip could not load')+'<p>'+esc(error.message)+'</p><p>Check the JSON file and reload the page.</p>');}
}
boot();
setInterval(()=>{if(appReady&&document.visibilityState==='visible'){const t=timeNow();if(t.date+':'+t.min!==lastMinute){render()}else if(!drag&&activeId){const cur=schedule(state).result.find(x=>x.id===activeId);const bar=$('now').querySelector?.('.progress span');if(cur&&bar)bar.style.width=Math.max(0,Math.min(100,(t.min-cur.start+t.sec/60)/cur.dur*100))+'%'}}},1000);
setInterval(()=>{if(appReady&&document.visibilityState==='visible'&&token)sync()},10000);
window.addEventListener('online',sync);document.addEventListener('visibilitychange',()=>{if(appReady&&document.visibilityState==='visible'){render();sync()}});
window.addEventListener('storage',e=>{if(appReady&&e.key===(roomStorageKey())&&!dirty&&!syncing){const r=read(e.key,null);if(r&&validate(upgradeState(r.state))){state=upgradeState(r.state);rev=r.revision;dirty=r.dirty;render()}}});
