// A single Cache.put replaces the JSON and CSV together, independently of diary storage.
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
export function startTimetables(onChange) {
  let current='',pending,last=0,channel;
  const state={data:null,busy:false,message:'',checked:0};
  const show=()=>onChange(state);
  function use(bundle) {
    validate(bundle.data,bundle.meta);
    current=bundle.meta.version;
    state.data=bundle.data;
    state.csv=bundle.csv;
    state.checked=bundle.checked;
  }
  async function loadSaved() {
    const response=await (await caches.open(cacheName)).match(key);
    if(response) {
      const bundle=await response.json();
      if(bundle.meta.version!==current) use(bundle);
      state.checked=Math.max(state.checked,Number(localStorage.getItem(lastCheck))||0);
    }
  }
  async function update() {
    try {
      await loadSaved();
      const meta=JSON.parse(await remote('timetable-version.json',Date.now()));
      if(meta.schema!==1||![meta.csv,meta.json,meta.version].every(v=>/^[a-f0-9]{64}$/.test(v))||
         meta.version!==await hash(meta.csv+meta.json)) throw Error('Invalid version');
      if(meta.version!==current) {
        const [json,csv]=await Promise.all([remote('trains.json',meta.version),remote('timetable.csv',meta.version)]);
        if(await hash(json)!==meta.json||await hash(csv)!==meta.csv) throw Error('Incomplete release');
        const data=JSON.parse(json);
        validate(data,meta);
        const bundle={data,csv,meta,checked:Date.now()};
        await (await caches.open(cacheName)).put(key,new Response(JSON.stringify(bundle)));
        use(bundle);
        channel?.postMessage(current);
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
    if(!state.data) {
      try {
        const data=await (await fetch('./trains.json')).json();
        if(data.trains?.length) state.data=data;
      } catch {}
    }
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
