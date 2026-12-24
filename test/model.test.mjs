import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,validate,schedule,BLOCKS,insertionCandidates,insertionDraft,packingItems,customMoveCandidate,itemFor,upgradeState} from '../model.mjs';
test('default schedule and ticket times',()=>{const s=fresh();assert.ok(validate(s));const r=schedule(s);assert.deepEqual(r.errors,[]);assert.equal(r.result.find(x=>x.id==='chateau').start,780);assert.equal(r.result.find(x=>x.id==='slide').start,815);assert.equal(r.result.find(x=>x.id==='slide').end,890);assert.equal(r.result.find(x=>x.id==='slide').queue,60);assert.equal(r.result.find(x=>x.id==='checkin').start,970);assert.equal(r.result.find(x=>x.id==='shuttleout').start,540);assert.equal(r.result.find(x=>x.id==='ride2').start,1110);assert.equal(r.slacks.d2park,0)});
test('extend with trade-off and protect departures',()=>{const s=fresh();s.durations.himalaya=60;assert.equal(validate(s),false);s.durations.tornado=30;assert.ok(validate(s));s.durations.ride2=60;assert.equal(validate(s),false)});
test('preserve queue time and earliest checkin',()=>{const s=fresh();s.durations.slide=70;assert.equal(validate(s),false);s.durations.slide=75;s.durations.chateau=20;s.durations.lunch=20;assert.ok(validate(s));assert.equal(schedule(s).result.find(x=>x.id==='checkin').start,960)});
test('sensible reordering only',()=>{const s=fresh();const b=BLOCKS.find(x=>x.id==='d1city');const order=b.items.map(x=>x.id);[order[0],order[1]]=[order[1],order[0]];s.orders.d1city=order;assert.ok(validate(s));[order[0],order[5]]=[order[5],order[0]];assert.equal(validate(s),false)});
test('reject late slide and unknown entries',()=>{const s=fresh();s.durations.lunch=240;assert.equal(validate(s),false);assert.equal(validate({...fresh(),done:{invalid:true}}),false)});
test('custom activities, hidden items and reversible removals preserve bookings',()=>{
 const s=fresh(),id='custom_0123456789abcdef';
 s.hidden={slide:true};assert.ok(validate(s));assert.ok(schedule(s).result.some(x=>x.id==='slide'));
 s.removed={himalaya:true};assert.ok(validate(s));assert.equal(schedule(s).result.some(x=>x.id==='himalaya'),false);
 s.custom={[id]:{name:'Hot chocolate',location:'Valcartier',minutes:15,after:'himalaya',notes:''}};
 assert.ok(validate(s));assert.equal(schedule(s).result.find(x=>x.id===id).dur,15);
 assert.equal(schedule(s).result.find(x=>x.id==='shuttleback').start, schedule(fresh()).result.find(x=>x.id==='shuttleback').start);
 delete s.removed.himalaya;assert.equal(validate(s),false);
 s.removed.himalaya=true;s.removed.shuttleback=true;assert.equal(validate(s),false);
 delete s.removed.shuttleback;s.removed[id]=true;delete s.removed.himalaya;assert.ok(validate(s));
});

test('time-budget insertion never takes time from elapsed/current or another fixed section',()=>{
 const s=fresh(),id='custom_0123456789abcdef',time={date:'2027-01-05',min:630};
 const activity={name:'Hot chocolate',location:'Valcartier',notes:'',minutes:30,after:'tornado'};
 const candidates=insertionCandidates(s,'tornado',time);
 assert.ok(candidates.some(x=>x.id==='tornado'));
 assert.ok(!candidates.some(x=>['prep','himalaya','snack','shuttleback'].includes(x.id)));
 assert.equal(insertionDraft(s,id,activity,{},time).required,30);
 assert.equal(insertionDraft(s,id,activity,{himalaya:30},time).valid,undefined);
 const draft=insertionDraft(s,id,activity,{tornado:15,rafting:15},time);
 assert.ok(draft.valid);assert.equal(draft.required,0);
 assert.equal(draft.plan.result.find(x=>x.id==='shuttleback').start,885);
 assert.ok(!insertionDraft(s,id,{...activity,after:'prep'},{},time).valid);
});
test('checklist supports new/deleted items and remains backward compatible',()=>{
 const s=fresh(),id='pack_0123456789abcdef';s.packCustom={[id]:'Hand warmers'};s.packRemoved={boots:true};s.packed[id]=true;assert.ok(validate(s));assert.equal(packingItems(s).length,14);assert.ok(!packingItems(s).some(x=>x[0]==='boots'));s.packRemoved.invalid=true;assert.equal(validate(s),false);
});

test('legacy and typed custom activities can be independently reordered within a flexible section',()=>{
 const s=fresh(),a='custom_0123456789abcdef',b='custom_0000000000000001';
 s.custom={[a]:{name:'Coffee',location:'',notes:'',minutes:10,after:'dinner'},[b]:{name:'Dessert',location:'',notes:'',minutes:10,after:'dinner',type:'dining'}};
 assert.ok(validate(s));assert.equal(itemFor(s,a).type,'sightseeing');assert.equal(itemFor(s,b).icon,'food');
 let next=customMoveCandidate(s,b,a,false);assert.ok(next);
 const order=x=>schedule(x).result.map(v=>v.id);
 assert.equal(order(next).indexOf(b)+1,order(next).indexOf(a));
 next=customMoveCandidate(next,a,'parl',false);assert.ok(next);
 assert.equal(order(next).indexOf(a)+1,order(next).indexOf('parl'));
 next=customMoveCandidate(next,a,'dinner',true);assert.ok(next);
 assert.equal(order(next).indexOf('dinner')+1,order(next).indexOf(a));
 assert.equal(customMoveCandidate(next,a,'shuttleout',false),null);
 assert.equal(customMoveCandidate(next,a,'tornado',false),null);
 next.custom[a].type='unknown';assert.equal(validate(next),false);
});
test('reordered custom activity may not push slide past closing',()=>{
 const s=fresh(),id='custom_1111111111111111';
 s.durations.night=30;s.custom={[id]:{name:'Extra stop',location:'',notes:'',minutes:150,after:'dinner',type:'other'}};
 assert.ok(validate(s));
 assert.equal(customMoveCandidate(s,id,'slide',false),null);
 assert.ok(customMoveCandidate(s,id,'shower',true));
});

test('legacy combined activity upgrades without losing total time or historic order',()=>{
 const old={durations:{slide:105},orders:{d1city:['lunch','parl','lower','slide','walkhotel','checkin','pool','shower','dinner','night']},done:{slide:true},packed:{boots:true},custom:{custom_3333333333333333:{name:'Coffee',location:'',notes:'',minutes:10,after:'slide',before:true,rank:0,type:'dining'}}};
 const next=upgradeState(old);assert.ok(validate(next));
 assert.equal(next.durations.chateau,30);assert.equal(next.durations.slide,75);
 assert.equal(next.orders.d1city[next.orders.d1city.indexOf('slide')-1],'chateau');
 assert.equal(next.done.chateau,true);assert.equal(next.done.slide,true);assert.equal(next.packed.boots,true);
 assert.equal(next.custom.custom_3333333333333333.after,'chateau');
 assert.deepEqual(upgradeState(next),next);
 assert.equal(old.orders.d1city.includes('chateau'),false);
 assert.equal(upgradeState({...old,durations:{slide:90}}),null);
});
