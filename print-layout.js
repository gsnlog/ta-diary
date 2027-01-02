// Southern Railway forms, in points. Match the supplied weekly_diary_reports.py
// page geometry. Compute complete pages before drawing to PDF or printing SVG.
import {dayLabel,monthTitle,offset,vehicleName} from './model.js';
import {certificates} from './certificate.js';

const TA={widths:[51,44,43,43,43,43,48,45,43,109],left:52,top:28,height:841.89-64};
const DIARY={widths:[62,76,76,42,62,50,50,209,89],left:56,top:27,height:595.28-61};
const sum=values=>values.reduce((a,b)=>a+b,0);
const span=(values,start,count)=>sum(values.slice(start,start+count));
const dateText=date=>date.split('-').reverse().join('/');
const rate=n=>String(Math.round(n*10000)/10000);
const paragraph=s=>String(s||'').trim().replace(/\s+/g,' ');
const style=(size,align='center',bold=false,box=false)=>({size,align,bold,box});
const movement=style(8.6,'center',false,true),date=style(8.6,'center',true,true);
const purpose=style(8.6,'left',false,true),heading=style(9,'center',true);
const header=style(9,'center',true,true),small=style(7.2,'center',true,true);
const label=style(9,'right',true,true),caption=style(8.5,'left');
const field={...style(9,'left',true),rule:'dashed'},signature=style(8.5);
const note={...style(6.6,'left',true),leading:1.1};
const cell=(row,col,value='',appearance=movement,cols=1,rows=1)=>({
  row,col,value:String(value??''),appearance,cols,rows,size:appearance.size
});
const height=b=>sum(b.heights);
const gap=h=>({heights:[h],cells:[]});

function typography(doc) {
  const widths=new Map();
  function runs(text,bold) {
    return text.split(/([\u0900-\u097f\u200c\u200d\u20b9]+)/u).map((s,i)=>{
      const font=i%2?'NotoSansDevanagari-'+(bold?'Bold':'Regular')+'.ttf':
        /[^\x20-\xff\u2010-\u2026]/.test(s)?'Carlito-'+(bold?'Bold':'Regular')+'.ttf':
        bold?'Helvetica-Bold':'Helvetica';
      const key=font+'|'+s;
      if(!widths.has(key)) widths.set(key,s?doc.font(font).fontSize(1).widthOfString(s):0);
      return {font,s,advance:widths.get(key)};
    }).filter(r=>r.s);
  }
  const measure=(s,bold)=>sum(runs(s,bold).map(r=>r.advance));
  function wrap(c,width,size=c.size) {
    const {bold}=c.appearance;
    const indent=c.appearance===note?'      ':'';
    const room=(width-7)/size-measure(indent,bold);
    const lines=[];
    for(const part of c.value.split('\n')) {
      let line='';
      for(const word of part.trim().split(/\s+/)) {
        const candidate=line?line+' '+word:word;
        if(measure(candidate,bold)<=room) {line=candidate;continue;}
        if(line) lines.push(line);
        line=word;
        if(measure(word,bold)>room) {
          line='';
          for(const char of word) {
            if(line&&measure(line+char,bold)>room) {lines.push(line);line='';}
            line+=char;
          }
        }
      }
      lines.push(line);
    }
    return lines.map((s,i)=>(i===0&&c.point?c.point+'.   ':indent)+s);
  }
  return {runs,measure,wrap};
}

// Expand rows to contain wrapped text before deciding where to break the month.
function buildPages(data,ta,labels,type) {
  const layout=ta?TA:DIARY;
  const width=c=>span(layout.widths,c.col,c.cols);
  const {railway,ref,formNo,instruction,station,noDays,headers,title,diaryTitle,diaryRef}=labels;
  const h=headers[ta?'ta':'diary'];
  const p=data.profile;
  function block(heights,cells) {
    for(const c of [...cells].sort((a,b)=>a.rows-b.rows)) {
      if(!c.value) continue;
      const lines=type.wrap(c,c.ruleWidth||width(c));
      const needed=Math.ceil(lines.length*c.size*(c.appearance.leading||1.23)+2);
      const extra=needed-span(heights,c.row,c.rows);
      if(extra>0) for(let i=c.row;i<c.row+c.rows;i++) heights[i]+=extra/c.rows;
    }
    return {heights,cells};
  }
  function taHeader(carry) {
    const period=monthTitle(data.month).slice(0,3).toUpperCase()+' - '+data.month.slice(0,4);
    const fields=[
      ['नाम / Name',p.name,'दावे की अवधि / Claim for the period',period],
      ['भविष्य निधि सं. / PF No.',p.pf,'प्रधान कार्यालय / Hd.Qrs. / Station',p.hq],
      ['क. / टिकट सं. / Staff / T.No.',p.staff,'बिल यूनिट / Bill Unit',p.unit],
      ['पदनाम / Designation',p.designation,'मंडल / Division',p.division],
      ['वेतन / Pay',p.pay,'शाखा / Branch',p.branch]
    ];
    const cells=[
      cell(0,0,railway,style(10.5,'left',true),5),
      {...cell(0,5,ref,{...style(8.5,'center',true),rule:'solid'},5),ruleWidth:type.measure(formNo,true)*8},
      cell(1,5,formNo,style(8,'right',true),5),
      cell(2,0,title,style(10.5,'center',true),10),
      cell(8,0,instruction,style(8,'center',true),10),
      ...fields.flatMap(([a,b,c,d],i)=>[cell(i+3,0,a,caption,3),cell(i+3,3,b,field,3),
        cell(i+3,6,c,caption,3),cell(i+3,9,d,field)]),
      ...h.slice(0,4).map((s,i)=>cell(9,i,s,small,1,2)),
      cell(9,4,station,small,2),cell(9,6,noDays,small,2),cell(9,8,h[8],small,2,2),
      cell(10,4,'से From',small),cell(10,5,'तक To',small),
      cell(10,6,h[6]+' Rate',small),cell(10,7,h[7]+' Rate',small),
      cell(11,0,carry?'Brought forward':'',label,6),
      cell(11,6,carry?rate(carry[0]):'',date),cell(11,7,carry?rate(carry[1]):'',date),
      cell(11,8,'',movement,2)
    ];
    return block([17,10,20,13,13,13,13,13,15,16,22,13],cells);
  }
  function taFooter(totals) {
    const footer=block([15,0,0,0,0,38,24],[
      cell(0,0,'Total',label,6),cell(0,6,rate(totals[0]),header),
      cell(0,7,rate(totals[1]),header),cell(0,8,'',movement,2),
      ...certificates.map((s,i)=>({...cell(i+1,0,s,note,10),point:i===1||i===2?i:0})),
      cell(6,0,'नियंत्रण अधिकारी /\nControlling Officer',signature,3),
      cell(6,3,'कार्यालय प्रधान /\nHead of Office',signature,4),
      cell(6,7,'यात्रा भत्ते का दावा करनेवाले कर्मचारी के हस्ताक्षर\nSignature of the Employee claiming TA',signature,3)
    ]);
    footer.heights[5]+=Math.max(0,174-height(footer));
    return footer;
  }
  function diaryHeader(week) {
    const column=style(7.5,'center',true,true),compact=style(7,'center',true,true);
    return block([37,26,26],[
      cell(0,0,railway,heading,2),cell(0,2,diaryTitle(p,week),heading,6),
      cell(0,8,diaryRef,style(7.5,'center',true)),cell(1,0,h[0],column,1,2),
      cell(1,1,station,column,2),cell(2,1,h[1],column),cell(2,2,h[2],column),
      ...h.slice(3).map((text,i)=>cell(1,i+3,text,[0,1,5].includes(i)?compact:column,1,2))
    ]);
  }
  function diaryFooter() {
    return block([27,16],[
      cell(0,0,'Submitted to '+(p.submitted||'__________')+'\nThrough proper Channel',caption,4),
      cell(1,0,'Date _____________________________',caption,4),
      cell(0,4,p.footer||'',signature,3),
      cell(0,7,'Signature _________________________',style(8.5,'right'),2)
    ]);
  }
  function dayBlock(d) {
    const rows=Math.max(ta||d.legs.some(l=>l.arrival)?1:2,d.legs.length);
    const heights=Array(rows).fill(13.5);
    const cells=[cell(0,0,dateText(d.date),date,1,rows)];
    let showPurpose=true;
    if(!ta&&!d.legs.length&&['rest','nh','leave','other'].includes(d.kind)) {
      showPurpose=d.text!==dayLabel(d);
      cells.push(cell(0,1,dayLabel(d),header,6,rows));
    } else if(!ta&&!d.legs.length&&d.kind==='hq') {
      for(let col=1;col<=6;col++) cells.push(cell(0,col,col===1?d.location:'-',movement,1,rows));
    } else {
      for(let i=0;i<rows;i++) {
        const l=d.legs[i]||{};
        const train=l.mode?vehicleName(l):'';
        const arrived=l.offset&&!l.arrival?l.arrived+' (+'+l.offset+')':l.arrived;
        const values=ta?[train,l.left,arrived,l.from,l.to]:[l.from,l.to,train,l.vehicle,l.left,arrived];
        values.forEach((v,j)=>{
          const c=cell(i,j+1,v==='–'?'-':v);
          if(ta&&c.value) c.size=Math.min(c.size,(width(c)-7)*.9999/type.measure(c.value,false));
          cells.push(c);
        });
      }
    }
    if(ta) for(const [i,key] of ['enhanced','ordinary'].entries())
      cells.push(cell(0,6+i,d[key]||d.rate===key?rate(d[key]):'',date,1,rows));
    cells.push(cell(0,ta?8:7,showPurpose?paragraph(d.text):'',purpose,ta?2:1,rows));
    if(!ta) cells.push(cell(0,8,paragraph(d.reports),movement,1,rows));
    return {...block(heights,cells),day:d};
  }
  function mergeDays(days) {
    const heights=[],cells=[];
    let last,previous;
    for(const b of days) {
      if(!previous||offset(previous,1)!==b.day.date) last=null;
      for(const item of b.cells) {
        const c={...item,row:item.row+heights.length};
        if(c.appearance===purpose) {
          if(c.value&&last?.value===c.value&&last.row+last.rows===c.row) {
            last.rows+=c.rows;
            continue;
          }
          last=c;
        }
        cells.push(c);
      }
      previous=b.day.date;
      heights.push(...b.heights);
    }
    return {heights,cells};
  }
  function resize(b,scale,fontScale) {
    const heights=b.heights.map(h=>h*scale);
    const cells=b.cells.map(c=>{
      const room=span(heights,c.row,c.rows);
      const available=room-Math.min(2,room*.12);
      const fits=size=>type.wrap(c,width(c),size).length*size*(c.appearance.leading||1.23)<=available;
      let size=c.size*fontScale;
      if(c.value&&!fits(size)) {
        let low=0,high=size;
        for(let i=0;i<14;i++) {
          const mid=(low+high)/2;
          if(fits(mid)) low=mid; else high=mid;
        }
        size=low;
      }
      return {...c,size,ruleWidth:c.ruleWidth&&c.ruleWidth*fontScale};
    });
    return {heights,cells};
  }
  if(!ta) return data.calendar.map(week=>{
    const top=diaryHeader(week),bottom=diaryFooter(),body=mergeDays(week.map(dayBlock));
    const scale=(layout.height-height(top)-height(bottom)-71)/height(body);
    return [top,resize(body,scale,Math.min(1.25,scale)),gap(71),bottom];
  });

  // Balance complete dates across the two sides of the monthly form.
  const days=data.claims.map(dayBlock),totals=[0,0];
  const used=sum(days.map(height)),capacity=layout.height-height(taHeader())-height(taFooter(totals));
  let groups=[days];
  if(used>capacity&&days.length>1) {
    let split=1,delta=Infinity,running=0;
    for(let i=1;i<days.length;i++) {
      running+=height(days[i-1]);
      const diff=Math.abs(running-used/2);
      if(diff<delta) {split=i;delta=diff;}
    }
    groups=[days.slice(0,split),days.slice(split)];
  }
  return groups.map((group,index)=>{
    const top=taHeader(index?totals:null),body=mergeDays(group);
    for(const {day} of group) {
      totals[0]+=day.enhanced;
      totals[1]+=day.ordinary;
    }
    const bottom=taFooter(totals);
    const spare=layout.height-height(top)-height(body)-height(bottom);
    const blanks=Math.min(32-body.heights.length,Math.floor(spare/13.5));
    for(let i=0;i<blanks;i++) {
      const row=body.heights.length;
      body.heights.push(13.5);
      for(let col=0;col<=8;col++) body.cells.push(cell(row,col,'',movement,col===8?2:1));
    }
    const page=[top,body,bottom];
    const scale=Math.min(1,layout.height/sum(page.map(height)));
    return page.map(b=>resize(b,scale,scale));
  });
}

// Both renderers use the same text baselines and grid coordinates.
function draw(layout,pages,type,output) {
  const x=[layout.left];
  for(const w of layout.widths) x.push(x.at(-1)+w);
  for(const [i,page] of pages.entries()) {
    output.start(i);
    let top=layout.top;
    for(const b of page) {
      const y=[top];
      for(const h of b.heights) y.push(y.at(-1)+h);
      for(const c of b.cells) {
        const {appearance:a,size}=c;
        const upper=y[c.row],lower=y[c.row+c.rows];
        let left=x[c.col],width=x[c.col+c.cols]-left;
        if(c.ruleWidth) {left+=width-3-c.ruleWidth;width=c.ruleWidth;}
        if(a.box) output.box(left,upper,width,lower-upper);
        if(a.rule) output.rule(left,lower,width,a.rule==='dashed');
        if(!c.value) continue;
        const lines=type.wrap(c,width),leading=size*(a.leading||1.23);
        let baseline=(upper+lower-lines.length*leading)/2+size;
        for(const line of lines) {
          const length=type.measure(line,a.bold)*size;
          const start=left+(a.align==='center'?(width-length)/2:a.align==='right'?width-length-3:3);
          output.text(line,start,baseline,size,a.bold,length);
          baseline+=leading;
        }
      }
      top=y.at(-1);
    }
    if(layout===TA) {
      const footer=`Page ${i+1} of ${pages.length}`,size=9;
      const length=type.measure(footer,false)*size;
      output.text(footer,(x[0]+x.at(-1)-length)/2,layout.top+layout.height+16,size,false,length);
    }
  }
}

export function renderForms(doc,data,ta,labels,print) {
  const type=typography(doc);
  const pages=buildPages(data,ta,labels,type);
  if(print) {
    const paper=document.querySelector('#paper');
    const [width,height]=ta?[595.28,841.89]:[841.89,595.28];
    const css=document.createElement('style');
    css.textContent='@page{size:A4 '+(ta?'portrait':'landscape')+';margin:0}';
    paper.replaceChildren(css);
    let svg;
    function element(name,attributes) {
      const node=document.createElementNS('http://www.w3.org/2000/svg',name);
      for(const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
      return node;
    }
    draw(ta?TA:DIARY,pages,type,{
      start(){
        svg=element('svg',{viewBox:'0 0 '+width+' '+height,width:'100%',height:(height-.8)+'pt'});
        paper.append(svg);
      },
      box(x,y,width,height){svg.append(element('rect',{x,y,width,height,stroke:'black','stroke-width':.45,fill:'none'}));},
      rule(x,y,w,dashed){svg.append(element('line',{x1:x,y1:y,x2:x+w,y2:y,stroke:'black','stroke-width':.45,'stroke-dasharray':dashed?'1 1':'none'}));},
      text(line,x,y,size,bold,length){
        if(!length) return;
        const node=element('text',{x,y,'font-size':size,'font-weight':bold?700:400,textLength:length,lengthAdjust:'spacingAndGlyphs'});
        node.textContent=line;
        svg.append(node);
      }
    });
    doc.resume();
    doc.end();
    return;
  }
  draw(ta?TA:DIARY,pages,type,{
    start(i){if(i) doc.addPage();doc.lineWidth(.45);},
    box(x,y,w,h){doc.rect(x,y,w,h).stroke();},
    rule(x,y,w,dashed){
      if(dashed) doc.dash(1,{space:1});
      doc.moveTo(x,y).lineTo(x+w,y).stroke();
      if(dashed) doc.undash();
    },
    text(line,x,y,size,bold){
      for(const {font,s,advance} of type.runs(line,bold)) {
        doc.font(font).fontSize(size).text(s,x,y,{lineBreak:false,baseline:'alphabetic'});
        x+=advance*size;
      }
    }
  });
  return new Promise((resolve,reject)=>{
    const chunks=[];
    doc.on('data',chunk=>chunks.push(chunk));
    doc.on('error',reject);
    doc.on('end',()=>resolve(new Blob(chunks,{type:'application/pdf'})));
    doc.end();
  });
}
