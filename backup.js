import {googleClientId} from './config.js';
import {entries,merge,mergeDrive,parseBook,today,fmt,purpose,privateTrains} from './model.js';

import {baseKey,account,eraseLocal,signOut,targetFor,isCurrent,profileId,profileName,localProfiles,validProfileId} from './accounts.js';
let library;
function loadGoogle() {
  if(!library) library=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.onload=resolve;
    script.onerror=()=>{library=null;reject(Error('Google could not load. Check your connection.'));};
    document.head.append(script);
  });
  return library;
}
function authorize(clientId) {

  return new Promise((resolve,reject)=>{
    const client=google.accounts.oauth2.initTokenClient({
      client_id:clientId,scope:'https://www.googleapis.com/auth/drive.appdata',
      callback:r=>{
        if(!r.access_token) return reject(Error('Google Drive access was not granted.'));
        resolve(r.access_token);
      },
      error_callback:()=>reject(Error('Sign-in cancelled or blocked. Allow the Google sign-in window.'))
    });
    client.requestAccessToken({prompt:'select_account'});
  });
}
async function openDrive(token) {
  async function request(path,options={},upload=false) {
    const response=await fetch('https://www.googleapis.com/'+(upload?'upload/':'')+'drive/v3/'+path,{
      ...options, cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+token}
    });
    if(!response.ok) throw Error('Drive request failed ('+response.status+'). Check your connection and sign in again.');
    return response.text();
  }
  const {user}=JSON.parse(await request('about?fields=user(permissionId,emailAddress)'));
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(user?.permissionId||'')||!user?.emailAddress?.includes('@'))
    throw Error('Google could not verify the account. No records have been synced.');
  const identity={id:user.permissionId,email:user.emailAddress};
  const drive=(path,options,upload)=>request('files'+path,options,upload);

  const filename=id=>id?'ta-diary-profile-'+id+'.json':'ta-diary-v1.json';
  async function list(query) {
    const params=new URLSearchParams({spaces:'appDataFolder',q:query+' and trashed = false',
      fields:'nextPageToken,files(id,name,version,description)'});
    const files=[];
    for(;;) {
      const page=JSON.parse(await drive('?'+params));
      files.push(...page.files);
      if(!page.nextPageToken) return files;
      params.set('pageToken',page.nextPageToken);
    }
  }
  async function profiles() {
    const files=await list("name contains 'ta-diary-'");
    return files.flatMap(file=>{
      if(file.name===filename('')) return [{id:'',name:'Original profile'}];
      const id=file.name?.match(/^ta-diary-profile-(.+)\.json$/)?.[1];
      return validProfileId(id)?[{id,name:file.description||'My profile'}]:[];
    });
  }
  async function lookup(id) {
    const files=await list(`name = '${filename(id)}'`);
    if(files.length>1) throw Error('Multiple Drive copies detected. Download a local backup before resolving duplicate files.');
    return files[0];
  }
  async function ensureUnchanged(id,current) {
    const latest=await lookup(id);
    if(latest?.id!==current?.id||latest?.version!==current?.version)
      throw Error('The Drive copy changed. Sync again to review it.');
  }
  async function upload(id,book,current,check) {
    await ensureUnchanged(id,current);
    check();
    const body=JSON.stringify(book);
    const filePath=current?'/'+encodeURIComponent(current.id):'';
    if(current&&(!id||current.description===profileName(book))) {
      await drive(filePath+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':'application/json'},body},true);
    } else {
      const boundary='sync-'+crypto.randomUUID();
      const part='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n';
      const metadata=JSON.stringify({name:filename(id),...(!current&&{parents:['appDataFolder']}),
        ...(id&&{description:profileName(book)})});
      await drive(filePath+'?uploadType=multipart',{method:current?'PATCH':'POST',
        headers:{'Content-Type':'multipart/related; boundary='+boundary},
        body:part+metadata+'\r\n'+part+body+'\r\n--'+boundary+'--\r\n'},true);
    }
  }
  return {identity,upload,lookup,profiles,
    read:current=>drive('/'+encodeURIComponent(current.id)+'?alt=media'),
    async remove(id,current,check) {
      await ensureUnchanged(id,current);
      check();
      await drive('/'+encodeURIComponent(current.id),{method:'DELETE'});
    }
  };
}
function describe(k,r) {
  const d=r.value;
  if(!d) return 'Deleted';
  if(k==='profile') return Object.values(d).join(' · ');
  if(k.startsWith('train:')) return [d.name,d.running_days,...d.route.map(s=>s.code+' day '+s.arrival_day+' '+[s.arrival,s.departure].filter(Boolean).join('–'))].join(' · ');
  return [d.kind,purpose(d),d.reports,d.location,...d.legs.map(l=>[l.number,l.from,l.left,l.to,l.arrived,l.arrival].join(' ')),d.rate,d.amount].filter(Boolean).join(' · ');
}
async function checkUpdates(timetables,appStatus,trainStatus) {
  if(!navigator.onLine) {
    appStatus.textContent='Offline. Reconnect to check for updates.';
    trainStatus.textContent='';
    return;
  }
  appStatus.textContent='Checking the app…';
  trainStatus.textContent='Checking public trains…';
  timetables.sync()?.then(()=>{trainStatus.textContent=timetables.state.message;});
  try {
    const registration=await navigator.serviceWorker.getRegistration();
    if(!registration) throw Error();
    await registration.update();
    const show=()=>{
      appStatus.textContent=registration.waiting?'App update ready. Close all app windows and reopen to finish.':
        registration.installing?'Downloading app update…':'App is up to date.';
    };
    const worker=registration.installing;
    worker?.addEventListener('statechange',()=>{
      if(worker.state==='redundant') appStatus.textContent='Update failed. Try again online.';
      else show();
    });
    show();
  } catch {appStatus.textContent='Could not check the app. Try again online.';}
}
export function backup({popup,modal,notify,book,commit,prefix,e,timetables,erase=false}) {
  const clientId=googleClientId||localStorage.getItem(baseKey+'driveClient');
  const file=new File([JSON.stringify(book)],'TA-Diary-'+(profileId?profileId.slice(0,8)+'-':'')+today()+'.json',{type:'application/json'});
  const canShare=navigator.canShare?.({files:[file]});
  const last=localStorage.getItem(prefix+'sync');
  popup('Sync &amp; backup',`
    <div class="account-card"><small>${e(account?.email||'This device')}</small>
      <strong>${e(profileName(book))} · ${profileId?profileId.slice(0,8):'Original profile'}</strong>
      <span>Sync and backups apply to one profile at a time.</span>
    </div>
    <div class="profile-tools"><button data-action="profiles">Manage profiles</button></div>
    <section class="train-sync"><div><strong>GitHub updates</strong><span id="appUpdate" role="status"></span><span id="trainUpdate" role="status"></span></div>
    <button id="checkUpdates" type="button" class="plain">Check again</button></section>
    <p><b>${Object.keys(entries(book)).length} saved days · ${privateTrains(book).length} private trains</b> on this device. Backups include your TA profile and all months in plain text. Keep them private.</p>
    <div class="backupBlock"><h2>Google Drive</h2>
    <p>Each saved date on this device replaces the entire day on Drive. Empty or cleared dates here are filled from Drive. Sync includes all months, your profile and private trains.</p>
    <p>Google provides your email and account ID to separate diaries. Drive access is limited to this app’s private folder. <a href="./privacy.html" target="_blank" rel="noopener">Privacy Policy</a></p>
    ${clientId?`<button class="primary" id="connect">${account?'Sync Google Drive':'Connect Google Drive'}</button>
      <button id="browseDrive">Browse Drive profiles</button>`:''}
    ${account?'<button id="switch">Switch account</button><button id="disconnect">Sign out</button>':''}
    ${!googleClientId?`<details ${clientId?'':'open'}><summary>Set up Drive on this device</summary>
      <p>Use the same public Web client ID on each device. Register <b>${e(location.origin)}</b> in <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener">Google Auth Platform</a>. Never enter a client secret.</p>
      <form id="driveSetup"><label>Public Google client ID<input required name="client" value="${e(clientId||'')}" placeholder="…apps.googleusercontent.com" autocomplete="off"></label>
      <button>Save client ID</button>${clientId?'<button type="button" id="forgetID">Remove ID</button>':''}</form></details>`:''}
    ${last?`<p>Last synced on this device · ${e(new Date(last).toLocaleString())}</p>`:''}</div>
    <p id="syncStatus" role="status"></p><div id="review"></div>
    <div class="backupBlock"><h2>Backup file</h2>
    <p>Save a copy to your device, attach it in Gmail or put it in a private cloud folder. On your other device, open this app and import the file.</p>
    <button id="download" class="primary">Download backup</button>
    ${canShare?'<button id="share">Share file</button>':''}
    <button id="choose">Import backup</button><input type="file" id="file" accept=".json,application/json" hidden></div>
    <details class="erase"><summary>Delete personal data</summary>
      <p>Only the active profile is affected. Other devices, exports and downloaded backups are separate. Syncing again may restore a deleted copy.</p>
      <button id="deleteLocal">Delete on this device</button>
      ${account?'<button id="deleteCloud">Delete Drive backup</button>':''}
    </details>
    `);
  const reviewPanel=modal.querySelector('#review');
  const active=()=>isCurrent()&&modal.open&&modal.contains(reviewPanel);
  const $=s=>modal.querySelector(s);
  const status=msg=>{
    if(!active()) return;
    $('#syncStatus').textContent=msg;
    if(msg) $('#syncStatus').scrollIntoView({block:'nearest'});
  };
  $('#checkUpdates').onclick=()=>checkUpdates(timetables,$('#appUpdate'),$('#trainUpdate'));
  $('#checkUpdates').click();
  function saveId(id) {

    if(id) localStorage.setItem(baseKey+'driveClient',id);
    else localStorage.removeItem(baseKey+'driveClient');
    localStorage.removeItem(prefix+'sync');
    backup({popup,modal,notify,book,commit,prefix,e,timetables});
  }
  if($('#driveSetup')) $('#driveSetup').onsubmit=event=>{
    event.preventDefault();
    const id=event.target.elements.client.value.trim();
    if(!/^\d+(-[a-z0-9]+)?\.apps\.googleusercontent\.com$/i.test(id)) return status('Enter a public Google Web client ID ending in .apps.googleusercontent.com.');
    saveId(id);
  };
  if($('#forgetID')) $('#forgetID').onclick=()=>saveId('');
  let busy=false;
  async function exclusive(fn) {
    if(busy||!active()) return;
    busy=true;
    const buttons=[...modal.querySelectorAll('.inside button:not(:disabled)')];
    buttons.forEach(b=>b.disabled=true);
    try {await fn();}
    catch(err) {if(err.name!=='AbortError') status(err.message);}
    finally {busy=false;buttons.forEach(b=>b.disabled=false);}
  }
  const run=fn=>()=>exclusive(fn);
  $('#download').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(file);
    a.download=file.name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  if(canShare) $('#share').onclick=run(()=>navigator.share({files:[file],title:'TA & Diary backup'}));
  $('#choose').onclick=()=>$('#file').click();
  $('#file').onchange=run(async()=>{
    const f=$('#file').files[0];
    if(!f) return;
    if(f.size>12*1024*1024) throw Error('File too large. Choose a TA & Diary JSON backup.');
    $('#review').replaceChildren();
    preview(parseBook(await f.text()),false);
  });
  function preview(remote,session,current,bookForSync=book) {
    if(!active()) return;
    const cloud=!!session;
    status('');
    const combine=cloud?mergeDrive:merge;
    const {conflicts,dates}=combine(bookForSync,remote);
    const dateSummary=(label,days)=>days.length?
      `<details><summary>${label} · ${days.length}</summary><p>${days.map(d=>fmt(d)).join(' · ')}</p></details>`:'';
    const review=$('#review');
    review.innerHTML=`<h2>Review ${cloud?'sync':'import'}</h2>
      ${cloud?`<strong class="verified-email">${e(session.api.identity.email)} · ${session.id?session.id.slice(0,8):'Original profile'}</strong>`:''}
      <p>Device · ${e(profileName(bookForSync))}<br>${cloud?'Google Drive':'Incoming copy'} · ${cloud&&!current?'New backup':e(profileName(remote))} · ${Object.keys(entries(remote)).length} saved days · Private trains (${privateTrains(remote).length})</p>
      ${session.offerSeparate?'<button id="moveSeparate" type="button">Move local diary as a new profile instead</button>':''}
      ${cloud?`<section id="dateSummary">
        ${dateSummary('Add to Drive',dates.added)}
        ${dates.replaced.length?`<details><summary>Replace on Drive · ${dates.replaced.length}</summary>
          ${dates.replaced.map(d=>`<p><b>${fmt(d)}</b><br>Device · ${e(describe(d,bookForSync.records[d]))}<br>Drive · ${e(describe(d,remote.records[d]))}</p>`).join('')}</details>
          <p><strong>This will overwrite even newer entries on Drive.</strong> Check the dates above before you confirm.</p>`:''}
        ${dateSummary('Restore to this device',dates.restored)}
        ${!dates.added.length&&!dates.replaced.length&&!dates.restored.length?'<p>All saved dates match.</p>':''}
        </section>`:'<p>Keep unique entries from both copies and apply updates, including deletions.</p>'}
      <form id="merge">
      ${conflicts.map(k=>`<fieldset><legend>${k==='profile'?'TA profile':k.startsWith('train:')?'Private train '+k.slice(6):fmt(k)} · Choose which to keep</legend>
        ${[['local','This device',bookForSync],['remote','Incoming',remote]].map(([value,label,source])=>`
          <label><input type="radio" required name="${k}" value="${value}">${label} · ${e(describe(k,source.records[k]))}</label>`).join('')}</fieldset>`).join('')}
      <button class="primary">${cloud?'Confirm sync':'Merge backup'}</button>
      ${cloud&&!account&&!session.move&&!session.browsing?'<button type="button" id="openOnly">Open profile without syncing</button>':''}
      ${cloud?'':'<button type="button" id="replace">Replace from file</button>'}</form>`;
    review.scrollIntoView({block:'start'});
    if($('#moveSeparate')) $('#moveSeparate').onclick=run(session.offerSeparate);
    if($('#openOnly')) $('#openOnly').onclick=run(()=>{
      session.target.save(session.target.existing,false,false);
      finish('Opened the local profile. Drive was unchanged.');
    });
    if(!cloud) $('#replace').onclick=run(()=>{
      if(!confirm('Replace all saved days, private trains and profile with the file? Local-only entries will be lost.')) return;
      commit(remote);modal.close();notify('Backup restored');
    });
    $('#merge').onsubmit=async ev=>{
      ev.preventDefault();
      const {next}=combine(bookForSync,remote,Object.fromEntries(new FormData(ev.target)));
      await exclusive(async()=>{
        if(cloud) {
          status('Saving to Google Drive…');
          const {api,target,move}=session;
          await api.upload(session.id,next,current,()=>{if(!active()) throw Error('Review closed.');target.check(move);});
          target.save(next,move,true);
        } else commit(next);
        modal.close();notify(cloud?'Drive sync complete':'Backup merged');
      });
    };
  }

  function finish(message) {
    modal.close();
    notify(message);
  }
  function confirmErase(api,current) {
    const where=api?'Google Drive':'this device';
    reviewPanel.innerHTML=`<form class="erase" id="confirmErase">
      <h2>Delete from ${where}?</h2><strong>${e(profileName(book))} · ${profileId?profileId.slice(0,8):'Original profile'}<br>${e(account?.email||'Local diary')}</strong>
      <p>${api?'Permanently delete only this profile’s Drive backup. The local copy will stay.':
      'Permanently remove all saved days, drafts, profile and private trains for this profile in this browser. Any Drive backup will stay.'}</p>
      <label>Type DELETE to confirm<input name="confirmation" pattern="DELETE" autocomplete="off" required></label>
      <button id="eraseNow">Delete permanently</button><button type="button" id="cancelErase">Cancel</button></form>`;
    $('#cancelErase').onclick=()=>reviewPanel.replaceChildren();
    $('#confirmErase').onsubmit=event=>{
      event.preventDefault();
      const form=event.target;
      if(form.elements.confirmation.value!=='DELETE'||!active()) return;
      run(async()=>{
        if(api) {
          await api.remove(profileId,current,()=>{
            if(!active()||!form.isConnected||api.identity.id!==account?.id) throw Error('Account changed.');
          });
          localStorage.removeItem(prefix+'sync');
        } else eraseLocal();
        finish(api?'Drive backup deleted':'Local profile data deleted');
      })();
    };
    $('#confirmErase input').focus();
  }
  $('#deleteLocal').onclick=()=>confirmErase();
  if(erase) confirmErase();
  if($('#disconnect')) $('#disconnect').onclick=()=>{
    signOut();
    finish('Signed out. Account records remain saved on this device.');
  };
  async function connect(button,action) {
    reviewPanel.replaceChildren();
    for(const control of modal.querySelectorAll('[data-connect-label]')) {
      control.textContent=control.dataset.connectLabel;
      delete control.dataset.connectLabel;
    }
    if(!navigator.onLine) throw Error('You are offline. Reconnect to use Google Drive.');
    if(!window.google?.accounts) {
      status('Loading Google sign-in…');
      await loadGoogle();
      if(!active()) return;
      button.dataset.connectLabel=button.textContent;
      button.textContent='Sign in with Google';
      status('Select Sign in with Google to choose your account.');
      button.focus();
      return;
    }
    status('Checking your Google account…');
    const api=await openDrive(await authorize(clientId));
    if(!active()) return;
    const user=api.identity;
    if(account&&user.id!==account.id&&action!=='switch')
      throw Error('You selected '+user.email+'. Choose '+account.email+' or use Switch account. No data changed.');
    if(action==='switch') {
      const target=targetFor(user,localProfiles(user)[0].id);
      target.save(target.existing,false,false);
      finish('Switched to '+user.email+'. Use Sync to check Drive.');
      return;
    }
    if(action==='delete') {
      const current=await api.lookup(profileId);
      if(!active()) return;
      if(!current) throw Error('This profile has no Drive backup.');
      status('');
      confirmErase(api,current);
      return;
    }
    const separate=()=>review(crypto.randomUUID(),true);
    async function review(id,move,browsing=false) {
      status('Checking Drive…');
      const target=targetFor(user,id);
      target.check(move);
      const current=await api.lookup(id);
      if(browsing&&!current) throw Error('Profile removed from Drive. Browse again.');
      const remote=current?parseBook(await api.read(current)):{format:book.format,records:{}};
      const offerSeparate=!account&&!browsing&&!id&&(!move||current)&&localStorage.getItem(prefix+'records')?separate:null;
      preview(remote,{api,target,move,id,offerSeparate,browsing},current,move?book:target.existing);
    }
    if(action==='browseDrive') {
      const profiles=await api.profiles();
      if(!active()) return;
      if(!profiles.length) throw Error('No profiles found on Drive for '+user.email+'.');
      status('');
      reviewPanel.innerHTML=`<h2>Drive profiles</h2><strong class="verified-email">${e(user.email)}</strong>
        <p>Choose a profile to review and sync with its own copy on this device.</p>
        <div class="profile-list">${profiles.map(p=>`<button type="button" data-cloud="${p.id}"><span>${e(p.name)}</span><span>Review</span>
        ${p.id?'<small>ID '+p.id.slice(0,8)+'</small>':''}</button>`).join('')}</div>`;
      for(const b of reviewPanel.querySelectorAll('[data-cloud]')) b.onclick=run(()=>review(b.dataset.cloud,false,true));
      reviewPanel.scrollIntoView({block:'center'});
      return;
    }
    const target=targetFor(user,profileId);
    if(target.canMove) {
      status('');
      reviewPanel.innerHTML=`<h2>Connect your diary</h2><strong class="verified-email">${e(user.email)}</strong>
        <p>Move <b>${e(profileName(book))}</b> to this account? This includes saved days, profile details, private trains and local drafts. Drafts stay on this device. The move takes effect when you confirm sync.</p>
        <button id="moveDiary" class="primary">Move my diary to this account</button>
        <button id="keepSeparate">Keep local diary separate</button>`;
      $('#moveDiary').onclick=run(()=>review(profileId,true));
      $('#keepSeparate').onclick=run(()=>review(localProfiles(user)[0].id,false));
      reviewPanel.scrollIntoView({block:'center'});
    } else await review(account?profileId:localProfiles(user)[0].id,false);
  }
  for(const id of ['connect','switch','deleteCloud','browseDrive']) {
    const button=$('#'+id);
    if(button) button.onclick=run(()=>connect(button,id==='deleteCloud'?'delete':id));
  }
}
