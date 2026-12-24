// The offline dashboard is a browser-only preview. Production authorization is checked by the Worker.
const PREVIEW_CATALOG='nord-preview-catalog',PREVIEW_CREDENTIAL='nord-preview-admin-v1';
let adminPassword='',adminCatalog=null,adminUnlocked=false,adminEditing=null,adminBusy=false,adminEpoch=0;
const previewAdmin=()=>location.protocol==='file:';
const previewCatalog=()=>read(PREVIEW_CATALOG,null)||initialCatalog();
const adminError=message=>{$('adminError').textContent=message||''};
function clearAdminSession(){adminPassword='';adminCatalog=null;adminUnlocked=false;adminEditing=null;adminBusy=false;adminEpoch++}
$('sheet').addEventListener('close',clearAdminSession);
function adminLogin(){
 clearAdminSession();$('sheet').scrollTop=0;
 const setup=previewAdmin()&&!read(PREVIEW_CREDENTIAL,null);
 showSheet(sheetHead(setup?'Set preview password':'Trip dashboard')+'<div class="admin-headline"><small>Private administration</small><strong>Manage your journeys.</strong><p>'+ (previewAdmin()?'Local demo · changes stay in this browser.':'Manage the default trip and all trip definitions.')+'</p></div>'+
 '<form id="adminLoginForm"><label class="activity-field" for="adminPassword">'+(setup?'Create a local preview password':'Admin password')+'</label><input type="password" id="adminPassword" class="activity-input" autocomplete="'+(setup?'new-password':'current-password')+'" placeholder="'+(setup?'At least 8 characters':'Enter password')+'" required maxlength="256"><div class="admin-error" id="adminError" role="status"></div><button class="primary" type="submit">'+(setup?'Set password & open':'Unlock dashboard')+'</button></form>'+
 (previewAdmin()?'<p class="admin-lock-note">Preview password protection is only a demonstration on this device. The deployed website uses a separate server-side admin password.</p>':'<p class="admin-lock-note">Only you should know the admin password. Companions can open the itinerary without it.</p>'));
}
async function localVerifier(password,salt){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+password));
 return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}
async function adminAPI(method,password,command){
 const response=await fetch('/api/admin',{method,cache:'no-store',headers:{'X-Nord-Admin':encodeURIComponent(password),...(command?{'Content-Type':'application/json'}:{})},...(command?{body:JSON.stringify(command)}:{})});
 let result;try{result=await response.json()}catch{throw Error('Dashboard server is not configured. Open the downloaded HTML to preview.')}
 if(!response.ok)throw Object.assign(Error(result.error||'Dashboard unavailable.'),{status:response.status});return result;
}
async function unlockAdmin(password){
 if(adminBusy)return;adminBusy=true;const epoch=adminEpoch;adminError('');
 try{
  let catalog;
  if(previewAdmin()){
   if(!crypto.subtle)throw Error('Use a modern browser with local-file cryptography enabled.');
   const credential=read(PREVIEW_CREDENTIAL,null);
   if(!credential){
    if(password.length<8)throw Error('Choose at least 8 characters for the preview password.');
    const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
    const verifier=await localVerifier(password,salt);
    if(epoch!==adminEpoch)return;
    if(!write(PREVIEW_CREDENTIAL,{salt,verifier}))throw Error('Browser storage is unavailable.');
   }else if(await localVerifier(password,credential.salt)!==credential.verifier)throw Error('Incorrect password.');
   catalog=previewCatalog();
  }else catalog=await adminAPI('GET',password);
  if(epoch!==adminEpoch)return;
  adminPassword=previewAdmin()?'':password;adminCatalog=catalog;adminUnlocked=true;adminDashboard();
 }catch(e){if(epoch===adminEpoch)adminError(e.message)}finally{if(epoch===adminEpoch)adminBusy=false}
}
function adminDashboard(){
 $('sheet').scrollTop=0;
 if(!adminUnlocked||!adminCatalog)return adminLogin();
 adminEditing=null;
 const current=adminCatalog.trips.find(t=>t.id===adminCatalog.defaultId);
 let html=sheetHead('Trip dashboard')+'<div class="admin-headline"><small>'+ (previewAdmin()?'LOCAL PREVIEW · NOT PUBLISHED':'LIVE DEFAULT TRIP')+'</small><strong>'+esc(current?.destination||'Default trip')+'</strong><p>'+esc(current?.days?.[0]?.date||'')+' — '+esc(current?.days?.at(-1)?.date||'')+' · '+adminCatalog.trips.length+' saved trips</p></div>'+
 '<div class="admin-toolbar"><button class="primary" data-action="adminAdd">+ Upload JSON</button><button class="secondary" data-action="adminVisit">Open default</button></div>'+
 '<div class="admin-skill"><div><strong>NORD itinerary JSON skill</strong><small>Give an AI chatbot the complete trip schema, example and validator.</small></div><button type="button" class="admin-skill-download" data-action="adminDownloadSkill" aria-label="Download AI skill ZIP">'+glyph('download')+'<span>Download AI skill</span></button><div id="adminSkillStatus" class="admin-skill-status" role="status" aria-live="polite"></div></div>'+
 '<div class="admin-error" id="adminError" role="status"></div>';
 for(const trip of adminCatalog.trips){
  const isDefault=trip.id===adminCatalog.defaultId,photo=trip.hero?.image;
  html+='<article class="admin-trip '+(isDefault?'is-default':'')+'">'+(photo?'<div class="admin-visual" style="--admin-photo:url(\''+esc(photo)+'\')"></div>':'')+
   '<span class="admin-tag">'+(isDefault?'● Default trip':esc(trip.theme))+'</span><h3>'+esc(trip.destination)+'</h3><small>'+esc(trip.days[0].date)+' — '+esc(trip.days.at(-1).date)+' · '+trip.days.length+' day(s)</small><small>'+esc(trip.id)+'</small>'+
   '<div class="admin-actions">'+(!isDefault?'<button class="make-default" data-action="adminDefault" data-id="'+esc(trip.id)+'">Set as default</button>':'')+'<button data-action="adminEdit" data-id="'+esc(trip.id)+'">Edit JSON</button><button data-action="adminPreview" data-id="'+esc(trip.id)+'">Open</button><button class="remove-definition" data-action="adminRemove" data-id="'+esc(trip.id)+'" '+(isDefault?'disabled title="Select another default first"':'')+'>Remove</button></div></article>';
 }
 html+='<button class="secondary" data-action="adminRefresh">Refresh list</button><button class="secondary" data-action="adminLogout">Lock dashboard</button>';
 if(previewAdmin())html+='<p class="admin-lock-note">This is a local demonstration. Companion devices will use the same default after the Cloudflare version is deployed.</p>';
 showSheet(html);
}
function adminEditor(id=null){
 $('sheet').scrollTop=0;
 if(!adminUnlocked)return adminLogin();
 adminEditing=id;
 const trip=id?adminCatalog.trips.find(t=>t.id===id):null;
 showSheet(sheetHead(id?'Edit trip JSON':'Upload a trip JSON')+
 '<p>'+(id?'Edit any field, including the schedule, theme and images. Keep the trip ID unchanged. Existing personal edits may need resetting if the schedule changes substantially.':'Choose a JSON file or paste a trip definition. It will be validated before saving.')+'</p>'+
 '<input type="file" id="adminFile" class="admin-upload" accept=".json,application/json" aria-label="Choose trip JSON file">'+
 '<label class="activity-field" for="adminJson">Trip definition</label><textarea id="adminJson" class="admin-json" spellcheck="false" placeholder="Paste JSON here">'+(trip?esc(JSON.stringify(trip,null,2)):'')+'</textarea>'+
 '<div class="admin-error" id="adminError" role="status"></div><button class="primary" data-action="adminSave">Save trip</button><button class="secondary" data-action="adminBack">Back to trips</button>');
}
async function adminMutate(command){
 if(adminBusy||!adminUnlocked)return;adminBusy=true;const epoch=adminEpoch;
 try{
  command.revision=adminCatalog.revision;
  // Same rules in local demo and on the server, no unvalidated writes.
  let next;
  if(previewAdmin()){
   next=editCatalog(adminCatalog,command);
   if(!write(PREVIEW_CATALOG,next))throw Error('Browser storage is full or unavailable.');
  }else next=await adminAPI('POST',adminPassword,command);
  if(epoch!==adminEpoch)return;
  adminCatalog=next;adminDashboard();toast('Trip catalog saved');
  if(previewAdmin()&&(command.action==='default'||(command.action==='edit'&&command.id===TRIP.id))){
   const raw=next.trips.find(t=>t.id===(command.action==='default'?next.defaultId:command.id));if(raw)activateTrip(raw);
  }
 }catch(e){if(epoch===adminEpoch){if(e.status===401){adminLogin();adminError(e.message)}else adminError(e.message)}}finally{if(epoch===adminEpoch)adminBusy=false}
}
function openAdminTrip(id){
 const trip=adminCatalog?.trips.find(t=>t.id===id);
 if(!trip)return;
 if(previewAdmin()){$('sheet').close();clearAdminSession();activateTrip(trip);return}
 location.href=location.pathname+'?trip='+encodeURIComponent(id);
}
function downloadNordSkill(){
 if(!adminUnlocked)return;
 const status=$('adminSkillStatus');
 let objectUrl=null,link=null;
 try{
  const embedded=EMBEDDED_NORD_SKILL_ZIP;
  let href='data:application/zip;base64,'+embedded;
  if(typeof URL.createObjectURL==='function'&&typeof Blob!=='undefined'&&typeof atob==='function'){
   const bytes=Uint8Array.from(atob(embedded),c=>c.charCodeAt(0));
   objectUrl=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));href=objectUrl;
  }
  link=document.createElement('a');link.href=href;link.download='nord-itinerary-json.zip';link.style.display='none';
  document.body.appendChild(link);link.click();
  status.textContent='Download requested · nord-itinerary-json.zip';
 }catch(e){status.textContent='Download could not start. Try opening NORD in a regular browser.'}
 finally{link?.remove();if(objectUrl)setTimeout(()=>URL.revokeObjectURL(objectUrl),60000)}
}
async function handleAdmin(action,id){
 if(action==='adminOpen')return adminLogin();
 if(!adminUnlocked)return adminLogin();
 if(adminBusy)return;
 if(action==='adminLogout'){adminLogin();return}
 if(action==='adminDownloadSkill')return downloadNordSkill();
 if(action==='adminAdd')return adminEditor();
 if(action==='adminEdit')return adminEditor(id);
 if(action==='adminBack')return adminDashboard();
 if(action==='adminPreview')return openAdminTrip(id);
 if(action==='adminVisit'){
  if(previewAdmin())return openAdminTrip(adminCatalog.defaultId);
  location.href=location.pathname;return;
 }
 if(action==='adminRefresh'){
  const epoch=adminEpoch;adminBusy=true;try{const next=previewAdmin()?previewCatalog():await adminAPI('GET',adminPassword);if(epoch===adminEpoch){adminCatalog=next;adminDashboard()}}catch(e){if(epoch===adminEpoch)adminError(e.message)}finally{if(epoch===adminEpoch)adminBusy=false}return
 }
 if(action==='adminDefault')return adminMutate({action:'default',id});
 if(action==='adminRemove'){
  if(!confirm('Remove this trip from the catalog? Its shared-room edits are not erased, but the trip will no longer be accessible until its definition is uploaded again.'))return;
  return adminMutate({action:'remove',id});
 }
 if(action==='adminSave'){
  let definition;try{definition=JSON.parse($('adminJson').value);createModel(definition)}catch(e){adminError(e.message);return}
  return adminMutate({action:adminEditing?'edit':'add',id:adminEditing,definition});
 }
}
$('sheet').addEventListener('submit',e=>{
 if(e.target.id!=='adminLoginForm')return;e.preventDefault();const input=$('adminPassword'),password=input.value;input.value='';unlockAdmin(password);
});
$('sheet').addEventListener('change',async e=>{
 if(e.target.id!=='adminFile'||!adminUnlocked)return;
 const file=e.target.files?.[0];if(!file)return;const epoch=adminEpoch;
 try{if(file.size>MAX_DEFINITION_BYTES)throw Error('JSON file is too large (500 KB maximum).');const raw=JSON.parse(await file.text());if(epoch!==adminEpoch)return;createModel(raw);$('adminJson').value=JSON.stringify(raw,null,2);adminError('')}catch(e){if(epoch===adminEpoch)adminError(e.message)}
});
