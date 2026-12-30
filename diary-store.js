import {blank,fields,fmt,weeks,validateDay,rates,decimal,edit,vehicleName} from './model.js';

const movement_modes=[
  {value:'train',label:'Train',vehicles:['C','Engine']},
  {value:'road',label:'Road',vehicles:['-'],transport_label:'RD'},
  {value:'trolley',label:'Trolley',vehicles:['Tly'],transport_label:'Trolley'},
  {value:'other',label:'Other',vehicles:[]}
];

export function toDay(date,record,month) {
  const d=record?.value||blank(), r=rates(date,d);
  const work=d.remark||d.progress||'';
  return {
    date,version:record?.rev||'',date_display:date.split('-').reverse().join('-'),
    day_name:fmt(date,{weekday:'long'}),in_claim_month:date.startsWith(month),
    entered_remark:work,progress_text:work,reports:d.reports||'',duty_label:work?'Daily Progress':'Progress missing',
    default_day_type:'travel',day_type:d.legs.some(l=>l.arrival)?'multi_day':d.kind,
    hq_location:d.location,custom_day_label:d.custom,
    ordinary_days:d.rate==='ordinary'?d.amount:r.ordinary?decimal(r.ordinary):'',
    enhanced_days:d.rate==='enhanced'?d.amount:r.enhanced?decimal(r.enhanced):'',
    rate_type:d.rate==='auto'?(d.autoRate||'ordinary'):d.rate,
    ordinary_rate_mode:d.rate==='auto'?'auto':'manual',
    legs:d.legs.map(l=>({
      mode:l.mode,train_number:l.number,transport_label:vehicleName(l),from:l.from,to:l.to,
      vehicle:l.vehicle,left:l.left,arrived:l.arrived,time_source:l.source||'manual',
      departure_date:date,arrival_date:l.arrival,arrival_day:1+(l.offset||0),departure_day:1,
      running_days:l.running||''
    }))
  };
}
export function context(book,month) {
  const p=book.records.profile?.value||{};
  const groups=weeks(month).map(dates=>{
    const days=dates.map(date=>toDay(date,book.records[date],month));
    return {days,start:dates[0],end:dates[6],start_display:fmt(dates[0],{day:'2-digit',month:'short'}),end_display:fmt(dates[6]),
      travel_leg_count:days.reduce((n,d)=>n+d.legs.length,0),progress_count:days.filter(d=>d.progress_text).length};
  });
  const saved=groups.flatMap(w=>w.days).map(d=>book.records[d.date]?.updated).filter(Boolean).sort();
  return {month,weeks:groups,movement_modes,guest:false,
    claim:{headquarters:p.hq||'',rate:p.rate},operator:{name:[p.name,p.designation].filter(Boolean).join(' · ')||'My profile',id:'local'},
    start_display:fmt(groups[0].start),end_display:fmt(groups.at(-1).end),
    summary:{days:groups.length*7,progress_days:groups.reduce((n,w)=>n+w.progress_count,0),travel_legs:groups.reduce((n,w)=>n+w.travel_leg_count,0)},
    last_saved_at:saved.at(-1)};
}
function fail(date,field,message,leg) {
  throw Object.assign(Error(fmt(date)+' · '+message),{date,field,leg});
}
export function fromDay(raw,previous) {
  const date=raw.date, d=blank();
  d.kind=raw.day_type==='multi_day'?'travel':raw.day_type||'travel';
  if(raw.progress) d.progress=raw.progress;
  if(raw.reports) d.reports=raw.reports;
  d.remark=raw.day_remark||'';
  // Preserve older separate values when only movements or reports changed.
  if(previous && d.remark===(previous.remark||previous.progress||'') && d.remark===raw.progress) {
    d.remark=previous.remark;
    if(previous.progress) d.progress=previous.progress;
    else delete d.progress;
  }
  if(d.kind==='hq') {
    d.location=raw.hq_location;
    if(!d.location) fail(date,'hq_location','Enter an HQ location.');
  }
  if(d.kind==='other') {
    d.custom=raw.custom_day_label;
    if(!d.custom) fail(date,'custom_day_label','Enter the custom day type.');
  }
  if(['travel','other'].includes(d.kind)) {
    if(!Object.hasOwn(raw,'ordinary_days')) {
      // Week padding dates do not expose rates. Preserve existing manual days.
      d.rate=previous?.rate||'auto';
      d.amount=previous?.amount||'';
      if(previous?.autoRate&&d.kind==='travel') d.autoRate=previous.autoRate;
    } else {
      const enhanced=raw.enhanced_days,ordinary=raw.ordinary_days;
      if(Number(enhanced)&&Number(ordinary)) fail(date,'ordinary_days','Choose either enhanced or ordinary days.');
      if(raw.ordinary_rate_mode==='auto'&&raw.rate_type==='enhanced'&&d.kind==='travel'&&raw.legs.length) d.autoRate='enhanced';
      else if(enhanced && (!ordinary||Number(enhanced)!==0)) {d.rate='enhanced';d.amount=enhanced;}
      else if(ordinary&&raw.ordinary_rate_mode==='manual') {d.rate='ordinary';d.amount=ordinary;}
    }
  }
  d.legs=raw.legs.map((l,i)=>{
    if(l.multi_day&&(!l.arrival_date||l.arrival_date<=date)) fail(date,'arrival_date','Choose an arrival date after departure.',i);
    const leg={mode:l.mode,number:l.train_number||l.transport_label||'',vehicle:l.vehicle,from:l.from,to:l.to,
      left:l.left,arrived:l.arrived,arrival:l.arrival_date||''};
    if(!leg.number||!leg.vehicle||!leg.from||!leg.to||!leg.left||!leg.arrived)
      fail(date,'movement',`Complete movement ${i+1}, including stations, vehicle and times.`,i);
    if(l.time_source&&l.time_source!=='manual') leg.source=l.time_source;
    if(l.running_days) leg.running=l.running_days;
    if(l.arrival_day>l.departure_day) leg.offset=l.arrival_day-l.departure_day;
    return leg;
  });
  if(d.kind==='travel'&&!d.legs.length&&!d.remark&&!d.progress&&!d.reports&&d.rate==='auto') return null;
  try {validateDay(date,d);}
  catch(err){fail(date,d.rate==='enhanced'?'enhanced_days':'ordinary_days',err.message);}
  return d;
}
export function saveChanges(book,rawDays) {
  let next=book;
  for(const raw of rawDays) {
    const old=book.records[raw.date];
    if((old?.rev||null)!==raw.version) fail(raw.date,'day_type','This date changed. Reload and review your draft.');
    const value=fromDay(raw,old?.value);
    if(JSON.stringify(old?.value||null)!==JSON.stringify(value)) next=edit(next,raw.date,value);
  }
  return next;
}
export function checklist(book,rows) {
  const issues=[],p=book.records.profile?.value||{};
  for(const [key,label] of Object.entries(fields)) {
    if(!p[key]&&key!=='footer') issues.push({code:'profile',message:label+' is missing from the TA profile.'});
  }
  for(const row of rows) {
    const date=row.date;
    try {fromDay(row,book.records[date]?.value);}
    catch(err) {issues.push({date,message:err.message,field:err.field,leg:err.leg});}
    if(!row.progress) issues.push({date,field:'journey_purpose',message:'Daily Progress is missing.'});
    if(row.legs.length&&!row.day_remark&&!row.progress)
      issues.push({date,field:'journey_purpose',message:'Journey purpose is missing.'});
    row.legs.forEach((leg,i)=>{
      const before=row.legs[i-1];
      if(before && before.to && leg.from && before.to.toUpperCase()!==leg.from.toUpperCase())
        issues.push({date,leg:i,message:'Check the connection between movements.'});
      if(before && leg.left && before.arrived>leg.left)
        issues.push({date,leg:i,message:'The next departure is earlier than the previous arrival.'});
      if(leg.left && leg.arrived && leg.arrived<leg.left && !leg.arrival_date)
        issues.push({date,leg:i,message:'Check overnight arrival. Use Multi-day movement for a dated arrival.'});
    });
  }
  return {count:issues.length,issues};
}
