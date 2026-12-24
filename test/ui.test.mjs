import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const code=html.split('<script type="module">')[1].split('</script>')[0].replaceAll('export const ','const ').replaceAll('export function ','function ');
function ui(){
 const elements=new Map(),classList=()=>({add(){},remove(){},toggle(){}});
 const get=id=>{if(!elements.has(id))elements.set(id,{id,innerHTML:'',textContent:'',style:{},dataset:{},classList:classList(),addEventListener(){},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)};
 const store=new Map(),events=new Map(),document={getElementById:get,documentElement:{dataset:{}},querySelectorAll:()=>[],addEventListener(type,fn){if(!events.has(type))events.set(type,[]);events.get(type).push(fn)},visibilityState:'visible'};
 const context=vm.createContext({console,document,location:{protocol:'file:',hash:'',pathname:'/index.html'},history:{replaceState(){}},navigator:{},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},confirm:()=>true,Intl,Date,URL,crypto,TextEncoder,Blob,atob});
 vm.runInContext(code,context);return {get,run:js=>vm.runInContext(js,context),click:async(action,id='',el={})=>{Object.assign(el,{dataset:{action,id,...el.dataset}});const target={closest:sel=>sel==='button'?el:null};for(const fn of events.get('click')||[])await fn({target})}};
}
test('render initial mobile UI logic, preview, reorder, maps, checkmarks, duration changes',()=>{const {get,run}=ui();
 assert.match(get('timeline').innerHTML,/task-slide/);
 assert.match(get('timeline').innerHTML,/google.com\/maps\/search/);
 run('preview={day:0,min:850};render()');assert.match(get('now').innerHTML,/Au 1884/);
 run("move('lunch',1)");assert.equal(run("schedule(state).result.find(x=>x.id==='parl').start"),720);
 run("durationSheet('slide')");assert.match(get('timeFocus').innerHTML,/60m queue/);
 run("const modified=clone(state);modified.durations.slide=105;modified.done.slide=true;modified.packed.boots=true;updateState(modified)");
 assert.match(get('timeline').innerHTML,/task-slide.*?done/s);
 assert.match(get('packingCount').textContent,/1 \/ 14/);
 run('preview={day:1,min:900};render()');assert.match(get('now').innerHTML,/Valcartier → Old Québec/);
});
test('timeline trims real gaps without ripple, extends only into free time, assigns and creates atomically',()=>{
 const {get,run}=ui();
 run("durationSheet('lunch')");
 assert.match(get('sheet').innerHTML,/id="timeClipTrack"/);
 assert.match(get('timeClipTrack').innerHTML,/data-time-edge="left"/);
 assert.match(get('timeClipTrack').innerHTML,/data-time-edge="right"/);
 assert.equal(run("timeEditorTrim('lunch','right',100)"),0);
 assert.equal(run("timeEditorTrim('lunch','right',-10)"),-10);
 assert.equal(run("schedule(timeEdit.draft).result.find(x=>x.id==='parl').start"),760);
 assert.match(get('timeClipTrack').innerHTML,/Nothing/);
 assert.equal(run("timeEditorTrim('lunch','right',100)"),10);
 assert.equal(run("timeEditorTrim('lunch','left',5)"),5);
 assert.equal(run("schedule(timeEdit.draft).result.find(x=>x.id==='lunch').start"),725);
 run("durationSheet('lunch');timeEditorTrim('lunch','right',-10)");
 assert.ok(run("timeEditorAllocate(timeEditorParts().find(g=>g.kind==='gap'&&g.start===750).id,'parl')"));
 assert.equal(run("schedule(timeEdit.draft).result.find(x=>x.id==='parl').start"),750);
 assert.equal(run("schedule(timeEdit.draft).result.find(x=>x.id==='parl').dur"),30);
 run("durationSheet('lunch');timeEditorTrim('lunch','right',-10);timeSelectGap(timeEditorParts().find(g=>g.kind==='gap'&&g.start===750).id)");
 get('timeNewName').value='Hot chocolate';get('timeNewPlace').value='Rue Saint-Jean';get('timeNewType').value='dining';
 run('timeEditorCreate()');
 assert.equal(run("schedule(timeEdit.draft).result.find(x=>x.name==='Hot chocolate').start"),750);
 assert.equal(run("schedule(timeEdit.draft).result.find(x=>x.name==='Hot chocolate').end"),760);
 assert.equal(run('buildTimeDraft().valid'),true);
 assert.equal(run("schedule(state).result.find(x=>x.id==='lunch').dur"),40);
 run("timeEditorFocus('board1')");
 assert.doesNotMatch(get('timeClipTrack').innerHTML,/data-time-edge=/);
});
test('timeline Reset and Save buttons dispatch real click handlers and provide visible feedback',async()=>{
 const {get,run,click}=ui();
 await click('duration','lunch');
 assert.match(get('sheet').innerHTML,/sheet-actions time-actions/);
 run("timeEditorTrim('lunch','right',-10)");
 assert.equal(run("schedule(timeEdit.draft).result.find(x=>x.id==='lunch').dur"),30);
 await click('defaultDuration');
 assert.equal(run("schedule(timeEdit.draft).result.find(x=>x.id==='lunch').dur"),40);
 assert.match(get('timeEditorMessage').textContent,/Edit reset/);
 assert.equal(run('timeEdit.id'),'lunch');
 run("timeEditorTrim('lunch','right',-10)");
 await click('saveDuration');
 assert.equal(get('sheet').open,false);
 assert.equal(run("schedule(state).result.find(x=>x.id==='lunch').dur"),30);
});
test('flexible park cards reorder, city cards move across days, and ticket times and park boundaries remain protected',()=>{
 const {get,run}=ui();
 assert.ok(run("reorderCandidate('ice','himalaya',false)"));
 assert.ok(run("reorderCandidate('parklunch','ice',true)"));
 assert.equal(run("reorderCandidate('ice','lunch',false)"),null);
 assert.equal(run("reorderCandidate('ice','prep',false)"),null);
 assert.equal(run("reorderCandidate('shuttleout','ice',false)"),null);
 run("const beforeFixed=schedule(state).result.filter(x=>x.fixed).map(x=>[x.id,x.day,x.start,x.end]);reorder('snack','dinner',false)");
 assert.equal(run("schedule(state).result.find(x=>x.id==='snack').day"),0);
 assert.ok(run("reorderCandidate('lunch','stationwalk',false)"));
 run("reorder('lunch','stationwalk',false)");
 assert.equal(run("schedule(state).result.find(x=>x.id==='lunch').day"),1);
 assert.equal(run("JSON.stringify(schedule(state).result.filter(x=>x.fixed).map(x=>[x.id,x.day,x.start,x.end]))"),run('JSON.stringify(beforeFixed)'));
 assert.equal(run('validate(state)'),true);
 assert.match(get('timeline').innerHTML,/id="task-ice"[^>]*data-group="flexible"/);
});
test('walk cards are compact and filter does not mutate trip state',()=>{
 const {get,run}=ui();
 assert.match(get('timeline').innerHTML,/id="task-walk1"[^>]*class="event [^"]*walk-event/);
 assert.doesNotMatch(get('timeline').innerHTML,/id="task-board1"[^>]*class="event [^"]*walk-event/);
 run("const prior=JSON.stringify(state);hideWalks=true;renderDayControls()");
 assert.equal(get('walkFilter').textContent,'Show walks');
 assert.equal(run('JSON.stringify(state)'),run('prior'));
 assert.match(html,/hide-walks .walk-event:not\(.current\)/);
});
test('verify detects missing routes and too-short movement durations, and edit schedules a fresh audit',async()=>{
 const {get,run}=ui();
 run("const priorAudit=pathAuditGeneration;const p=pathAuditPlan();streetCache={};for(const l of p.legs)if(l.key)streetCache[l.key]={path:[l.from.point,l.to.point],seconds:120,meters:100,at:Date.now()};const w=p.legs.find(l=>l.to.id==='walk1');streetCache[w.key].seconds=3600");
 assert.ok(run("pathAuditResult().tooShort.some(l=>l.to.id==='walk1')"));
 await run('verifyTripPaths(true)');
 assert.match(get('sheet').innerHTML,/travel slots shorter than street estimate/);
 assert.match(get('sheet').innerHTML,/Scheduled 30m/);
 assert.equal(run('pathAuditBusy'),false);
 assert.match(get('verifyStatus').textContent,/Complete/);
 assert.match(get('pathVerificationReport').innerHTML,/Verification complete/);
 run("const generation=pathAuditGeneration;const n=clone(state);n.durations.lunch=35;updateState(n)");
 assert.ok(run('pathAuditGeneration>generation'));
 assert.match(get('verifyStatus').textContent,/short travel slots/);
});
test('Verify and Verify again clicks update report in place with completion time, even with all estimates cached',async()=>{
 const {get,run,click}=ui();
 run("streetCache={};for(const l of pathAuditPlan().legs)if(l.key)streetCache[l.key]={path:[l.from.point,l.to.point],seconds:120,meters:100,at:Date.now()}");
 await click('mapVerify');
 assert.equal(get('sheet').open,true);
 assert.match(get('pathVerificationReport').innerHTML,/Verification complete/);
 assert.match(get('pathVerificationReport').innerHTML,/Checked at/);
 const before=get('sheet').innerHTML;
 const generation=run('pathAuditGeneration');
 await click('mapVerify');
 assert.equal(run('pathAuditGeneration'),generation+1);
 assert.equal(get('sheet').innerHTML,before);
 assert.match(get('pathVerificationReport').innerHTML,/Verification complete/);
});
test('past activities auto-complete in both views and explicit false stays unchecked',()=>{
 const {get,run}=ui();
 run('preview={day:0,min:850};render()');
 assert.equal(run("isDone(schedule(state).result.find(x=>x.id==='lunch'))"),true);
 assert.equal(run("isDone(schedule(state).result.find(x=>x.id==='slide'))"),false);
 assert.match(get('timeline').innerHTML,/id="task-lunch"[^>]*class="event done /);
 assert.match(get('todos').innerHTML,/aria-label="Mark not completed: Lunch on Rue Saint-Jean" aria-pressed="true"/);
 run("const localOverride=clone(state);localOverride.done.lunch=false;updateState(localOverride)");
 assert.equal(run("isDone(schedule(state).result.find(x=>x.id==='lunch'))"),false);
 assert.match(get('timeline').innerHTML,/id="task-lunch"[^>]*class="event "/);
 run("const auto=clone(state);delete auto.done.lunch;updateState(auto);preview={day:1,min:600};render()");
 assert.equal(run("isDone(schedule(state).result.find(x=>x.id==='lunch'))"),true);
 assert.equal(run("Object.hasOwn(state.done,'lunch')"),false);
});
test('direct reorder permits only compatible groups and respects schedule validation',()=>{
 const {get,run}=ui();
 assert.match(get('timeline').innerHTML,/drag-grip/);
 assert.doesNotMatch(get('timeline').innerHTML,/data-action="move"/);
 assert.equal(run("reorderCandidate('slide','checkin',false)"),null);
 assert.equal(run("reorderCandidate('slide','himalaya',false)"),null);
 assert.equal(run("reorder('slide','lower',true)"),true);
 assert.equal(run("schedule(state).result.find(x=>x.id==='slide').start"),865);
 run("reorderSheet('slide')");
 assert.match(get('sheet').innerHTML,/Current position/);
});
test('pointer drag lifts card, identifies target, and commits on release',()=>{
 const {run}=ui();
 run(`
 const classSet=()=>({add(){},remove(){}});
 const mockCard=(id,y)=>({dataset:{task:id,group:'historic'},classList:classSet(),getBoundingClientRect:()=>({top:y,bottom:y+90,height:90,left:15,width:350}),cloneNode:()=>({removeAttribute(){},setAttribute(){},classList:classSet(),style:{},remove(){}})});
 const cards=[mockCard('lunch',300),mockCard('parl',400),mockCard('slide',500),mockCard('lower',600)];
 const grip={setPointerCapture(){},hasPointerCapture:()=>true,releasePointerCapture(){}};
 document.querySelectorAll=q=>q==='#timeline .event'?cards:[];
 document.body={style:{},appendChild(){}};
 globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
 const target={closest:q=>q==='.drag-grip'?grip:q==='#timeline .event[data-group]'?cards[0]:null};
 pointerStart({button:0,pointerId:5,pointerType:'touch',target,clientX:350,clientY:350});
 pointerMove({pointerId:5,clientX:350,clientY:560,preventDefault(){}});
 `);
 assert.equal(run('drag.started'),true);
 assert.equal(run('drag.target.id'),'lower');
 run('pointerEnd({pointerId:5})');
 assert.equal(run("schedule(state).result.find(x=>x.id==='lunch').start"),850);
 assert.equal(run('drag'),null);
});
test('opening itinerary targets current activity and clears pinned header',()=>{
 const {get,run}=ui();
 const mast=get('masthead');mast.getBoundingClientRect=()=>({bottom:238});
 get('task-slide').getBoundingClientRect=()=>({top:786});
 run("window.scrollY=100;window.scrollTo=opts=>window.lastScroll=opts;preview={day:0,min:850};switchView('overview');openItinerary()");
 assert.equal(run("itineraryFocus()"),'slide');
 assert.equal(run("window.lastScroll.top"),636);
 assert.equal(run("view"),'timeline');
 run("preview={day:1,min:900};render()");
 assert.equal(run("itineraryFocus()"),'shuttleback');
 assert.equal(run("itineraryFocus({date:'2026-12-22',min:500},0)"),null);
 assert.equal(run("itineraryFocus({date:'2027-01-04',min:440},0)"),'board1');
});
test('scenic cards use full-card image palette and masked sharp layer',()=>{
 const {get}=ui();
 assert.match(get('timeline').innerHTML,/event-photo[^>]*><div class="photo-focus"><\/div>/);
 assert.match(html,/mask-image:linear-gradient\(90deg,transparent/);
 assert.match(html,/filter:blur\(25px\) saturate/);
});
test('overview removes and restores, legacy hidden items are visible, adds custom location and time',()=>{
 const {get,run}=ui();
 run("state.hidden={slide:true};render()");
 assert.match(get('todos').innerHTML,/data-overview-id="slide"/);
 assert.doesNotMatch(get('todos').innerHTML,/data-action="hideActivity"/);
 assert.match(get('timeline').innerHTML,/task-slide/);
 run("changeActivity('removeActivity','parl')");
 assert.match(get('todos').innerHTML,/data-overview-id="slide"/);
 assert.doesNotMatch(get('timeline').innerHTML,/task-parl/);
 run("changeActivity('restoreActivity','parl');preview={day:1,min:500};day=1;autoDay=false;changeActivity('removeActivity','himalaya');addActivitySheet()");
 for(const [key,value] of Object.entries({newName:'Hot chocolate',newLocation:'Valcartier café',newNotes:'Warm up',newMinutes:'15',newAfter:'tornado'}))get(key).value=value;
 run("saveActivity()");
 assert.match(get('timeline').innerHTML,/Hot chocolate/);
 assert.match(get('timeline').innerHTML,/Valcartier%20caf%C3%A9/);
 run("durationSheet(Object.keys(state.custom)[0])");assert.match(get('timeFocus').innerHTML,/Hot chocolate/);
});
test('horizontal swipe reveals reversible action tray, leaves schedule untouched',()=>{
 const {run}=ui();
 run(`
 switchView('overview'); const mockRow={dataset:{overviewId:'parl',reveal:''},style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){}},setPointerCapture(){}};
 const mockTarget={closest:q=>q==='.swipe-row'?mockRow:null};
 overviewStart({button:0,pointerId:7,target:mockTarget,clientX:150,clientY:200});
 overviewMove({pointerId:7,clientX:220,clientY:202,preventDefault(){}});
 overviewEnd({pointerId:7});
 `);
 assert.equal(run("mockRow.dataset.reveal"),'left');
 assert.equal(run("state.hidden?.parl"),undefined);
 run(`overviewStart({button:0,pointerId:8,target:mockTarget,clientX:230,clientY:200});overviewMove({pointerId:8,clientX:30,clientY:205,preventDefault(){}});overviewEnd({pointerId:8});`);
 assert.equal(run("mockRow.dataset.reveal"),'right');
 assert.equal(run("state.removed?.parl"),undefined);
});
test('live jump eases over multiple frames and respects reduced motion',()=>{
 const {get,run}=ui();
 get('masthead').getBoundingClientRect=()=>({bottom:200});get('task-slide').getBoundingClientRect=()=>({top:812});
 run(`const frames=[];const scrolls=[];globalThis.requestAnimationFrame=fn=>frames.push(fn);window.scrollY=0;window.scrollTo=o=>scrolls.push(o.top);scrollToActivity('slide',{smooth:true});frames.shift()(0);frames.shift()(16);frames.shift()(32);frames.shift()(282);frames.shift()(1200);`);
 assert.equal(run('scrolls[0]'),0);assert.ok(run('scrolls[1]>0&&scrolls[1]<600'));assert.equal(run('scrolls.at(-1)'),600);
 run(`frames.shift()(1232);frames.shift()(1248);window.matchMedia=()=>({matches:true});scrollToActivity('slide',{smooth:true});frames.shift()(1300);frames.shift()(1316);frames.shift()(1332);frames.shift()(1348)`);
 assert.equal(run('frames.length'),0);assert.equal(run('scrolls.at(-1)'),600);
});

test('adding full-section activity suggests only future items and saves reductions atomically',()=>{
 const {get,run}=ui();
 run("preview={day:1,min:630};render();addActivitySheet()");
 for(const [key,value] of Object.entries({newName:'Hot chocolate',newLocation:'Valcartier café',newNotes:'Warm up',newMinutes:'30',newAfter:'tornado'}))get(key).value=value;
 run("refreshAddBudget()");
 assert.match(get('addBudget').innerHTML,/30 more min needed/);
 assert.match(get('addBudget').innerHTML,/Tornado/);
 assert.doesNotMatch(get('addBudget').innerHTML,/Himalaya tubing|Admission &amp; locker/);
 assert.equal(get('saveActivityBtn').disabled,true);
 run("addCuts={tornado:15,rafting:15};refreshAddBudget()");
 assert.match(get('addBudget').innerHTML,/Time fits/);
 assert.equal(get('saveActivityBtn').disabled,false);
 run("saveActivity()");
 assert.equal(run("state.durations.tornado"),30);
 assert.equal(run("state.durations.rafting"),30);
 assert.match(get('timeline').innerHTML,/Hot chocolate/);
 assert.equal(run("schedule(state).result.find(x=>x.id==='shuttleback').start"),885);
});
test('packing custom items, completion, remove and restore',()=>{
 const {get,run}=ui();run("addPackingSheet()");get('packName').value='Hand warmers';run('savePacking()');
 assert.match(get('packing').innerHTML,/Hand warmers/);assert.equal(get('packingCount').textContent,'0 / 15');
 run("let itemId=Object.keys(state.packCustom)[0];state.packed[itemId]=true;render();changePacking('removePacking',itemId)");
 assert.doesNotMatch(get('packing').innerHTML,/Hand warmers/);assert.equal(get('packingCount').textContent,'0 / 14');
 run("changePacking('restorePacking',itemId);changePacking('removePacking','boots')");
 assert.match(get('packing').innerHTML,/Hand warmers/);assert.equal(get('packingCount').textContent,'1 / 14');
 assert.doesNotMatch(get('packing').innerHTML,/Waterproof winter boots/);
});
test('explicit live jump keeps same-day DOM stable and uses eased scroll frames even in reduced-motion mode',()=>{
 const {get,run}=ui();get('masthead').getBoundingClientRect=()=>({bottom:200});get('task-slide').getBoundingClientRect=()=>({top:812});
 run(`preview={day:0,min:850};render();const savedRender=render;render=()=>{throw Error('unexpected render')};const frames=[],root={scrollTop:0,scrollHeight:2400,clientHeight:844};document.scrollingElement=root;window.matchMedia=()=>({matches:true});globalThis.requestAnimationFrame=f=>frames.push(f);jumpTo('slide');frames.shift()(0);frames.shift()(16);frames.shift()(32);frames.shift()(200)`);
 assert.ok(run('root.scrollTop>0&&root.scrollTop<600'));
 run('frames.shift()(500)');assert.equal(run('root.scrollTop'),600);
});
test('all booking cards have verified external website links',()=>{
 const {get}=ui(); const booking=get('bookings').innerHTML;
 assert.equal((booking.match(/class="booking-site"/g)||[]).length,5);
 for(const domain of ['orleansexpress.com','hilton.com','toursvieuxquebec.com','valcartier.com','au1884.ca'])assert.ok(booking.includes(domain));
});
test('checklist uses the same swipe trays as overview, reveals both directions and restores',()=>{
 const {get,run}=ui();
 assert.match(get('packing').innerHTML,/data-swipe-kind="packing" data-packing-id="boots"/);
 assert.match(get('packing').innerHTML,/class="swipe-tray left" data-action="removePacking"/);
 assert.match(get('packing').innerHTML,/class="swipe-tray right" data-action="removePacking"/);
 assert.match(get('packing').innerHTML,/data-action="packingActions"/);
 assert.doesNotMatch(get('packing').innerHTML,/class="pack-remove"/);
 run(`
 switchView('packing');
 const packRowMock={dataset:{swipeKind:'packing',packingId:'boots',reveal:''},style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){}},setPointerCapture(){}};
 const packTargetMock={closest:q=>q==='.swipe-row'?packRowMock:null};
 overviewStart({button:0,pointerId:11,target:packTargetMock,clientX:100,clientY:200});
 overviewMove({pointerId:11,clientX:170,clientY:202,preventDefault(){}});
 overviewEnd({pointerId:11});
 `);
 assert.equal(run('packRowMock.dataset.reveal'),'left');
 assert.equal(run('openSwipe.kind'),'packing');
 assert.equal(run('openSwipe.id'),'boots');
 run('render()');
 assert.match(get('packing').innerHTML,/data-packing-id="boots" data-reveal="left"/);
 assert.equal(run('state.packRemoved?.boots'),undefined);
 run(`overviewStart({button:0,pointerId:12,target:packTargetMock,clientX:280,clientY:200});overviewMove({pointerId:12,clientX:60,clientY:201,preventDefault(){}});overviewEnd({pointerId:12});`);
 assert.equal(run('packRowMock.dataset.reveal'),'right');
 run("packingActions('boots')");assert.match(get('sheet').innerHTML,/Remove from checklist/);
 run("changePacking('removePacking','boots')");assert.doesNotMatch(get('packing').innerHTML,/data-packing-id="boots"/);
 run("changePacking('restorePacking','boots')");assert.match(get('packing').innerHTML,/data-packing-id="boots"/);
});
test('text cards have semantic category gradients without overriding photo cards',()=>{
 const {run}=ui();
 for(const [id,type] of [['ride1','transport'],['lunch','dining'],['shower','stay'],['drop','logistics']]){
  assert.match(run(`eventHTML(schedule(state).result.find(x=>x.id==='${id}'))`),new RegExp('event-card type-'+type));
 }
 assert.match(run("eventHTML(schedule(state).result.find(x=>x.id==='slide'))"),/event-card scenic/);
 assert.doesNotMatch(run("eventHTML(schedule(state).result.find(x=>x.id==='slide'))"),/event-card type-/);
 assert.equal(run("cardType({icon:'camera'})"),'sightseeing');
});

test('add custom activity with a category and drag it onto a built-in card in the same section',()=>{
 const {run,get}=ui();
 run("preview={day:0,min:680};render();addActivitySheet()");
 assert.match(get('sheet').innerHTML,/id="newType"/);assert.match(get('sheet').innerHTML,/type-selector-preview/);
 for(const [key,value] of Object.entries({newName:'Tea break',newLocation:'Old Québec',newNotes:'',newMinutes:'15',newAfter:'dinner',newType:'dining'}))get(key).value=value;
 run("refreshAddBudget();saveActivity();const cid=Object.keys(state.custom)[0]");
 assert.equal(run('state.custom[cid].type'),'dining');
 assert.match(run('eventHTML(schedule(state).result.find(x=>x.id===cid))'),/event-card type-dining/);
 assert.match(run('eventHTML(schedule(state).result.find(x=>x.id===cid))'),/drag-grip/);
 run("activityActions(cid)");assert.match(get('sheet').innerHTML,/Move activity/);
 run("reorderSheet(cid)");assert.match(get('sheet').innerHTML,/Before Parliament/);
 run(`
 const cs=()=>({add(){},remove(){}});
 const card=(id,group,block,y)=>({dataset:{task:id,group,block},classList:cs(),getBoundingClientRect:()=>({top:y,bottom:y+90,height:90,left:15,width:350}),cloneNode:()=>({removeAttribute(){},setAttribute(){},classList:cs(),style:{},remove(){}})});
 const cards=[card('lunch','historic','d1city',200),card('parl','historic','d1city',300),card('slide','historic','d1city',400),card('checkin','','d1city',500),card(cid,'custom','d1city',600),card('ride2','','d2end',700)];
 const grip={setPointerCapture(){},hasPointerCapture:()=>true,releasePointerCapture(){}};
 document.querySelectorAll=q=>q==='#timeline .event'?cards:[];
 document.body={style:{},appendChild(){}};
 globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
 const target={closest:q=>q==='.drag-grip'?grip:q==='#timeline .event[data-group]'?cards[4]:null};
 pointerStart({button:0,pointerId:5,pointerType:'mouse',target,clientX:350,clientY:650});
 pointerMove({pointerId:5,clientX:350,clientY:325,preventDefault(){}});
 `);
 assert.equal(run('drag.started'),true);assert.equal(run('drag.target.id'),'parl');
 run('pointerEnd({pointerId:5})');
 assert.equal(run('state.custom[cid].after'),'parl');assert.equal(run('state.custom[cid].before'),true);
 assert.equal(run('schedule(state).result.findIndex(x=>x.id===cid)+1'),run('schedule(state).result.findIndex(x=>x.id==="parl")'));
 run('detailsSheet(cid)');get('editType').value='leisure';run('saveType(cid)');
 assert.equal(run('state.custom[cid].type'),'leisure');
 assert.match(run('eventHTML(schedule(state).result.find(x=>x.id===cid))'),/event-card type-leisure/);
});

test('new scenic photos and distinct château/slide cards show separately',()=>{
 const {run,get}=ui();
 for(const id of ['chateau','slide','checkin','pool','night','skating']){
  const markup=run(`eventHTML(schedule(state).result.find(x=>x.id==='${id}'))`);
  assert.match(markup,/event-card scenic/);
  assert.match(markup,/event-photo/);
 }
 assert.notEqual(run('PHOTO.chateau'),run('PHOTO.slide'));
 assert.match(run('PHOTO.slide'),/People_on_an_ice_slide_at_Dufferin_Terrace/);
 assert.match(get('timeline').innerHTML,/task-chateau/);
 assert.match(get('timeline').innerHTML,/task-slide/);
 assert.match(run("eventHTML(schedule(state).result.find(x=>x.id==='chateau'))"),/Fairmont%20Le%20Ch%C3%A2teau%20Frontenac/);
 run('creditsSheet()');for(const str of ['Bernard Gagnon','Meet Québec City','Indigenous Tourism Québec','Yves Tessier','Valcartier skating trail'])assert.ok(get('sheet').innerHTML.includes(str));
});

test('different trip JSON renders three days, summer theme, content and independent saved edits',()=>{
 const {get,run}=ui();
 const sample=JSON.parse(fs.readFileSync(new URL('../public/trips/summer-example.json',import.meta.url),'utf8'));
 run("const winterCopy=JSON.parse(JSON.stringify(EMBEDDED_TRIP));const editedWinter=clone(state);editedWinter.packed.boots=true;updateState(editedWinter)");
 run('activateTrip('+JSON.stringify(sample)+')');
 assert.equal(run("document.documentElement.dataset.theme"),'summer');
 assert.equal(run('DAYS.length'),3);
 assert.match(get('heroTitle').innerHTML,/Montréal/);
 assert.match(get('packing').innerHTML,/Sunscreen/);
 assert.doesNotMatch(get('packing').innerHTML,/winter boots/i);
 assert.match(get('bookings').innerHTML,/not a real ticket/);
 run('preview={day:2,min:700};render()');
 assert.match(get('timeline').innerHTML,/Departure \(example, not booked\)/);
 run("const editedSummer=clone(state);editedSummer.packed.sunscreen=true;updateState(editedSummer);activateTrip(winterCopy)");
 assert.equal(run('state.packed.boots'),true);
 assert.equal(run('document.documentElement.dataset.theme'),'winter');
 run('activateTrip('+JSON.stringify(sample)+')');
 assert.equal(run('state.packed.sunscreen'),true);
});

test('all days render continuously and scroll changes active tab without rebuilding timeline',()=>{
 const {get,run}=ui();
 assert.match(get('timeline').innerHTML,/id="timeline-day-0".*id="timeline-day-1"/s);
 assert.match(get('timeline').innerHTML,/id="timeline-day-0"[^>]*><div class="day-divider"><span>DAY 1<\/span>/);
 assert.match(get('timeline').innerHTML,/id="timeline-day-1"[^>]*><div class="day-divider"><span>DAY 2<\/span>/);
 get('masthead').getBoundingClientRect=()=>({bottom:210});
 get('timeline-day-1').getBoundingClientRect=()=>({top:500});
 run("day=0;autoDay=true;dayFromScroll()");
 assert.equal(run('day'),0);
 const previous=get('timeline').innerHTML;
 get('timeline-day-1').getBoundingClientRect=()=>({top:230});
 run('dayFromScroll()');
 assert.equal(run('day'),1);
 assert.equal(run('autoDay'),false);
 assert.match(get('days').innerHTML,/class="day selected" data-action="day" data-id="1"/);
 assert.equal(get('timeline').innerHTML,previous);
 assert.match(get('todos').innerHTML,/Valcartier/);
 get('timeline-day-1').getBoundingClientRect=()=>({top:500});
 run('dayFromScroll()');
 assert.equal(run('day'),0);
});

test('preview dashboard creates password, rejects incorrect login, manages catalog and switches default',async()=>{
 const {get,run}=ui();
 run('adminLogin()');
 assert.match(get('sheet').innerHTML,/Set preview password/);
 await run("unlockAdmin('test-preview-password')");
 assert.equal(run('adminUnlocked'),true);
 assert.match(get('sheet').innerHTML,/Trip dashboard/);
 assert.match(get('sheet').innerHTML,/Québec/);
 run('adminLogin()');
 await run("unlockAdmin('wrong-password')");
 assert.equal(run('adminUnlocked'),false);
 assert.match(get('adminError').textContent,/Incorrect password/);
 await run("unlockAdmin('test-preview-password')");
 await run("adminMutate({action:'default',id:'summer-example'})");
 assert.equal(run('TRIP.id'),'summer-example');
 assert.equal(run("read(PREVIEW_CATALOG,null).defaultId"),'summer-example');
 assert.match(get('timeline').innerHTML,/timeline-day-2/);
 run('adminEditor("summer-example")');
 assert.match(get('sheet').innerHTML,/Save trip/);
 await run("adminMutate({action:'remove',id:'summer-example'})");
 assert.match(get('adminError').textContent,/Choose another default/);
 const raw=JSON.parse(fs.readFileSync(new URL('../public/trips/summer-example.json',import.meta.url),'utf8'));
 raw.id='test-trip';raw.destination='Example trip';raw.theme='autumn';
 await run('adminMutate({action:"add",definition:'+JSON.stringify(raw)+'})');
 assert.match(get('sheet').innerHTML,/Example trip/);
 await run("adminMutate({action:'remove',id:'test-trip'})");
 assert.doesNotMatch(get('sheet').innerHTML,/Example trip/);
 run('clearAdminSession()');
 assert.equal(run('adminUnlocked'),false);
});

test('dashboard initiates download of the exact embedded portable skill archive',async()=>{
 const {get,run,click}=ui();
 const expected=fs.readFileSync(new URL('../src/nord-itinerary-json.zip',import.meta.url));
 assert.deepEqual(Buffer.from(run('EMBEDDED_NORD_SKILL_ZIP'),'base64'),expected);
 run(`let downloaded=null,downloadedBlob=null;
 document.body={appendChild(){}};
 document.createElement=()=>({style:{},click(){downloaded={name:this.download,href:this.href}},remove(){}});
 globalThis.URL={createObjectURL(b){downloadedBlob=b;return 'blob:nord-skill-test'},revokeObjectURL(){}};
 `);
 await click('adminDownloadSkill');
 assert.equal(run('downloaded'),null);
 assert.doesNotMatch(get('sheet').innerHTML,/data-action="adminDownloadSkill"/);
 await run("unlockAdmin('test-preview-password')");
 assert.match(get('sheet').innerHTML,/data-action="adminDownloadSkill"/);
 await click('adminDownloadSkill');
 assert.equal(run('downloaded.name'),'nord-itinerary-json.zip');
 assert.equal(run('downloaded.href'),'blob:nord-skill-test');
 assert.equal(run('downloadedBlob.type'),'application/zip');
 assert.deepEqual(Buffer.from(await run('downloadedBlob.arrayBuffer()')),expected);
 assert.match(get('adminSkillStatus').textContent,/Download requested/);
 // Browsers without object URL support still receive a complete standalone data link.
 run('globalThis.URL={};downloaded=null');
 await click('adminDownloadSkill');
 assert.equal(run('downloaded.name'),'nord-itinerary-json.zip');
 assert.deepEqual(Buffer.from(run("downloaded.href.split(',')[1]"),'base64'),expected);
});
test('date buttons retain their selected day throughout smooth scroll and queued final frames',()=>{
 const {get,run}=ui();
 get('masthead').getBoundingClientRect=()=>({bottom:200});
 get('timeline-day-0').getBoundingClientRect=()=>({top:run('212-root.scrollTop')});
 get('timeline-day-1').getBoundingClientRect=()=>({top:run('2212-root.scrollTop')});
 run(`const frames=[],root={scrollTop:0,scrollHeight:4200,clientHeight:800};document.scrollingElement=root;globalThis.requestAnimationFrame=f=>frames.push(f);day=1;autoDay=false;renderDayControls();scrollToActivity(null,{smooth:true,explicit:true,anchorId:'timeline-day-1'})`);
 // Before the jump begins, the visible content still belongs to the old day.
 run('dayFromScroll()');assert.equal(run('day'),1);
 run('frames.shift()(0);frames.shift()(16);frames.shift()(32);dayFromScroll()');assert.equal(run('day'),1);
 run('frames.shift()(332);dayFromScroll()');assert.equal(run('day'),1);
 assert.match(get('days').innerHTML,/class="day selected" data-action="day" data-id="1"/);
 run('frames.shift()(1400);dayFromScroll()');assert.equal(run('root.scrollTop'),2000);assert.equal(run('day'),1);
 run('frames.shift()(1416);dayFromScroll()');assert.equal(run('day'),1);
 run('frames.shift()(1432)');assert.equal(run('programmaticScroll'),null);
 // Ordinary scrolling resumes immediately once the animation settles.
 run('root.scrollTop=100;dayFromScroll()');assert.equal(run('day'),0);
 // An interrupted jump must not leave scroll tracking locked.
 run(`day=1;autoDay=false;scrollToActivity(null,{smooth:true,explicit:true,anchorId:'timeline-day-1'});cancelScroll();dayFromScroll()`);
 assert.equal(run('day'),0);assert.equal(run('programmaticScroll'),null);
 // A superseded jump cannot clear the newer jump's lock.
 run(`frames.length=0;day=1;scrollToActivity(null,{smooth:true,explicit:true,anchorId:'timeline-day-1'});const old=programmaticScroll;day=0;scrollToActivity(null,{smooth:true,explicit:true,anchorId:'timeline-day-0'});finishScroll(old);for(let i=0;i<4&&frames.length;i++)frames.shift()(1500+i*16)`);
 assert.equal(run('day'),0);assert.notEqual(run('programmaticScroll'),run('old'));
});

test('map plan includes every Québec card, groups shared locations, honors reorder and filters',()=>{
 const {run}=ui();
 run("const plan=makeMapPlan(schedule(state).result,TRIP,{},'all')");
 assert.equal(run('plan.stops.length'),37);
 assert.equal(run('plan.missing.length'),0);
 assert.ok(run('plan.groups.length<plan.stops.length'));
 assert.equal(run("plan.legs.find(l=>l.to.id==='ride1').mode"),'drive');
 assert.equal(run("plan.legs.find(l=>l.to.id==='walk1').mode"),'walk');
 assert.equal(run("plan.legs.some(l=>l.from.id==='drop'&&l.to.id==='walk1')"),false);
 assert.ok(run("makeMapPlan(schedule(state).result,TRIP,{},'1').stops.every(x=>x.day===1)"));
 run("preview={day:0,min:850};render()");
 assert.equal(run("mapStatusOf(plan.stops.find(x=>x.id==='slide'))"),'current');
 assert.equal(run("mapStatusOf(plan.stops.find(x=>x.id==='board1'))"),'past');
 run("const sampleLegs=routeBatches(plan.legs,{})");
 assert.ok(run("sampleLegs.every(b=>b.length<=8&&b.every(l=>l.mode===b[0].mode))"));
});
test('route progress follows the scheduled transfer rather than the destination visit',()=>{
 const {run}=ui();
 run("const plan=makeMapPlan(schedule(state).result,TRIP,{});const walk=plan.legs.find(l=>l.to.id==='walk1');const ride=plan.legs.find(l=>l.to.id==='ride1');const visit=plan.legs.find(l=>l.to.id==='lunch')");
 assert.equal(run("mapLegStatus(walk,{date:DAYS[0],min:walk.to.start-1})"),'future');
 assert.equal(run("mapLegStatus(walk,{date:DAYS[0],min:walk.to.start})"),'current');
 assert.equal(run("mapLegStatus(walk,{date:DAYS[0],min:walk.to.end})"),'past');
 assert.equal(run("mapLegStatus(ride,{date:DAYS[0],min:ride.to.start})"),'current');
 assert.equal(run("mapLegStatus(visit,{date:DAYS[0],min:visit.to.start})"),'past');
 assert.equal(run("mapLegStatus(ride,{date:DAYS[1],min:0})"),'past');
 run("preview={day:0,min:walk.to.start};render()");
 assert.equal(run("mapLegStyle(walk).color"),'#ffc581');
 assert.ok(run("mapRouteCasing(walk,mapLegStyle(walk)).weight>mapLegStyle(walk).weight+10"));
 assert.equal(run("mapLegStyle(ride).color"),'#89949b');
 run("state.done.walk1=true");
 assert.equal(run("mapLegStatus(walk)"),'past');
 run("state.done.ride1=false");
 assert.equal(run("mapLegStatus(ride)"),'past');
});
test('detects every consecutive location change and generates optional transfer cards without shifting the schedule',()=>{
 const {get,run}=ui();
 run("const baseline=JSON.stringify(schedule(state));const plan=makeMapPlan(schedule(state).result,TRIP,{});const count=plan.stops.filter(x=>x.dur>0).slice(1).filter((x,i)=>pointKey(x.point)!==pointKey(plan.stops.filter(y=>y.dur>0)[i].point)).length");
 assert.equal(run('plan.legs.length'),run('count'));
 assert.ok(run("plan.legs.find(l=>l.id==='drop:lunch').suggested"));
 assert.ok(run("!plan.legs.find(l=>l.id==='ride1:walk1').suggested"));
 assert.match(get('timeline').innerHTML,/id="suggestion-drop:lunch"/);
 assert.match(get('timeline').innerHTML,/Auto suggested/);
 assert.equal(run('JSON.stringify(schedule(state))'),run('baseline'));
 run("dismissTransfer('drop:lunch')");
 assert.doesNotMatch(get('timeline').innerHTML,/id="suggestion-drop:lunch"/);
 assert.equal(run('JSON.stringify(schedule(state))'),run('baseline'));
 assert.ok(run("makeMapPlan(schedule(state).result,TRIP,{}).legs.some(l=>l.id==='drop:lunch')"));
 assert.ok(run("validate(state)"));
});
test('loading unrelated JSON generates new transfer suggestions immediately without opening the map',()=>{
 const {get,run}=ui();
 run("const customTrip=clone(EMBEDDED_SAMPLE);customTrip.id='new-trip-test';customTrip.locations={a:'Address A',b:'Address B',c:'Address C'};customTrip.mapCoordinates={a:[1,1],b:[1.01,1.01]};delete customTrip.departureActivity;customTrip.blocks=[{id:'day0',day:0,start:600,limit:900,items:[{id:'first',name:'Place one',type:'sightseeing',place:'a',dur:30,min:5},{id:'move',name:'Train journey',type:'transport',mapRole:'move',routeMode:'drive',place:'b',dur:30,min:5},{id:'second',name:'Place two',place:'b',dur:30,min:5},{id:'third',name:'Place three',place:'c',dur:30,min:5}]}];activateTrip(customTrip)");
 assert.equal(run('view'),'timeline');
 assert.match(get('timeline').innerHTML,/id="suggestion-second:third"/);
 assert.match(get('timeline').innerHTML,/Location coordinates needed/);
 assert.doesNotMatch(get('timeline').innerHTML,/id="suggestion-first:move"/);
 assert.equal(run("makeMapPlan(schedule(state).result,TRIP,{}).groups.some(g=>g.items.some(x=>x.id==='move'))"),false);
 assert.equal(run('transferSuggestions().length'),1);
 assert.equal(run('mapInstance'),null);
});
test('keeping a suggested transfer schedules it at the exact gap and removes its duplicate suggestion',()=>{
 const {get,run}=ui();
 run("preview={day:0,min:450};render();reviewTransfer('drop:lunch')");
 get('transferMinutes').value='10';
 run('refreshTransferBudget()');
 assert.equal(run('transferDraft().valid'),true);
 run("handleTransferAction('saveTransfer')");
 assert.ok(run("schedule(state).result.some(x=>x.transferKey==='drop:lunch'&&x.mapRole==='move'&&x.dur===10)"));
 assert.equal(run("transferSuggestions().some(l=>l.id==='drop:lunch')"),false);
 assert.equal(run("schedule(state).result.find(x=>x.id==='lunch').start"),730);
 assert.ok(run("validate(state)"));
});
test('street routing parser uses actual step geometry and rejects missing paths',()=>{
 const {run}=ui();
 const response={code:'Ok',routes:[{legs:[{duration:120,distance:180,steps:[{geometry:{coordinates:[[-71.21,46.81],[-71.212,46.811]]}},{geometry:{coordinates:[[-71.212,46.811],[-71.213,46.812]]}}]}]}]};
 const result=run('JSON.stringify(parseStreetRoute('+JSON.stringify(response)+',1))');
 assert.deepEqual(JSON.parse(result)[0].path,[[46.81,-71.21],[46.811,-71.212],[46.811,-71.212],[46.812,-71.213]]);
 assert.throws(()=>run("parseStreetRoute({code:'NoRoute'},1)"),/unavailable/);
 assert.throws(()=>run("parseStreetRoute({code:'Ok',routes:[{legs:[{duration:5,distance:4,steps:[]}]}]},1)"),/Incomplete street geometry/);
 assert.equal(run('mapTimeText(7200)'),'2h 0m');
});
const baseVectorStyle={version:8,sources:{openmaptiles:{type:'vector',url:'https://tiles.openfreemap.org/planet'}},glyphs:'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',sprite:'https://tiles.openfreemap.org/sprites/example/ofm',layers:[
 {id:'background',type:'background',paint:{'background-color':'#fff'}},
 {id:'natural_earth',type:'raster',paint:{'raster-opacity':.6}},
 {id:'water',type:'fill','source-layer':'water',paint:{'fill-color':'#a0c8f0'}},
 {id:'landcover_wetland',type:'fill','source-layer':'landcover',paint:{'fill-pattern':'wetland_bg_11'}},
 {id:'building',type:'fill','source-layer':'building',paint:{'fill-color':'#ddd','fill-outline-color':'#ccc'}},
 {id:'road_minor',type:'line','source-layer':'transportation',paint:{'line-color':'#fff','line-width':3},filter:['==',['get','class'],'minor']},
 {id:'road_motorway',type:'line','source-layer':'transportation',paint:{'line-color':'#fc8','line-width':5}},
 {id:'highway-name-minor',type:'symbol','source-layer':'transportation_name',layout:{'text-field':['get','name']},paint:{'text-color':'#666'}},
 {id:'highway-shield-non-us',type:'symbol','source-layer':'transportation_name',layout:{'text-field':['get','ref']},paint:{'text-color':'#333'}}
]};
test('seasonal map recoloring preserves tile sources, labels, geometry, and shield contrast',()=>{
 const {run}=ui(),base=JSON.stringify(baseVectorStyle);
 const colors=new Set();
 for(const theme of ['winter','spring','summer','autumn']){
  const result=JSON.parse(run('JSON.stringify(themeNordMapStyle('+base+','+JSON.stringify(theme)+'))'));
  const l=id=>result.layers.find(x=>x.id===id);
  colors.add(l('background').paint['background-color']);
  assert.deepEqual(result.sources,baseVectorStyle.sources);
  assert.equal(result.glyphs,baseVectorStyle.glyphs);
  assert.equal(result.sprite,baseVectorStyle.sprite);
  assert.equal(result.layers.length,baseVectorStyle.layers.length);
  assert.notEqual(l('water').paint['fill-color'],l('background').paint['background-color']);
  assert.notEqual(l('road_minor').paint['line-color'],l('road_motorway').paint['line-color']);
  assert.equal(l('road_minor').paint['line-width'],3);
  assert.deepEqual(l('road_minor').filter,baseVectorStyle.layers[5].filter);
  assert.equal(l('landcover_wetland').paint['fill-pattern'],undefined);
  assert.equal(l('natural_earth').layout.visibility,'none');
  assert.equal(l('highway-shield-non-us').paint['text-color'],'#333');
  assert.equal(l('highway-name-minor').paint['text-halo-color'],l('background').paint['background-color']);
  assert.deepEqual(l('highway-name-minor').layout['text-field'],['get','name']);
 }
 assert.equal(colors.size,4);
 assert.equal(baseVectorStyle.layers[0].paint['background-color'],'#fff');
});
test('map renders pins and clickable paths with mocked Leaflet, navigates to itinerary',async()=>{
 const {get,run}=ui();
 run(`
 const layers=[],markers=[],lines=[];let styleFetches=0;
 globalThis.fetch=async url=>{if(url!==NORD_VECTOR_STYLE)throw Error('Unexpected request: '+url);styleFetches++;return {ok:true,json:async()=>(${JSON.stringify(baseVectorStyle)})}};
 const layer=(kind,data,options)=>({kind,data,options,events:{},on(ev,fn){this.events[ev]=fn;return this},addTo(parent){parent.children.push(this);return this},bindPopup(content){this.popup=content;return this},bindTooltip(label){this.tooltip=label;return this},setStyle(style){this.style=style;return this},setIcon(icon){this.options.icon=icon;return this},setZIndexOffset(z){this.options.zIndexOffset=z;return this},getElement(){return {classList:{toggle:(name,value)=>{this.glowing=value}}}},bringToFront(){return this},openPopup(){this.opened=true;return this},clearLayers(){this.children=[]},children:[]});
 document.createElement=()=>({innerHTML:'',events:{},addEventListener(ev,fn){this.events[ev]=fn}});
 window.L={svg(options){return {options}},map(){return {children:[],setView(center,zoom,options){this.center=center;this.zoom=zoom;this.options=options;return this},invalidateSize(){this.invalidations=(this.invalidations||0)+1},fitBounds(){this.fitted=true},closePopup(){}}},layerGroup(){const l=layer('group');layers.push(l);return l},maplibreGL(options){const l=layer('vector',null,options);layers.push(l);l.getMaplibreMap=()=>({on(){}});return l},tileLayer(){throw Error('Do not use restricted OSM raster tiles')},control:{zoom(){return {addTo(){}}}},latLngBounds:p=>p,divIcon:o=>o,marker(p,o){const m=layer('marker',p,o);markers.push(m);return m},polyline(p,o){const l=layer('line',p,o);lines.push(l);return l}};
 preview={day:0,min:850};render();
 const testPlan=makeMapPlan(schedule(state).result,TRIP,{});
 streetCache={};for(const l of testPlan.legs)if(l.key)streetCache[l.key]={path:[l.from.point,l.to.point],seconds:120,meters:100,at:Date.now()};
 switchView('map');
 `);
 await run('refreshNordMap({fit:true})');
 assert.equal(run('markers.length'),run('testPlan.groups.length'));
 assert.equal(run("layers.find(l=>l.kind==='vector').options.style.layers[0].paint['background-color']"),'#152936');
 assert.equal(get('nordMap').dataset.basemapStyle,'seasonal');
 assert.equal(run('styleFetches'),1);
 assert.ok(run("markers.some(m=>m.options.icon.className.includes('current'))"));
 assert.ok(run("markers.some(m=>m.options.icon.className.includes('past'))"));
 assert.ok(run("lines.some(m=>typeof m.popup==='function'&&m.popup().innerHTML.includes('2 min'))"));
 assert.match(get('mapCounts').textContent,/37 activities/);
 assert.match(get('mapStops').innerHTML,/Au 1884/);
 assert.equal(run('mapRenderer.options.padding'),1);
 assert.ok(run("!testPlan.groups.some(g=>g.items.some(x=>x.id==='ride1'||x.id==='walk1'||x.id==='shuttleout'))"));
 assert.ok(run("testPlan.groups.some(g=>g.items.some(x=>x.id==='board1'))"));
 assert.ok(run("testPlan.groups.some(g=>g.items.some(x=>x.id==='shuttleboard'))"));
 assert.match(run("mapLayerByLeg.get('ride1:walk1').line.popup().innerHTML"),/data-map-id="walk1"/);
 const routePreview=run("mapLayerByLeg.get('ride1:walk1').line.popup().innerHTML");
 assert.equal((routePreview.match(/class="map-preview-card/g)||[]).length,1);
 assert.match(routePreview,/map-route-card type-transport/);
 assert.match(routePreview,/Street estimate/);assert.match(routePreview,/Distance/);
 assert.match(run("mapLayerByLeg.get('drop:lunch').line.popup().innerHTML"),/Auto suggested transfer/);

 assert.ok(run('lines.every(l=>l.options.noClip&&l.options.renderer===mapRenderer)'));
 // Itinerary status updates must not clear, reconstruct, or refetch the route geometry.
 run("const retainedLines=lines.slice();const retainedMarkers=markers.slice();const retainedGen=mapGeneration;const retainedInvalidations=mapInstance.invalidations;const activeWalk=testPlan.legs.find(l=>l.to.id==='walk1');preview={day:0,min:activeWalk.to.start};render()");
 await run('refreshNordMap()');
 assert.equal(run('lines.length'),run('retainedLines.length'));
 assert.equal(run('markers.length'),run('retainedMarkers.length'));
 assert.equal(run('mapGeneration'),run('retainedGen'));
 assert.equal(run('mapInstance.invalidations'),run('retainedInvalidations'));
 assert.equal(run('styleFetches'),1);
 assert.equal(run('mapLayerByLeg.get(activeWalk.id).line.glowing'),true);
 assert.equal(run('mapLayerByLeg.get(activeWalk.id).line.style.color'),'#ffc581');
 run("preview={day:0,min:850};render()");
 await run('refreshNordMap()');
 assert.equal(run('mapLayerByLeg.get(activeWalk.id).line.glowing'),false);
 assert.equal(run('mapLayerByLeg.get(activeWalk.id).line.style.color'),'#89949b');
 assert.equal(run('lines.length'),run('retainedLines.length'));

 assert.equal(run('mapViewportMode'),'destination');
 assert.equal(run('JSON.stringify(mapInstance.center)'),run('JSON.stringify(TRIP.mapCenter.coordinates)'));
 assert.equal(run('mapInstance.zoom'),run('TRIP.mapCenter.zoom'));
 run("handleMap('mapFit')");assert.equal(run('mapViewportMode'),'all');assert.equal(run('mapInstance.fitted'),true);
 run("handleMap('mapCity')");assert.equal(run('mapViewportMode'),'destination');
 // Opening a pin reveals a card, but does not navigate until the card itself is tapped.
 run("const marker=markers.find(m=>m.options.title==='Au 1884 Toboggan Slide');const popup=marker.popup()");
 assert.equal(run('view'),'map');
 assert.match(run('popup.innerHTML'),/View in itinerary/);
 assert.match(run('popup.innerHTML'),/Au 1884/);
 assert.match(run('popup.innerHTML'),/<img src=/);
 run("popup.events.click({target:{closest:()=>({dataset:{mapId:'slide'}})},preventDefault(){},stopPropagation(){}})");
 assert.equal(run('view'),'timeline');
 assert.equal(run('day'),0);
 // A multi-activity pin must preview a list selection before navigating.
 run("switchView('map');const group=testPlan.groups.find(g=>g.items.some(x=>x.id==='pool'));const groupMarker=markers.find(m=>m.options.title===group.items.length+' activities at '+placeName(group.items[0].place));const groupedPopup=groupMarker.popup()");
 assert.match(run('groupedPopup.innerHTML'),/data-map-preview-id="pool"/);
 run("groupedPopup.events.click({target:{closest:()=>({dataset:{mapPreviewId:'pool'}})},preventDefault(){},stopPropagation(){globalThis.popupClickStopped=true}})");
 assert.equal(run('view'),'map');
 assert.equal(run('popupClickStopped'),true);
 assert.match(run('groupedPopup.innerHTML'),/map-preview-card/);
 assert.match(run('groupedPopup.innerHTML'),/data-map-id="pool"/);
 assert.match(run('groupedPopup.innerHTML'),/All activities/);
 assert.equal(run('groupMarker.popup()===groupedPopup'),true);
 run("popupClickStopped=false;groupedPopup.events.click({target:{closest:()=>({dataset:{mapBack:'true'}})},preventDefault(){},stopPropagation(){globalThis.popupClickStopped=true}})");
 assert.equal(run('popupClickStopped'),true);
 assert.match(run('groupedPopup.innerHTML'),/data-map-preview-id="pool"/);
 run("groupMarker.events.popupclose();const reopened=groupMarker.popup()");
 assert.notEqual(run('reopened===groupedPopup'),true);
 assert.match(run('reopened.innerHTML'),/data-map-preview-id="pool"/);
 run("reopened.events.click({target:{closest:()=>({dataset:{mapPreviewId:'pool'}})},preventDefault(){},stopPropagation(){globalThis.popupClickStopped=true}});reopened.events.click({target:{closest:()=>({dataset:{mapId:'pool'}})},preventDefault(){},stopPropagation(){globalThis.popupClickStopped=true}})");
 assert.equal(run('view'),'timeline');
 assert.equal(run('day'),0);
});
test('missing coordinates are visible but never create invented routes; custom coordinates sync in model',()=>{
 const {run}=ui();
 run("const a={id:'a',place:'hotel',dur:20,day:0};const b={id:'b',place:'Unknown new address',dur:20,day:0};const c={id:'c',place:'bus',dur:20,day:0};const p=makeMapPlan([a,b,c],TRIP,{})");
 assert.equal(run('p.missing.length'),1);
 assert.equal(run('p.legs.filter(l=>l.key).length'),0);
 run("const found=makeMapPlan([a,b,c],TRIP,{'Unknown new address':[46.81,-71.22]})");
 assert.equal(run('found.missing.length'),0);
 assert.equal(run('found.legs.filter(l=>l.key).length'),2);
});

test('existing saved Québec JSON without coordinates still gets its original venue pins',()=>{
 const {run}=ui();
 run("const prior=clone(EMBEDDED_TRIP);delete prior.mapCoordinates;delete prior.mapCenter;activateTrip(prior);const oldPlan=makeMapPlan(schedule(state).result,TRIP,{})");
 assert.equal(run('oldPlan.missing.length'),0);
 assert.equal(run('oldPlan.stops.length'),37);
 assert.ok(run('mapCenterFor(TRIP)'));
});

test('failed provider style request can retry without caching a failure',async()=>{
 const {run}=ui();
 run("globalThis.fetch=async()=>{throw Error('offline')}");
 await assert.rejects(run('loadNordBaseStyle()'),/offline/);
 assert.equal(run('nordBaseStylePromise'),null);
 run("globalThis.fetch=async()=>({ok:true,json:async()=>("+JSON.stringify(baseVectorStyle)+")})");
 assert.equal((await run('loadNordBaseStyle()')).version,8);
});
test('basemap uses independent OpenFreeMap vector tiles, not the restricted OSM raster endpoint',()=>{
 assert.match(html,/https:\/\/tiles\.openfreemap\.org\/styles\/liberty/);
 assert.match(html,/maplibre-gl@4\.7\.1\/dist\/maplibre-gl\.js/);
 assert.match(html,/@maplibre\/maplibre-gl-leaflet@0\.0\.22\/leaflet-maplibre-gl\.js/);
 assert.doesNotMatch(html,/https:\/\/tile\.openstreetmap\.org\//);
});
