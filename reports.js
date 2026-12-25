import {fmt,monthTitle,decimal,vehicleName} from './model.js';
import {certificates} from './certificate.js';

const railway='दक्षिण रेलवे / SOUTHERN RAILWAY';
const dateText=d=>d.split('-').reverse().join('/');
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const headers={
  diary:['तारीख\nDate','से\nFrom','तक\nTo','गाड़ी सं.\nTrain No.','ट्रॉली / इंजन / गाड़ी\nTly / Engine / Carriage','प्रस्थान समय\nTime left','पहुंच समय\nTime arrived','यात्रा का उद्देश्य\nObject of Journey'],
  ta:['तारीख\nDate','गाड़ी सं.\nTrain No.','प्रस्थान समय\nTime left','पहुंच समय\nTime arrived','से\nFrom','तक\nTo','बढ़ाया दर\nEnhanced','सामान्य दर\nOrdinary','यात्रा का उद्देश्य\nObject of Journey']
};
function pages(data,view) {
  const ta=view==='ta',p=data.profile;
  const identity=[
    ['नाम / Name',p.name,'दावे की अवधि / Period',monthTitle(data.month)],
    ['भविष्य निधि सं. / PF No.',p.pf,'प्रधान कार्यालय / HQ',p.hq],
    ['टिकट सं. / Staff No.',p.staff,'बिल यूनिट / Bill unit',p.unit],
    ['पदनाम / Designation',p.designation,'मंडल / Division',p.division],
    ['वेतन / Pay',p.pay,'शाखा / Branch',p.branch]
  ];
  return (ta?[data.claims]:data.calendar).map((days,index)=>{
    const title=ta?'यात्रा भत्ता जर्नल / TRAVELLING ALLOWANCE JOURNAL · G.A31':
      `G.54 · Diary of ${p.name||'________________'} ${p.designation||''} for the week ending ${dateText(days[6].date)}`;
    const rows=[];
    for(const d of days) {
      const legs=d.legs.length?d.legs:[{from:d.location}];
      legs.forEach((l,i)=>{
        const label=l.mode?vehicleName(l):'';
        const cols=ta?[label,l.left,l.arrived,l.from,l.to,d.enhanced||'',d.ordinary||'']:
          [l.from,l.to,label,l.vehicle,l.left,l.arrived];
        rows.push({values:[dateText(d.date),...cols,d.text],span:legs.length,first:i===0});
      });
    }
    const signatures=ta?['नियंत्रण अधिकारी / Controlling Officer','कार्यालय प्रधान / Head of Office','कर्मचारी के हस्ताक्षर / Employee signature']:
      ['Submitted to '+(p.submitted||'__________')+'\nThrough proper channel · Date __________',p.footer||p.designation||'','Signature __________________'];
    return {name:ta?'TA Journal':`Week ${index+1}`,title,identity:ta?identity:[],rows,head:headers[view],signatures,
      total:ta?[data.enhanced,data.ordinary]:null,notes:ta?certificates:[],
      widths:ta?[12,10,9,9,9,9,10,10,22]:[11,8,8,10,14,10,10,29]};
  });
}
const merged=(ta,i)=>i===0||(ta?i>=6:i===7);
export async function printReport(data,view) {
  const ta=view==='ta';
  const paper=document.querySelector('#paper');
  paper.innerHTML=`<style>@page{size:A4 ${ta?'portrait':'landscape'};margin:10mm}</style>`+
    pages(data,view).map(p=>`<section class="${view}"><h2>${railway}<br>${esc(p.title)}</h2>
    ${ta?`<table>${p.identity.map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table>`:''}
    <table><colgroup>${p.widths.map(w=>`<col style="width:${w}%">`).join('')}</colgroup>
    <thead><tr>${p.head.map(s=>`<th>${s}</th>`).join('')}</tr></thead>
    <tbody>${p.rows.map(r=>'<tr>'+r.values.map((v,i)=>{
      if(merged(ta,i)&&!r.first) return '';
      return `<td rowspan="${merged(ta,i)?r.span:1}" class="${i===r.values.length-1?'purpose':''}">${esc(typeof v==='number'?decimal(v):v)||'&nbsp;'}</td>`;
    }).join('')+'</tr>').join('')}
    ${ta?`<tr><th colspan="6">Total</th><th>${decimal(data.enhanced)}</th><th>${decimal(data.ordinary)}</th><th></th></tr>`:''}
    </tbody></table>
    ${p.notes.map(n=>`<p class="cert">${esc(n)}</p>`).join('')}
    <div class="sign">${p.signatures.map(s=>`<div>${esc(s).replaceAll('\n','<br>')}</div>`).join('')}</div></section>`).join('');
  await Promise.all([document.fonts.load('10pt Deva'),document.fonts.load('bold 10pt Deva')]);
  // Fit each complete week on one landscape sheet when several movements share a day.
  if(!ta) {
    paper.style.setProperty('display','block','important');
    paper.style.width='276mm';
    for(const section of paper.children) {
      if(!section.matches('section')) continue;
      const rows=section.querySelectorAll('tbody tr').length;
      for(const td of section.querySelectorAll('tbody td')) td.style.height=Math.min(13,90/rows)+'mm';
      section.style.zoom=Math.min(1,180*96/25.4/section.offsetHeight);
    }
    paper.removeAttribute('style');
  }
  window.print();
}
async function excelLibrary() {
  if(window.ExcelJS) return;
  await new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src='./vendor/exceljs.min.js';
    s.onload=resolve;s.onerror=()=>reject(Error('Excel library unavailable. Reopen the app online.'));
    document.head.append(s);
  });
}
export async function excelReport(data,view) {
  await excelLibrary();
  const wb=new ExcelJS.Workbook(),ta=view==='ta';
  for(const p of pages(data,view)) {
    const n=p.head.length;
    const sh=wb.addWorksheet(p.name,{pageSetup:{paperSize:9,orientation:ta?'portrait':'landscape',
      fitToPage:true,fitToWidth:1,fitToHeight:ta?0:1,horizontalCentered:true,
      margins:{left:.3,right:.3,top:.35,bottom:.35,header:.1,footer:.1}}});
    sh.columns=p.widths.map(w=>({width:w*(ta?1.22:1.8)}));
    const cell=(row,col,value,width=1,height=1,bold=false,border=false,left=false)=>{
      if(width>1||height>1) sh.mergeCells(row,col,row+height-1,col+width-1);
      const c=sh.getCell(row,col);
      c.value=value??'';
      c.font={name:'Calibri',size:ta?10:11,bold};
      c.alignment={horizontal:left?'left':'center',vertical:'middle',wrapText:true};
      const edge={style:'thin'};
      if(border) c.border={left:edge,right:edge,top:edge,bottom:edge};
      return c;
    };
    cell(1,1,railway,n,1,true);
    cell(2,1,p.title,n,1,true);
    sh.getRow(1).height=22;sh.getRow(2).height=32;
    let r=3;
    for(const row of p.identity) {
      for(const [i,c,w] of [[0,1,2],[1,3,3],[2,6,2],[3,8,2]]) cell(r,c,row[i],w,1,i%2===0,true);
      sh.getRow(r++).height=32;
    }
    sh.pageSetup.printTitlesRow='1:'+r;
    p.head.forEach((v,i)=>cell(r,i+1,v,1,1,true,true));
    sh.getRow(r++).height=46;
    const first=r;
    for(const row of p.rows) {
      row.values.forEach((v,i)=>{
        if(merged(ta,i)&&!row.first) return;
        const c=cell(r,i+1,v,1,merged(ta,i)?row.span:1,false,true,i===n-1);
        if(typeof v==='number') c.numFmt='0.00##';
        if(i===0) {
          c.value=new Date(v.split('/').reverse().join('-')+'T00:00:00Z');
          c.numFmt='dd/mm/yyyy';
        } else if((ta?[2,3]:[5,6]).includes(i)&&/^\d\d:\d\d$/.test(v)) {
          c.value=(Number(v.slice(0,2))*60+Number(v.slice(3)))/1440;
          c.numFmt='hh:mm';
        }
      });
      const lines=Math.max(...row.values.map((v,i)=>String(v??'').split('\n').reduce((sum,s)=>sum+Math.ceil((s.length+1)/Math.max(5,sh.getColumn(i+1).width*.84)),0)/(merged(ta,i)?row.span:1)));
      sh.getRow(r++).height=Math.min(408,Math.max(ta?19:38,Math.ceil(lines)*15));
    }
    if(ta) {
      cell(r,1,'Total',6,1,true,true);
      for(const [i,col] of ['G','H'].entries()) {
        const value=r>first?{formula:`SUM(${col}${first}:${col}${r-1})`,result:p.total[i]}:0;
        cell(r,i+7,value,1,1,true,true).numFmt='0.00##';
      }
      sh.getRow(r++).height=22;
      for(const note of p.notes) {
        cell(r,1,note,n,1,false,false,true);
        sh.getRow(r++).height=18*(2+Math.ceil(note.length/90));
      }
    }
    sh.getRow(r++).height=68;
    p.signatures.forEach((s,i)=>cell(r,i*3+1,s,i===2?n-6:3,1,false));
    sh.getRow(r).height=55;
  }
  const url=URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a=document.createElement('a');
  a.href=url;a.download=(ta?'TA-Journal-':'Weekly-Diary-')+data.month+'.xlsx';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
