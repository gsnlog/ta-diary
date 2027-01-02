import {today,fmt,monthTitle,weeks,fields,vehicleName,decimal,emptyBook,parseBook,edit,report,railwayCode,railways} from './model.js';
import {renderForm} from './form.js';
import {mountDiary} from './weekly.js';
import {context,checklist,saveChanges,toDay} from './diary-store.js';
import {printReport,excelReport,pdfReport} from './reports.js';
import {backup} from './backup.js';
import {startTimetables} from './timetable-sync.js';
import {privateTrains} from './model.js';
import {trainEditor} from './private-trains.js';

const $=s=>document.querySelector(s);
const app=$('#app'), modal=$('#modal'), narrow=matchMedia('(max-width:640px)');
import {baseKey,prefix,draftPrefix,account,isCurrent,watchAccount,profileId,profileName,localProfiles,createProfile,switchProfile} from './accounts.js';
const key=prefix+'records', draftKey=prefix+'draft';
let book,original,editor,progressElement,trains=[],timetables,installEvent,timer,ready=false;
const params=new URLSearchParams(location.search);
function currentView() {
  const page=new URL(location.href).searchParams.get('view');
  return ['ta','timetable'].includes(page)?page:'diary';
}
let view=currentView();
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
  $('#menuButton').setAttribute('aria-expanded',String(!!modal.querySelector('.side-menu')));
  if(!modal.open) modal.showModal();
  else modal.querySelector('header button').focus();
  modal.scrollTop=0;
}
modal.addEventListener('close',()=>$('#menuButton').setAttribute('aria-expanded','false'));
modal.addEventListener('click',event=>{
  if(event.target===modal&&modal.querySelector('.side-menu')&&event.clientX>modal.getBoundingClientRect().right) modal.close();
});
narrow.addEventListener('change',()=>{if(modal.open&&modal.querySelector('.side-menu')) modal.close();});
const accessKey=baseKey+'accessibility';
const layoutKey=baseKey+'desktopView';
const viewport=$('meta[name="viewport"]'),mobileViewport=viewport.content;
const desktopWidth=1680;
const desktopViewport='width='+desktopWidth+', minimum-scale=0.1, user-scalable=yes';
let desktopView=false;
try {desktopView=localStorage.getItem(layoutKey)==='1';} catch {}
function applyLayout() {
  // Reset an existing pinch once, then let the browser refit on rotation.
  if(desktopView&&window.visualViewport?.scale>1) {
    viewport.content=desktopViewport+', initial-scale='+document.documentElement.clientWidth/desktopWidth;
    requestAnimationFrame(()=>{if(desktopView) viewport.content=desktopViewport;});
  } else viewport.content=desktopView?desktopViewport:mobileViewport;
  document.documentElement.classList.toggle('desktop-view',desktopView);
  const toggle=$('.bar .view-switch');
  toggle.innerHTML=desktopView?icon('phone')+'Mobile view':icon('display')+'Desktop view';
  toggle.title=desktopView?'Return to mobile view':'Fit the desktop layout to this screen';
}
applyLayout();
const accessChoices=[
  ['contrast','Higher contrast','Darker text and stronger outlines'],
  ['targets','Larger controls','More room to tap buttons and fields'],
  ['motion','Reduce motion','Skip transitions and smooth scrolling'],
  ['links','Underline links','Make text links easier to identify']
];
let access={};
try {access=JSON.parse(localStorage.getItem(accessKey))||{};} catch {}
function applyAccess() {
  const root=document.documentElement;
  const scale=Number(access.scale);
  access.scale=Number.isFinite(scale)&&scale>=50&&scale<=150?scale:100;
  root.style.setProperty('--app-scale',desktopView?1:access.scale/100);
  for(const [key] of accessChoices) root.classList.toggle('access-'+key,access[key]===true);
  root.classList.toggle('enlarged',!desktopView&&access.scale>100);
}
applyAccess();
function showAccess() {
  popup('Accessibility',`<div id="accessibility">
    ${desktopView?'<p>Pinch to zoom in desktop view. Switch to mobile view to use your saved app scale.</p>':''}
    <div ${desktopView?'hidden':''}>
    <div class="scale-head"><label for="uiScale">App scale</label><output for="uiScale" id="scaleValue"></output></div>
    <div class="scale-controls">
      <button type="button" id="scaleDown" aria-label="Decrease scale by 5 percent">${icon('dash-lg')}</button>
      <input type="range" min="50" max="150" step="1" id="uiScale" aria-describedby="scaleHint">
      <button type="button" id="scaleUp" aria-label="Increase scale by 5 percent">${icon('plus-lg')}</button>
    </div>
    <p id="scaleHint">50% to 150%. This panel stays the same size so you can always reset the app.</p>
    </div>
    ${accessChoices.map(([key,title,hint])=>`<label class="access-choice"><span>${title}<small>${hint}</small></span>
      <input type="checkbox" role="switch" name="${key}"></label>`).join('')}
    <p role="status" id="accessStatus">Changes apply immediately on this device.</p>
    <div class="saveRow"><button id="resetAccess">Reset defaults</button>${button('close','check2','Done','primary')}</div></div>`);
  const slider=$('#uiScale');
  function update(save=true) {
    applyAccess();
    slider.value=access.scale;
    slider.setAttribute('aria-valuetext',access.scale+' percent');
    $('#scaleValue').textContent=access.scale+'%';
    $('#scaleDown').disabled=access.scale<=50;
    $('#scaleUp').disabled=access.scale>=150;
    for(const [key] of accessChoices) $('#accessibility [name='+key+']').checked=access[key]===true;
    if(save) try {localStorage.setItem(accessKey,JSON.stringify(access));}
    catch {$('#accessStatus').textContent='Storage unavailable. Settings apply for this visit.';}
  }
  slider.oninput=()=>{access.scale=slider.valueAsNumber;update();};
  $('#scaleDown').onclick=()=>{slider.stepDown(5);slider.oninput();};
  $('#scaleUp').onclick=()=>{slider.stepUp(5);slider.oninput();};
  $('#accessibility').onchange=event=>{
    const control=event.target;
    if(control.type==='checkbox') {access[control.name]=control.checked;update();}
  };
  $('#resetAccess').onclick=()=>{access={};update();$('#accessStatus').textContent='Default settings restored.';};
  update(false);
}
function showMenu() {
  const item=(action,mark,label)=>button(action,mark,label,'',view===action?'aria-current="page"':'');
  popup('Menu',`<nav class="side-menu" aria-label="Mobile navigation">
    <div class="account-card"><strong>${e(profileName(book))}</strong><small>${e(account?.email||'This device')}</small></div>
    ${item('diary','journal-text','Weekly Diary')}${item('ta','receipt','TA Journal')}
    ${item('layout',desktopView?'phone':'display',desktopView?'Mobile view':'Desktop view')}
    ${view==='diary'?item('weeks','calendar-week','Go to week'):''}
    ${view==='timetable'?'':button('pdf','file-earmark-pdf','Diary PDF','','data-report="diary" aria-haspopup="dialog"')}
    ${view==='timetable'?'':item('exports','download','Export reports')}
    <hr>${item('profiles','people','Manage profiles')}${item('profile','person-badge','Edit TA profile')}
    ${item('backup','arrow-repeat','Sync &amp; backup')}${item('timetable','clock','Timetables')}
    ${item('rules','info-circle','TA rules')}${item('access','universal-access','Accessibility')}
    ${$('.bar [data-action=install]').hidden?'':item('install','download','Install app')}
    <hr><a href="./about.html">About TA &amp; Diary</a><a href="./privacy.html">Privacy Policy</a><a href="./terms.html">Terms &amp; Conditions</a>
  </nav>`);
}
function showWeeks() {
  const links=[...document.querySelectorAll('.weekly-diary-week-index>a')];
  const current=links.findLastIndex(a=>$(a.hash).getBoundingClientRect().top<=innerHeight/2);
  popup('Go to week',`<div class="week-picker">${links.map((a,i)=>
    button('jump','',`<b>Week ${i+1}</b><span>${e(a.querySelector('small').textContent)}</span>${icon('arrow-right')}`,'',
      `data-week="${a.hash}" ${i===current?'aria-current="location"':''}`)).join('')}</div>`);
}
function showDiaryPdf() {
  const option=(value,label,dates)=>button('pdf','',
    `<b>${label}</b><span>${dates}</span>${icon('download')}`,'',
    `data-report="diary" data-week="${value}"`);
  popup('Download Diary PDF',`<div class="week-picker diary-pdf">
    ${option('all','All weeks',monthTitle(month))}
    <p>Or choose a particular week</p>
    ${weeks(month).map((days,i)=>option(i+1,'Week '+(i+1),short(days[0])+' – '+short(days[6]))).join('')}
  </div>`);
}
let journalObserver;
function commit(next) {
  if(!isCurrent()||localStorage.getItem(key)!==original) throw Error('Records changed in another window. Reload before saving.');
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
      button('pdf','file-earmark-pdf',name+' PDF','btn btn-outline-primary',tag+(id==='diary'?' aria-haspopup="dialog"':''));
  }).join('');
  const title=current==='ta'?'Print TA journal':'Print weekly diary';
  return '<div class="report-downloads" role="group" aria-label="Download reports">'+controls+'</div>'+
    button('print','printer','','btn btn-outline-secondary','title="'+title+'" aria-label="'+title+'"');
}
window.DesktopUI={toast:notify,notify,setBusy:()=>{},approve:message=>Promise.resolve(confirm(message))};
function navigate(next,date) {
  if(next!==view) {
    const url=new URL(location.href);
    url.hash='';
    url.searchParams.set('view',next);
    history.pushState(null,'',url);
    showView(next,date);
    if(!date) app.focus({preventScroll:true});
  }
  if(!date) window.scrollTo(0,0);
}
window.addEventListener('popstate',()=>{
  if(!editor||currentView()===view) return;
  if(modal.open) modal.close();
  showView(currentView());
});
function showView(next,date) {
  view=next;
  const ta=view==='ta';
  $('#weekly').hidden=view!=='diary';
  $('.bar [data-report=diary]').hidden=view==='timetable';
  $('#timetable').hidden=view!=='timetable';
  if(view==='timetable') showTimetable();
  else $('#timetable').replaceChildren();
  $('#journal').hidden=!ta;
  journalObserver?.disconnect();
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
      </div></section>${journal(data)}
      <div class="journal-float" hidden>${button('exports','download','Export','','aria-haspopup="dialog"')}</div>`;
    if('IntersectionObserver' in window) {
      const floating=$('.journal-float');
      journalObserver=new IntersectionObserver(([entry])=>{
        floating.hidden=entry.isIntersecting||entry.boundingClientRect.bottom>0;
      });
      journalObserver.observe($('#journal .weekly-diary-actions'));
    }
  } else $('#journal').replaceChildren();
  updateRailway();
  document.querySelectorAll('.bar nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.action===view?'page':'false'));
  if(date) document.querySelector(`[data-day="${date}"]`)?.scrollIntoView({block:'center'});
}
function updateRailway() {
  const code=railwayCode(profile()),name=railways[code].name;
  document.title=view==='timetable'?'Train timetables · TA & Diary':'TA & Diary · '+name;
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
async function findTrain(number) {
  const personal=saved('train:'+number);
  if(!personal) await timetables.ready;
  const train=personal||trains.find(t=>t.number===number);
  if(!train) {
    const replacement=trains.find(t=>t.note?.startsWith('Formerly '+number+'.'));
    if(replacement) throw Error(replacement.note);
  }
  if(!train) throw Error('No local timetable. Enter stations and times manually.');
  return train;
}
function response(data,ok=true) {return {ok,json:async()=>data};}
async function request(url,options) {
  try {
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
    ${data.claims.length?`<div class="claim-hint">${icon('arrow-left-right')} Scroll sideways for rates, work done and editing</div>
      <div class="scroll claim-scroll" role="region" aria-label="Monthly TA claims" tabindex="0">
        <table aria-label="TA journal for ${monthTitle(month)}">
          <thead><tr><th scope="col">Date</th><th scope="col">Movement</th><th scope="col">Enhanced</th><th scope="col">Ordinary</th><th scope="col">Work done</th><th scope="col">Edit</th></tr></thead>
          <tbody>${data.claims.map(d=>`<tr>
            <th scope="row"><time datetime="${d.date}">${short(d.date)}</time></th>
            <td>${d.legs.map(l=>`<div class="claim-leg"><b>${e(vehicleName(l))}</b>
              <span>${e(l.from)} <time>${l.left}</time></span><span>→</span><span>${e(l.to)} <time>${l.arrived}</time></span></div>`).join('')}</td>
            <td>${d.enhanced?decimal(d.enhanced):'–'}</td><td>${d.ordinary?decimal(d.ordinary):'–'}</td>
            <td class="claim-work">${e(d.text)}</td>
            <td>${button('edit','pencil','','plain',`data-date="${d.date}" aria-label="Edit ${d.date}"`)}</td>
          </tr>`).join('')}</tbody>
          <tfoot><tr><th scope="row">Total</th><td>Days</td><td>${decimal(data.enhanced)}</td><td>${decimal(data.ordinary)}</td><td></td><td></td></tr></tfoot>
        </table>
      </div>`:
      `<div class="empty">${icon('receipt')}<h2>No claims for ${monthTitle(month)}</h2><p>Save travel or rate days in Weekly Diary to build this journal.</p>${button('diary','journal-text','Open diary','primary')}</div>`}</section>`;
}
function timetableChanged(state) {
  const changed=state.data&&state.data.trains!==trains;
  if(changed) trains=state.data.trains;
  if(!$('#trainSync')) return;
  $('#trainSync').disabled=state.busy;
  $('#trainCount').textContent=trains.length+' public · '+privateTrains(book).length+' private';
  $('#trainStatus').textContent=state.message;
  $('#trainChecked').textContent=state.checked?'Last checked '+new Date(state.checked).toLocaleString():'';
  if(changed) $('#search').dispatchEvent(new Event('input'));
}
function showTimetable(query='') {
  $('#timetable').innerHTML=`<header class="schedule-head">
    <div><h1>Train timetables</h1><span id="trainCount"></span></div>
    <button type="button" id="newTrain">${icon('plus-lg')} Add train</button>
    </header>
    <div class="train-sync">
      <label for="search">Train or station<input id="search" type="search" placeholder="Number, name or station code"></label>
      <div><span id="trainStatus" role="status"></span><small id="trainChecked"></small></div>
      <button type="button" id="trainSync">${icon('arrow-repeat')} Sync now</button>
    </div>
    <div class="train-lookup">
      <label><input type="checkbox" id="todayTrains"> Scheduled from origin today (IST)</label>
      <span id="lookupCount" role="status"></span>
    </div>
    <div id="routes"></div>`;
  $('#search').value=query;
  const editTrain=train=>trainEditor({popup,e,train,back:()=>modal.close(),save:value=>{
    const key='train:'+value.number;
    if(!train&&saved(key)) throw Error('This private train already exists. Edit it in Timetables.');
    if(!train&&trains.some(t=>t.number===value.number)) throw Error('This number is already in the public timetable.');
    commit(edit(book,key,value));
    modal.close();
    showTimetable(value.number);
    $('#routes summary')?.focus();
  }});
  $('#newTrain').onclick=()=>editTrain();
  $('#routes').onclick=event=>{
    const btn=event.target.closest('button[data-private]');
    if(!btn) return;
    const key='train:'+btn.dataset.private;
    if(btn.name==='edit') editTrain(saved(key));
    else if(confirm('Delete private train '+btn.dataset.private+'? Saved diary movements will stay unchanged.')) {
      commit(edit(book,key,null));
      showTimetable($('#search').value);
      $('#search').focus();
    }
  };
  const filter=()=>{
    const q=$('#search').value.trim().toLowerCase();
    const india=new Date(Date.now()+330*60000);
    const date=india.toISOString().slice(0,10);
    const weekday=india.toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short'});
    const todayOnly=$('#todayTrains').checked;
    const all=[...privateTrains(book),...trains.filter(t=>!saved('train:'+t.number))]
      .filter(t=>!todayOnly||((!t.valid_from||date>=t.valid_from)&&
        (t.running_days==='Daily'||t.running_days.split(', ').includes(weekday))));
    const byCode=all.some(t=>t.route.some(s=>s.code.toLowerCase()===q));
    const matches=all.filter(t=>byCode?t.route.some(s=>s.code.toLowerCase()===q):
      t.number.includes(q)||t.note?.startsWith('Formerly '+q+'.')||t.name.toLowerCase().includes(q)||t.route.some(s=>s.name.toLowerCase().includes(q)));
    $('#lookupCount').textContent=matches.length+(matches.length===1?' train':' trains');
    $('#routes').innerHTML=matches.map(t=>`
      <details ${t.number===q||t.note?.startsWith('Formerly '+q+'.')?'open':''}><summary>
      <a class="railradar" href="https://railradar.in/train-status/${encodeURIComponent(t.number)}" target="_blank" rel="noopener noreferrer" aria-label="View train ${e(t.number)} live status and details on RailRadar in a new tab">RailRadar ${icon('box-arrow-up-right')}</a>
      ${t.number} · ${e(t.name)} ${saved('train:'+t.number)?'<span class="private-tag">Private</span>':''}<small>${e(t.route[0].code)} → ${e(t.route.at(-1).code)} · ${t.route.length} stops · ${e(t.running_days)}</small></summary>
      ${saved('train:'+t.number)?`<div class="route-tools"><button data-private="${t.number}" name="edit">Edit train</button><button class="plain" data-private="${t.number}" name="delete">Delete train</button></div>`:`
      ${t.note?`<p class="schedule-note">${e(t.note)}</p>`:''}
      <p>${t.distance_km} km · ${e(t.travel_time)} h · Checked ${fmt(t.checked_on)}<br>
      ${t.source_url?`<a href="${e(t.source_url)}" target="_blank" rel="noopener noreferrer">Schedule</a>`:''}
      ${t.status_url?`<a class="ms-2" href="${e(t.status_url)}" target="_blank" rel="noopener noreferrer">Running status</a>`:''}</p>`}
      <div class="scroll"><table><thead><tr><th>Station</th><th>Arrives</th><th>Leaves</th><th>Day</th>${saved('train:'+t.number)?'':'<th>km</th>'}</tr></thead>
      <tbody>${t.route.map(s=>`<tr><td><b>${e(s.code)}</b><br>${e(s.name)}</td><td>${s.arrival||'–'}</td><td>${s.departure||'–'}</td><td>${s.arrival_day}${s.departure_day!==s.arrival_day?'→'+s.departure_day:''}</td>${saved('train:'+t.number)?'':'<td>'+e(s.distance_km)+'</td>'}</tr>`).join('')}</tbody></table></div></details>`).join('')||'<p>No matching trains.</p>';
  };
  filter();
  $('#search').oninput=filter;
  $('#todayTrains').onchange=filter;
  $('#trainSync').onclick=timetables.sync;
  timetableChanged(timetables.state);
}

function refreshProfiles() {
  const picker=$('#weeklyDiaryOperator');
  const list=localProfiles();
  picker.replaceChildren(...list.map(p=>new Option(p.name+(list.some(other=>other.id!==p.id&&other.name===p.name)?' · '+(p.id.slice(0,6)||'Original'):''),p.id)));
  picker.add(new Option('Manage profiles…','manage'));
  picker.value=profileId;
  picker.onchange=()=>{
    const id=picker.value;
    picker.value=profileId;
    if(editor.dirty()) return notify('Select Save diary before changing profiles.');
    if(id==='manage') return showProfiles();
    try {switchProfile(id);reopen();}
    catch(err) {notify(err.message);}
  };
  $('#activeProfile span').textContent=list.length===1&&!profile().alias&&!profile().name?'Profiles':profileName(book);
  $('#activeProfile').title='Manage profiles · '+profileName(book)+' · '+(account?.email||'This device');
}
function reopen(message) {
  if(message) sessionStorage.setItem(baseKey+'backupStatus',message);
  const url=new URL(location.href);
  url.searchParams.set('view',view);
  url.hash='';
  if(url.href===location.href) location.reload();
  else location.replace(url.href);
}
function showProfiles() {
  const list=localProfiles().sort((a,b)=>Number(b.id===profileId)-Number(a.id===profileId));
  popup('Profiles',`<div class="account-card"><small>${account?'Google account':'Local profiles'}</small>
    <strong>${e(account?.email||'This device')}</strong></div>
    <div class="profile-tools">${button('createProfile','plus-lg','New profile','primary')}
      ${button('backup','arrow-repeat','Sync &amp; backup')}</div>
    <div class="profile-list">${list.map(p=>`
      <button type="button" data-action="${p.id===profileId?'profile':'switchProfile'}" data-id="${p.id}" aria-current="${p.id===profileId}">
        <span>${e(p.name)}</span><span>${p.id===profileId?'Active':'Switch'}</span>
        <small>${p.id?'ID '+p.id.slice(0,8):'Original profile'} · ${p.synced?'Last synced '+e(new Date(p.synced).toLocaleString()):'On this device'}</small>
      </button>`).join('')}</div>
    <div class="profile-tools">${button('profile','pencil','Edit active profile')}
      ${button('eraseProfile','trash','Delete active profile','danger')}</div>
    <p>Switch to a profile to edit its details, manage its diary or sync it. Each profile has separate records and backups.</p>`);
}
function showProfile(creating=false) {
  const current=creating?{}:profile();
  const hints={alias:'Only shown in the app.',name:'Printed on reports.',submitted:'Printed after “Submitted to”.',footer:'Printed Below Diary ( Leave it blank it not needed )'};
  const field=id=>`<div class="profile-field-row">
    <label for="taProfile-${id}">${fields[id]||'Profile name'}</label>
    <input id="taProfile-${id}" class="form-control" name="${id}" value="${e(current[id])}" maxlength="${id==='alias'?60:120}"
      ${id==='pay'?'inputmode="decimal" placeholder="0.00"':''} ${id==='alias'?'placeholder="Use employee name"':''}
      ${hints[id]?'aria-describedby="hint-'+id+'"':''}>
    ${hints[id]?`<div class="form-text" id="hint-${id}">${hints[id]}</div>`:''}</div>`;
  const railway=`<div class="profile-field-row"><label for="taProfile-railway">Railway header</label>
    <select id="taProfile-railway" name="railway" class="form-select">
      ${Object.entries(railways).map(([key,r])=>`<option value="${key}" ${key===railwayCode(current)?'selected':''}>${r.name}</option>`).join('')}
    </select></div>`;
  const rate=creating?'ordinary':editor.rate();
  const rates=`<div class="profile-field-row"><label for="taProfile-rate">Rates</label>
    <select id="taProfile-rate" name="rate" class="form-select" aria-describedby="rateHint">
      <option value="ordinary" ${rate==='ordinary'?'selected':''}>Ordinary</option>
      <option value="enhanced" ${rate==='enhanced'?'selected':''}>Enhanced</option>
    </select>
    <div id="rateHint" class="form-text">${creating?'Applies to new entries in this profile.':
      'Changing rates moves this month’s points, including manual values. Review and save the diary to keep the change.'}</div></div>`;
  const group=(title,mark,ids)=>`<fieldset><legend>${icon(mark)}${title}</legend>
    <div class="profile-fields">${ids.map(id=>id==='railway'?railway:id==='rate'?rates:field(id)).join('')}</div></fieldset>`;
  popup(creating?'New profile':'Edit TA profile',`
    <div class="profile-intro"><div><strong>${e(account?.email||'This device')}</strong>
      <span>${creating?'Enter a profile or employee name to start a new diary.':'These details apply to every month in this profile.'}</span></div>
      ${creating?'':button('profiles','people','Manage profiles')}</div>
    <form id="profile" data-new="${creating}">
      ${group('Employee','person-badge',['alias','name','designation','pay','pf','staff'])}
      ${group('Posting','geo-alt',['hq','unit','division','branch'])}
      ${group('Report settings','file-earmark-text',['railway','rate','submitted','footer'])}
      <div class="saveRow">${button('close','','Cancel','plain')}<button class="primary">${icon('check2')}${creating?'Create profile':'Save TA details'}</button></div></form>`);
}
function showProgress(element) {
  progressElement=element;
  popup('Progress/Remark · '+fmt(element.dataset.day),`<form id="daily">
    <label>Work done<textarea rows="6" maxlength="600" name="progress">${e(element.querySelector('[name=progress]').value)}</textarea></label>
    <p>This also updates the diary remark for this date. Select Save diary to keep your changes.</p>
    <label>Reports submitted (optional)<input name="reports" maxlength="120" placeholder="Report number or description" value="${e(element.querySelector('[name=reports]').value)}"></label>
    <div class="form-text">Appears in the last column of the Weekly Diary.</div>
    <div class="saveRow">${button('close','','Cancel','plain')}<button class="primary">Apply progress</button></div></form>`);
}
async function act(b) {
  const {action,date}=b.dataset;
  if(action==='close') return modal.close();
  if(action==='menu'&&narrow.matches) return showMenu();
  if(b.closest?.('.side-menu,.export-picker,.diary-pdf')) modal.close();
  if(action==='layout') {
    desktopView=!desktopView;
    applyLayout();
    applyAccess();
    try {localStorage.setItem(layoutKey,desktopView?'1':'0');}
    catch {return notify('View changed for this visit only.');}
    if(desktopView) notify('Desktop view · Pinch to zoom in and enter details.');
    else notify('Mobile view');
    return;
  }
  if(action==='access') return showAccess();
  if(action==='weeks') return showWeeks();
  if(action==='jump') {
    const heading=$(b.dataset.week);
    modal.close();
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    heading.closest('.weekly-diary-week').scrollIntoView({block:'start'});
    return;
  }
  if(action==='profile') return showProfile();
  if(action==='rules') return popup('TA rules',`<p>Ordinary and Enhanced use elapsed time from the first departure to the final arrival, including stops.</p>
    <table><tr><th>Elapsed time</th><th>Rate days</th></tr><tr><td>Up to 6 hours</td><td>0.30</td></tr><tr><td>Over 6 to 12 hours</td><td>0.70</td></tr><tr><td>Over 12 hours</td><td>1.00</td></tr></table>
    <p>Choose manual ordinary or enhanced days to override the calculation. Only one rate applies per date. Rest, NH, leave and HQ receive zero TA.</p>
    <p>For multi-day travel, the automatic rate is assigned to the departure date. Add manual rates on subsequent dates if required. Check your entitlement before submitting.</p>`);
  if(action==='timetable'||action==='diary') return navigate(action);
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
  if(editor.dirty()) {
    if(modal.open) modal.close();
    return notify('Select Save diary to keep your changes before continuing.');
  }
  if(action==='profiles') return showProfiles();
  if(action==='exports') return popup('Export reports',`<div class="export-picker"><p>${e(profileName(book))} · ${monthTitle(month)}</p>${downloads(view)}</div>`);
  if(action==='createProfile') return showProfile(true);
  if(action==='switchProfile') {switchProfile(b.dataset.id);return reopen();}
  if(action==='backup'||action==='eraseProfile') return backup({popup,modal,timetables,notify:reopen,book,commit,prefix,e,erase:action==='eraseProfile'});
  if(['print','pdf','excel'].includes(action)) {
    const selected=$(view==='ta'?'#journal [name=month]':'#weeklyDiaryMonth');
    if(selected.value!==month) return notify('Load the selected month before exporting.');
    const id=b.dataset.report||view;
    if(action==='pdf'&&id==='diary'&&!b.dataset.week) return showDiaryPdf();
    const create={print:printReport,pdf:pdfReport,excel:excelReport}[action];
    b.disabled=true;
    b.setAttribute('aria-busy','true');
    try {await create(report(book,month),id,b.dataset.week);}
    finally {b.disabled=false;b.removeAttribute('aria-busy');}
    return;
  }
  if(action==='ta'||action==='edit') navigate(action==='ta'?'ta':'diary',date);
}
document.addEventListener('click',ev=>{
  const link=ev.target.closest('[data-weekly-diary] a[href]');
  if(link?.dataset.action==='timetable') {
    if(ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey) return;
    ev.preventDefault();
  }
  if(link?.getAttribute('href')==='#profile') {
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
      if(p.pay&&!/^\d+(?:\.\d{1,2})?$/.test(p.pay)) {
        f.elements.pay.focus();
        throw Error('Enter numeric pay with up to two decimal places.');
      }
      p.alias=p.alias.trim();
      if(!p.alias) delete p.alias;
      if(f.dataset.new==='true') {
        if(!p.alias&&!p.name.trim()) {
          f.elements.alias.focus();
          throw Error('Enter a profile name or employee name.');
        }
        createProfile(edit(emptyBook(),'profile',p));
        return reopen('Profile created');
      }
      commit(edit(book,'profile',p));
      refreshProfiles();
      const changingRate=p.rate!==editor.rate();
      editor.profile(p);
      if(changingRate&&editor.dirty()) {
        modal.close();
        navigate('diary');
        notify('Profile saved. Review the points and select Save diary.');
        return;
      }
      if(view==='ta') showView('ta');
      else updateRailway();
      modal.close();notify('TA details saved');
    }
  } catch(err) {
    if(modal.open) {
      const error=modal.querySelector('[role=alert]')||document.createElement('p');
      error.setAttribute('role','alert');error.textContent=err.message;
      if(f.id==='profile') f.querySelector('.saveRow').prepend(error);
      else f.querySelector('.saveRow')?.before(error);
    } else notify(err.message);
  }
});
window.addEventListener('storage',ev=>{
  if(ev.key!==key||!isCurrent()||ev.newValue===null) return;
  if(editor?.dirty()) notify('Another window changed this diary. Reload to review your draft.');
  else location.reload();
});
const standalone=matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)');
function displayInstall(installed=false) {
  const inApp=standalone.matches||navigator.standalone===true;
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const button=$('[data-action=install]');
  button.hidden=installed||inApp||(!installEvent&&!ios);
  try {
    if(installed||inApp) localStorage.setItem(baseKey+'installed','1');
    else if(installEvent) localStorage.removeItem(baseKey+'installed');
    if(localStorage.getItem(baseKey+'installed')) button.hidden=true;
  } catch {}
}
window.addEventListener('beforeinstallprompt',ev=>{ev.preventDefault();installEvent=ev;displayInstall();});
window.addEventListener('appinstalled',()=>{installEvent=null;displayInstall(true);});
standalone.addEventListener('change',()=>displayInstall());
displayInstall();
async function start() {
  try {
    original=localStorage.getItem(key);
    book=original===null?emptyBook():parseBook(original);

    const legacy=localStorage.getItem(draftKey);
    if(legacy) {
      const {active,draft,rev}=JSON.parse(legacy);
      const mk=active.slice(0,7);
      const dest=draftPrefix+mk;
      if(!localStorage.getItem(dest)) {
        const row=toDay(active,{value:draft,rev},mk);
        localStorage.setItem(dest,JSON.stringify({schema:1,savedAt:Date.now(),days:[{...row,day_remark:draft.remark}]}));
        localStorage.removeItem(draftKey);
      }
    }
    app.innerHTML=`<div id="weekly">${renderForm(context(book,month),e,downloads('diary'))}</div>
      <div class="weekly-diary-page" id="journal" hidden></div>
      <section id="timetable" aria-label="Train timetables" hidden></section>
      <footer>${icon('device-ssd')} Saved on this device · <span id="offline">Local storage</span></footer>`;
    refreshProfiles();
    watchAccount(()=>editor?.stop());
    editor=mountDiary(context(book,month),request,findTrain);
    editor.refreshReadiness();
    timetables=startTimetables(timetableChanged);
    showView(view);
    const backupStatus=sessionStorage.getItem(baseKey+'backupStatus');
    if(backupStatus) {sessionStorage.removeItem(baseKey+'backupStatus');notify(backupStatus);}
  } catch(err) {
    app.textContent='Cannot load diary. Check browser storage permissions. '+err.message;
    return;
  }
  if('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(async()=>{
      await timetables.ready;
      ready=true;$('#offline').textContent='Available offline';
    }).catch(()=>notify('Offline setup failed. Reopen online to retry.'));
  }
}
start();
