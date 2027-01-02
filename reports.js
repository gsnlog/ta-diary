import {renderForms} from './print-layout.js';
import {monthTitle,decimal,vehicleName,railways,railwayCode,dayLabel} from './model.js';
import {certificates} from './certificate.js';

function railwayHeader(profile,ta) {
  const {hindi,name}=railways[railwayCode(profile)];
  return hindi+(ta?' / ':'\n')+name.toUpperCase();
}
const diaryRef='जी./G.54\nP.L. 83060662';
function diaryTitle(profile,week) {
  const end=dateText(week[6].date);
  const employee=[profile.name||'________________',profile.designation].filter(Boolean).join(' · ');
  return `${end} को समाप्त होने वाले सप्ताह के लिए ${employee} की दैनिकी\nDiary of ${employee} for week ending ${end}`;
}
const ref='जी. ए. (बड़ा) / G. A31 Large';
const formNo='एस.आर.सी./जी.1677/जी.6 (पुराना) संशोधित 98 / SRC/G. 1677/G. 6 (Old) Rev. 98';
const instruction='सभी प्रकार के वाहनों के संचालन नीचे दर्शाये जाएं / Movements by all modes should be shown below';
const station='स्टेशन / Station', noDays='कितने दिन / No. of days';
const dateText=d=>d.split('-').reverse().join('/');
const title='यात्रा भत्ता जर्नल / TRAVELLING ALLOWANCE JOURNAL';
const headers={
  diary:['दिनांक\nDate','से / From','को / To','गाड़ी सं.\nTrain No.','ट्रॉली, इंजन या कैरेज\nTrolley, Engine or Carriage','कब छूटा\nLeft','कब पहुँचा\nArrived','किया गया कार्य\nWork done','प्रस्तुत की गई रिपोर्ट आदि\nReports, etc., submitted'],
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
    const pageTitle=ta?title:diaryTitle(p,days);
    const rows=[];
    for(const d of days) {
      const legs=d.legs.length?d.legs:[{from:d.location}];
      legs.forEach((l,i)=>{
        const label=l.mode?vehicleName(l):'';
        const cols=ta?[label,l.left,l.arrived,l.from,l.to,d.enhanced||'',d.ordinary||'']:
          [l.from,l.to,label,l.vehicle,l.left,l.arrived];
        const stationary=!ta&&!l.mode&&['rest','nh','leave','other'].includes(d.kind);
        if(!ta&&d.kind==='hq'&&!l.mode) cols.fill('-',1);
        if(stationary) cols[0]=dayLabel(d);
        const work=stationary&&d.text===cols[0]?'':d.text;
        const values=[dateText(d.date),...cols,work];
        if(!ta) values.push(d.reports||'');
        rows.push({values,span:legs.length,first:i===0,stationary});
      });
    }
    const signatures=ta?['नियंत्रण अधिकारी / Controlling Officer','कार्यालय प्रधान / Head of Office','कर्मचारी के हस्ताक्षर / Employee signature']:
      ['Submitted to '+(p.submitted||'__________')+'\nThrough proper channel · Date __________',p.footer||'','Signature __________________'];
    return {name:ta?'TA Journal':`Week ${index+1}`,title:pageTitle,identity:ta?identity:[],rows,head:headers[view],signatures,
      total:ta?[data.enhanced,data.ordinary]:null,notes:ta?certificates:[],
      widths:ta?[12,10,9,9,9,9,10,10,22]:[10,10,10,7,10,7,7,26,13]};
  });
}
const merged=(ta,i)=>i===0||i>=(ta?6:7);
// Excel sheet coordinates for merged column headings.
function headerRows(p,ta,railway) {
  const h=p.head;
  return ta?[
    [[1,h[0],1,2],[2,h[1],1,2],[3,h[2],1,2],[4,h[3],1,2],[5,station,2],[7,noDays,2],[9,h[8],1,2]],
    [[5,h[4]],[6,h[5]],[7,h[6]+' Rate'],[8,h[7]+' Rate']]
  ]:[
    [[1,railway,2],[3,p.title,6],[9,diaryRef]],
    [[1,h[0],1,2],[2,station,2],...h.slice(3).map((v,i)=>[i+4,v,1,2])],
    [[2,h[1]],[3,h[2]]]
  ];
}
let pdfResources;
async function loadPdfResources() {
  const fonts={
    Carlito:{normal:'Carlito-Regular.ttf',bold:'Carlito-Bold.ttf'},
    Deva:{normal:'NotoSansDevanagari-Regular.ttf',bold:'NotoSansDevanagari-Bold.ttf'}
  };
  const vfs={};
  const script=new Promise((resolve,reject)=>{
    if(window.pdfMake) return resolve();
    const s=document.createElement('script');
    s.src='./vendor/pdfmake.min.js';
    s.onload=resolve;
    s.onerror=()=>reject(Error('PDF library unavailable. Reopen the app online.'));
    document.head.append(s);
  });
  const files=[...Object.values(fonts).flatMap(f=>Object.values(f)),'Helvetica.afm','Helvetica-Bold.afm'];
  await Promise.all([script,...files.map(async file=>{
    const result=await fetch('./vendor/'+file);
    if(!result.ok) throw Error('PDF fonts unavailable. Reopen the app online.');
    if(file.endsWith('.afm')) vfs['data/'+file]=await result.text();
    else vfs[file]=new Uint8Array(await result.arrayBuffer());
  })]);
  return {fonts,vfs};
}

async function createForms(data,view,print) {
  pdfResources??=loadPdfResources().catch(err=>{pdfResources=null;throw err;});
  const {fonts,vfs}=await pdfResources;
  const ta=view==='ta';
  // Use the local PDFKit stream so the automatic table paginator cannot split a form.
  const doc=window.pdfMake.createPdf({
    info:{title:(ta?'TA Journal':'Weekly Diary')+' · '+monthTitle(data.month)},
    pageSize:'A4',pageOrientation:ta?'portrait':'landscape',pageMargins:0,content:[]
  },undefined,fonts,vfs).getStream();
  const railway=railwayHeader(data.profile,ta);
  return renderForms(doc,data,ta,{railway,ref,formNo,instruction,station,noDays,headers,title,diaryTitle,diaryRef},print);
}
export async function printReport(data,view) {
  await createForms(data,view,true);
  await Promise.all([document.fonts.load('10pt Deva'),document.fonts.load('bold 10pt Deva')]);
  window.print();
}
export async function pdfReport(data,view,week='all') {
  let period=data.month;
  if(view==='diary'&&week!=='all') {
    const index=Number(week)-1;
    if(!data.calendar[index]) throw Error('Choose a week in the loaded month.');
    data={...data,calendar:[data.calendar[index]]};
    period+='-Week-'+(index+1);
  }
  downloadReport(await createForms(data,view,false),view,period,'pdf');
}
function downloadReport(blob,view,month,ext) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=(view==='ta'?'TA-Journal-':'Weekly-Diary-')+month+'.'+ext;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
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
  const railway=railwayHeader(data.profile,ta);
  for(const p of pages(data,view)) {
    const n=p.head.length;
    const sh=wb.addWorksheet(p.name,{pageSetup:{paperSize:9,orientation:ta?'portrait':'landscape',
      fitToPage:true,fitToWidth:1,fitToHeight:ta?0:1,horizontalCentered:true,
      margins:{left:.3,right:.3,top:.35,bottom:.35,header:.1,footer:.1}}});
    if(ta) sh.headerFooter.oddFooter='&CPage &P of &N';
    else sh.views=[{showGridLines:false}];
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
    let r=1;
    if(ta) {
      cell(1,1,railway,5,1,true);cell(1,6,ref,4,1,true);
      cell(2,1,formNo,n,1).alignment={horizontal:'right'};
      cell(3,1,p.title,n,1,true);
      sh.getRow(1).height=22;sh.getRow(3).height=26;
      r=4;
      for(const row of p.identity) {
        for(const [i,c,w] of [[0,1,2],[1,3,3],[2,6,2],[3,8,2]]) {
          const field=cell(r,c,row[i],w,1,i%2===1,false,true);
          if(i%2===1) field.border={bottom:{style:'thin'}};
        }
        sh.getRow(r++).height=30;
      }
      cell(r,1,instruction,n,1);sh.getRow(r++).height=22;
    }
    for(const group of headerRows(p,ta,railway)){
      const bordered=ta||r>1;
      group.forEach(([col,v,width=1,height=1])=>{
        const c=cell(r,col,v,width,height,true,bordered);
        if(!ta) c.font={...c.font,size:r===1?10:9};
      });
      sh.getRow(r).height=ta?32:r===1?Math.max(40,Math.ceil(p.title.length/90)*18):42;
      r++;
    }
    sh.pageSetup.printTitlesRow='1:'+(r-1);
    const first=r;
    for(const row of p.rows) {
      row.values.forEach((v,i)=>{
        if(merged(ta,i)&&!row.first) return;
        if(row.stationary&&i>0&&i<7) {
          if(i===1) cell(r,2,v,6,1,true,true);
          return;
        }
        const c=cell(r,i+1,v,1,merged(ta,i)?row.span:1,false,true,i>=(ta?8:7));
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
  downloadReport(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),view,data.month,'xlsx');
}
