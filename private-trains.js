import {weekdays,validateTrain} from './model.js';

export function trainEditor({popup,e,train,save,back}) {
  popup(train?'Edit private train':'Add private train',`
    <form id="privateTrain">
      <p>Saved on this device and included in your private backups and Google Drive sync. Only you can see it in your timetable.</p>
      <div class="train-fields">
        <label>Train number<input name="number" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" placeholder="5 digits" required value="${e(train?.number)}" ${train?'readonly':''}></label>
        <label>Train name<input name="trainName" required maxlength="100" value="${e(train?.name)}"></label>
      </div>
      <fieldset class="service-days"><legend>Runs from origin</legend>
        ${weekdays.map(d=>`<label><input type="checkbox" name="days" value="${d}" ${!train||train.running_days==='Daily'||train.running_days.includes(d)?'checked':''}>${d}</label>`).join('')}
      </fieldset>
      <div class="sectionHead"><strong>Stops in travel order</strong><button type="button" id="addStop">+ Add stop</button></div>
      <small>Use day 2 after midnight. A departure before arrival at the same stop counts as the next day.</small>
      <div id="stops"></div>
      <p role="alert"></p>
      <div class="saveRow"><button type="button" class="plain" id="cancelTrain">Cancel</button>
        <button class="primary">Save train</button></div>
    </form>`);
  const form=document.querySelector('#privateTrain'),stops=form.querySelector('#stops');
  const rows=()=>Array.from(stops.children);
  function refresh() {
    rows().forEach((row,i)=>{
      const first=i===0,last=i===stops.children.length-1;
      row.querySelector('strong').textContent=first?'Origin':last?'Destination':'Stop '+(i+1);
      row.querySelector('button').hidden=first||last;
      for(const [name,skip] of [['arrival',first],['departure',last]]) {
        const input=row.querySelector('[name='+name+']');
        input.disabled=skip;
        input.required=!skip;
        input.parentElement.hidden=skip;
      }
    });
  }
  function add(stop={},before=null) {
    const row=document.createElement('section');
    row.className='train-stop';
    row.innerHTML=`<div class="sectionHead"><strong></strong><button type="button" class="plain">Remove</button></div>
      <div class="train-fields">
        <label>Code<input required maxlength="10" name="code" autocapitalize="characters" value="${e(stop.code)}"></label>
        <label>Station name<input required maxlength="100" name="station" value="${e(stop.name)}"></label>
      </div><div class="train-times">
        <label>Day<input type="number" min="1" max="9" name="day" required value="${stop.arrival_day||1}" ${!stops.children.length?'readonly':''}></label>
        <label>Arrival<input type="time" name="arrival" value="${e(stop.arrival)}"></label>
        <label>Departure<input type="time" name="departure" value="${e(stop.departure)}"></label>
      </div>`;
    row.querySelector('button').onclick=()=>{row.remove();refresh();};
    stops.insertBefore(row,before);
    return row;
  }
  for(const stop of train?.route||[{},{}]) add(stop);
  refresh();
  form.querySelector('#addStop').onclick=()=>{
    const row=add({},stops.lastElementChild);
    refresh();
    row.querySelector('input').focus();
  };
  form.querySelector('#cancelTrain').onclick=back;
  form.onsubmit=event=>{
    event.preventDefault();
    const input=new FormData(form),days=input.getAll('days');
    const number=input.get('number');
    const route=rows().map((row,i)=>{
      const value=name=>row.querySelector('[name='+name+']').value.trim();
      const arrival=value('arrival')||null,departure=value('departure')||null,day=Number(value('day'));
      return {sequence:i+1,code:value('code').toUpperCase(),name:value('station'),arrival,departure,
        arrival_day:day,departure_day:day+(arrival&&departure&&departure<arrival?1:0)};
    });
    const record={number,name:input.get('trainName').trim(),running_days:days.length===7?'Daily':days.join(', '),route};
    try {
      validateTrain('train:'+number,record);
      save(record);
    } catch(error) {form.querySelector('[role=alert]').textContent=error.message;}
  };
}
