// Keep the original local diary accessible until its user explicitly moves it.
import {emptyBook,parseBook} from './model.js';

export const baseKey='ta-diary:'+new URL('.',location.href).pathname;
const selection=baseKey+'active';
const selected=localStorage.getItem(selection);
export const account=selected?JSON.parse(selected):null;
export const scopeFor=user=>user?baseKey+'account/'+encodeURIComponent(user.id)+'/':baseKey;
export const prefix=scopeFor(account);
const draftsFor=user=>'weeklyDiaryDraft:v1:'+new URL('.',location.href).pathname+':'+(user?'drive-'+encodeURIComponent(user.id):'local')+':';
export const draftPrefix=draftsFor(account);
export const isCurrent=()=>localStorage.getItem(selection)===selected;

function assertCurrent() {
  if(!isCurrent()) throw Error('The active profile has changed. Reopen Sync.');
}
function draftKeys(user) {
  const paths=[new URL('.',location.href).pathname];
  if(!user) paths.push(paths[0]+'index.html');
  return Object.keys(localStorage).filter(k=>paths.some(path=>k.startsWith(
    draftsFor(user).replace(paths[0],path))));
}
function select(user) {
  assertCurrent();
  if(user) localStorage.setItem(selection,JSON.stringify(user));
  else localStorage.removeItem(selection);
}
export function signOut() {select(null);}
export function eraseLocal() {
  assertCurrent();
  const keys=['records','draft','sync'].map(k=>prefix+k).concat(draftKeys(account));
  for(const key of keys) localStorage.removeItem(key);
  sessionStorage.removeItem(prefix+'backupStatus');
  if(account) signOut();
  else localStorage.setItem(baseKey+'reset',crypto.randomUUID());
}

// Snapshot both profiles so a second tab cannot silently change the source
// or destination while a sync review is open.
export function targetFor(user) {
  assertCurrent();
  const dest=scopeFor(user);
  const raw=localStorage.getItem(dest+'records');
  const existing=raw===null?emptyBook():parseBook(raw);
  const source=localStorage.getItem(prefix+'records');
  const drafts=draftKeys(null).map(k=>[k,localStorage.getItem(k)]);
  const canMove=!account&&raw===null&&!draftKeys(user).length&&!!(source||drafts.length);
  function check(move=false) {
    assertCurrent();
    if(localStorage.getItem(dest+'records')!==raw||localStorage.getItem(prefix+'records')!==source||
      (move&&(!canMove||drafts.some(([k,v])=>localStorage.getItem(k)!==v)||draftKeys(user).length)))
      throw Error('Local records changed. Reopen Sync to review them.');
  }
  function save(next,move,synced) {
    check(move);
    const data=JSON.stringify(next);
    parseBook(data);
    if(move) {
      const migrated=new Map();
      for(const [key,value] of drafts) {
        const target=draftsFor(user)+key.split(':').at(-1);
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
    select(user);
    if(move) {
      for(const [key] of drafts) localStorage.removeItem(key);
      for(const key of ['records','sync','draft']) localStorage.removeItem(baseKey+key);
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
      (account&&event.key===prefix+'records'&&event.newValue===null)) refresh();
  });
  window.addEventListener('pageshow',()=>{if(!isCurrent()) refresh();});
}
