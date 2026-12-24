// Trip data is passed to this pure factory. Each API request can use a separate model.
export const LEGACY_TRIP_ID='quebec-2027-01-04';
export const THEMES=['winter','spring','summer','autumn'];
const TYPE_DEFS={transport:{label:'Transportation',icon:'bus'},dining:{label:'Dining',icon:'food'},stay:{label:'Accommodation',icon:'hotel'},logistics:{label:'Logistics',icon:'bag'},leisure:{label:'Leisure',icon:'skate'},sightseeing:{label:'Sightseeing',icon:'camera'},other:{label:'Other',icon:'spark'}};
const ICON_TYPES={bus:'transport',walk:'transport',food:'dining',hotel:'stay',spark:'stay',bag:'logistics',ticket:'logistics',pool:'leisure',skate:'leisure',sled:'leisure',ice:'leisure',camera:'sightseeing',landmark:'sightseeing'};
export const validCoords=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)&&Math.abs(v[0])<=90&&Math.abs(v[1])<=180;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v)&&!v.startsWith('custom_')&&!v.startsWith('pack_');
export function parseTime(v){
 if(Number.isInteger(v)&&v>=0&&v<=1440)return v;
 if(typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(v)){const [h,m]=v.split(':').map(Number);return h*60+m;}
 throw Error('Invalid time: '+String(v)+' (use HH:MM or minutes since midnight)');
}
const safeUrl=v=>{
 if(typeof v!=='string'||v.length>2000||/[\u0000-\u0020"'<>\\]/.test(v))return false;
 if(/^\/(?!\/)[A-Za-z0-9%_./?&=+#-]+$/.test(v))return true;
 try{return ['https:','http:'].includes(new URL(v).protocol)}catch{return false}
};
export function normalizeTrip(raw){
 const need=(ok,msg)=>{if(!ok)throw Error('Trip JSON: '+msg)};
 const str=(v,max=300)=>typeof v==='string'&&v.length<=max;
 const nonempty=(v,max=300)=>str(v,max)&&v.trim().length>0;
 const array=(v,max)=>Array.isArray(v)&&v.length<=max;
 const minutes=(v)=>Number.isInteger(v)&&v>=0&&v<=1440;
 const fmtDate=(d,options)=>new Intl.DateTimeFormat('en-CA',{timeZone:'UTC',...options}).format(new Date(d+'T12:00:00Z'));
 need(object(raw)&&raw.schemaVersion===1,'schemaVersion must be 1');
 const c=JSON.parse(JSON.stringify(raw));
 need(typeof c.id==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(c.id),'id must be a unique lowercase slug');
 need(nonempty(c.destination,100),'destination is required');
 need(THEMES.includes(c.theme),'theme must be winter, spring, summer or autumn');
 need(nonempty(c.timeZone,100),'timeZone is required (IANA name)');
 try{new Intl.DateTimeFormat('en-CA',{timeZone:c.timeZone})}catch{throw Error('Trip JSON: invalid timeZone')}
 c.title??='Nord • '+c.destination;c.locationSuffix??=c.destination;c.clockLabel??=c.destination+' time';c.brandSubtitle??=c.destination.toUpperCase();
 for(const k of ['title','locationSuffix','clockLabel','brandSubtitle'])need(nonempty(c[k],200),k+' must be text');
 need(array(c.days,60)&&c.days.length>0,'days must contain 1–60 entries');
 let prev='';for(const [i,d] of c.days.entries()){
  need(object(d)&&typeof d.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d.date)&&!Number.isNaN(Date.parse(d.date))&&new Date(d.date).toISOString().slice(0,10)===d.date&&d.date>prev,'days must have unique increasing YYYY-MM-DD dates');
  prev=d.date;d.shortLabel??=fmtDate(d.date,{weekday:'short',day:'2-digit'});d.title??=fmtDate(d.date,{weekday:'long',month:'long',day:'numeric'});d.label??='Day '+(i+1);d.previewLabel??=fmtDate(d.date,{month:'short',day:'numeric'});d.previewTime=parseTime(d.previewTime??'12:00');
  for(const k of ['shortLabel','title','label','previewLabel'])need(nonempty(d[k],150),'invalid day '+k);
 }
 c.tripLabel??=c.days[0].previewLabel+(c.days.length>1?' – '+c.days.at(-1).previewLabel:'');need(nonempty(c.tripLabel,100),'invalid tripLabel');
 c.previewRange??={start:'00:00',end:'23:59'};need(object(c.previewRange),'previewRange must be an object');
 c.previewRange.start=parseTime(c.previewRange.start);c.previewRange.end=parseTime(c.previewRange.end);need(c.previewRange.start<c.previewRange.end,'previewRange must be increasing');
 need(object(c.hero),'hero is required');
 c.hero.greeting??='Hello,';c.hero.heading??=c.destination+'.';c.hero.eyebrow??=c.tripLabel;c.hero.route??=c.destination;c.hero.details??=[];
 for(const k of ['greeting','heading','eyebrow','route'])need(str(c.hero[k],200),'invalid hero '+k);
 need(array(c.hero.details,10)&&c.hero.details.every(x=>str(x,100)),'hero.details must be text entries');
 if(c.hero.image!==undefined)need(safeUrl(c.hero.image),'invalid hero image URL');
 c.locations??={};need(object(c.locations)&&Object.entries(c.locations).every(([k,v])=>safeId(k)&&nonempty(v,500)),'locations must map IDs to addresses');
 c.mapCoordinates??={};need(object(c.mapCoordinates)&&Object.entries(c.mapCoordinates).every(([k,v])=>safeId(k)&&validCoords(v)),'mapCoordinates must map location IDs to [latitude, longitude]');
 if(c.mapCenter!==undefined)need(object(c.mapCenter)&&validCoords(c.mapCenter.coordinates)&&Number.isInteger(c.mapCenter.zoom)&&c.mapCenter.zoom>=2&&c.mapCenter.zoom<=19,'invalid mapCenter');
 if(c.mapNote!==undefined)need(str(c.mapNote,1000),'invalid mapNote');

 need(array(c.blocks,300)&&c.blocks.length>0,'blocks must contain itinerary sections');
 const ids=new Set(),bids=new Set(),endings=Array(c.days.length).fill(0);let lastDay=-1;
 for(const b of c.blocks){
  need(object(b)&&safeId(b.id)&&!bids.has(b.id)&&Number.isInteger(b.day)&&b.day>=lastDay&&b.day>=0&&b.day<c.days.length,'invalid, duplicate or out-of-order block');bids.add(b.id);lastDay=b.day;
  need(array(b.items,200)&&b.items.length>0,'empty block '+b.id);
  const flexible=b.start!==undefined;
  if(flexible){b.start=parseTime(b.start);b.limit=parseTime(b.limit);need(b.start>=endings[b.day]&&b.limit>b.start,'overlapping/invalid flexible block '+b.id);}
  else need(b.limit===undefined,'fixed block may not set a limit');
  if(b.limitNote!==undefined)need(str(b.limitNote,300),'invalid limitNote');
  let t=flexible?b.start:endings[b.day];
  for(const x of b.items){
   need(object(x)&&safeId(x.id)&&!ids.has(x.id)&&nonempty(x.name,180),'invalid or duplicate activity id/name');ids.add(x.id);
   need(ids.size<=500,'maximum 500 activities');
   need(x.fixed===undefined||typeof x.fixed==='boolean','fixed must be boolean');
   x.fixed??=!flexible;need(x.fixed!==flexible,'fixed activities must be in a fixed block, flexible activities in a start/limit block');
   x.place??=x.name+', '+c.locationSuffix;x.desc??='';x.group??='';x.removable??=false;
   need(nonempty(x.place,500)&&str(x.desc,1500)&&str(x.group,80)&&typeof x.removable==='boolean'&&(!x.fixed||!x.removable),'invalid activity place, description, group or removal flag');
   x.icon??=TYPE_DEFS[x.type]?.icon||'camera';x.type??=ICON_TYPES[x.icon]||'other';need(Object.hasOwn(TYPE_DEFS,x.type)&&Object.hasOwn(ICON_TYPES,x.icon),'invalid activity type/icon');
   for(const k of ['subtitle','secondary','secondaryLabel','photoNote','deadlineMessage'])if(x[k]!==undefined)need(str(x[k],500),'invalid '+k);
   if(x.image!==undefined)need(safeUrl(x.image),'invalid activity image URL');
   if(x.coordinates!==undefined)need(validCoords(x.coordinates),'invalid activity coordinates');
   if(x.routeMode!==undefined)need(['walk','drive','bike','none'].includes(x.routeMode),'invalid routeMode');
   if(x.mapRole!==undefined)need(['move','stop'].includes(x.mapRole),'invalid mapRole');
   if(x.moveScope!==undefined)need(['locked','group','section','day','trip'].includes(x.moveScope),'invalid moveScope');
   if(x.moveBlocks!==undefined)need(Array.isArray(x.moveBlocks)&&x.moveBlocks.length>0&&x.moveBlocks.every(safeId),'invalid moveBlocks');
   for(const k of ['moveAfter','moveBefore'])if(x[k]!==undefined)need(safeId(x[k]),'invalid '+k);

   if(x.fixed){
    x.start=parseTime(x.start);x.end=parseTime(x.end);need(x.start>=t&&x.end>x.start,'overlapping fixed activity '+x.id);x.dur=x.min=x.end-x.start;x.group='';t=x.end;
   }else{
    x.min??=0;x.max??=Math.max(240,x.dur);need(minutes(x.dur)&&minutes(x.min)&&minutes(x.max)&&x.min<=x.dur&&x.dur<=x.max&&x.dur%5===0&&x.min%5===0&&x.max%5===0,'invalid flexible duration/min/max on '+x.id+' (five-minute increments)');
    for(const k of ['earliest','deadline','latestArrival'])if(x[k]!==undefined)x[k]=parseTime(x[k]);
    for(const k of ['queue','arrivalOffset'])if(x[k]!==undefined)need(minutes(x[k]),'invalid '+k);
    need(x.queue===undefined||x.min>=x.queue,'minimum duration must protect queue time');
    t=Math.max(t,x.earliest??t)+x.dur;need(x.dur===0||((x.deadline===undefined||t<=x.deadline)&&(x.latestArrival===undefined||t-x.dur+(x.arrivalOffset||0)<=x.latestArrival)),'default activity misses deadline: '+x.id);
   }
  }
  if(flexible){need(t<=b.limit,'default schedule exceeds '+b.id);endings[b.day]=b.limit;}else endings[b.day]=t;
 }
 for(const b of c.blocks)for(const x of b.items){
  if(x.moveBlocks!==undefined)need(x.moveBlocks.includes(b.id)&&x.moveBlocks.every(id=>c.blocks.some(v=>v.id===id&&v.start!==undefined)),'invalid moveBlocks for '+x.id);
  for(const k of ['moveAfter','moveBefore'])if(x[k]!==undefined)need(b.items.some(v=>v.id===x[k]),'invalid '+k+' for '+x.id);
 }
 c.checklist??=[];need(array(c.checklist,150),'invalid checklist');const packIds=new Set();
 for(const x of c.checklist){need(object(x)&&safeId(x.id)&&!packIds.has(x.id)&&nonempty(x.label,180),'invalid checklist item');packIds.add(x.id)}
 c.bookings??=[];need(array(c.bookings,100),'invalid bookings');
 for(const x of c.bookings){need(object(x)&&nonempty(x.name,180)&&str(x.detail??'',300)&&str(x.status??'',80),'invalid booking');if(x.website!==undefined)need(safeUrl(x.website),'invalid booking website');x.icon??='ticket';need(['clock','bag','ticket','pin','time'].includes(x.icon),'invalid booking icon')}
 c.credits??=[];need(array(c.credits,100),'invalid credits');
 for(const parts of c.credits){need(array(parts,15)&&parts.every(x=>object(x)&&str(x.text,500)&&(x.url===undefined||safeUrl(x.url))),'invalid credit')}
 if(c.departureActivity!==undefined)need(ids.has(c.departureActivity),'unknown departureActivity');
 c.bookingNote??='Keep your original booking confirmations accessible offline.';need(str(c.bookingNote,1000),'invalid bookingNote');
 return c;
}
export function createModel(raw){
 const TRIP=normalizeTrip(raw),DAYS=TRIP.days.map(d=>d.date),PLACES=TRIP.locations,BLOCKS=TRIP.blocks,ITEMS=Object.fromEntries(BLOCKS.flatMap(b=>b.items.map(x=>[x.id,x]))),PACKING=TRIP.checklist.map(x=>[x.id,x.label]),ACTIVITY_TYPES=TYPE_DEFS,REMOVABLE=BLOCKS.flatMap(b=>b.items.filter(x=>!x.fixed&&x.removable).map(x=>x.id));
function packingItems(state){
 return [...PACKING,...Object.entries(state.packCustom||{})].filter(([id])=>!state.packRemoved?.[id]);
}
function packingLabel(state,id){
 return PACKING.find(x=>x[0]===id)?.[1]??(Object.hasOwn(state.packCustom||{},id)?state.packCustom[id]:null);
}
// Categories are presentation metadata; older custom records default to sightseeing.
function itemFor(state,id){
 if(Object.hasOwn(ITEMS,id))return ITEMS[id];
 const c=Object.hasOwn(state.custom||{},id)?state.custom[id]:null;
 return c ? {id,name:c.name,dur:c.minutes,min:5,place:c.location||c.name+', '+TRIP.locationSuffix,icon:ACTIVITY_TYPES[c.type||'sightseeing']?.icon||'camera',type:c.type||'sightseeing',desc:c.notes||'Custom activity',coordinates:c.coordinates,mapRole:c.mapRole,routeMode:c.routeMode,transferKey:c.transferKey,group:'custom',custom:true} : null;
}
function mayRemove(state,id){return REMOVABLE.includes(id)||Object.hasOwn(state.custom||{},id)}
// Keep stable legacy insertion order when a custom activity has never been moved.
function customSlot(state,anchor,before){
 return Object.entries(state.custom||{}).filter(([,c])=>c.after===anchor&&!!c.before===before).sort((a,b)=>(a[1].rank??100)-(b[1].rank??100)).map(([id])=>id);
}
const originalBlock=id=>BLOCKS.find(b=>b.items.some(x=>x.id===id));
const baseOrder=(state,b)=>state.layout?.[b.id]||state.orders[b.id]||b.items.map(x=>x.id);
function moveScope(x){
 if(!x||x.fixed)return 'locked';
 if(x.custom)return 'trip';
 if(x.moveScope)return x.moveScope;
 if(x.deadline!==undefined||x.latestArrival!==undefined||x.earliest!==undefined||x.queue)return x.group?'group':'locked';
 return x.group||['dining','leisure','sightseeing'].includes(x.type)?'trip':'locked';
}
function canUseBlock(x,b){
 const source=originalBlock(x.id),scope=moveScope(x);
 if(!source||!b||b.start===undefined)return false;
 if(x.moveBlocks&&!x.moveBlocks.includes(b.id))return false;
 if(x.moveAfter||x.moveBefore)return b.id===source.id;
 if(scope==='locked'||scope==='group'||scope==='section')return b.id===source.id;
 if(scope==='day')return b.day===source.day;
 return true;
}
function blockItems(state,b){
 const result=[];
 for(const id of baseOrder(state,b)){
  for(const cid of customSlot(state,id,true))if(!state.removed?.[cid])result.push(itemFor(state,cid));
  if(!state.removed?.[id])result.push(itemFor(state,id));
  for(const cid of customSlot(state,id,false))if(!state.removed?.[cid])result.push(itemFor(state,cid));
 }
 return result;
}
// Custom activities may move within their flexible section, including between other custom entries.
// Built-in anchors retain their existing order; two custom items can share a slot.
function customMoveCandidate(state,id,targetId,after=false){
 if(id===targetId||!Object.hasOwn(state.custom||{},id)||state.removed?.[id]||state.removed?.[targetId])return null;
 const plan=schedule(state).result,source=plan.find(x=>x.id===id),target=plan.find(x=>x.id===targetId);
 if(!source||!target||target.fixed)return null;
 const next=JSON.parse(JSON.stringify(state)),c=next.custom[id],t=next.custom[targetId];
 const anchor=t?t.after:targetId,before=t?!!t.before:!after;
 const ids=customSlot(next,anchor,before).filter(cid=>cid!==id);
 const index=t?ids.indexOf(targetId)+(after?1:0):before?ids.length:0;
 ids.splice(index,0,id);
 c.after=anchor;c.before=before;
 ids.forEach((cid,rank)=>{next.custom[cid].rank=rank});
 return validate(next)?next:null;
}
function relocateCandidate(state,id,targetId,after=false){
 if(id===targetId||state.removed?.[id]||state.removed?.[targetId])return null;
 const plan=schedule(state).result,source=plan.find(x=>x.id===id),target=plan.find(x=>x.id===targetId);
 if(!source||!target||target.fixed||moveScope(source)==='locked')return null;
 if(source.custom)return customMoveCandidate(state,id,targetId,after);
 if(target.custom)return null;
 const scope=moveScope(source),b=BLOCKS.find(v=>v.id===target.block);
 if(!canUseBlock(source,b)||scope==='group'&&(source.block!==target.block||!source.group||source.group!==target.group))return null;
 const next=JSON.parse(JSON.stringify(state));
 // Preserve legacy compatible permutations until a broader relocation is needed.
 if(!next.layout&&source.block===target.block&&source.group&&source.group===target.group){
  const order=[...baseOrder(next,b)];order.splice(order.indexOf(id),1);order.splice(order.indexOf(targetId)+(after?1:0),0,id);next.orders[b.id]=order;
 }else{
  next.layout??=Object.fromEntries(BLOCKS.filter(v=>v.start!==undefined).map(v=>[v.id,[...baseOrder(state,v)]]));
  const old=next.layout[source.block],dest=next.layout[target.block];
  old.splice(old.indexOf(id),1);dest.splice(dest.indexOf(targetId)+(after?1:0),0,id);
 }
 return validate(next)?next:null;
}
function validLayout(state){
 if(!Object.hasOwn(state,'layout'))return true;
 const flexible=BLOCKS.filter(b=>b.start!==undefined);
 if(!object(state.layout)||Object.keys(state.layout).length!==flexible.length)return false;
 const expected=flexible.flatMap(b=>b.items.map(x=>x.id)),all=[];
 for(const b of flexible){
  const ids=state.layout[b.id];if(!Array.isArray(ids)||ids.length>expected.length)return false;
  for(const id of ids){
   if(!expected.includes(id)||!canUseBlock(ITEMS[id],b))return false;
   all.push(id);
  }
  const protectedIds=b.items.filter(x=>moveScope(x)==='locked').map(x=>x.id);
  if(JSON.stringify(ids.filter(id=>protectedIds.includes(id)))!==JSON.stringify(protectedIds))return false;
  for(const id of ids){const x=ITEMS[id],i=ids.indexOf(id);if(x.moveAfter&&ids.indexOf(x.moveAfter)>=i||x.moveBefore&&ids.indexOf(x.moveBefore)<=i)return false}
 }
 return all.length===expected.length&&new Set(all).size===expected.length;
}
function fresh(){return {stateVersion:2,durations:{},orders:{},done:{},packed:{}}}
// Translate pre-split saved plans, preserving their combined duration, historic order,
// completion overrides and custom anchors. D1 table schema and room keys do not change.
function upgradeState(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 if(Object.hasOwn(raw,'stateVersion'))return raw.stateVersion===2?raw:null;
 if(TRIP.id!==LEGACY_TRIP_ID)return null;
 const s=JSON.parse(JSON.stringify(raw));
 for(const k of ['durations','orders','done','packed'])if(!s[k]||typeof s[k]!=='object'||Array.isArray(s[k]))return null;
 if(Object.hasOwn(s.durations,'chateau')||Object.hasOwn(s.done,'chateau'))return null;
 if(Object.hasOwn(s.durations,'slide')){
  const total=s.durations.slide;
  if(!Number.isInteger(total)||total<95||total>240||total%5!==0)return null;
  const chateau=Math.min(35,total-75);
  s.durations.chateau=chateau;s.durations.slide=total-chateau;
 }
 if(Object.hasOwn(s.orders,'d1city')){
  const order=s.orders.d1city;
  if(!Array.isArray(order)||order.includes('chateau')||!order.includes('slide'))return null;
  order.splice(order.indexOf('slide'),0,'chateau');
 }
 if(Object.hasOwn(s.done,'slide'))s.done.chateau=s.done.slide;
 for(const c of Object.values(s.custom||{}))if(c&&c.after==='slide'&&c.before===true)c.after='chateau';
 s.stateVersion=2;
 return s;
}
function schedule(state){
 const result=[];const errors=[];const slacks={};
 for(const b of BLOCKS){
  let t=b.start;
  if(t===undefined){for(const x of b.items)result.push({...x,day:b.day,block:b.id});continue}
  for(const x of blockItems(state,b)){
   const d=state.durations[x.id]??x.dur;
   t+=state.gaps?.[x.id]||0;
   if(x.earliest!==undefined)t=Math.max(t,x.earliest);
   if(d>0&&((x.deadline!==undefined&&t+d>x.deadline)||(x.latestArrival!==undefined&&t+(x.arrivalOffset||0)>x.latestArrival)))errors.push(x.deadlineMessage||x.name+' misses its scheduled arrival or finish deadline.');
   result.push({...x,day:b.day,block:b.id,start:t,end:t+d,dur:d}); t+=d;
  }
  slacks[b.id]=b.limit-t;
  if(t>b.limit)errors.push('This section exceeds its time limit by '+(t-b.limit)+' min. Shorten another activity first.');
 }
 return {result,errors,slacks};
}
function validate(s){
 if(!s||typeof s!=='object'||Array.isArray(s)||s.stateVersion!==2||Object.keys(s).some(k=>!['done','durations','orders','packed','custom','hidden','removed','packCustom','packRemoved','stateVersion','transferDismissed','layout','gaps'].includes(k)))return false;
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
 for(const k of ['durations','orders','done','packed'])if(!object(s[k]))return false;
 for(const k of ['custom','hidden','removed','packCustom','packRemoved','transferDismissed','gaps'])if(Object.hasOwn(s,k)&&!object(s[k]))return false;
 const transferKeyOk=k=>typeof k==='string'&&/^[A-Za-z0-9_-]{1,80}:[A-Za-z0-9_-]{1,80}$/.test(k);
 const rejected=Object.entries(s.transferDismissed||{});
 if(rejected.length>500||rejected.some(([k,v])=>!transferKeyOk(k)||v!==true))return false;
 const custom=Object.entries(s.custom||{});
 if(custom.length>20)return false;
 for(const [id,c] of custom){
  if(!/^custom_[a-f0-9]{16}$/.test(id)||!object(c)||Object.keys(c).some(k=>!['after','location','minutes','name','notes','type','before','rank','coordinates','mapRole','routeMode','transferKey'].includes(k))||(Object.hasOwn(c,'mapRole')&&!['move','stop'].includes(c.mapRole))||(Object.hasOwn(c,'routeMode')&&!['walk','drive','bike','none'].includes(c.routeMode))||(Object.hasOwn(c,'transferKey')&&!transferKeyOk(c.transferKey))||(Object.hasOwn(c,'coordinates')&&!validCoords(c.coordinates))||(Object.hasOwn(c,'type')&&(typeof c.type!=='string'||!Object.hasOwn(ACTIVITY_TYPES,c.type)))||(Object.hasOwn(c,'before')&&typeof c.before!=='boolean')||(Object.hasOwn(c,'rank')&&(!Number.isInteger(c.rank)||c.rank<0||c.rank>20))||typeof c.name!=='string'||!c.name.trim()||c.name.length>100||typeof c.location!=='string'||c.location.length>180||typeof c.notes!=='string'||c.notes.length>400||!Number.isInteger(c.minutes)||c.minutes<5||c.minutes>240||c.minutes%5!==0||!BLOCKS.some(b=>b.start!==undefined&&b.items.some(x=>x.id===c.after)))return false;
 }
 for(const [id,v] of Object.entries(s.removed||{}))if(!mayRemove(s,id)||typeof v!=='boolean')return false;
 for(const [id,v] of Object.entries(s.hidden||{}))if(!itemFor(s,id)||typeof v!=='boolean')return false;
 for(const [id,v] of Object.entries(s.gaps||{})){const x=itemFor(s,id);if(!x||x.fixed||!Number.isInteger(v)||v<0||v>1440)return false;}
 for(const [id,v] of Object.entries(s.durations)){const x=itemFor(s,id);if(!x||x.fixed||!Number.isInteger(v)||v<x.min||v>(x.max??240)||v%5!==0)return false;}
 for(const [bid,order] of Object.entries(s.orders)){const b=BLOCKS.find(x=>x.id===bid&&x.start!==undefined);if(!b||!Array.isArray(order)||order.length!==b.items.length||new Set(order).size!==order.length)return false;for(let i=0;i<order.length;i++){const original=b.items[i],x=b.items.find(x=>x.id===order[i]);if(!x||(x.id!==original.id&&(!x.group||x.group!==original.group)))return false;}}
 for(const [id,v] of Object.entries(s.done))if(!itemFor(s,id)||typeof v!=='boolean')return false;
 const packEntries=Object.entries(s.packCustom||{});
 if(packEntries.length>80)return false;
 for(const [id,label] of packEntries)if(!/^pack_[a-f0-9]{16}$/.test(id)||typeof label!=='string'||!label.trim()||label.length>120)return false;
 for(const [id,v] of Object.entries(s.packRemoved||{}))if(!packingLabel(s,id)||typeof v!=='boolean')return false;
 for(const [id,v] of Object.entries(s.packed))if(!packingLabel(s,id)||typeof v!=='boolean')return false;
 return validLayout(s)&&!schedule(s).errors.length;
}


// A genuine edit timeline: contiguous clips plus real empty intervals. Gaps
// are stored before the next flexible activity; unused block tail is implicit.
function timelineSegments(s,day){
 const plan=schedule(s).result,out=[];
 let cursor=null;
 for(const b of BLOCKS.filter(v=>v.day===day)){
  const items=plan.filter(x=>x.block===b.id),start=b.start??items[0]?.start,end=b.limit??items.at(-1)?.end;
  if(start===undefined||end===undefined)continue;
  if(cursor!==null&&start>cursor)out.push({kind:'gap',id:'boundary:'+day+':'+cursor,start:cursor,end:start,dur:start-cursor,block:null});
  let at=start;
  const gap=(to)=>{if(to>at)out.push({kind:'gap',id:b.id+':'+at+':'+to,block:b.start!==undefined?b.id:null,start:at,end:to,dur:to-at})};
  for(const x of items){gap(x.start);out.push({...x,kind:'activity'});at=x.end}
  gap(end);cursor=end;
 }
 return out;
}
function encodeTimeline(s,bid,desired){
 const b=BLOCKS.find(v=>v.id===bid&&v.start!==undefined);if(!b)return null;
 const next=JSON.parse(JSON.stringify(s));next.gaps??={};let at=b.start;
 for(const x of blockItems(next,b)){
  const v=desired.find(z=>z.id===x.id);if(!v||v.start<at||v.end<v.start||v.end>b.limit||v.start<(x.earliest??0))return null;
  const d=v.end-v.start;
  if(d<x.min||d>(x.max??240)||d%5)return null;
  // Do not double-count a natural gap imposed by earliest arrival.
  const g=v.start===Math.max(at,x.earliest??at)?0:v.start-at;
  if(g)next.gaps[x.id]=g;else delete next.gaps[x.id];
  if(d===x.dur)delete next.durations[x.id];else next.durations[x.id]=d;
  at=v.end;
 }
 if(!validate(next))return null;
 const actual=schedule(next).result.filter(x=>x.block===bid);
 return actual.length===desired.length&&actual.every(x=>desired.some(v=>v.id===x.id&&v.start===x.start&&v.end===x.end))?next:null;
}
function timelineResize(s,id,edge,delta){
 const plan=schedule(s).result,x=plan.find(v=>v.id===id);if(!x||x.fixed||!['left','right'].includes(edge))return null;
 const b=BLOCKS.find(v=>v.id===x.block&&v.start!==undefined);if(!b)return null;
 const items=plan.filter(v=>v.block===x.block),i=items.findIndex(v=>v.id===id),before=items[i-1]?.end??b.start,after=items[i+1]?.start??b.limit;
 let lower,upper;
 if(edge==='left'){lower=Math.max(before,x.earliest??0,x.end-(x.max??240))-x.start;upper=x.dur-x.min;if(x.latestArrival!==undefined)upper=Math.min(upper,x.latestArrival-(x.arrivalOffset||0)-x.start)}
 else{lower=x.min-x.dur;upper=Math.min(after,x.deadline??1440,x.start+(x.max??240))-x.end}
 lower=Math.ceil(lower/5)*5;upper=Math.floor(upper/5)*5;
 let change=Math.max(lower,Math.min(upper,Math.round(delta/5)*5));if(!Number.isFinite(change))change=0;
 for(;change!==0;change-=Math.sign(change)*5){
  const desired=items.map(v=>v.id!==id?v:{...v,start:v.start+(edge==='left'?change:0),end:v.end+(edge==='right'?change:0)});
  const next=encodeTimeline(s,x.block,desired);if(next)return {next,change};
 }
 return {next:s,change:0};
}
function timelineAllocate(s,gapId,targetId){
 const x=schedule(s).result.find(v=>v.id===targetId);if(!x||x.fixed)return null;
 const parts=timelineSegments(s,x.day).filter(v=>v.block===x.block),gap=parts.find(v=>v.id===gapId&&v.kind==='gap');if(!gap)return null;
 const b=BLOCKS.find(v=>v.id===x.block);
 // Move unassigned time within this flexible section, preserving all other
 // clip lengths and their order. The same fixed departure limits still apply.
 let amount=Math.floor(Math.min(gap.dur,(x.max??240)-x.dur)/5)*5;
 for(;amount>=5;amount-=5){
  let at=b.start;const desired=[];
  for(const v of parts){const dur=v.dur+(v.id===targetId?amount:v.id===gapId?-amount:0);if(v.kind==='activity')desired.push({...v,start:at,end:at+dur});at+=dur}
  const next=encodeTimeline(s,b.id,desired);if(next)return {next,amount};
 }
 return null;
}
function timelineCreate(s,gapId,day,id,fields){
 const gap=timelineSegments(s,day).find(v=>v.kind==='gap'&&v.id===gapId&&v.block);if(!gap||Object.keys(s.custom||{}).length>=20)return null;
 const b=BLOCKS.find(v=>v.id===gap.block),items=schedule(s).result.filter(x=>x.block===b.id);
 const minutes=Math.min(240,Math.floor(gap.dur/5)*5);if(minutes<5)return null;
 const following=items.find(v=>v.start>=gap.end),preceding=items.filter(v=>v.end<=gap.start).at(-1);
 const anchor=following||preceding;if(!anchor)return null;
 const next=JSON.parse(JSON.stringify(s));next.custom??={};
 const c=next.custom[anchor.id],after=c?c.after:anchor.id,before=c?!!c.before:!!following;
 const peers=Object.entries(next.custom).filter(([key,v])=>v.after===after&&!!v.before===before).sort((a,b)=>(a[1].rank??100)-(b[1].rank??100));
 const rank=c?peers.findIndex(([key])=>key===anchor.id)+(following?0:1):following?peers.length:0;
 peers.forEach(([key],i)=>{next.custom[key].rank=i>=rank?i+1:i});
 next.custom[id]={name:fields.name,location:fields.location,notes:'',type:fields.type,after,before,rank,minutes};
 const desired=[...items,{id,start:gap.start,end:gap.start+minutes}];
 return encodeTimeline(next,b.id,desired);
}

// Only same-section, not-yet-started activities can supply time for an insertion.
function futureAt(x,time,includeCurrent=false){
 return DAYS[x.day]>time.date||(DAYS[x.day]===time.date&&(includeCurrent?x.end>time.min:x.start>=time.min));
}
function insertionCandidates(state,after,time){
 const all=schedule(state).result,anchor=all.find(x=>x.id===after&&!x.fixed&&!x.custom);
 if(!anchor||!futureAt(anchor,time,true))return [];
 return all.filter(x=>x.block===anchor.block&&!x.fixed&&x.dur>x.min&&futureAt(x,time)&&state.done[x.id]!==true);
}
function insertionDraft(state,id,activity,cuts,time){
 const anchor=schedule(state).result.find(x=>x.id===activity.after&&!x.fixed&&!x.custom);
 if(!anchor||!futureAt(anchor,time,true))return {error:'Choose an upcoming insertion point.',required:null};
 const next=JSON.parse(JSON.stringify(state));next.custom??={};next.custom[id]=activity;
 const candidates=insertionCandidates(state,activity.after,time);
 for(const [key,cut] of Object.entries(cuts)){
  const x=candidates.find(v=>v.id===key);
  if(!x||!Number.isInteger(cut)||cut<0||cut%5||cut>x.dur-x.min)return {error:'The schedule changed. Reset the time adjustments and try again.',required:null};
  next.durations[key]=x.dur-cut;
 }
 const plan=schedule(next),newItem=plan.result.find(x=>x.id===id);
 if(!newItem||!futureAt(newItem,time))return {error:'This insertion would start in the past. Choose a later activity.',required:null};
 const deadlineDeficit=Math.max(0,...plan.result.filter(x=>x.block===anchor.block&&(x.deadline!==undefined||x.latestArrival!==undefined)&&x.dur>0).map(x=>Math.max(x.deadline===undefined?0:x.end-x.deadline,x.latestArrival===undefined?0:x.start+(x.arrivalOffset||0)-x.latestArrival)));
 const required=Math.ceil(Math.max(0,-plan.slacks[anchor.block],deadlineDeficit)/5)*5;
 return {next,plan,newItem,required,error:plan.errors.length?plan.errors.join(' '):null,valid:validate(next)};
}

 return {TRIP,DAYS,PLACES,BLOCKS,ITEMS,PACKING,ACTIVITY_TYPES,REMOVABLE,packingItems,packingLabel,itemFor,mayRemove,blockItems,customMoveCandidate,relocateCandidate,moveScope,fresh,upgradeState,schedule,validate,futureAt,insertionCandidates,insertionDraft,timelineSegments,timelineResize,timelineAllocate,timelineCreate};
}
