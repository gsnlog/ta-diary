import {pad,today,offset,distance,fmt,monthTitle,weeks,shiftMonth,labels,modes,fields,blank,emptyLeg,vehicleName,
  dayLabel,purpose,duration,rates,decimal,validateDay,emptyBook,parseBook,edit,entries,report} from './model.js';
import {printReport,excelReport} from './reports.js';
import {backup} from './backup.js';

const $=s=>document.querySelector(s);
const app=$('#app'), modal=$('#modal');
const prefix='ta-diary:'+new URL('.',location.href).pathname;
const key=prefix+'records', draftKey=prefix+'draft';
let book,original,month=today().slice(0,7),view='diary',week=0,active=today(),dirty=false;
let draft,clipboard,trains=[],installEvent,timer,ready=false;
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>`<i class="bi bi-${name}" aria-hidden="true"></i>`;
const button=(a,i,label='',cls='',attrs='')=>`<button type="button" class="${cls}" data-action="${a}" ${attrs}>${i?icon(i):''}${label}</button>`;
const select=(options,value)=>Object.entries(options).map(([id,name])=>`<option value="${e(id)}" ${value===id?'selected':''}>${e(name)}</option>`).join('');
const short=date=>fmt(date,{day:'2-digit',month:'short'});
const saved=date=>book.records[date]?.value;
const profile=()=>saved('profile')||{};
const span=w=>short(w[0])+' – '+short(w[6]);
const safeDate=m=>/^(19[1-9]\d|20\d\d|21[0-8]\d)-(0[1-9]|1[0-2])$/.test(m);
function notify(message) {
  clearTimeout(timer);
  $('#notice').textContent=message;
  timer=setTimeout(()=>$('#notice').textContent='',4000);
}
function popup(title,html) {
  modal.innerHTML=`<header><h2 id="dialogTitle">${title}</h2>${button('close','x-lg','','plain','aria-label="Close"')}</header>
    <div class="inside">${html}</div>`;
  modal.showModal();
  modal.scrollTop=0;
}
function commit(next) {
  if(localStorage.getItem(key)!==original) throw Error('Records changed in another window. Reload before saving.');
  const raw=JSON.stringify(next);
  parseBook(raw);
  localStorage.setItem(key,raw);
  original=raw;
  book=next;
  navigator.storage?.persist?.().catch(()=>{});
}
function fresh(date) {
  active=date;
  draft=structuredClone(saved(date)||blank());
  if(!saved(date)) draft.legs.push(emptyLeg());
  dirty=false;
}
function changeMonth(value,date) {
  if(!safeDate(value)) throw Error('Choose a month between 1910 and 2189.');
  month=value;
  const target=date||(today().startsWith(month)?today():month+'-01');
  week=weeks(month).findIndex(w=>w.includes(target));
  fresh(target);
}
function discard() {
  if(!dirty) return true;
  if(!confirm('Discard unsaved changes for '+fmt(active)+'?')) return false;
  localStorage.removeItem(draftKey);
  fresh(active);
  return true;
}
function render() {
  const ta=view==='ta', data=report(book,month), list=entries(book);
  const monthDays=Object.keys(list).filter(d=>d.startsWith(month));
  const moves=monthDays.reduce((n,d)=>n+list[d].legs.length,0);
  const stats=ta?[['Ordinary days',decimal(data.ordinary),'calendar-check'],['Enhanced days',decimal(data.enhanced),'stars']]:
    [['Days recorded',monthDays.length+'<small> / '+Number(offset(shiftMonth(month,1)+'-01',-1).slice(-2))+'</small>','journal-check'],['Travel legs',moves,'signpost-split']];
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.action===view?'page':'false'));
  app.innerHTML=`<section class="card overview">
    <div class="heading">
      <div class="formMark">${ta?'A31':'G.54'}<small>SR</small></div>
      <div><div class="kicker">Southern Railway · ${ta?'Travelling allowance':'Operations record'}</div>
      <h1>${ta?'TA Journal':'Weekly Diary'}</h1></div>
      <div class="stats">${stats.map(([label,value,i])=>`<div>${icon(i)}<div>${label}<strong>${value}</strong></div></div>`).join('')}</div>
    </div>
    <div class="toolbar">
      <div class="period">
        ${button('prev','chevron-left','','plain','aria-label="Previous month"')}
        <label>${icon('calendar3')}${monthTitle(month)}<input type="month" min="1910-01" max="2189-12" aria-label="Month" value="${month}"></label>
        ${button('next','chevron-right','','plain','aria-label="Next month"')}
      </div>
      ${button('today','','Today','today')}
      <div class="exports">${button('excel','file-earmark-excel','Export Excel','excel')}${button('print','file-earmark-pdf','Print / PDF','pdf')}</div>
    </div>
  </section>
  <div class="workspace">
    <aside>${ta?'':weekNav(data.calendar)}
      <section class="card links">
      <h3>Tools</h3>${button('profile','person-badge','TA profile','plain')}
      ${button('timetable','train-front','Timetables','plain')}
      ${button('rules','info-circle','TA rules','plain')}</section>
    </aside>
    ${ta?journal(data):diary(data.calendar[week])}
  </div>
  <footer>${icon('device-ssd')} Saved on this device <span>·</span> <span id="offline">${ready?'Available offline':'Local storage'}</span></footer>`;
  if(!ta && active) drawEditor();
}
function weekNav(calendar) {
  return `<section class="card weeks"><h3>Weeks</h3><div>${calendar.map((w,i)=>`
    <button type="button" class="plain" data-action="week" data-week="${i}" aria-current="${i===week}">
    <b>${pad(i+1)}</b><span>${span(w.map(d=>d.date))}</span><small>${w[0].date.slice(-2)}–${w[6].date.slice(-2)}</small>${w.every(d=>d.saved)?icon('check-circle-fill'):i===week?icon('chevron-right'):''}</button>`).join('')}</div></section>`;
}
function diary(w) {
  const done=w.filter(d=>d.saved).length;
  return `<section class="card days">
    <header class="sectionHead"><div><div class="kicker">Week ${pad(week+1)} · Sunday – Saturday</div>
      <h2>Week ending ${fmt(w[6].date)}</h2></div>
      <div class="progress">${done} of 7 days<progress max="7" value="${done}"></progress></div>
    </header>
    ${w.map(d=>{
      const date=d.date,open=date===active, now=date===today();
      const route=d.legs.map(l=>l.from+' → '+l.to).join(' · ');
      return `<article class="${open?'open':''}" id="d${date}">
        <button type="button" class="day plain" aria-expanded="${open}" data-action="day" data-date="${date}">
          <span class="date">${date.slice(-2)}<small>${fmt(date,{month:'short'})}</small></span>
          <span class="weekday">${fmt(date,{weekday:'long'})}${now?'<em>Today</em>':''}</span>
          <span class="summary">${d.saved?icon('check-circle-fill')+' '+e([route||dayLabel(d),d.remark].filter(Boolean).join(' · ')):route?e(route):open?'':'No entry'}</span>
          ${!open&&d.ordinary+d.enhanced?`<span class="pill">${decimal(d.ordinary+d.enhanced)} ${d.enhanced?'enh.':'ord.'}</span>`:''}
          ${icon(open?'chevron-up':d.saved?'pencil':'plus-lg')}
        </button>
        ${open?'<form id="editor"></form>':''}</article>`;
    }).join('')}</section>`;
}
function journal(data) {
  const p=profile();
  return `<section class="card journal"><header class="sectionHead"><div><div class="kicker">Monthly claim</div>
    <h2>${monthTitle(month)}</h2></div>${button('profile','person-badge',e(p.name||'Set up profile'))}</header>
    ${data.claims.length?`<div class="scroll"><table><thead><tr><th>Date</th><th>Movement &amp; purpose</th><th>Ordinary</th><th>Enhanced</th><th></th></tr></thead><tbody>
    ${data.claims.map(d=>`<tr><td>${short(d.date)}</td><td>${d.legs.map(l=>`<b>${e(vehicleName(l))}</b> ${e(l.from)} ${l.left} → ${e(l.to)} ${l.arrived}<br>`).join('')}${e(d.text)}</td>
      <td>${d.ordinary?decimal(d.ordinary):'–'}</td><td>${d.enhanced?decimal(d.enhanced):'–'}</td><td>${button('edit','pencil','','plain',`data-date="${d.date}" aria-label="Edit ${d.date}"`)}</td></tr>`).join('')}
      <tr><th colspan="2">Total days</th><th>${decimal(data.ordinary)}</th><th>${decimal(data.enhanced)}</th><th></th></tr></tbody></table></div>`:
      `<div class="empty">${icon('receipt')}<h2>No claims for ${monthTitle(month)}</h2><p>Save travel or rate days in Weekly Diary to build this journal.</p>${button('diary','journal-text','Open diary','primary')}</div>`}</section>`;
}
function input(name,label,value,attrs='') {
  return `<label>${label}<input name="${name}" value="${e(value)}" ${attrs}></label>`;
}
function legRow(l,i) {
  const train=l.mode==='train',other=l.mode==='other',multi=!!l.arrival;
  return `<div class="leg" data-index="${i}">
    <div class="grid">
    <label>Mode<select name="mode">${select(modes,l.mode)}</select></label>
    ${input('number',train?'Train no.':'Transport',vehicleName(l),train?'maxlength="20" placeholder="Train no." list="trains"':other?'maxlength="20"':'disabled')}
    ${train?`<label>Vehicle<select name="vehicle">${select({C:'C',Engine:'Engine'},l.vehicle)}</select></label>`:input('vehicle','Vehicle',l.vehicle,other?'maxlength="40"':'disabled')}
    ${input('from','From',l.from,`maxlength="100" placeholder="Station" list="stops${i}"`)}
    ${input('to','To',l.to,`maxlength="100" placeholder="Station" list="stops${i}"`)}
    ${input('left','Time left',l.left,'type="time"')}
    ${input('arrived','Arrived',l.arrived,'type="time"')}
    ${button('remove','trash3','','plain danger',`aria-label="Remove movement ${i+1}"`)}
    </div>
    <div class="legMore"><label><input name="multi" type="checkbox" ${multi?'checked':''}> Multi-day</label>
      ${multi?input('arrival','Arrival date',l.arrival,`type="date" required min="${offset(active,1)}" max="2199-12-31"`):''}
      <small class="trainNote"></small><datalist id="stops${i}"></datalist></div>
    </div>`;
}
function drawEditor() {
  const d=draft,travel=d.kind==='travel',eligible=travel||d.kind==='other';
  $('#editor').innerHTML=`<div class="options">
    <label>Day type<select name="kind">${select(labels,d.kind)}</select></label>
    ${d.kind==='hq'?input('location','HQ location',d.location,'maxlength="120" required'):''}
    ${d.kind==='other'?input('custom','Custom day type',d.custom,'maxlength="120" required'):''}
    ${eligible?`<label>TA rate<select name="rate">${select({auto:travel?'Ordinary · Auto':'No TA',ordinary:'Ordinary · Manual',enhanced:'Enhanced'},d.rate)}</select></label>
    ${d.rate!=='auto'?input('amount','Rate days',d.amount,'inputmode="decimal" maxlength="8" required placeholder="0.00"'):'<output id="calc"></output>'}`:'<small>No TA for this day type</small>'}
    </div>
    ${travel?`<div class="movements">
    <div class="rowTitle"><strong>${icon('signpost-split')} Movements</strong>
      ${button('copy','copy','Copy','plain','title="Copy movements" '+(d.legs.length?'':'disabled'))}
      ${button('paste','clipboard','Paste','plain',clipboard?'':'disabled')}
    </div>
    <datalist id="trains">${trains.map(t=>`<option value="${t.number}">${e(t.name)}</option>`).join('')}</datalist>
    ${d.legs.map(legRow).join('')}
    ${button('add','plus-lg','Add movement','plain add',d.legs.length>=12?'disabled':'')}</div>`:''}
    <label class="remark">Diary remark<textarea maxlength="600" name="remark" rows="2" placeholder="Work done or purpose of journey">${e(d.remark)}</textarea></label>
    <div class="saveRow">${saved(active)?button('delete','trash3','Delete','plain danger'):''}<small id="hint" role="status"></small>
    ${button('cancel','','Cancel','plain')}<button class="primary" type="submit">${icon('floppy')}Save day</button></div>`;
  document.querySelectorAll('.leg').forEach(el=>schedule(el));
  calculate();
}
function schedule(row,changed) {
  const l=draft.legs[row.dataset.index];
  if(l.mode!=='train') return;
  const train=trains.find(t=>t.number===l.number);
  row.querySelector('.trainNote').textContent=train?train.name+' · '+train.running_days:l.number.length>=5?'No local match. Enter timings manually.':'';
  row.querySelector('datalist').innerHTML=train?train.route.map(s=>`<option value="${e(s.code)}">${e(s.name)}</option>`).join(''):'';
  if(!train||!['number','from','to'].includes(changed)) return;
  const find=s=>train.route.find(t=>t.code===s.trim().toUpperCase());
  const a=find(l.from),b=find(l.to);
  if(a&&b&&train.route.indexOf(b)<=train.route.indexOf(a)) {
    row.querySelector('.trainNote').textContent='Check station order for this train.';
    return;
  }
  if(a&&changed!=='to') row.querySelector('[name=left]').value=l.left=a.departure||a.arrival||'';
  if(b&&changed!=='from') row.querySelector('[name=arrived]').value=l.arrived=b.arrival||b.departure||'';
  if(a&&b&&b.arrival_day>a.departure_day) {
    l.arrival=offset(active,b.arrival_day-a.departure_day);
    drawEditor();
  }
}
function calculate() {
  if($('#calc')) {
    const elapsed=duration(active,draft.legs);
    $('#calc').textContent=elapsed===null?'':`${Math.floor(elapsed/60)}h ${pad(elapsed%60)}m · ${decimal(rates(active,draft).ordinary)} days`;
  }
  $('#hint').textContent=dirty?'Unsaved changes':'';
}
function changed(redraw=false) {
  dirty=true;
  if(redraw) drawEditor(); else calculate();
  try {localStorage.setItem(draftKey,JSON.stringify({active,draft,rev:book.records[active]?.rev}));}
  catch {$('#hint').textContent='Draft storage full. Back up your records.';}
}
function modify(target) {
  const {name,value}=target,row=target.closest('.leg');
  let redraw=false;
  if(row) {
    const l=draft.legs[row.dataset.index];
    if(name==='mode') {
      Object.assign(l,{mode:value,number:'',vehicle:{train:'C',trolley:'Tly',road:'-',other:''}[value]});
      redraw=true;
    } else if(name==='multi') {
      l.arrival=target.checked?offset(active,1):'';
      redraw=true;
    } else {
      l[name]=value;
      schedule(row,name);
    }
  } else {
    draft[name]=value;
    if(name==='kind') {
      if(value==='hq'&&!draft.location) draft.location=profile().hq||'';
      if(value==='travel'&&!draft.legs.length) draft.legs.push(emptyLeg());
      redraw=true;
    }
    if(name==='rate') redraw=true;
  }
  changed(redraw);
}
function storeDay(remove=false) {
  let d=structuredClone(draft);
  if(!remove) {
    d.remark=d.remark.trim();
    if(d.kind!=='travel') {
      if(saved(active)?.legs.length&&!confirm('This day type removes the saved movements. Continue?')) return;
      d.legs=[];
    }
    else d.legs=d.legs.filter(l=>l.mode!=='train'||l.number||l.from||l.to||l.arrival||l.left||l.arrived);
    if(!['travel','other'].includes(d.kind)) d.rate='auto';
    if(d.rate==='auto') d.amount='';
    if(d.kind!=='hq') d.location='';
    if(d.kind!=='other') d.custom='';
    validateDay(active,d);
    if(d.legs.some(l=>!l.arrival&&l.left>l.arrived)) {
      if(!confirm('Arrival is earlier than departure. Record it on the following date?')) return;
      d.legs.forEach(l=>{if(!l.arrival&&l.left>l.arrived) l.arrival=offset(active,1);});
    }
  }
  commit(edit(book,active,remove?null:d));
  localStorage.removeItem(draftKey);
  dirty=false;
  active=null;
  render();
  notify(remove?'Entry removed':'Day saved on this device');
}

function showTimetable() {
  popup('Train timetables',`<p>Offline 2026 catalogue · ${trains.length} trains · selected stops only. Verify timings before claiming.</p>
    <label>Train number or route<input id="search" type="search" placeholder="Search trains"></label><div id="routes"></div>`);
  const filter=()=>{
    const q=$('#search').value.toLowerCase();
    $('#routes').innerHTML=trains.filter(t=>(t.number+' '+t.name+' '+t.route.map(s=>s.code).join(' ')).toLowerCase().includes(q)).map(t=>`
      <details><summary>${t.number} · ${e(t.name)}</summary><p>${e(t.running_days)}</p>
      <table><thead><tr><th>Stop</th><th>Arrives</th><th>Leaves</th></tr></thead>
      <tbody>${t.route.map(s=>`<tr><td>${e(s.code)} · ${e(s.name)}</td><td>${s.arrival||'–'}</td><td>${s.departure||'–'}</td></tr>`).join('')}</tbody></table></details>`).join('')||'<p>No matching trains.</p>';
  };
  filter();
  $('#search').oninput=filter;
}
function showProfile() {
  popup('TA profile',`<p>These details appear on your reports and in backups.</p><form id="profile"><div class="profileFields">
    ${Object.entries(fields).map(([id,label])=>input(id,label,profile()[id]||'','maxlength="120"')).join('')}</div>
    <div class="saveRow">${button('close','','Cancel','plain')}<button class="primary">Save profile</button></div></form>`);
}
function focusDay() {
  if(!active) return;
  const el=$('#d'+active);
  if(el.getBoundingClientRect().bottom>innerHeight||el.getBoundingClientRect().top<0) el.scrollIntoView({block:'start'});
}
async function act(b) {
  const {action,date}=b.dataset;
  if(action==='close') return modal.close();
  if(action==='profile') return showProfile();
  if(action==='rules') return popup('TA rules',`<p>Ordinary rate days use elapsed time from the first departure to the final arrival, including stops.</p>
    <table><tr><th>Elapsed time</th><th>Ordinary days</th></tr><tr><td>Up to 6 hours</td><td>0.30</td></tr><tr><td>Over 6 to 12 hours</td><td>0.70</td></tr><tr><td>Over 12 hours</td><td>1.00</td></tr></table>
    <p>Choose manual ordinary or enhanced days to override the calculation. Only one rate applies per date. Rest, NH, leave and HQ receive zero TA.</p>
    <p>For multi-day travel, the automatic rate is assigned to the departure date. Add manual rates on subsequent dates if required. Check your entitlement before submitting.</p>`);
  if(action==='timetable') return showTimetable();
  if(action==='install') {
    if(installEvent) {
      await installEvent.prompt();
      installEvent=null;
    } else popup('Install TA &amp; Diary',`<p><b>Android or PC</b> · In Chrome or Edge, open the browser menu and choose Install app or Add to Home screen.</p>
      <p><b>iPhone or iPad</b> · Open in Safari, tap Share, then Add to Home Screen.</p><p>${ready?'This copy is available offline.':'Finish loading online over HTTPS or localhost for offline use.'} Back up your records before switching browsers or installing in a separate storage space.</p>`);
    return;
  }
  if(action==='backup') {
    if(dirty) return notify('Save or cancel the current day before backup or sync.');
    return backup({popup,modal,notify,book,commit:next=>{commit(next);if(active) fresh(active);render();},prefix,e});
  }
  if(action==='print'||action==='excel') {
    if(dirty) return notify('Save or cancel your changes before exporting.');
    const data=report(book,month);
    if(action==='print') await printReport(data,view);
    else await excelReport(data,view);
    return;
  }
  if(action==='add') {draft.legs.push(emptyLeg()); changed(true);return;}
  if(action==='copy') {
    clipboard={date:active,legs:structuredClone(draft.legs)};
    $('[data-action=paste]').disabled=false;
    return notify('Movements copied');
  }
  if(action==='paste') {
    const existing=draft.legs.filter(l=>JSON.stringify(l)!==JSON.stringify(emptyLeg()));
    if(existing.length+clipboard.legs.length>12) return notify('Each day can have up to 12 movements.');
    draft.legs=existing.concat(clipboard.legs.map(l=>({...l,arrival:l.arrival?offset(active,distance(clipboard.date,l.arrival)):''})));
    changed(true);return;
  }
  if(action==='remove') {
    draft.legs.splice(Number(b.closest('.leg').dataset.index),1);
    changed(true);return;
  }
  if(action==='delete') {
    if(confirm('Delete the saved entry for '+fmt(active)+'?')) storeDay(true);
    return;
  }
  if(!discard()) return;
  switch(action) {
    case 'ta': case 'diary': view=action;break;
    case 'edit': view='diary';changeMonth(month,date);break;
    case 'prev': case 'next': changeMonth(shiftMonth(month,action==='prev'?-1:1));break;
    case 'today': changeMonth(today().slice(0,7));break;
    case 'week': week=Number(b.dataset.week);active=null;break;
    case 'cancel': active=null;localStorage.removeItem(draftKey);break;
    case 'day': if(active===date) active=null;else fresh(date);break;
    default:return;
  }
  render();
  if(['day','edit','today'].includes(action)) focusDay();
}
function error(err) {
  const message=err.name==='QuotaExceededError'?'Storage full. Download a backup before making more changes.':err.message;
  if($('#hint')&&dirty) $('#hint').textContent=message;
  else notify(message);
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-action]');
  if(b) act(b).catch(error);
});
app.addEventListener('input',ev=>{
  if(ev.target.closest('#editor')) modify(ev.target);
});
app.addEventListener('change',ev=>{
  if(ev.target.type==='month') {
    if(!safeDate(ev.target.value)||!discard()) {ev.target.value=month;return;}
    changeMonth(ev.target.value);render();
  }
});
document.addEventListener('submit',ev=>{
  ev.preventDefault();
  try {
    if(ev.target.id==='editor') storeDay();
    if(ev.target.id==='profile') {
      commit(edit(book,'profile',Object.fromEntries(new FormData(ev.target))));
      modal.close();render();notify('Profile saved');
    }
  } catch(err) {error(err);}
});
window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue=true;}});
window.addEventListener('storage',ev=>{
  if(ev.key!==key) return;
  if(dirty) notify('Another window changed this diary. Reload before saving.');
  else location.reload();
});
window.addEventListener('beforeinstallprompt',ev=>{ev.preventDefault();installEvent=ev;});
window.addEventListener('appinstalled',()=>{$('[data-action=install]').hidden=true;});
async function start() {
  try {
    original=localStorage.getItem(key);
    book=original===null?emptyBook():parseBook(original);
    changeMonth(month);
    const raw=localStorage.getItem(draftKey);
    if(raw) {
      const {active:date,draft:value,rev}=JSON.parse(raw);
      if(confirm('Restore the unsaved draft for '+fmt(date)+'?'+(book.records[date]?.rev!==rev?' The saved entry has changed. Review before saving.':''))) {
        changeMonth(date.slice(0,7),date);draft=value;dirty=true;
      } else localStorage.removeItem(draftKey);
    }
    render();
  } catch(err) {
    app.textContent='Cannot load diary. Check browser storage permissions. '+err.message;
    return;
  }
  if('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
      ready=true;$('#offline').textContent='Available offline';
    }).catch(()=>notify('Offline setup failed. Reopen online to retry.'));
  }
  try {
    trains=(await (await fetch('./trains.json')).json()).trains;
    if(!dirty&&$('#editor')) drawEditor();
  } catch {notify('Timetables unavailable. Enter timings manually.');}
}
start();
