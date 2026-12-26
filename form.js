// Adapted from templates/weekly_diary.html in the supplied Asset Management app.
const types = {travel:'Travel',multi_day:'Multi-day Movement',rest:'Rest',nh:'NH',leave:'Leave',hq:'HQ',other:'Other'};
const dayOptions=day=>Object.entries(types).map(([key,text])=>`<option value="${key}" ${day.day_type===key?'selected':''}>${text}</option>`).join('');
export function renderForm(diary,e,apiEnabled) {
  return `<section class="weekly-diary-page" data-weekly-diary data-viewer-id="${e(location.pathname)}" data-profile-url="#profile" data-rate-display="ordinary" data-timetable-source="local" data-max-legs-per-day="12">
  <section class="weekly-diary-panel weekly-diary-overview" aria-label="Diary overview">
  <header class="weekly-diary-heading">
    <div class="weekly-diary-title-group">
      <div class="weekly-diary-form-mark" aria-hidden="true"><span>G.54</span><small>SR</small></div>
      <div class="weekly-diary-title">
        <p class="weekly-diary-kicker">Southern Railway · Operations record</p>
        <h1>Weekly Diary</h1>
        <p>${e(diary.start_display)} — ${e(diary.end_display)}</p>
      </div>
    </div>
    <dl class="weekly-diary-summary">
      <div><dt>Progress ready</dt><dd>${e(diary.summary.progress_days)}<span>/${e(diary.summary.days)}</span></dd></div>
      <div><dt>Travel legs</dt><dd id="weeklyDiaryTravelCount">${e(diary.summary.travel_legs)}</dd></div>
    </dl>
  </header>

  <div class="weekly-diary-toolbar" aria-label="Diary controls and actions">
    <form novalidate method="get" class="weekly-diary-filters" aria-label="Diary controls">
      <label for="weeklyDiaryMonth">Month<input id="weeklyDiaryMonth" type="month" name="month" value="${e(diary.month)}" required></label>
      
      <label for="weeklyDiaryOperator">Operator<select id="weeklyDiaryOperator" name="user_id" required><option value="local">${e(diary.operator.name)}</option></select></label>
      
      <button class="btn btn-outline-primary" type="submit"><i class="bi bi-arrow-repeat"></i> Load diary</button>
    </form>
    <div class="weekly-diary-actions" data-diary-primary-actions>
      <button id="saveWeeklyDiary" class="btn btn-primary" type="button"><i class="bi bi-floppy"></i> Save diary</button>
      <a class="btn btn-outline-success" data-diary-export href="#excel"><i class="bi bi-file-earmark-excel"></i> Export Excel</a>
      <a class="btn btn-outline-primary" data-diary-export href="#print"><i class="bi bi-file-earmark-pdf"></i> Export PDF</a>
    </div>
    <p id="weeklyDiaryStatus" role="status" aria-live="polite">Save diary changes before exporting.</p>
    <p class="weekly-diary-save-history" id="weeklyDiarySaveHistory" role="status" aria-live="polite"></p>
    <div class="weekly-diary-draft" data-draft-recovery hidden>
      <p data-draft-message></p>
      <div class="weekly-diary-actions">
        <button class="btn btn-sm btn-outline-primary" type="button" data-restore-draft>Restore draft</button>
        <button class="btn btn-sm btn-outline-danger" type="button" data-discard-draft>Discard draft</button>
      </div>
    </div>
    <details class="weekly-diary-readiness" data-readiness>
      <summary>Readiness checklist <span data-readiness-count role="status" aria-live="polite">0 items to review</span></summary>
      <p>Review missing details and journey warnings before saving or exporting. Warnings do not prevent saving valid entries.</p>
      <p data-readiness-status role="status" aria-live="polite"></p>
      <ul data-readiness-list>
        
      </ul>
    </details>
    <section class="weekly-diary-options" aria-label="Diary options and help">
      
      
      
      
      <div class="weekly-diary-options-content">
        <fieldset class="weekly-diary-rate-display" aria-describedby="weeklyDiaryRateDisplayHelp">
          <legend class="visually-hidden">Rate inputs</legend>
          <span class="weekly-diary-option-title" aria-hidden="true">Rates</span>
          <div class="weekly-diary-option-buttons">
            <input class="btn-check" id="diaryRateEnhanced" type="radio" name="rate_display" value="enhanced" data-rate-display-option autocomplete="off"><label class="btn btn-sm btn-outline-primary" for="diaryRateEnhanced">Enhanced</label>
            <input class="btn-check" id="diaryRateOrdinary" type="radio" name="rate_display" value="ordinary" data-rate-display-option autocomplete="off" checked><label class="btn btn-sm btn-outline-primary" for="diaryRateOrdinary">Ordinary</label>
            <input class="btn-check" id="diaryRateBoth" type="radio" name="rate_display" value="both" data-rate-display-option autocomplete="off"><label class="btn btn-sm btn-outline-primary" for="diaryRateBoth">Both</label>
          </div>
          <button class="btn btn-sm btn-outline-secondary weekly-diary-help-button" type="button" data-diary-tooltip title="Choose which rate inputs to show. Values are preserved when switching. TA exports always include both rate columns." aria-label="About rate inputs" aria-describedby="weeklyDiaryRateDisplayHelp"><i class="bi bi-info-circle" aria-hidden="true"></i></button>
          <span class="visually-hidden" id="weeklyDiaryRateDisplayHelp">Choose which rate inputs to show. Values are preserved when switching. TA exports always include both rate columns.</span>
        </fieldset>
        <fieldset class="weekly-diary-rate-display" aria-describedby="weeklyDiaryTimetableHelp">
          <legend class="visually-hidden">Train timings</legend>
          <span class="weekly-diary-option-title" aria-hidden="true">Timings</span>
          <div class="weekly-diary-option-buttons">
            <input class="btn-check" id="diaryTimingsAuto" type="radio" name="timetable_source" value="auto" data-timetable-source autocomplete="off"><label class="btn btn-sm btn-outline-primary" for="diaryTimingsAuto">Auto</label>
            <input class="btn-check" id="diaryTimingsLocal" type="radio" name="timetable_source" value="local" data-timetable-source autocomplete="off" checked><label class="btn btn-sm btn-outline-primary" for="diaryTimingsLocal">Local</label>
            <input class="btn-check" id="diaryTimingsApi" type="radio" name="timetable_source" value="api" data-timetable-source ${apiEnabled?"":"disabled"} autocomplete="off"><label title="Requires a configured timetable service" class="btn btn-sm btn-outline-primary" for="diaryTimingsApi">API</label>
          </div>
          <button class="btn btn-sm btn-outline-secondary weekly-diary-help-button" type="button" data-diary-tooltip title="77 stored trains. Local is the default. Enter a five-digit train number to load timings automatically. Auto uses local timings first, then the API if configured. Local and API use only the selected source. The Timetable button is available with Auto or API. Stored routes contain selected published stops." aria-label="About train timings" aria-describedby="weeklyDiaryTimetableHelp"><i class="bi bi-info-circle" aria-hidden="true"></i></button>
          <span class="visually-hidden" id="weeklyDiaryTimetableHelp">77 stored trains. Local is the default. Enter a five-digit train number to load timings automatically. Auto uses local timings first, then the API if configured. Local and API use only the selected source. The Timetable button is available with Auto or API. Stored routes contain selected published stops.</span>
        </fieldset>
        <div class="weekly-diary-option-links">
          <a class="btn btn-sm btn-outline-primary" href="#timetable" title="View and correct stored train timetables"><i class="bi bi-clock" aria-hidden="true"></i> Timetables</a>
          <a class="btn btn-sm btn-outline-primary" href="#profile" data-diary-tooltip title="Open your TA profile to edit the details used in reports." aria-describedby="weeklyDiaryProfileHelp"><i class="bi bi-person" aria-hidden="true"></i> TA profile</a>
          <button class="btn btn-sm btn-outline-secondary" type="button" data-diary-tooltip title="Ordinary rate days use the first departure to the final arrival: up to 6 hours = 0.30; over 6 to 12 hours = 0.70; over 12 hours = 1.00. You can override the calculated rate. Enter either Enhanced or Ordinary rate per date." aria-describedby="weeklyDiaryRulesHelp"><i class="bi bi-info-circle" aria-hidden="true"></i> TA rules</button>
          <span class="visually-hidden" id="weeklyDiaryProfileHelp">Open your TA profile to edit the details used in reports.</span>
          <span class="visually-hidden" id="weeklyDiaryRulesHelp">Ordinary rate days use the first departure to the final arrival: up to 6 hours = 0.30; over 6 to 12 hours = 0.70; over 12 hours = 1.00. You can override the calculated rate. Enter either Enhanced or Ordinary rate per date.</span>
        </div>
      </div>
    </section>
  </div>

    </section>

  <div class="weekly-diary-workspace">
    <div class="weekly-diary-controls">
      <nav class="weekly-diary-panel weekly-diary-week-index" aria-label="Weeks in this diary">
        <span>Weeks</span>
        ${diary.weeks.map((week,index)=>`<a href="#week-${e(week.end)}"><strong>${String(index+1).padStart(2,'0')}</strong><small>${e(week.start_display)}–${e(week.end_display)}</small></a>`).join('')}
        <div class="weekly-diary-scroll-actions" data-diary-scroll-actions role="group" aria-label="Diary actions" hidden>
          <button class="btn btn-primary" type="button" data-diary-save-secondary><i class="bi bi-floppy" aria-hidden="true"></i> Save diary</button>
          <a class="btn btn-outline-primary" data-diary-export href="#print"><i class="bi bi-file-earmark-pdf" aria-hidden="true"></i> Export PDF</a>
          <a class="btn btn-outline-success" data-diary-export href="#excel"><i class="bi bi-file-earmark-excel" aria-hidden="true"></i> Export Excel</a>
          <small data-diary-secondary-status></small>
        </div>
      </nav>
    </div>

    <div class="weekly-diary-weeks">
      ${diary.weeks.map((week,index)=>`
      <section class="weekly-diary-week" aria-labelledby="week-${e(week.end)}">
        <header>
          <div class="weekly-diary-week-title"><span>${String(index+1).padStart(2,'0')}</span><div><small>Sunday–Saturday</small><h2 id="week-${e(week.end)}">Week ending ${e(week.end_display)}</h2></div></div>
          <div class="weekly-diary-week-summary">
            <div class="weekly-diary-week-progress"><span><strong>${e(week.progress_count)}</strong> of 7 progress days</span><progress value="${e(week.progress_count)}" max="7">${e(week.progress_count)} of 7</progress></div>
            <div class="weekly-diary-week-meta"><span><strong data-week-travel-count>${e(week.travel_leg_count)}</strong> travel legs</span></div>
          </div>
        </header>
        <div class="weekly-diary-days">
          ${week.days.map(day=>`
          <article class="weekly-diary-day ${day.progress_text?'':'is-missing'}" data-day="${e(day.date)}" data-version="${e(day.version)}">
            <div class="weekly-diary-travel" aria-label="Travel details for ${e(day.date)}">
              <div class="weekly-diary-day-options">
                <label>Day type
                  <select class="form-select" name="day_type" data-day-field data-day-type>${dayOptions(day)}</select>
                </label>
                <label class="weekly-diary-hq" data-hq-field hidden>HQ location
                  <input class="form-control" name="hq_location" data-day-field maxlength="100" value="${e(day.hq_location)}">
                </label>
                <label class="weekly-diary-other" data-other-field hidden>Custom day type
                  <input class="form-control" name="custom_day_label" data-day-field maxlength="100" value="${e(day.custom_day_label)}" placeholder="e.g. Office duty">
                </label>
                <p class="weekly-diary-ta-note" data-day-ta-note hidden>TA is zero. This date appears only in Weekly Diary.</p>
              </div>
              <div class="weekly-diary-empty weekly-diary-stationary" data-day-stationary hidden></div>
              <div class="weekly-diary-leg-list" data-legs role="region" tabindex="0" aria-label="Daily movements for ${e(day.date_display)}; scroll horizontally to view all columns"></div>
              ${day.in_claim_month ? `
              <div class="weekly-diary-rates" data-day-rates>
                <label data-rate-field="enhanced"><span>Enhanced rate days</span><input class="form-control" type="text" inputmode="decimal" name="enhanced_days" data-day-field maxlength="8" value="${e(day.enhanced_days)}"></label>
                <label data-rate-field="ordinary"><span>Ordinary rate days</span><input class="form-control" type="text" inputmode="decimal" name="ordinary_days" data-day-field maxlength="8" value="${e(day.ordinary_days)}" aria-describedby="ordinaryRateNote-${e(day.date)}"><input type="hidden" name="ordinary_rate_mode" data-day-field value="${e(day.ordinary_rate_mode)}"><small class="weekly-diary-rate-note" id="ordinaryRateNote-${e(day.date)}" data-ordinary-note aria-live="polite"></small></label>
                <button class="btn btn-sm btn-outline-primary weekly-diary-rate-reset" type="button" data-calculate-ordinary data-diary-tooltip aria-label="Use calculated ordinary rate" title="Use calculated ordinary rate" hidden><i class="bi bi-calculator" aria-hidden="true"></i></button>
              </div>
              ` : ''}
            </div>
            <div class="weekly-diary-side">
              <div class="weekly-diary-day-actions">
                <button class="btn btn-sm btn-outline-primary" type="button" data-add-leg aria-label="Add movement for ${e(day.date_display)}"><i class="bi bi-plus-lg" aria-hidden="true"></i> Add movement</button>
                <button class="btn btn-sm btn-outline-primary" type="button" data-copy-day aria-label="Copy day movements for ${e(day.date_display)}" disabled><i class="bi bi-copy" aria-hidden="true"></i> Copy day</button>
                <button class="btn btn-sm btn-outline-primary" type="button" data-paste-day aria-label="Paste day movements into ${e(day.date_display)}" disabled><i class="bi bi-clipboard" aria-hidden="true"></i> Paste day</button>
              </div>
              <aside class="weekly-diary-source" aria-label="Progress for ${e(day.date_display)}">
                <span class="weekly-diary-duty" data-progress-status><i class="bi ${day.progress_text?'bi-check-circle-fill':'bi-exclamation-circle-fill'}" aria-hidden="true"></i>${e(day.duty_label)}</span>
                <div data-progress-remark-host></div>
                <div data-original-progress>
                <div class="weekly-diary-readout"><span>Work done</span><p>${e(day.progress_text)}</p></div>
                </div>
              </aside>
              <div class="day-tools">
                <input type="hidden" data-day-field name="progress" value="${e(day.progress_text)}">
                <button type="button" class="btn btn-sm btn-outline-primary" data-action="progress"><i class="bi bi-clipboard-check"></i> Daily Progress</button>
                <button type="button" class="btn btn-sm btn-outline-danger" data-action="clear" aria-label="Clear ${e(day.date_display)}" title="Clear day"><i class="bi bi-trash"></i></button>
              </div>
            </div>
            <div class="weekly-diary-day-report" data-remark-editor>
              <div class="weekly-diary-day-fields">
                <div class="weekly-diary-purpose">
                  <div class="weekly-diary-progress-heading">
                    <label class="weekly-diary-duty" for="diaryRemark-${e(day.date)}" data-remark-label><i class="bi ${day.progress_text?'bi-check-circle-fill':'bi-exclamation-circle-fill'}" aria-hidden="true"></i><span data-progress-label>${e(day.duty_label)}</span></label>
                    <button class="btn btn-sm btn-outline-secondary weekly-diary-help-button" type="button" data-progress-help data-diary-tooltip title="Edit the progress to use it as the diary remark. Clear your edit to restore the original progress." aria-label="About editing progress" aria-describedby="remarkHelp-${e(day.date)}"><i class="bi bi-info-circle" aria-hidden="true"></i></button>
                  </div>
                  <textarea id="diaryRemark-${e(day.date)}" class="form-control" name="journey_purpose" data-day-field data-day-remark maxlength="600" rows="3" placeholder="Remark" aria-describedby="remarkHelp-${e(day.date)}">${e(day.entered_remark)}</textarea>
                </div>
                <small class="visually-hidden" id="remarkHelp-${e(day.date)}" data-remark-help>Optional. Add a remark for this date when needed.</small>
              </div>
            </div>
          </article>
          `).join('')}
        </div>
      </section>
      `).join('')}
    </div>
  </div>
</section>`;
}
