export const labels = {travel:'Travel', hq:'HQ', rest:'Rest', nh:'National holiday', leave:'Leave', other:'Other'};
export const modes = {train:'Train',road:'Road',trolley:'Trolley',other:'Other'};
export const railways = {
  SR:{name:'Southern Railway',hindi:'दक्षिण रेलवे'},
  IR:{name:'Indian Railway',hindi:'भारतीय रेल'}
};
export const railwayCode=p=>p?.railway==='IR'?'IR':'SR';
export const fields = {
  name:'Employee name', designation:'Designation', pf:'PF number', staff:'Staff / ticket number',
  pay:'Pay', hq:'Headquarters / station', unit:'Bill unit', division:'Division',
  branch:'Branch', submitted:'Submitted to', footer:'Movement Verifier Designation'
};
export const pad = n => String(n).padStart(2,'0');
export const today = (d=new Date()) => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const utc = date => new Date(date+'T00:00:00Z');
export const offset = (date,n) => new Date(+utc(date)+n*86400000).toISOString().slice(0,10);
export const distance = (a,b) => (+utc(b)- +utc(a))/86400000;
export const fmt = (date,options={day:'2-digit',month:'short',year:'numeric'}) =>
  utc(date).toLocaleDateString('en-GB',{...options,timeZone:'UTC'});
export const monthTitle = month => fmt(month+'-01',{month:'long',year:'numeric'});
export function weeks(month) {
  const first=month+'-01', start=offset(first,-utc(first).getUTCDay()), result=[];
  for(let d=start; d.slice(0,7)<=month; d=offset(d,7))
    result.push(Array.from({length:7},(_,i)=>offset(d,i)));
  return result;
}
export function shiftMonth(month, step) {
  const date=utc(month+'-01');
  date.setUTCMonth(date.getUTCMonth()+step);
  return date.toISOString().slice(0,7);
}
export const blank = () => ({kind:'travel',location:'',custom:'',remark:'',legs:[],rate:'auto',amount:''});
export const emptyLeg = () => ({mode:'train',number:'',vehicle:'C',from:'',to:'',left:'',arrived:'',arrival:''});
export const vehicleName = l => ({road:'RD',trolley:'Trolley'})[l.mode] || l.number;
export const dayLabel = d => d.kind==='other'?d.custom:d.kind==='nh'?'NH':labels[d.kind];
export const purpose = d => d.remark || d.progress || (d.kind==='travel'?'':dayLabel(d));
const minutes = time => Number(time.slice(0,2))*60+Number(time.slice(3));
export function duration(date, legs) {
  if (!legs.length) return null;
  let end=0;
  for (const l of legs) {
    if(!l.left || !l.arrived) return null;
    let start=minutes(l.left);
    const days=l.arrival?distance(date,l.arrival):l.offset||Number(l.arrived<l.left);
    const rollover=Math.max(0,Math.ceil((end-start)/1440));
    end=minutes(l.arrived)+(days+rollover)*1440;
  }
  return end-minutes(legs[0].left);
}
export const ratePoints=minutes=>minutes===null?0:minutes<=360?0.3:minutes<=720?0.7:1;
export function rates(date,entry) {
  const auto=entry.rate==='auto';
  const points=auto?(entry.kind==='travel'?ratePoints(duration(date,entry.legs)):0):Number(entry.amount);
  const enhanced=(auto?entry.autoRate:entry.rate)==='enhanced';
  return {ordinary:enhanced?0:points,enhanced:enhanced?points:0};
}
export const decimal = n => n.toFixed(4).replace(/(\.\d\d)0?0?$/,'$1').replace(/(\.\d{3})0$/,'$1');
const validDate = d => typeof d==='string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(d) && isFinite(+utc(d)) && offset(d,0)===d;
const validTime = t => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const has = (obj,key) => typeof key==='string' && Object.hasOwn(obj,key);
const str = (s,n=120) => typeof s==='string' && s.length<=n;
export function validateDay(date,d) {
  if(d?.progress!==undefined&&!str(d.progress,600)) throw Error('Invalid Daily Progress.');
  if(d?.reports!==undefined&&!str(d.reports,120)) throw Error('Invalid reports submitted.');
  if(!validDate(date)||!d||!has(labels,d.kind)||!str(d.remark,600)||!str(d.custom)||!str(d.location)||
    !Array.isArray(d.legs)||d.legs.length>12||!['auto','ordinary','enhanced'].includes(d.rate)||!str(d.amount,10))
    throw Error('Invalid entry for '+date);
  if(d.kind==='hq'&&!d.location.trim()) throw Error('Enter the HQ location.');
  if(d.kind==='other'&&!d.custom.trim()) throw Error('Enter a day type.');
  if(d.kind!=='travel'&&d.legs.length) throw Error('Only travel days can have movements.');
  if(!['travel','other'].includes(d.kind)&&d.rate!=='auto') throw Error('This day type has no TA.');
  if(d.rate!=='auto'&&!/^(?:\d{1,3}(?:\.\d{1,4})?|\.\d{1,4})$/.test(d.amount))
    throw Error('Enter rate days from 0 to 999.9999, using up to four decimal places.');
  if(d.kind==='travel'&&!d.legs.length&&!d.remark.trim()&&!d.progress&&!d.reports?.trim()&&d.rate==='auto')
    throw Error('Enter a diary remark or add a movement.');
  if(d.autoRate!==undefined&&(d.rate!=='auto'||d.autoRate!=='enhanced'||d.kind!=='travel'))
    throw Error('Invalid automatic rate.');
  for(const l of d.legs) {
    if(l?.offset!==undefined&&(!Number.isInteger(l.offset)||l.offset<0||l.offset>8)) throw Error('Invalid train day offset.');
    if(l?.running!==undefined&&!str(l.running,300)||l?.source!==undefined&&!str(l.source,40)) throw Error('Invalid train details.');
    if(!l||!has(modes,l.mode)||!str(l.from,100)||!str(l.to,100)||!str(l.number,20)||!str(l.vehicle,40)||
      !l.from.trim()||!l.to.trim()||!vehicleName(l).trim()||!l.vehicle.trim()||
      !str(l.left,5)||!str(l.arrived,5)||!validTime(l.left)||!validTime(l.arrived)||!str(l.arrival,10))
      throw Error('Complete each movement, including stations, vehicle and times.');
    if(l.arrival&&(!validDate(l.arrival)||l.arrival<=date))
      throw Error('Choose an arrival date after the departure date.');
  }
}
export const emptyBook = () => ({format:'sr-diary-v1',records:{}});
export function privateTrains(book) {
  return Object.entries(book.records).filter(([k,r])=>k.startsWith('train:')&&r.value).map(([,r])=>r.value);
}
export const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export function validateTrain(key,t) {
  if(!t||key!=='train:'+t.number||!str(t.number,5)||!/^\d{5}$/.test(t.number)||!str(t.name,100)||!t.name.trim())
    throw Error('Enter a five-digit train number and a train name.');
  if(!str(t.running_days,40)||!t.running_days.split(', ').every(day=>weekdays.includes(day)||day==='Daily'))
    throw Error('Choose at least one running day.');
  if(!Array.isArray(t.route)||t.route.length<2||t.route.length>250) throw Error('Enter between 2 and 250 stops.');
  let previous=-1;
  t.route.forEach((s,i)=>{
    const label='Stop '+(i+1);
    if(!s||s.sequence!==i+1||!str(s.name,100)||!s.name.trim()||!str(s.code,10)||!/^[A-Z0-9]{1,10}$/.test(s.code))
      throw Error(label+' needs a station code and name.');
    for(const field of ['arrival','departure']) {
      const day=s[field+'_day'], time=s[field];
      if(!Number.isInteger(day)||day<1||day>9||(!i&&day!==1)||s.departure_day<s.arrival_day)
        throw Error(label+' has an invalid journey day.');
      if(field==='arrival'?!i:i===t.route.length-1) {
        if(time!==null) throw Error(label+' has an unexpected time.');
        continue;
      }
      if(!str(time,5)||!validTime(time)) throw Error(label+' needs a valid '+field+' time.');
      const stamp=day*1440+Number(time.slice(0,2))*60+Number(time.slice(3));
      if(stamp<previous||(field==='arrival'&&stamp===previous)) throw Error(label+' is out of order. Check the time and journey day.');
      previous=stamp;
    }
  });
}
export function parseBook(raw) {
  const data=JSON.parse(raw);
  if(data?.format!=='sr-diary-v1'||!data.records||typeof data.records!=='object'||Array.isArray(data.records))
    throw Error('Choose a TA & Diary backup file.');
  for(const [k,r] of Object.entries(data.records)) {
    if((k!=='profile'&&!/^train:\d{5}$/.test(k)&&!validDate(k))||!r||!str(r.rev,48)||!r.rev||!Array.isArray(r.history)||
        !r.history.every(x=>str(x,48))||!str(r.updated,32)||!isFinite(Date.parse(r.updated)))
      throw Error('Invalid backup record.');
    if(r.value===null) continue;
    if(k==='profile') {
      if(!r.value||!Object.keys(fields).every(f=>str(r.value[f]))) throw Error('Invalid profile.');
      if(r.value.rate!==undefined&&!['ordinary','enhanced'].includes(r.value.rate)) throw Error('Invalid profile rate.');
      if(r.value.alias!==undefined&&!str(r.value.alias,60)) throw Error('Invalid profile name.');
      if(r.value.railway!==undefined&&!has(railways,r.value.railway)) throw Error('Invalid railway header.');
    } else if(k.startsWith('train:')) validateTrain(k,r.value);
    else validateDay(k,r.value);
  }
  return data;
}
function revision(value,parents) {
  const history=[...new Set(parents.filter(Boolean).flatMap(r=>[...r.history,r.rev]))];
  return {value,history,rev:crypto.randomUUID(),updated:new Date().toISOString()};
}
export function edit(book,key,value) {
  const next=structuredClone(book);
  next.records[key]=revision(value,[book.records[key]]);
  return next;
}
// A revision includes the edits it supersedes. Clocks never decide which copy wins.
export function merge(local,remote,choices={}) {
  const next=structuredClone(local), conflicts=[];
  for(const [k,b] of Object.entries(remote.records)) {
    const a=local.records[k];
    if(!a||b.history.includes(a.rev)) next.records[k]=b;
    else if(a.rev!==b.rev&&!a.history.includes(b.rev)) {
      if(!choices[k]&&JSON.stringify(a.value)!==JSON.stringify(b.value)) conflicts.push(k);
      else next.records[k]=revision((choices[k]==='remote'?b:a).value,[a,b]);
    }
  }
  return {next,conflicts};
}
// Drive sync resolves whole diary dates. File imports, profiles and trains
// keep their existing revision-based conflict handling.
export function mergeDrive(local,remote,choices={}) {
  const other=emptyBook();
  for(const [key,record] of Object.entries(remote.records)) {
    if(!validDate(key)) other.records[key]=record;
  }
  const {next,conflicts}=merge(local,other,choices);
  const dates={added:[],replaced:[],restored:[]};
  const keys=new Set([...Object.keys(local.records),...Object.keys(remote.records)]);
  for(const date of [...keys].filter(validDate).sort()) {
    const device=local.records[date], drive=remote.records[date];
    const same=JSON.stringify(device?.value??null)===JSON.stringify(drive?.value??null);
    if(!same) {
      if(!device?.value) dates.restored.push(date);
      else if(!drive?.value) dates.added.push(date);
      else dates.replaced.push(date);
    }
    // A cleared date has a null value. Never use it to erase a populated day.
    const chosen=device?.value?device:drive||device;
    const otherRecord=chosen===device?drive:device;
    if(!otherRecord||chosen.rev===otherRecord.rev||chosen.history.includes(otherRecord.rev))
      next.records[date]=chosen;
    else if(same&&otherRecord.history.includes(chosen.rev))
      next.records[date]=otherRecord;
    else
      next.records[date]=revision(chosen.value,[device,drive]);
  }
  return {next,conflicts,dates};
}
export function entries(book) {
  return Object.fromEntries(Object.entries(book.records).filter(([k,r])=>validDate(k)&&r.value).map(([k,r])=>[k,r.value]));
}
export function report(book,month) {
  const saved=entries(book), calendar=weeks(month);
  const days=Object.fromEntries(calendar.flat().map(date=>{
    const d=saved[date]||blank();
    return [date,{...d,date,legs:[],...rates(date,d),text:purpose(d),saved:!!saved[date]}];
  }));
  for(const [date,d] of Object.entries(saved).sort(([a],[b])=>a.localeCompare(b))) {
    for(const leg of d.legs) {
      const last=leg.arrival||date;
      const shared=leg.arrival?Object.keys(saved).filter(k=>k>=date&&k<=last).sort().map(k=>saved[k].remark).find(Boolean):'';
      for(const [key,row] of Object.entries(days)) {
        if(key<date||key>last) continue;
        row.legs.push({...leg,from:key===date?leg.from:'–',left:key===date?leg.left:'–',
          to:key===last?leg.to:'–',arrived:key===last?leg.arrived:'–'});
        if(!row.remark&&shared) row.text=shared;
      }
    }
  }
  const claims=Object.values(days).filter(d=>d.date.startsWith(month)&&
    (d.legs.length||d.ordinary||d.enhanced||(d.saved&&d.kind==='travel'&&(d.remark||d.rate!=='auto'))));
  const total=key=>Math.round(claims.reduce((s,d)=>s+d[key],0)*10000)/10000;
  return {month,profile:book.records.profile?.value||{},calendar:calendar.map(w=>w.map(k=>days[k])),
    claims,ordinary:total('ordinary'),enhanced:total('enhanced')};
}
