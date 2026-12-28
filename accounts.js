// The original device diary and each account's original diary keep their keys.
import {emptyBook,parseBook} from './model.js';

const path=new URL('.',location.href).pathname;
export const baseKey='ta-diary:'+path;
const selection=baseKey+'active';
const selected=localStorage.getItem(selection);
const state=selected?JSON.parse(selected):null;
export const account=state?.id?{id:state.id,email:state.email}:null;
export const validProfileId=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
export const profileId=validProfileId(state?.profileId)?state.profileId:'';
const accountKey=user=>user?baseKey+'account/'+encodeURIComponent(user.id)+'/':baseKey;
function scopeFor(user,id) {
  if(id!==''&&!validProfileId(id)) throw Error('Invalid profile ID.');
  return accountKey(user)+(id?'profile/'+id+'/':'');
}
export const prefix=scopeFor(account,profileId);
function draftsFor(user,id,root=path) {
  const owner=user?'drive-'+encodeURIComponent(user.id):'local';
  return 'weeklyDiaryDraft:v1:'+root+':'+owner+(id?'/profile/'+id:'')+':';
}
export const draftPrefix=draftsFor(account,profileId);
export const isCurrent=()=>localStorage.getItem(selection)===selected;
export const profileName=book=>book.records.profile?.value?.alias?.trim()||book.records.profile?.value?.name?.trim()||'My profile';

function assertCurrent() {
  if(!isCurrent()) throw Error('The active profile changed. Reopen the app.');
}
function draftKeys(user,id) {
  const roots=[draftsFor(user,id)];
  if(!user&&!id) roots.push(draftsFor(user,id,path+'index.html'));
  return Object.keys(localStorage).filter(k=>roots.some(root=>k.startsWith(root)));
}
// Derive the list from saved books so there is no separate index to lose or sync.
export function localProfiles(user=account) {
  const root=accountKey(user)+'profile/';
  const ids=Object.keys(localStorage).filter(k=>k.startsWith(root)&&k.endsWith('/records'))
    .map(k=>k.slice(root.length,-8)).filter(validProfileId).sort();
  if(!ids.length||localStorage.getItem(accountKey(user)+'records')!==null||
    localStorage.getItem(accountKey(user)+'draft')||draftKeys(user,'').length||
    (user?.id===account?.id&&!profileId)) ids.unshift('');
  return ids.map(id=>{
    const key=scopeFor(user,id);
    const raw=localStorage.getItem(key+'records');
    const book=raw===null?emptyBook():JSON.parse(raw);
    return {id,name:profileName(book),synced:localStorage.getItem(key+'sync')};
  });
}
function select(user,id) {
  assertCurrent();
  if(user||id) localStorage.setItem(selection,JSON.stringify({...user,profileId:id}));
  else localStorage.removeItem(selection);
}
export function switchProfile(id) {
  if(!localProfiles().some(p=>p.id===id)) throw Error('Profile unavailable. Reload the app.');
  select(account,id);
}
export function createProfile(book) {
  assertCurrent();
  const id=crypto.randomUUID(), key=scopeFor(account,id)+'records';
  const raw=JSON.stringify(book);
  parseBook(raw);
  localStorage.setItem(key,raw);
  try {select(account,id);}
  catch(err) {localStorage.removeItem(key);throw err;}
}
export function signOut() {select(null,localProfiles(null)[0].id);}
export function eraseLocal() {
  assertCurrent();
  const next=localProfiles().find(p=>p.id!==profileId);
  const keys=['records','draft','sync'].map(k=>prefix+k).concat(draftKeys(account,profileId));
  if(next) select(account,next.id);
  else if(account) signOut();
  else select(null,'');
  for(const key of keys) localStorage.removeItem(key);
  localStorage.setItem(baseKey+'reset',crypto.randomUUID());
}

// Snapshot both profiles so another tab can't change either during review.
export function targetFor(user,id) {
  assertCurrent();
  const dest=scopeFor(user,id);
  const raw=localStorage.getItem(dest+'records');
  const existing=raw===null?emptyBook():parseBook(raw);
  const source=localStorage.getItem(prefix+'records');
  const drafts=draftKeys(account,profileId).map(k=>[k,localStorage.getItem(k)]);
  const canMove=!account&&raw===null&&!draftKeys(user,id).length&&!!(source||drafts.length);
  function check(move=false) {
    assertCurrent();
    if(localStorage.getItem(dest+'records')!==raw||localStorage.getItem(prefix+'records')!==source||
      (move&&(!canMove||drafts.length!==draftKeys(account,profileId).length||
        drafts.some(([k,v])=>localStorage.getItem(k)!==v)||draftKeys(user,id).length)))
      throw Error('Local records changed. Reopen Sync to review them.');
  }
  function save(next,move,synced) {
    check(move);
    const data=JSON.stringify(next);
    parseBook(data);
    if(move) {
      const migrated=new Map();
      for(const [key,value] of drafts) {
        const target=draftsFor(user,id)+key.split(':').at(-1);
        if(migrated.has(target)) throw Error('Two local drafts exist for one month. Resolve them first.');
        migrated.set(target,value);
      }
      const written=[];
      try {
        for(const [key,value] of migrated) {localStorage.setItem(key,value);written.push(key);}
        localStorage.setItem(dest+'records',data);
      } catch(err) {for(const key of written) localStorage.removeItem(key);throw err;}
    } else localStorage.setItem(dest+'records',data);
    if(synced) localStorage.setItem(dest+'sync',new Date().toISOString());
    select(user,id);
    if(move) {
      for(const [key] of drafts) localStorage.removeItem(key);
      for(const key of ['records','sync','draft']) localStorage.removeItem(prefix+key);
    }
  }
  return {existing,canMove,check,save};
}
export function watchAccount(stop) {
  const refresh=()=>{
    stop();
    document.body.replaceChildren();
    location.reload();
  };
  window.addEventListener('storage',event=>{
    if(!isCurrent()||event.key===null||event.key===baseKey+'reset'||
      (event.key===prefix+'records'&&event.newValue===null)) refresh();
  });
  window.addEventListener('pageshow',()=>{if(!isCurrent()) refresh();});
}
