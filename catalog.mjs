import defaultTrip from './public/trip.json' with {type:'json'};
import summerTrip from './public/trips/summer-example.json' with {type:'json'};
import {createModel} from './model-core.mjs';

export const MAX_CATALOG_BYTES=950000, MAX_DEFINITION_BYTES=500000, MAX_TRIPS=30;
export const initialCatalog=()=>({revision:0,defaultId:defaultTrip.id,trips:[defaultTrip,summerTrip]});
export const slugValid=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(id);
const bytes=x=>new TextEncoder().encode(x).length;
export function editCatalog(current,command){
 if(!command||command.revision!==current.revision)throw Object.assign(Error('Catalog changed. Reload the dashboard and try again.'),{status:409});
 const next=JSON.parse(JSON.stringify(current));
 const {action,id,definition}=command;
 if(action==='add'||action==='edit'){
  if(!definition||bytes(JSON.stringify(definition))>MAX_DEFINITION_BYTES)throw Error('Trip JSON exceeds 500 KB or is missing.');
  const model=createModel(definition);
  if(!model.validate(model.fresh()))throw Error('Invalid initial schedule.');
  const index=next.trips.findIndex(t=>t.id===model.TRIP.id);
  if(action==='add'){
   if(index>=0)throw Error('A trip with that ID exists. Edit it instead.');
   if(next.trips.length>=MAX_TRIPS)throw Error('Maximum 30 trips.');
   next.trips.push(definition);
  }else{
   if(id!==model.TRIP.id)throw Error('Trip IDs cannot be changed when editing. Upload as a new trip instead.');
   if(index<0)throw Error('Trip not found.');
   next.trips[index]=definition;
  }
 }else if(action==='default'){
  if(!next.trips.some(t=>t.id===id))throw Error('Trip not found.');
  next.defaultId=id;
 }else if(action==='remove'){
  if(id===next.defaultId)throw Error('Choose another default trip before removing this one.');
  if(!next.trips.some(t=>t.id===id))throw Error('Trip not found.');
  next.trips=next.trips.filter(t=>t.id!==id);
 }else throw Error('Unknown action.');
 next.revision++;
 if(bytes(JSON.stringify(next))>MAX_CATALOG_BYTES)throw Error('Catalog exceeds 950 KB. Remove an unused trip first.');
 return next;
}
export async function loadCatalog(db){
 if(!db)return initialCatalog();
 const row=await db.prepare('SELECT revision, catalog FROM trip_catalog WHERE id=1').bind().first();
 return row?{...JSON.parse(row.catalog),revision:row.revision}:initialCatalog();
}
export async function saveCatalog(db,current,next){
 const encoded=JSON.stringify(next);
 const query=current.revision===0
  ?db.prepare('INSERT OR IGNORE INTO trip_catalog (id,revision,catalog) VALUES (1,?,?)').bind(next.revision,encoded)
  :db.prepare('UPDATE trip_catalog SET revision=?,catalog=? WHERE id=1 AND revision=?').bind(next.revision,encoded,current.revision);
 return (await query.run()).meta.changes===1;
}
export async function findDefinition(request,env,{slug='',allowLegacyAssets=true}={}){
 const catalog=await loadCatalog(env.DB);
 const wanted=slug||catalog.defaultId;
 if(!slugValid(wanted))return null;
 const direct=catalog.trips.find(t=>t.id===wanted);
 if(direct)return direct;
 // Preserve old static links until the dashboard first publishes its catalog.
 if(catalog.revision===0&&slug&&allowLegacyAssets&&env.ASSETS){
  const asset=await env.ASSETS.fetch(new Request(new URL('/trips/'+slug+'.json',request.url)));
  if(asset.ok){try{const raw=await asset.json();if(raw.id===slug){createModel(raw);return raw}}catch{}}
 }
 return null;
}
