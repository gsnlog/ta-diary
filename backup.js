import {googleClientId} from './config.js';
import {entries,merge,parseBook,today,fmt,purpose} from './model.js';

let token,until=0,library;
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
function authorize() {
  if(token&&until>Date.now()) return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const client=google.accounts.oauth2.initTokenClient({
      client_id:googleClientId,scope:'https://www.googleapis.com/auth/drive.appdata',
      callback:r=>{
        if(!r.access_token) return reject(Error('Google Drive access was not granted.'));
        token=r.access_token;
        until=Date.now()+(Number(r.expires_in)-60)*1000;
        resolve();
      },
      error_callback:()=>reject(Error('Sign-in cancelled or blocked. Allow the Google sign-in window.'))
    });
    client.requestAccessToken({prompt:'select_account'});
  });
}
async function drive(path,options={},upload=false) {
  const response=await fetch('https://www.googleapis.com/'+(upload?'upload/':'')+'drive/v3/files'+path,{
    ...options, headers:{...options.headers,Authorization:'Bearer '+token}
  });
  if(response.status===401) token=null;
  if(!response.ok) throw Error('Drive request failed ('+response.status+'). Check your connection and sign in again.');
  return response.text();
}
const filename='ta-diary-v1.json';
async function lookup() {
  const params=new URLSearchParams({spaces:'appDataFolder',q:`name = '${filename}' and trashed = false`,fields:'files(id,version)'});
  const {files}=JSON.parse(await drive('?'+params));
  if(files.length>1) throw Error('Multiple Drive copies detected. Download a local backup before resolving duplicate files.');
  return files[0];
}
async function upload(book,current) {
  const latest=await lookup();
  if(latest?.id!==current?.id||latest?.version!==current?.version)
    throw Error('The Drive copy changed. Sync again to review it.');
  const body=JSON.stringify(book);
  if(current) {
    await drive('/'+current.id+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':'application/json'},body},true);
  } else {
    const boundary='sync-'+crypto.randomUUID();
    const part='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n';
    const metadata=JSON.stringify({name:filename,parents:['appDataFolder']});
    await drive('?uploadType=multipart',{method:'POST',
      headers:{'Content-Type':'multipart/related; boundary='+boundary},
      body:part+metadata+'\r\n'+part+body+'\r\n--'+boundary+'--\r\n'},true);
  }
}
function describe(k,r) {
  const d=r.value;
  if(!d) return 'Deleted';
  if(k==='profile') return Object.values(d).join(' · ');
  return [d.kind,purpose(d),d.reports,d.location,...d.legs.map(l=>[l.number,l.from,l.left,l.to,l.arrived,l.arrival].join(' ')),d.rate,d.amount].filter(Boolean).join(' · ');
}
export function backup({popup,modal,notify,book,commit,prefix,e}) {
  const file=new File([JSON.stringify(book)],'TA-Diary-'+today()+'.json',{type:'application/json'});
  const canShare=navigator.canShare?.({files:[file]});
  const last=localStorage.getItem(prefix+'sync');
  popup('Backup &amp; sync',`
    <p><b>${Object.keys(entries(book)).length} saved days</b> on this device. Clearing browser data can erase them. Backups include your TA profile and all months in plain text. Keep them private.</p>
    <div class="backupBlock"><h2>Backup file</h2>
    <p>Save a copy to your device, attach it in Gmail or put it in a private cloud folder. On your other device, open this app and import the file.</p>
    <button id="download" class="primary">Download backup</button>
    ${canShare?'<button id="share">Share file</button>':''}
    <button id="choose">Import backup</button><input type="file" id="file" accept=".json,application/json" hidden></div>
    <div class="backupBlock"><h2>Google Drive</h2>
    <p>${googleClientId?'Sync manually with one private app file in your Google account. Use the same account on both devices. Sync before and after editing.':'Drive sync needs a Google client ID from the site owner. You can still save a backup to Drive and import it on another device.'}</p>
    ${googleClientId?`<button id="connect">${token&&until>Date.now()?'Sync now':'Connect Google Drive'}</button>${token?'<button id="disconnect">Sign out</button>':''}`:''}
    ${last?`<p>Last synced on this device · ${e(new Date(last).toLocaleString())}</p>`:''}</div>
    <div id="review"></div><p id="syncStatus" role="status"></p>`);
  const $=s=>modal.querySelector(s);
  const status=msg=>{if($('#syncStatus')) $('#syncStatus').textContent=msg;};
  const run=fn=>async()=>{
    try {await fn();}
    catch(err) {if(err.name!=='AbortError') status(err.message);}
  };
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
  function preview(remote,cloud,current) {
    status('');
    const {conflicts}=merge(book,remote);
    const review=$('#review');
    review.innerHTML=`<h2>Review ${cloud?'sync':'import'}</h2>
      <p>Incoming copy · ${Object.keys(entries(remote)).length} days · ${e(remote.records.profile?.value?.name||'No name')}</p>
      <p>Keep unique entries from both copies and apply updates, including deletions. ${cloud?'The result will be saved here and on Drive.':''}</p>
      <form id="merge">
      ${conflicts.map(k=>`<fieldset><legend>${k==='profile'?'TA profile':fmt(k)} · Choose which to keep</legend>
        ${[['local','This device',book],['remote','Incoming',remote]].map(([value,label,source])=>`
          <label><input type="radio" required name="${k}" value="${value}">${label} · ${e(describe(k,source.records[k]))}</label>`).join('')}</fieldset>`).join('')}
      <button class="primary">${cloud?'Confirm sync':'Merge backup'}</button>
      ${cloud?'':'<button type="button" id="replace">Replace from file</button>'}</form>`;
    review.scrollIntoView({block:'start'});
    if(!cloud) $('#replace').onclick=run(()=>{
      if(!confirm('Replace all saved days and profile with the file? Local-only entries will be lost.')) return;
      commit(remote);modal.close();notify('Backup restored');
    });
    $('#merge').onsubmit=async ev=>{
      ev.preventDefault();
      const {next}=merge(book,remote,Object.fromEntries(new FormData(ev.target)));
      const submit=ev.target.querySelector('button');
      submit.disabled=true;
      try {
        if(cloud) {
          status('Saving to Google Drive…');
          await upload(next,current);
        }
        commit(next);
        if(cloud) localStorage.setItem(prefix+'sync',new Date().toISOString());
        modal.close();notify(cloud?'Drive sync complete':'Backup merged');
      } catch(err) {status(err.message);submit.disabled=false;}
    };
  }
  if($('#disconnect')) $('#disconnect').onclick=()=>{token=null;until=0;modal.close();notify('Signed out on this device');};
  if($('#connect')) $('#connect').onclick=run(async()=>{
    if(!window.google?.accounts) {
      status('Loading Google sign-in…');
      await loadGoogle();
      $('#connect').textContent='Sign in with Google';
      status('Select Sign in with Google to choose your account.');
      return;
    }
    await authorize();
    status('Checking Drive…');
    const current=await lookup();
    preview(current?parseBook(await drive('/'+current.id+'?alt=media')):{format:book.format,records:{}},true,current);
  });
}
