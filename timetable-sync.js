// Replace the offline timetable only after every changed route passes validation.
const base=new URL('./',location.href).href;
const cacheName='ta-timetable:'+base;
const key=base+'active-timetable';
const lastCheck=cacheName+':checked';
async function hash(text) {
  const normalized=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function remote(file,tag) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  try {
    const response=await fetch('./'+file+'?sync='+tag,{cache:'no-store',signal:controller.signal});
    if(!response.ok) throw Error(file+' unavailable');
    return await response.text();
  } finally {clearTimeout(timer);}
}
function validate(data,meta) {
  if(!Array.isArray(data?.trains)||!data.trains.length||data.trains.length!==meta.trains)
    throw Error('Unexpected train count');
  let stops=0;
  const ids=new Set();
  for(const train of data.trains) {
    if(!/^\d{5}$/.test(train.number)||ids.has(train.number)||!Array.isArray(train.route)||train.route.length<2)
      throw Error('Invalid train');
    ids.add(train.number);
    train.route.forEach((s,i)=>{
      if(!s.code||!s.name||s.sequence!==i+1||(i&&!s.arrival)||(i<train.route.length-1&&!s.departure))
        throw Error('Invalid stop');
    });
    stops+=train.route.length;
  }
  if(stops!==meta.stops) throw Error('Unexpected stop count');
}
async function loadRoutes(meta,previous) {
  const routes=meta.routes;
  if(meta.schema!==2||!Array.isArray(routes)||routes.length!==meta.trains||
     !routes.every(([n,h])=>/^\d{5}$/.test(n)&&/^[a-f0-9]{64}$/.test(h))||
     await hash(JSON.stringify(routes))!==meta.version) throw Error('Invalid version');
  const existing=new Map(previous?.data.trains.map(t=>[t.number,t]));
  const hashes=new Map(previous?.meta.routes);
  const trains=new Array(routes.length);
  let next=0;
  async function worker() {
    while(next<routes.length) {
      const i=next++,[number,digest]=routes[i];
      if(existing.has(number)&&hashes.get(number)===digest) {
        trains[i]=existing.get(number);
        continue;
      }
      const text=await remote('schedules/'+number+'.json',digest);
      if(await hash(text)!==digest) throw Error('Incomplete release');
      const train=JSON.parse(text);
      if(train.number!==number) throw Error('Unexpected train number');
      trains[i]=train;
    }
  }
  await Promise.all(Array.from({length:Math.min(6,routes.length)},worker));
  const data={trains};
  validate(data,meta);
  return data;
}
export function startTimetables(onChange) {
  let current,pending,last=0,channel;
  const state={data:null,busy:false,message:'',checked:0};
  const show=()=>onChange(state);
  function use(bundle) {
    validate(bundle.data,bundle.meta);
    current=bundle;
    state.data=bundle.data;
    state.checked=bundle.checked;
  }
  async function loadSaved() {
    const response=await (await caches.open(cacheName)).match(key);
    if(response) {
      const bundle=await response.json();
      if(bundle.meta.version!==current?.meta.version) {
        // Retain the last usable timetable on upgrade, discard the old CSV export.
        const {meta,data,checked}=bundle;
        use({meta,data,checked});
        if('csv' in bundle) await (await caches.open(cacheName)).put(key,Response.json(current));
      }
      state.checked=Math.max(state.checked,Number(localStorage.getItem(lastCheck))||0);
    }
  }
  async function update() {
    try {
      await loadSaved();
      const meta=JSON.parse(await remote('timetable-version.json',Date.now()));
      if(meta.schema!==2||!/^[a-f0-9]{64}$/.test(meta.version)) throw Error('Invalid version');
      if(meta.version!==current?.meta.version) {
        const data=await loadRoutes(meta,current);
        const bundle={data,meta,checked:Date.now()};
        await (await caches.open(cacheName)).put(key,new Response(JSON.stringify(bundle)));
        use(bundle);
        channel?.postMessage(meta.version);
        state.message='Timetable updated';
      } else state.message='Timetable up to date';
      state.checked=Date.now();
      try {localStorage.setItem(lastCheck,String(state.checked));} catch {}
    } catch(error) {
      state.message=state.data?'Could not update. Using the saved timetable.':'Could not load the timetable. Try again online.';
      console.warn('Timetable sync:',error.message);
    }
  }
  function sync() {
    if(pending) return pending;
    if(!navigator.onLine) {
      state.message='Offline';
      show();
      return;
    }
    last=Date.now();
    state.busy=true;
    state.message='Checking for updates…';
    show();
    pending=(navigator.locks?navigator.locks.request(cacheName,update):update()).finally(()=>{
      state.busy=false;
      pending=null;
      show();
    });
    return pending;
  }
  async function init() {
    try {await loadSaved();} catch {}
    show();
    if('BroadcastChannel' in window) {
      channel=new BroadcastChannel(cacheName);
      channel.onmessage=()=>loadSaved().then(show).catch(()=>{});
    }
    window.addEventListener('online',sync);
    window.addEventListener('offline',()=>{state.message='Offline';show();});
    const resume=()=>{if(!document.hidden&&Date.now()-last>60000) sync();};
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('pageshow',resume);
    setInterval(()=>{if(!document.hidden&&navigator.onLine) sync();},30*60*1000);
    const task=sync();
    if(!state.data) await task;
  }
  return {ready:init(),state,sync};
}
