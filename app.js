import {today,fmt,monthTitle,fields,vehicleName,decimal,emptyBook,parseBook,edit,report,railwayCode,railways} from './model.js';
import {renderForm} from './form.js';
import {mountDiary} from './weekly.js';
import {context,checklist,saveChanges,toDay} from './diary-store.js';
import {timetableApi} from './config.js';
import {printReport,excelReport,pdfReport} from './reports.js';
import {backup} from './backup.js';

const $=s=>document.querySelector(s);
const app=$('#app'), modal=$('#modal');
const prefix='ta-diary:'+new URL('.',location.href).pathname;
const key=prefix+'records', draftKey=prefix+'draft';
let book,original,editor,progressElement,trains=[],timetableReady,installEvent,timer,ready=false;
const params=new URLSearchParams(location.search);
let view=params.get('view')==='ta'?'ta':'diary';
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>`<i class="bi bi-${name}" aria-hidden="true"></i>`;
const button=(a,i,label='',cls='',attrs='')=>`<button type="button" class="${cls}" data-action="${a}" ${attrs}>${i?icon(i):''}${label}</button>`;
const short=date=>fmt(date,{day:'2-digit',month:'short'});
const saved=date=>book.records[date]?.value;
const profile=()=>saved('profile')||{};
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

const month=safeDate(params.get('month'))?params.get('month'):today().slice(0,7);
function downloads(current) {
  const controls=['diary','ta'].map(id=>{
    const name=id==='ta'?'TA':'Diary';
    const tag='data-report="'+id+'"';
    return button('excel','file-earmark-excel',name+' Excel','btn btn-outline-success',tag)+
      button('pdf','file-earmark-pdf',name+' PDF','btn btn-outline-primary',tag);
  }).join('');
  const title=current==='ta'?'Print TA journal':'Print weekly diary';
  return '<div class="report-downloads" role="group" aria-label="Download reports">'+controls+'</div>'+
    button('print','printer','','btn btn-outline-secondary','title="'+title+'" aria-label="'+title+'"');
}
window.DesktopUI={toast:notify,notify,setBusy:()=>{},approve:message=>Promise.resolve(confirm(message))};
function showView(next,date) {
  view=next;
  const ta=view==='ta';
  $('#weekly').hidden=ta;
  $('#journal').hidden=!ta;
  if(ta) {
    const data=report(book,month);
    $('#journal').innerHTML=`<section class="weekly-diary-panel weekly-diary-overview">
      <header class="weekly-diary-heading">
        <div class="weekly-diary-title-group"><div class="weekly-diary-form-mark"><span>A31</span><small>SR</small></div>
        <div class="weekly-diary-title"><p class="weekly-diary-kicker">Southern Railway · Travelling allowance</p><h1>TA Journal</h1><p>${monthTitle(month)}</p></div></div>
        <dl class="weekly-diary-summary"><div><dt>Ordinary days</dt><dd>${decimal(data.ordinary)}</dd></div><div><dt>Enhanced days</dt><dd>${decimal(data.enhanced)}</dd></div></dl>
      </header>
      <div class="weekly-diary-toolbar">
        <form class="weekly-diary-filters"><label>Month<input type="month" name="month" required value="${month}"></label><button class="btn btn-outline-primary">Load journal</button></form>
        <div class="weekly-diary-actions">
          ${downloads('ta')}
        </div>
      </div></section>${journal(data)}`;
  } else $('#journal').replaceChildren();
  updateRailway();
  document.querySelectorAll('.bar nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.action===view?'page':'false'));
  if(date) document.querySelector(`[data-day="${date}"]`)?.scrollIntoView({block:'center'});
}
function updateRailway() {
  const code=railwayCode(profile()),name=railways[code].name;
  document.title='TA & Diary · '+name;
  for(const [root,description] of [['#weekly','Operations record'],['#journal','Travelling allowance']]) {
    const kicker=$(root+' .weekly-diary-kicker');
    if(!kicker) continue;
    kicker.textContent=name+' · '+description;
    $(root+' .weekly-diary-form-mark small').textContent=code;
  }
}
function loadMonth(value) {
  if(!safeDate(value)) return notify('Choose a valid month.');
  if(editor.dirty()) return notify('Select Save diary before changing months.');
  const url=new URL(location.href);
  url.hash='';
  url.search=new URLSearchParams({month:value,view});
  location.assign(url.href);
}
async function findTrain(url,signal) {
  const query=new URL(url,location.origin);
  const number=decodeURIComponent(query.pathname.split('/').pop());
  const source=query.searchParams.get('source');
  if(source!=='api') await timetableReady;
  const train=trains.find(t=>t.number===number);
  if(train&&source!=='api') {
    return {route:train.route,timetable:{source:'local',running_days:train.running_days,note:train.note,valid_from:train.valid_from}};
  }
  if(source!=='local'&&timetableApi) {
    const response=await fetch(timetableApi+encodeURIComponent(number),{signal,credentials:'omit'});
    const data=await response.json();
    if(!response.ok||!Array.isArray(data.route)) throw Error('Timetable unavailable.');
    return {route:data.route.map((s,i)=>({...s,sequence:i+1})),timetable:{source:'online',running_days:data.running_days||''}};
  }
  throw Error('No local timetable. Enter stations and times manually.');
}
function response(data,ok=true) {return {ok,json:async()=>data};}
async function request(url,options) {
  try {
    if(url.includes('/trains/')) return response(await findTrain(url,options.signal));
    const {days}=JSON.parse(options.body);
    if(url.endsWith('/readiness')) return response({readiness:checklist(book,days)});
    if(!url.endsWith('/travel')) throw Error('Unknown diary operation.');
    const next=saveChanges(book,days);
    if(next!==book) commit(next);
    return response({diary:context(book,month)});
  } catch(err) {
    return response({error:err.message,date:err.date,field:err.field,leg:err.leg},false);
  }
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
async function showTimetable() {
  await timetableReady;
  if(!trains.length) return notify('Timetables unavailable. Reopen the app online.');
  popup('Train timetables',`<p>${trains.length} trains · ConfirmTkt schedules checked ${fmt(trains[0].checked_on)}. Verify timings for your journey date.</p>
    <label>Train or station<input id="search" type="search" placeholder="Number, name or station code"></label>
    <div class="mt-2"><a href="./timetable.csv" download>Download all schedules (CSV)</a></div><div id="routes"></div>`);
  const filter=()=>{
    const q=$('#search').value.trim().toLowerCase();
    const byCode=trains.some(t=>t.route.some(s=>s.code.toLowerCase()===q));
    const matches=trains.filter(t=>byCode?t.route.some(s=>s.code.toLowerCase()===q):
      t.number.includes(q)||t.name.toLowerCase().includes(q)||t.route.some(s=>s.name.toLowerCase().includes(q)));
    $('#routes').innerHTML=matches.map(t=>`
      <details ${t.number===q?'open':''}><summary>${t.number} · ${e(t.name)}<small>${e(t.route[0].code)} → ${e(t.route.at(-1).code)} · ${t.route.length} stops · ${e(t.running_days)}</small></summary>
      ${t.note?`<p class="schedule-note">${e(t.note)}</p>`:''}
      <p>${t.distance_km} km · ${e(t.travel_time)} h · <a href="${e(t.source_url)}" target="_blank" rel="noopener noreferrer">Schedule</a> · <a href="${e(t.status_url)}" target="_blank" rel="noopener noreferrer">Running status</a></p>
      <table><thead><tr><th>Station</th><th>Arrives</th><th>Leaves</th><th>Day</th><th>km</th></tr></thead>
      <tbody>${t.route.map(s=>`<tr><td><b>${e(s.code)}</b><br>${e(s.name)}</td><td>${s.arrival||'–'}</td><td>${s.departure||'–'}</td><td>${s.arrival_day}</td><td>${s.distance_km}</td></tr>`).join('')}</tbody></table></details>`).join('')||'<p>No matching trains.</p>';
  };
  filter();
  $('#search').oninput=filter;
}

function showProfile() {
  const hints={pay:'Use up to two decimal places.',submitted:'Printed after “Submitted to” on the Weekly Diary.',footer:'Printed Below Diary ( Leave it blank it not needed )'};
  popup('Travelling Allowance Journal',`<p>These details are used in the TA Journal and Weekly Diary for every month.</p>
    <form id="profile"><div class="profile-fields">
    <div class="profile-field-row">
      <label for="taProfile-railway" class="form-label fw-semibold">Railway header</label>
      <select id="taProfile-railway" name="railway" class="form-select" aria-describedby="railwayHint">
        ${Object.entries(railways).map(([key,r])=>`<option value="${key}" ${key===railwayCode(profile())?'selected':''}>${r.name}</option>`).join('')}
      </select>
      <div class="form-text" id="railwayHint">Applies to TA and Diary PDFs, Excel files and printouts.</div>
    </div>
    ${Object.entries(fields).map(([id,label])=>`<div class="profile-field-row">
      <label for="taProfile-${id}" class="form-label fw-semibold">${label}</label>
      <input id="taProfile-${id}" class="form-control" name="${id}" value="${e(profile()[id])}" maxlength="120" ${id==='pay'?'inputmode="decimal"':''}>
      <div class="form-text">${hints[id]||''}</div></div>`).join('')}</div>
    <div class="saveRow">${button('close','','Cancel','plain')}<button class="primary">Save TA details</button></div></form>`);
}
function showProgress(element) {
  progressElement=element;
  popup('Daily Progress · '+fmt(element.dataset.day),`<form id="daily">
    <label>Work done<textarea rows="6" maxlength="600" name="progress">${e(element.querySelector('[name=progress]').value)}</textarea></label>
    <p>Use this text as the default diary remark. A separate diary edit takes priority. Select Save diary to keep the changes.</p>
    <label>Reports submitted (optional)<input name="reports" maxlength="120" placeholder="Report number or description" value="${e(element.querySelector('[name=reports]').value)}"></label>
    <div class="form-text">Appears in the last column of the Weekly Diary.</div>
    <div class="saveRow">${button('close','','Cancel','plain')}<button class="primary">Apply progress</button></div></form>`);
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

  if(action==='progress') return showProgress(b.closest('[data-day]'));
  if(action==='clear') {
    const day=b.closest('[data-day]');
    if(confirm('Clear movements, progress, rates and remarks for '+fmt(day.dataset.day)+'?')) editor.clear(day);
    return;
  }
  if(editor.dirty()) return notify('Select Save diary to keep your changes before continuing.');
  if(action==='backup') return backup({popup,modal,notify:message=>{
    sessionStorage.setItem(prefix+'backupStatus',message);
    location.reload();
  },book,commit:next=>{
    commit(next);
  },prefix,e});
  if(['print','pdf','excel'].includes(action)) {
    const selected=$(view==='ta'?'#journal [name=month]':'#weeklyDiaryMonth');
    if(selected.value!==month) return notify('Load the selected month before exporting.');
    const id=b.dataset.report||view;
    const create={print:printReport,pdf:pdfReport,excel:excelReport}[action];
    b.disabled=true;
    b.setAttribute('aria-busy','true');
    try {await create(report(book,month),id);}
    finally {b.disabled=false;b.removeAttribute('aria-busy');}
    return;
  }
  if(['ta','diary','edit'].includes(action)) {
    showView(action==='ta'?'ta':'diary',date);
    if(!date) window.scrollTo(0,0);
  }
}
document.addEventListener('click',ev=>{
  const link=ev.target.closest('[data-weekly-diary] a[href]');
  if(link&&['#profile','#timetable'].includes(link.getAttribute('href'))) {
    ev.preventDefault();
    act({dataset:{action:link.hash.slice(1)}}).catch(err=>notify(err.message));
    return;
  }
  const b=ev.target.closest('[data-action]');
  if(b) act(b).catch(err=>notify(err.message));
});
document.addEventListener('submit',ev=>{
  ev.preventDefault();
  const f=ev.target;
  try {
    if(f.matches('.weekly-diary-filters')) return loadMonth(f.elements.month.value);
    if(f.id==='daily') {
      progressElement.querySelector('[name=reports]').value=f.elements.reports.value.trim();
      editor.progress(progressElement,f.elements.progress.value.trim());
      modal.close();
    }
    if(f.id==='profile') {
      const p=Object.fromEntries(new FormData(f));
      if(p.pay&&!/^\d+(?:\.\d{1,2})?$/.test(p.pay)) throw Error('Enter numeric pay with up to two decimal places.');
      commit(edit(book,'profile',p));
      $('#weeklyDiaryOperator option').textContent=context(book,month).operator.name;
      editor.profile(p);
      if(view==='ta') showView('ta');
      else updateRailway();
      modal.close();notify('TA details saved');
    }
  } catch(err) {
    if(modal.open) {
      const error=modal.querySelector('[role=alert]')||document.createElement('p');
      error.setAttribute('role','alert');error.textContent=err.message;
      f.querySelector('.saveRow')?.before(error);
    } else notify(err.message);
  }
});
window.addEventListener('storage',ev=>{
  if(ev.key!==key) return;
  if(editor?.dirty()) notify('Another window changed this diary. Reload to review your draft.');
  else location.reload();
});
window.addEventListener('beforeinstallprompt',ev=>{ev.preventDefault();installEvent=ev;});
window.addEventListener('appinstalled',()=>{$('[data-action=install]').hidden=true;});
async function start() {
  try {
    original=localStorage.getItem(key);
    book=original===null?emptyBook():parseBook(original);

    const legacy=localStorage.getItem(draftKey);
    if(legacy) {
      const {active,draft,rev}=JSON.parse(legacy);
      const mk=active.slice(0,7);
      const dest=`weeklyDiaryDraft:v1:${location.pathname}:local:${mk}`;
      if(!localStorage.getItem(dest)) {
        const row=toDay(active,{value:draft,rev},mk);
        localStorage.setItem(dest,JSON.stringify({schema:1,savedAt:Date.now(),days:[{...row,day_remark:draft.remark}]}));
        localStorage.removeItem(draftKey);
      }
    }
    app.innerHTML=`<div id="weekly">${renderForm(context(book,month),e,Boolean(timetableApi),downloads('diary'))}</div>
      <div class="weekly-diary-page" id="journal" hidden></div>
      <footer>${icon('device-ssd')} Saved on this device · <span id="offline">Local storage</span></footer>`;
    editor=mountDiary(context(book,month),request);
    editor.refreshReadiness();
    showView(view);
    const backupStatus=sessionStorage.getItem(prefix+'backupStatus');
    if(backupStatus) {sessionStorage.removeItem(prefix+'backupStatus');notify(backupStatus);}
  } catch(err) {
    app.textContent='Cannot load diary. Check browser storage permissions. '+err.message;
    return;
  }
  if('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
      ready=true;$('#offline').textContent='Available offline';
    }).catch(()=>notify('Offline setup failed. Reopen online to retry.'));
  }
  timetableReady=fetch('./trains.json').then(r=>r.json()).then(data=>{
    trains=data.trains;
  }).catch(()=>notify('Timetables unavailable. Enter timings manually.'));
}
start();
