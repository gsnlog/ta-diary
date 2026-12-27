// Adapted from static/weekly-diary.js. The PWA supplies data and persistence.
import {draftPrefix,isCurrent} from './accounts.js';
export function mountDiary(diary, request) {
  const root = document.querySelector('[data-weekly-diary]');
  const movementModes = Object.fromEntries(diary.movement_modes.map(({value, ...rules}) => [value, rules]));
  const status = document.getElementById('weeklyDiaryStatus');
  const saveButton = document.getElementById('saveWeeklyDiary');
  const secondarySaveButton = root.querySelector('[data-diary-save-secondary]');
  const saveButtons = [saveButton, secondarySaveButton].filter(Boolean);
  const primaryActions = root.querySelector('[data-diary-primary-actions]');
  const scrollActions = root.querySelector('[data-diary-scroll-actions]');
  if (primaryActions && scrollActions) {
    const showScrollActions = show => {
      if (!show && scrollActions.contains(document.activeElement)) {
        const active = document.activeElement;
        const original = active === secondarySaveButton ? saveButton
          : [...primaryActions.querySelectorAll('[data-action]')].find(button =>
              button.dataset.action === active.dataset.action && button.dataset.report === active.dataset.report);
        original?.focus({preventScroll: true});
      }
      scrollActions.hidden = !show;
    };
    if (typeof window.IntersectionObserver === 'function') {
      const observer = new IntersectionObserver(([entry]) => {
        showScrollActions(!entry.isIntersecting && entry.boundingClientRect.height > 0 && entry.boundingClientRect.bottom <= 0);
      });
      observer.observe(primaryActions);
    } else {
      const updateActions = () => {
        const rect = primaryActions.getBoundingClientRect();
        showScrollActions(rect.height > 0 && rect.bottom <= 0);
      };
      window.addEventListener('scroll', updateActions, {passive: true});
      window.addEventListener('resize', updateActions);
      updateActions();
    }
  }
  function focusSaveButton() {
    (scrollActions && !scrollActions.hidden && secondarySaveButton ? secondarySaveButton : saveButton).focus();
  }
  function setSaveBusy(busy) {
    saveButtons.forEach(button => {
      button.disabled = busy;
      button.setAttribute('aria-busy', String(busy));
      window.DesktopUI?.setBusy(button, busy);
    });
  }

  const travelCount = document.getElementById('weeklyDiaryTravelCount');
  const maxLegsPerDay = Number(root.dataset.maxLegsPerDay);
  const helpTriggers = [...root.querySelectorAll('[data-diary-tooltip]')];
  const connectionFields = new Set();
  let connectionDescriptionId = 0;
  function initializeHelp() {
    if (!window.bootstrap?.Tooltip) return;
    helpTriggers.forEach(trigger => {
      const description = trigger.getAttribute('aria-describedby');
      const tooltip = window.bootstrap.Tooltip.getOrCreateInstance(trigger, {
        // A positioned, scaled parent keeps Popper aligned with desktop zoom.
        container: trigger.closest('.weekly-diary-rate-display, .weekly-diary-option-links, .weekly-diary-progress-heading') || root,
        trigger: 'hover focus', placement: 'bottom', boundary: 'viewport',
        delay: {show: 150, hide: 150}, customClass: 'weekly-diary-help-tooltip'
      });
      trigger._diaryTooltip = tooltip;
      trigger.addEventListener('keydown', event => { if (event.key === 'Escape') tooltip.hide(); });
      trigger.addEventListener('inserted.bs.tooltip', () => {
        if (description) trigger.setAttribute('aria-describedby', [...new Set(`${description} ${trigger.getAttribute('aria-describedby') || ''}`.trim().split(/\s+/))].join(' '));
      });
      trigger.addEventListener('hidden.bs.tooltip', () => {
        if (description) trigger.setAttribute('aria-describedby', description);
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initializeHelp, {once: true});
  else initializeHelp();
  const pasteButtons = root.querySelectorAll('[data-paste-day]');
  let copiedLegs = [];
  let copiedMovement = null;
  let dirty = false;
  let editRevision = 0;

  let rateDisplay = 'ordinary';
  const draftKey = draftPrefix+diary.month;
  const previousKey = `weeklyDiaryDraft:v1:${root.dataset.viewerId}:${diary.operator.id}:${diary.month}`;
  if(draftPrefix.endsWith(':local:')&&previousKey!==draftKey&&localStorage.getItem(previousKey)&&!localStorage.getItem(draftKey)) {
    localStorage.setItem(draftKey,localStorage.getItem(previousKey));
    localStorage.removeItem(previousKey);
  }
  const draftLifetime = 7 * 24 * 60 * 60 * 1000;
  const recovery = root.querySelector('[data-draft-recovery]');
  const saveHistory = document.getElementById('weeklyDiarySaveHistory');
  let baseline;
  let pendingDraft = null;
  let knownDraft = null;
  let draftTimer;
  let checkTimer;
  let checkController;
  let composing = false;
  let localSavedAt = null;
  const continuationRows = new Map();
  let movementId = 0;
  let journeyGroups = '';
  try {
    const stored = sessionStorage.getItem('weeklyDiaryRateDisplay');
    if (['enhanced', 'ordinary', 'both'].includes(stored)) rateDisplay = stored;
  } catch (_) { /* Display selection still works when storage is unavailable. */ }

  function applyRateDisplay() {
    root.dataset.rateDisplay = rateDisplay;
    root.querySelectorAll('[data-rate-display-option]').forEach(option => { option.checked = option.value === rateDisplay; });
    root.querySelectorAll('[data-rate-field]').forEach(field => { field.hidden = rateDisplay !== 'both' && field.dataset.rateField !== rateDisplay; });
  }

  function timetableSource() {
    return root.querySelector('[data-timetable-source]:checked')?.value || 'local';
  }

  function applyTimetableSource() {
    root.dataset.timetableSource = timetableSource();
    root.querySelectorAll('[data-leg]').forEach(row => {
      row.querySelector('[data-lookup]').hidden = timetableSource() === 'local' || row.querySelector('[data-mode]').value !== 'train';
    });
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
  }

  function updateTravelCounts() {
    let total = 0;
    root.querySelectorAll('.weekly-diary-week').forEach((week, index) => {
      const legs = diary.weeks[index].days.reduce((sum, item) => {
        const day = root.querySelector(`[data-day="${item.date}"]`);
        return sum + (!day || day.dataset.noTa === 'true' ? 0 : day.querySelectorAll('[data-leg]').length);
      }, 0);
      const count = week.querySelector('[data-week-travel-count]');
      if (count) count.textContent = String(legs);
      total += legs;
    });
    if (travelCount) travelCount.textContent = String(total);
  }

  function setStatus(message, tone) {
    status.textContent = message;
    status.dataset.tone = tone || '';
    const secondaryStatus = scrollActions?.querySelector('[data-diary-secondary-status]');
    if (secondaryStatus) {
      secondaryStatus.textContent = message;
      secondaryStatus.dataset.tone = tone || '';
    }
  }

  function markDirty(message = 'Unsaved diary changes.') {
    dirty = true;
    editRevision += 1;
    root.querySelectorAll('[data-leg]').forEach(updateTimeTooltip);
    updateConnections();
    syncJourneyRows();
    updateTravelCounts();
    setStatus(message, 'warning');
    clearTimeout(draftTimer);
    clearTimeout(checkTimer);
    checkController?.abort();
    if (!composing) {
      draftTimer = setTimeout(storeDraft, 600);
      checkTimer = setTimeout(refreshReadiness, 700);
    }
  }

  function dateTemplate(day) {
    return `<time class="weekly-diary-date" datetime="${escapeHtml(day.date)}">
      <strong>${escapeHtml(day.date_display)}</strong>
      <span>${escapeHtml(day.day_name)}</span>
    </time>`;
  }

  function dateDistance(start, end) {
    return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000);
  }

  function shiftDate(value, days) {
    const timestamp = Date.parse(`${value}T00:00:00Z`) + days * 86400000;
    return Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : '';
  }

  function updateMovementDates(row) {
    const day = row.closest('[data-day]');
    const multiDay = day.querySelector('[data-day-type]').value === 'multi_day';
    const enabled = multiDay && row.querySelector('[data-multi-day]').checked;
    const departure = row.querySelector('[data-departure-date]');
    departure.disabled = !multiDay;
    departure.closest('label').hidden = !multiDay;
    row.querySelector('[data-movement-date-label]').hidden = multiDay;
    const arrival = row.querySelector('[data-arrival-date]');
    if (enabled && !arrival.value) {
      arrival.value = shiftDate(day.dataset.day, Math.max(1, Number(row.dataset.arrivalDay || 1) - Number(row.dataset.departureDay || 1)));
    }
    row.querySelector('.weekly-diary-multi-day').hidden = !multiDay;
    row.querySelector('[data-arrival-date-field]').hidden = !enabled;
    row.querySelector('[data-multi-day-help]').hidden = !enabled;
    arrival.disabled = !enabled;
    arrival.required = enabled;
    const summary = row.querySelector('[data-arrival-summary]');
    summary.hidden = !enabled || !arrival.value;
    summary.textContent = arrival.value ? `→ ${arrival.value.split('-').reverse().join('-')}` : '';
  }

  function movementControl(mode, field, value) {
    const rules = movementModes[mode];
    const choices = field === 'vehicle' ? rules.vehicles : rules.transport_label ? [rules.transport_label] : [];
    if (choices.length) {
      const selected = choices.length === 1 ? choices[0] : value || choices[0];
      const legacy = choices.includes(selected) ? '' : `<option value="${escapeHtml(selected)}" selected disabled>${escapeHtml(selected)}</option>`;
      return `<select data-${field}>${legacy}${choices.map(choice => `<option value="${escapeHtml(choice)}"${choice === selected ? ' selected' : ''}>${escapeHtml(choice)}</option>`).join('')}</select>`;
    }
    const placeholder = field === 'label' ? mode === 'train' ? 'e.g. 76821' : 'Transport label' : 'Vehicle';
    return `<input data-${field} maxlength="${field === 'label' ? 20 : 40}" value="${escapeHtml(value)}" placeholder="${placeholder}">`;
  }

  function legTemplate(leg, day) {
    leg = Object.assign({mode:'train', vehicle:'C', departure_day:1, arrival_day:1, time_source:'online'}, leg || {});
    leg.departure_day = Math.min(9, Math.max(1, Number(leg.departure_day) || 1));
    leg.arrival_day = Math.min(9, Math.max(leg.departure_day, Number(leg.arrival_day) || 1));
    leg.time_source = String(leg.time_source || 'manual');
    const label = leg.mode === 'train' ? leg.train_number || '' : leg.transport_label || '';
    const arrivalDate = leg.arrival_date && leg.departure_date
      ? shiftDate(day.date, dateDistance(leg.departure_date, leg.arrival_date)) : leg.arrival_date || '';
    return `<div class="weekly-diary-leg" data-leg data-mode-value="${escapeHtml(leg.mode)}" data-source="${escapeHtml(leg.mode === 'train' ? leg.time_source : 'manual')}" data-running-days="${escapeHtml(leg.running_days)}" data-departure-day="${leg.departure_day || 1}" data-arrival-day="${leg.arrival_day || 1}" data-checked-at="${escapeHtml(leg.schedule_checked_at)}">
      <div class="weekly-diary-leg-fields" aria-label="Movement details">
        <div class="weekly-diary-movement-date"><span data-movement-date-label>${dateTemplate(day)}</span><label><span class="visually-hidden">Departure date</span><input type="date" data-departure-date value="${escapeHtml(day.date)}" min="${escapeHtml(diary.weeks[0].days[0].date)}" max="${escapeHtml(diary.weeks.at(-1).days.at(-1).date)}"></label><span data-arrival-summary${arrivalDate ? '' : ' hidden'}>${arrivalDate ? `→ ${escapeHtml(arrivalDate.split('-').reverse().join('-'))}` : ''}</span></div>
        <label class="weekly-diary-leg-mode"><span class="visually-hidden">Mode</span><select data-mode>${Object.entries(movementModes).map(([mode, rules]) => `<option value="${mode}"${leg.mode === mode ? ' selected' : ''}>${escapeHtml(rules.label)}</option>`).join('')}</select></label>
        <label class="weekly-diary-leg-service"><span class="visually-hidden" data-label-title>${leg.mode === 'train' ? 'Train number' : 'Transport label'}</span>${movementControl(leg.mode, 'label', label)}</label>
        <label class="weekly-diary-leg-from"><span class="visually-hidden">From</span><span data-from-field><input data-from maxlength="100" value="${escapeHtml(leg.from)}" data-code="${escapeHtml(leg.from_code)}"></span></label>
        <span class="weekly-diary-route-line" aria-hidden="true"><i></i><i class="bi bi-chevron-right"></i></span>
        <label class="weekly-diary-leg-to"><span class="visually-hidden">To</span><span data-to-field><input data-to maxlength="100" value="${escapeHtml(leg.to)}" data-code="${escapeHtml(leg.to_code)}"></span></label>
        <label class="weekly-diary-leg-left"><span class="visually-hidden">Left</span><input data-left type="time" value="${escapeHtml(leg.left)}"></label>
        <label class="weekly-diary-leg-arrived"><span class="visually-hidden">Arrived</span><input data-arrived type="time" value="${escapeHtml(leg.arrived)}"></label>
        <label class="weekly-diary-leg-vehicle"><span class="visually-hidden" data-vehicle-title>${leg.mode === 'train' ? 'Carriage' : 'Vehicle'}</span>${movementControl(leg.mode, 'vehicle', leg.vehicle)}</label>
        <button class="btn btn-sm btn-outline-primary weekly-diary-leg-lookup" type="button" data-lookup ${leg.mode !== 'train' || timetableSource() === 'local' ? 'hidden' : ''}><i class="bi bi-cloud-download" aria-hidden="true"></i><span>Timetable</span></button>
        <div class="weekly-diary-leg-actions">
          <button class="btn btn-sm btn-outline-primary" type="button" data-copy-movement aria-label="Copy movement" title="Copy movement"><i class="bi bi-copy" aria-hidden="true"></i></button>
          <button class="btn btn-sm btn-outline-primary" type="button" data-paste-movement aria-label="Paste movement" title="Paste into this movement" disabled><i class="bi bi-clipboard" aria-hidden="true"></i></button>
          <button class="btn btn-sm btn-outline-danger" type="button" data-remove aria-label="Remove movement" title="Remove movement"><i class="bi bi-x-lg" aria-hidden="true"></i><span class="visually-hidden">Remove movement</span></button>
        </div>
        <div class="weekly-diary-multi-day">
          <label class="weekly-diary-multi-day-choice"><input type="checkbox" data-multi-day${arrivalDate || leg.multi_day ? ' checked' : ''}> Multi-day movement</label>
          <label class="weekly-diary-arrival-date" data-arrival-date-field${arrivalDate ? '' : ' hidden'}>Arrival date <input type="date" data-arrival-date min="${shiftDate(day.date, 1)}" value="${escapeHtml(arrivalDate)}"${arrivalDate ? ' required' : ' disabled'}></label>
          <span data-multi-day-help${arrivalDate ? '' : ' hidden'}>Departs ${escapeHtml(day.date_display)}. Arrival details appear on the arrival date. Rates remain per diary date.</span>
        </div>
        <p class="weekly-diary-leg-status is-passive" data-leg-status role="status" aria-live="polite">${leg.time_source.endsWith('_override') ? '' : leg.time_source === 'local' ? 'Stored timetable values.' : leg.time_source === 'online' ? 'Scheduled timetable values.' : 'Manual travel leg.'}</p>
      </div>
    </div>`;
  }

  function initializeMovement(row) {
    if (!row._modeInitialized) {
      row.querySelector('[data-mode]').value = row.dataset.modeValue;
      const vehicle = row.querySelector('select[data-vehicle]');
      if (vehicle) vehicle.value = vehicle.querySelector('option[selected]').value;
      row._modeInitialized = true;
    }
    updateMovementDates(row);
    updateTimeTooltip(row);
  }

  function renderDay(dayElement, legs) {
    const target = dayElement.querySelector('[data-legs]');
    const rates = dayElement.querySelector('[data-day-rates]');
    if (rates) target.after(rates);
    const day = daysByDate.get(dayElement.dataset.day);
    target.innerHTML = legs.length ? `<div class="weekly-diary-leg-headings weekly-diary-leg-fields" aria-hidden="true">
      <span class="weekly-diary-date">Date / Day</span>
      <span class="weekly-diary-leg-mode">Mode</span>
      <span class="weekly-diary-leg-service">Train number / Transport label</span>
      <span class="weekly-diary-leg-from">From</span>
      <span class="weekly-diary-leg-to">To</span>
      <span class="weekly-diary-leg-left">Left</span>
      <span class="weekly-diary-leg-arrived">Arrived</span>
      <span class="weekly-diary-leg-vehicle">Carriage / Vehicle</span>
      <span class="weekly-diary-leg-enhanced" data-rate-field="enhanced">Enhanced rate days</span>
      <span class="weekly-diary-leg-ordinary" data-rate-field="ordinary">Ordinary rate days</span>
    </div>${legs.map(leg => legTemplate(leg, day)).join('')}` :
      `<div class="weekly-diary-empty">${dateTemplate(day)}<i class="bi bi-signpost-split" aria-hidden="true"></i><span><strong>No travel recorded</strong><small>Add a leg only when travel was completed on this date.</small></span></div>`;
    dayElement.querySelector('[data-copy-day]').disabled = !legs.length;
    target.querySelectorAll('[data-leg]').forEach(initializeMovement);
    positionDayRates(dayElement);
    applyRateDisplay();
    updatePasteButtons();
  }

  function positionDayRates(dayElement) {
    const rates = dayElement.querySelector('[data-day-rates]');
    if (!rates) return;
    const firstRow = dayElement.querySelector('[data-leg] .weekly-diary-leg-fields')
      || dayElement.querySelector('[data-continuation] .weekly-diary-leg-fields');
    if (firstRow && (dayElement.dataset.noTa !== 'true' || dayElement.querySelector('[data-continuation]'))) {
      firstRow.querySelector('.weekly-diary-leg-vehicle').after(rates);
    } else {
      dayElement.querySelector('[data-legs]').after(rates);
    }
  }

  function appendLegs(dayElement, legs) {
    if (legs.some(leg => leg.arrival_date)) dayElement.querySelector('[data-day-type]').value = 'multi_day';
    const target = dayElement.querySelector('[data-legs]');
    if (target.querySelector('.weekly-diary-empty')) {
      renderDay(dayElement, legs);
    } else {
      const day = daysByDate.get(dayElement.dataset.day);
      target.insertAdjacentHTML('beforeend', legs.map(leg => legTemplate(leg, day)).join(''));
    }
    dayElement.querySelector('[data-copy-day]').disabled = false;
    dayElement.querySelectorAll('[data-leg]').forEach(initializeMovement);
    updatePasteButtons();
    return target;
  }

  function updatePasteButtons() {
    pasteButtons.forEach(button => { button.disabled = !copiedLegs.length || saveButton.disabled || button.closest('[data-day]').dataset.noTa === 'true'; });
    root.querySelectorAll('[data-paste-movement]').forEach(button => {
      button.disabled = !copiedMovement || saveButton.disabled || button.closest('[data-day]').dataset.noTa === 'true';
    });
  }

  function syncDayType(dayElement) {
    const day = daysByDate.get(dayElement.dataset.day);
    const kind = dayElement.querySelector('[data-day-type]').value || day.default_day_type;
    const noTa = !['travel', 'multi_day'].includes(kind);
    const hq = kind === 'hq';
    dayElement.dataset.noTa = String(noTa);
    dayElement.querySelector('[data-hq-field]').hidden = !hq;
    dayElement.querySelector('[name="hq_location"]').required = hq;
    dayElement.querySelector('[data-other-field]').hidden = kind !== 'other';
    const customLabel = dayElement.querySelector('[name="custom_day_label"]');
    customLabel.required = kind === 'other';
    dayElement.querySelector('[data-day-ta-note]').hidden = !noTa || kind === 'other';
    dayElement.querySelector('[data-legs]').hidden = noTa;
    const stationary = dayElement.querySelector('[data-day-stationary]');
    stationary.hidden = !noTa;
    if (noTa) stationary.innerHTML = `${dateTemplate(day)}<strong>${escapeHtml(kind === 'other' ? customLabel.value.trim() || 'Other' : kind.toUpperCase())}</strong>`;
    dayElement.querySelectorAll('[data-add-leg]').forEach(button => {
      button.disabled = noTa && !button.closest('[data-continuation]');
    });
    dayElement.querySelector('[data-copy-day]').disabled = noTa || !dayElement.querySelector('[data-leg]');
    syncDayRates(dayElement);
    positionDayRates(dayElement);
    dayElement.querySelectorAll('[data-leg]').forEach(updateMovementDates);
    updateOrdinaryRate(dayElement);
    syncRemarks(dayElement);
    updatePasteButtons();
  }

  function syncDayRates(dayElement) {
    const fields = dayElement.querySelectorAll('[name="enhanced_days"], [name="ordinary_days"]');
    if (!fields.length) return; // Week padding dates have no allowance inputs.
    const disabled = dayElement.dataset.noTa === 'true'
      && dayElement.querySelector('[data-day-type]').value !== 'other'
      && !dayElement.querySelector('[data-continuation]');
    const automatic = dayElement.querySelector('[name="ordinary_rate_mode"]')?.value === 'auto';
    fields.forEach(field => {
      if (disabled && !field.disabled) {
        field._enabledRate = field.value;
        field.value = '0';
      } else if (!disabled && field.disabled) {
        const value = field._enabledRate ?? field.value;
        field.value = automatic && !Number(value) ? '' : value;
        delete field._enabledRate;
      }
      field.disabled = disabled;
    });
  }

  function originalProgress(day) {
    const saved = daysByDate.get(day.dataset.day);
    return saved?.progress_text ?? [saved?.work_done, saved?.remarks].filter(Boolean).join('\n');
  }

  function remarkValue(day) {
    const field = day.querySelector('[name="journey_purpose"]');
    const value = field?.value.trim() || '';
    return field?.dataset.remarkMode === 'progress' && value === (field._originalProgress || '').trim() ? '' : value;
  }

  function syncRemarks(day) {
    const purpose = day.querySelector('[name="journey_purpose"]');
    if (!purpose) return;
    const group = day.closest('[data-journey-group]');
    const editor = purpose.closest('[data-remark-editor]');
    if (editor) {
      const mode = group ? 'journey' : 'progress';
      const entered = remarkValue(day);
      const progress = originalProgress(day);
      if (purpose.dataset.remarkMode !== mode) {
        purpose.value = entered || (group ? '' : progress);
        purpose.dataset.remarkMode = mode;
      }
      purpose._originalProgress = progress;
      purpose.rows = group ? 1 : 3;
      const progressHost = day.querySelector('[data-progress-remark-host]');
      if (progressHost) progressHost.hidden = Boolean(group);
      const host = group ? day : progressHost;
      if (host && editor.parentElement !== host) host.append(editor);
      const readout = day.querySelector('[data-original-progress]');
      if (readout) readout.hidden = !group;
    }
    const label = day.querySelector('[data-remark-label]');
    const progressStatus = day.querySelector('[data-progress-status]');
    if (progressStatus) progressStatus.hidden = !group;
    if (label) {
      label.classList.toggle('visually-hidden', Boolean(group));
      const text = label.querySelector('[data-progress-label]') || label;
      text.textContent = group ? `Remark for ${day.dataset.day}` : progressStatus?.textContent.trim() || 'Progress';
    }
    const progressHelp = day.querySelector('[data-progress-help]');
    if (progressHelp) progressHelp.hidden = Boolean(group);
    const shared = group && [...group.querySelectorAll('[data-day]')]
      .map(remarkValue).find(Boolean);
    const help = day.querySelector('[data-remark-help]');
    if (help) help.textContent = group
      ? shared && !purpose.value.trim() ? `Uses the journey remark: ${shared}`
        : 'Add a remark for this date if needed. At least one remark is required for the whole journey; blank dates share it.'
      : diary.guest ? 'Enter your diary remark for this date.'
        : 'Edit the progress to use it as the diary remark. Clear your edit to restore the original progress.';
    purpose.placeholder = group || diary.guest ? 'Remark' : originalProgress(day) || 'No Daily Progress entry for this date.';
    if (help) {
      help.classList.add('visually-hidden');
      if (group) purpose.title = help.textContent;
      else purpose.removeAttribute('title');
    }
  }

  function activateTravelDay(day) {
    if (day.dataset.noTa !== 'true') return;
    const type = day.querySelector('[data-day-type]');
    if (![...type.options].some(option => option.value === 'travel')) {
      const option = document.createElement('option');
      option.value = 'travel';
      option.textContent = 'Travel';
      type.append(option);
    }
    type.value = 'travel';
    syncDayType(day);
  }

  function moveMovement(row, picker) {
    const original = row.closest('[data-day]');
    if (original.querySelector('[data-day-type]').value !== 'multi_day') {
      picker.value = original.dataset.day;
      return;
    }
    const targetDay = root.querySelector(`[data-day="${picker.value}"]`);
    if (targetDay === original) return;
    const arrival = row.querySelector('[data-arrival-date]');
    const multiDay = !arrival.disabled;
    const problem = !targetDay ? 'Choose a departure date within this diary.'
      : targetDay.querySelectorAll('[data-leg]').length >= maxLegsPerDay ? `A date can contain up to ${maxLegsPerDay} movements.`
      : multiDay && arrival.value <= picker.value ? 'Choose a departure date before the arrival date.' : '';
    if (problem) {
      picker.value = original.dataset.day;
      setStatus(problem, 'error');
      picker.focus();
      return;
    }
    const target = targetDay.querySelector('[data-legs]');
    const heading = original.querySelector('.weekly-diary-leg-headings').cloneNode(true);
    const rates = row.querySelector('[data-day-rates]');
    if (rates) original.querySelector('[data-legs]').after(rates);
    activateTravelDay(targetDay);
    if (multiDay) targetDay.querySelector('[data-day-type]').value = 'multi_day';
    target.querySelector('.weekly-diary-empty')?.remove();
    if (!target.querySelector('.weekly-diary-leg-headings')) target.prepend(heading);
    const left = row.querySelector('[data-left]').value;
    const next = left && [...target.querySelectorAll('[data-leg]')].find(other => other.querySelector('[data-left]').value > left);
    target.insertBefore(row, next || null);
    if (!original.querySelector('[data-leg]')) renderDay(original, []);
    syncDayType(original);
    syncDayType(targetDay);
    markDirty('Movement date changed. Daily remarks and rates remain on their dates. Select Save diary.');
    picker.focus();
  }

  function ordinaryDuration(dayElement) {
    const rows = [...dayElement.querySelectorAll('[data-leg]')];
    if (!rows.length) return null;
    let firstStart;
    let previousEnd;
    for (const row of rows) {
      const left = row.querySelector('[data-left]').value;
      const arrived = row.querySelector('[data-arrived]').value;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(left) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(arrived)) return null;
      const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
      let start = minutes(left);
      const multiDay = !row.querySelector('[data-arrival-date]').disabled;
      const arrivalDate = row.querySelector('[data-arrival-date]').value;
      const offset = multiDay ? dateDistance(dayElement.dataset.day, arrivalDate)
        : Number(row.dataset.arrivalDay || 1) - Number(row.dataset.departureDay || 1);
      if (!Number.isFinite(offset) || (multiDay && offset <= 0)) return null;
      let end = minutes(arrived) + offset * 1440;
      if (end < start) end += 1440;
      if (previousEnd !== undefined) {
        const offset = Math.max(0, Math.ceil((previousEnd - start) / 1440)) * 1440;
        start += offset;
        end += offset;
      }
      if (firstStart === undefined) firstStart = start;
      previousEnd = end;
    }
    return previousEnd - firstStart;
  }

  function updateOrdinaryRate(dayElement) {
    const field = dayElement.querySelector('[name="ordinary_days"]');
    const mode = dayElement.querySelector('[name="ordinary_rate_mode"]');
    if (!field || !mode) return;
    const duration = ordinaryDuration(dayElement);
    const enhanced = Number(dayElement.querySelector('[name="enhanced_days"]').value) > 0;
    const continuation = Boolean(dayElement.querySelector('[data-continuation]'));
    const coveredOnly = continuation && !dayElement.querySelector('[data-leg]');
    const eligible = (dayElement.dataset.noTa !== 'true' || continuation) && !enhanced;
    const calculated = mode.value === 'auto' && eligible && !coveredOnly;
    if (calculated) {
      const band = duration === null ? null : diary.ordinary_rate_bands.find(item => item.up_to_minutes === null || duration <= item.up_to_minutes);
      field.value = band?.days || '';
      clearFieldError(field);
    }
    field.classList.toggle('is-calculated', calculated && duration !== null);
    const missingTimes = eligible && !coveredOnly && duration === null;
    field.classList.toggle('is-missing-times', missingTimes);
    const manual = eligible && mode.value === 'manual' && Boolean(field.value.trim());
    field.classList.toggle('is-diary-warning', manual);
    const calculationNote = calculated && duration !== null ? `Calculated · ${Math.floor(duration / 60)}h ${duration % 60}m` : '';
    const warning = [manual ? 'Ordinary rate entered manually; automatic calculation is overridden. You can still save.' : '', missingTimes ? 'Enter departure and arrival times.' : ''].filter(Boolean).join(' ');
    setWarningTooltip(field, warning);
    if (!warning) {
      if (calculationNote) field.title = calculationNote;
      else field.removeAttribute('title');
    }
    const tooltip = missingTimes ? 'Enter departure and arrival times.' : calculationNote;
    const note = dayElement.querySelector('[data-ordinary-note]');
    if (note) {
      note.textContent = tooltip;
      note.classList.add('visually-hidden');
    }
    const reset = dayElement.querySelector('[data-calculate-ordinary]');
    if (reset) {
      reset.hidden = !eligible || mode.value !== 'manual' || !field.value.trim() || duration === null;
      if (reset.hidden) reset._diaryTooltip?.hide();
    }
  }

  const daysByDate = new Map();
  diary.weeks.forEach(week => week.days.forEach(day => daysByDate.set(day.date, day)));
  const dayHomes = new Map([...root.querySelectorAll('[data-day]')].map(day => {
    const home = document.createComment(`Diary date ${day.dataset.day}`);
    day.before(home);
    return [day, home];
  }));
  root.querySelectorAll('[data-day]').forEach(dayElement => {
    renderDay(dayElement, daysByDate.get(dayElement.dataset.day).legs || []);
    syncDayType(dayElement);
  });
  updateTravelCounts();
  applyTimetableSource();
  updateConnections();
  syncJourneyRows();

  function syncJourneyRows() {
    const active = document.activeElement;
    const sources = [];
    const used = new Set();
    const groups = [];
    root.querySelectorAll('[data-leg]').forEach(row => {
      const day = row.closest('[data-day]');
      const leg = legData(row);
      const split = day.dataset.noTa !== 'true' && leg.arrival_date > day.dataset.day && daysByDate.has(leg.arrival_date);
      const to = row.querySelector('[data-to-field]');
      const arrived = row.querySelector('[data-arrived]');
      to.hidden = arrived.hidden = Boolean(split);
      for (const field of [to, arrived]) {
        let placeholder = field.parentElement.querySelector('[data-departure-placeholder]');
        if (split && !placeholder) {
          placeholder = document.createElement('input');
          placeholder.dataset.departurePlaceholder = '';
          placeholder.value = '-';
          placeholder.readOnly = true;
          field.after(placeholder);
        } else if (!split) placeholder?.remove();
      }
      if (split) sources.push({row, day, leg});
    });
    sources.sort((a, b) => a.day.dataset.day.localeCompare(b.day.dataset.day));
    sources.forEach(source => {
      const start = source.day.dataset.day;
      const end = source.leg.arrival_date;
      const previous = groups.at(-1);
      if (previous && start <= previous.end) previous.end = previous.end > end ? previous.end : end;
      else groups.push({start, end});
      source.row._movementId ||= ++movementId;
      dayHomes.forEach((_home, day) => {
        const value = day.dataset.day;
        if (value <= start || value > end) return;
        const key = `${source.row._movementId}:${value}`;
        used.add(key);
        let node = continuationRows.get(key);
        if (!node || !root.contains(node)) {
          node = document.createElement('div');
          node.className = 'weekly-diary-leg';
          node.dataset.continuation = '';
          const info = daysByDate.get(value);
          const fields = [['mode', 'Mode'], ['service', 'Train number / Transport label'], ['from', 'From'],
            ['to', 'To'], ['left', 'Left'], ['arrived', 'Arrived'], ['vehicle', 'Carriage / Vehicle']];
          node.innerHTML = `<div class="weekly-diary-leg-fields">
            <div class="weekly-diary-movement-date"><span data-continuation-date-label>${dateTemplate(info)}</span><label data-continuation-arrival-picker hidden><span class="visually-hidden">Arrival date</span><input type="date" data-continuation-arrival-date></label></div>
            ${fields.map(([field, label]) => `<label class="weekly-diary-leg-${field}"><span class="visually-hidden">${label}</span><input data-continuation-display="${field}" readonly></label>`).join('')}
            <button type="button" class="btn btn-sm btn-outline-primary weekly-diary-continuation-add" data-add-leg>Add movement</button>
            <p class="weekly-diary-leg-status" data-continuation-note></p></div>`;
          continuationRows.set(key, node);
          node.querySelector('[data-continuation-arrival-date]').addEventListener('change', event => {
            event.stopPropagation();
            const original = node._sourceRow.querySelector('[data-arrival-date]');
            if (!event.target.value || event.target.value <= node._sourceRow.closest('[data-day]').dataset.day) {
              event.target.value = original.value;
              setStatus('Choose an arrival date after the departure date.', 'error');
              return;
            }
            original.value = event.target.value;
            original.dispatchEvent(new Event('change', {bubbles: true}));
          });
        }
        node._sourceRow = source.row;
        const arrival = value === end;
        node.querySelector('[data-continuation-date-label]').hidden = arrival;
        node.querySelector('[data-continuation-arrival-picker]').hidden = !arrival;
        const arrivalPicker = node.querySelector('[data-continuation-arrival-date]');
        arrivalPicker.value = end;
        arrivalPicker.min = shiftDate(start, 1);
        const values = {mode: movementModes[source.leg.mode].label,
          service: source.leg.train_number || source.leg.transport_label || '', from: '-',
          to: '-', left: '-', arrived: '-', vehicle: source.leg.vehicle};
        node.querySelectorAll('[data-continuation-display]').forEach(control => {
          control.value = values[control.dataset.continuationDisplay] || '';
        });
        for (const side of ['to', 'arrived']) {
          const label = node.querySelector(`.weekly-diary-leg-${side}`);
          const original = source.row.querySelector(`[data-${side}]`);
          let mirror = label.querySelector('[data-continuation-field]');
          if (arrival) {
            if (!mirror || mirror._sourceControl !== original || (original.tagName === 'SELECT' && mirror.innerHTML !== original.innerHTML)) {
              const focused = mirror === document.activeElement;
              mirror?.remove();
              mirror = original.cloneNode(true);
              [...mirror.attributes].filter(attr => attr.name.startsWith('data-') || ['id', 'name', 'hidden'].includes(attr.name)).forEach(attr => mirror.removeAttribute(attr.name));
              mirror.dataset.continuationField = side;
              mirror._sourceControl = original;
              for (const type of ['input', 'change']) mirror.addEventListener(type, event => {
                event.stopPropagation();
                original.value = mirror.value;
                original.dispatchEvent(new Event(type, {bubbles: true}));
              });
              label.append(mirror);
              if (focused) mirror.focus({preventScroll: true});
            }
            if (mirror.value !== original.value) mirror.value = original.value;
            mirror.disabled = original.disabled;
            mirror.className = original.className;
            mirror.title = original.title;
          } else mirror?.remove();
          label.querySelector('[data-continuation-display]').hidden = arrival;
        }
        node.querySelector('[data-continuation-note]').textContent = `${arrival ? 'Arrival' : 'In transit'} · Journey from ${source.day.dataset.day.split('-').reverse().join('-')}.`;
        const target = day.querySelector('[data-legs]');
        if (!target.querySelector('.weekly-diary-leg-headings')) {
          const heading = source.row.parentElement.querySelector('.weekly-diary-leg-headings').cloneNode(true);
          heading.dataset.continuationHeading = '';
          target.prepend(heading);
        }
        const clock = arrival ? source.leg.arrived : '';
        const next = [...target.querySelectorAll('[data-leg]')].find(row => {
          const left = legData(row).left;
          return !left || left >= clock;
        });
        if (node.parentElement !== target || (next && node.nextElementSibling !== next)) target.insertBefore(node, next || null);
      });
    });
    continuationRows.forEach((node, key) => {
      if (used.has(key)) return;
      const rates = node.querySelector('[data-day-rates]');
      if (rates) node.closest('[data-day]').querySelector('[data-legs]').after(rates);
      node.remove();
      continuationRows.delete(key);
    });
    const signature = JSON.stringify(groups);
    if (signature !== journeyGroups) {
      dayHomes.forEach((home, day) => { home.after(day); delete day.dataset.journeyCovered; });
      root.querySelectorAll('[data-journey-group]').forEach(group => group.remove());
      groups.forEach(({start, end}) => {
        const first = root.querySelector(`[data-day="${start}"]`);
        const group = document.createElement('section');
        group.className = 'weekly-diary-journey';
        group.dataset.journeyGroup = start;
        group.setAttribute('aria-label', `Multi-day movement ${start} to ${end}`);
        group.innerHTML = `<header><strong>Multi-day Movement</strong><span>${escapeHtml(start.split('-').reverse().join('-'))} — ${escapeHtml(end.split('-').reverse().join('-'))}</span></header>`;
        first.before(group);
        dayHomes.forEach((_home, day) => {
          if (day.dataset.day < start || day.dataset.day > end) return;
          group.append(day);
          if (day !== first) day.dataset.journeyCovered = start;
        });
      });
      journeyGroups = signature;
    }
    dayHomes.forEach((_home, day) => {
      const hasContinuation = Boolean(day.querySelector('[data-continuation]'));
      const target = day.querySelector('[data-legs]');
      target.hidden = !hasContinuation && day.dataset.noTa === 'true';
      const empty = target.querySelector('.weekly-diary-empty');
      if (empty) empty.hidden = hasContinuation;
      day.querySelector('[data-day-stationary]').hidden = hasContinuation || day.dataset.noTa !== 'true';
      if (!hasContinuation) target.querySelector('[data-continuation-heading]')?.remove();
      syncDayRates(day);
      updateOrdinaryRate(day);
      positionDayRates(day);
      syncRemarks(day);
    });
    applyRateDisplay();
    if (active && root.contains(active) && document.activeElement !== active) active.focus({preventScroll: true});
  }

  function setMovementMode(row) {
    const mode = row.querySelector('[data-mode]').value;
    const manual = mode !== 'train';
    row._modeValues ||= {};
    row._modeValues[row.dataset.modeValue] = {
      label: row.querySelector('[data-label]').value,
      vehicle: row.querySelector('[data-vehicle]').value
    };
    const previous = row._modeValues[mode] || {};
    row.dataset.modeValue = mode;
    row.querySelector('[data-label]').outerHTML = movementControl(mode, 'label', previous.label || '');
    row.querySelector('[data-vehicle]').outerHTML = movementControl(mode, 'vehicle', previous.vehicle || '');
    row.dataset.departureDay = '1';
    row.dataset.arrivalDay = '1';
    row.querySelector('[data-label-title]').textContent = manual ? 'Transport label' : 'Train number';
    row.querySelector('[data-vehicle-title]').textContent = manual ? 'Vehicle' : 'Carriage';
    row.querySelector('[data-lookup]').hidden = manual || timetableSource() === 'local';
    row.dataset.source = manual ? 'manual' : 'online_override';
    updateTimeTooltip(row);
    const note = row.querySelector('[data-leg-status]');
    note.textContent = '';
    note.classList.add('is-passive');
    note.classList.remove('is-error');
  }

  function updateTimeTooltip(row) {
    const train = row.querySelector('[data-mode]').value === 'train';
    const runningDays = row.dataset.runningDays || '';
    const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const listed = (runningDays.toUpperCase().match(/\b(?:SUN(?:DAY)?|MON(?:DAY)?|TUE(?:S(?:DAY)?)?|WED(?:NESDAY)?|THU(?:R(?:S(?:DAY)?)?)?|FRI(?:DAY)?|SAT(?:URDAY)?)\b/g) || [])
      .map(name => names.findIndex(day => day.slice(0, 3).toUpperCase() === name.slice(0, 3)));
    const from = row._route?.find(stop => Number(stop.sequence) === Number(row.querySelector('[data-from]').value));
    const departureDay = Number(from?.departure_day || row.dataset.departureDay || 1);
    const date = row.closest('[data-day]').dataset.day;
    const originDate = shiftDate(date, 1 - departureDay);
    const weekday = new Date(`${originDate}T00:00:00Z`).getUTCDay();
    const excluded = /\b(?:except|excluding|not)\b/i.test(runningDays);
    const notRunning = train && listed.length > 0 && (excluded ? listed.includes(weekday) : !listed.includes(weekday));
    const serviceWarning = notRunning ? `Train ${row.querySelector('[data-label]').value.trim()} does not run for the selected date ${date}${departureDay > 1 ? ` (starts from its origin on ${originDate})` : ''}. Runs: ${runningDays}. You can still save.` : '';
    const manualWarning = train && row.dataset.source.endsWith('_override') ? `${row.dataset.source === 'local_override' ? 'Local' : 'Online'} timetable overridden manually.` : '';
    row.querySelectorAll('[data-label], [data-from], [data-to], [data-left], [data-arrived]').forEach(field => {
      const message = [serviceWarning, field.matches('[data-left], [data-arrived]') ? manualWarning : ''].filter(Boolean).join(' ');
      field.dataset.movementWarning = message;
      field.classList.toggle('is-diary-warning', Boolean(message));
      setWarningTooltip(field, [message, field.dataset.connectionWarning].filter(Boolean).join('\n'));
    });
  }

  function setWarningTooltip(field, message) {
    if (field._warningMessage === message) return;
    field._warningMessage = message;
    field._connectionTooltip?.dispose();
    field._connectionTooltip = null;
    let description = field.parentElement.querySelector('[data-connection-description]');
    if (message) {
      if (!description) {
        description = document.createElement('span');
        description.id = `weeklyDiaryConnection-${++connectionDescriptionId}`;
        description.className = 'visually-hidden';
        description.dataset.connectionDescription = '';
        field.after(description);
      }
      description.textContent = message;
      field.setAttribute('aria-describedby', description.id);
      field.title = message;
      if (window.bootstrap?.Tooltip) {
        field._connectionTooltip = window.bootstrap.Tooltip.getOrCreateInstance(field, {
          container: field.closest('[data-leg], [data-day]'), trigger: 'hover focus',
          placement: 'bottom', boundary: 'viewport', customClass: 'weekly-diary-help-tooltip'
        });
        if (!field._connectionKeyHandler) {
          field._connectionKeyHandler = event => { if (event.key === 'Escape') field._connectionTooltip?.hide(); };
          field.addEventListener('keydown', field._connectionKeyHandler);
          ['inserted.bs.tooltip', 'hidden.bs.tooltip'].forEach(type => field.addEventListener(type, () => {
            const help = field.parentElement.querySelector('[data-connection-description]');
            if (help) field.setAttribute('aria-describedby', help.id);
          }));
        }
      }
    } else {
      description?.remove();
      field.removeAttribute('title');
      field.removeAttribute('data-bs-original-title');
      field.removeAttribute('aria-describedby');
    }
  }

  function textInput(field, value, code) {
    field.innerHTML = `<input data-${field.dataset.fromField !== undefined ? 'from' : 'to'} maxlength="100" value="${escapeHtml(value)}" data-code="${escapeHtml(code)}">`;
  }

  function stationCode(control) {
    if (!control) return '';
    if (control.tagName === 'SELECT') return control.options[control.selectedIndex]?.dataset.code || '';
    return control.dataset.code || control.value.trim();
  }

  function updateConnections() {
    connectionFields.forEach(field => {
      if (!root.contains(field)) {
        field._connectionTooltip?.dispose();
        connectionFields.delete(field);
      }
    });
    const warnings = new Map();
    let previous = null;
    root.querySelectorAll('[data-day]').forEach(day => {
      if (day.dataset.noTa === 'true') return;
      day.querySelectorAll('[data-leg]').forEach((row, index) => {
        const from = row.querySelector('[data-from]');
        if (row._defaultFrom && previous) {
          const value = previous.leg;
          if (from.tagName === 'INPUT') {
            from.value = value.to;
            from.dataset.code = value.to_code;
          }
        }
        const current = {row, day, index, leg: legData(row)};
        if (previous && previous.leg.to && current.leg.from) {
          const station = (leg, side) => String(leg[`${side}_code`] || leg[side]).trim().toLowerCase();
          if (station(previous.leg, 'to') !== station(current.leg, 'from')) {
            const details = item => `${item.day.dataset.day}, movement ${item.index + 1}: ${movementModes[item.leg.mode].label} ${item.leg.train_number || item.leg.transport_label || '—'}, ${item.leg.from || '—'} → ${item.leg.to || '—'}, ${item.leg.left || '—'}–${item.leg.arrival_date ? `${item.leg.arrival_date} ` : ''}${item.leg.arrived || '—'}`;
            const message = `Previous: ${details(previous)}. Current: ${details(current)}. Previous To (${previous.leg.to}) and current From (${current.leg.from}) differ. This difference is allowed; you can keep it, save, and export PDF or Excel.`;
            [previous.row.querySelector('[data-to]'), from].forEach(field => {
              warnings.set(field, [...(warnings.get(field) || []), message]);
            });
          }
        }
        previous = current;
      });
    });
    root.querySelectorAll('[data-from], [data-to]').forEach(field => {
      const message = (warnings.get(field) || []).join('\n');
      if ((field.dataset.connectionWarning || '') === message) return;
      field.classList.toggle('is-disconnected', Boolean(message));
      field.dataset.connectionWarning = message;
      if (message) connectionFields.add(field);
      else connectionFields.delete(field);
      setWarningTooltip(field, [field.dataset.movementWarning, message].filter(Boolean).join('\n'));
    });
  }

  function populateSchedule(row, payload) {
    row._route = payload.route;
    const fromField = row.querySelector('[data-from-field]');
    const toField = row.querySelector('[data-to-field]');
    const currentFrom = stationCode(row.querySelector('[data-from]'));
    const currentTo = stationCode(row.querySelector('[data-to]'));
    fromField.innerHTML = `<select data-from><option value="">Select From</option>${payload.route.filter(stop => stop.departure).map(stop => `<option value="${stop.sequence}" data-code="${escapeHtml(stop.code)}" ${stop.code === currentFrom ? 'selected' : ''}>${escapeHtml(stop.code)} · ${escapeHtml(stop.name)}</option>`).join('')}</select>`;
    const matchedFrom = [...fromField.querySelectorAll('option')].find(option => option.dataset.code?.toLowerCase() === currentFrom.toLowerCase());
    fromField.querySelector('select').value = matchedFrom?.value || '';
    toField.innerHTML = '<select data-to disabled><option value="">Select From first</option></select>';
    row.dataset.checkedAt = payload.provider_timestamp || new Date().toISOString();
    row._scheduleSource = payload.timetable?.source === 'local' ? 'local' : 'online';
    row.dataset.source = row._scheduleSource;
    row.dataset.runningDays = payload.timetable?.running_days || '';
    updateTimeTooltip(row);
    const note = row.querySelector('[data-leg-status]');
    note.textContent = '';
    note.classList.add('is-passive');
    note.classList.remove('is-error');
    if (currentFrom && row.querySelector('[data-from]').value) row.querySelector('[data-from]').dispatchEvent(new Event('change', {bubbles:true}));
    if (currentTo) {
      const option = [...row.querySelectorAll('[data-to] option')].find(item => item.dataset.code === currentTo);
      if (option) { row.querySelector('[data-to]').value = option.value; row.querySelector('[data-to]').dispatchEvent(new Event('change', {bubbles:true})); }
    }
  }

  async function lookup(row) {
    row.querySelector('.schedule-note')?.remove();
    clearTimeout(row._lookupTimer);
    row._lookupController?.abort();
    const controller = new AbortController();
    row._lookupController = controller;
    const number = row.querySelector('[data-label]').value.trim();
    const source = timetableSource();
    const note = row.querySelector('[data-leg-status]');
    if (!number) { note.textContent = 'Enter a train number first.'; note.classList.remove('is-passive'); note.classList.add('is-error'); return; }
    note.classList.remove('is-passive', 'is-error');
    note.textContent = 'Loading timetable…';
    const lookupButton = row.querySelector('[data-lookup]');
    lookupButton.disabled = true;
    row.setAttribute('aria-busy', 'true');
    window.DesktopUI?.setBusy(lookupButton, true);
    try {
      const response = await request(`/api/weekly-diary/trains/${encodeURIComponent(number)}?source=${source}`, {signal: controller.signal});
      const payload = await response.json();
      if (controller.signal.aborted || !row.isConnected || row.querySelector('[data-mode]').value !== 'train' || row.querySelector('[data-label]').value.trim() !== number) return;
      if (!response.ok) throw new Error(payload.error || 'Timetable lookup failed.');
      const schedule = payload.timetable;
      if (schedule?.valid_from && row.closest('[data-day]').dataset.day < schedule.valid_from) {
        throw Error(schedule.note);
      }
      populateSchedule(row, payload);
      if (schedule?.note) {
        const hint = document.createElement('p');
        hint.className = 'weekly-diary-leg-status schedule-note';
        hint.textContent = schedule.note;
        note.after(hint);
      }
      markDirty();
    } catch (error) {
      if (controller.signal.aborted) return;
      note.textContent = error.message;
      note.classList.remove('is-passive');
      note.classList.add('is-error');
    } finally {
      if (row._lookupController === controller) {
        lookupButton.disabled = false;
        row.removeAttribute('aria-busy');
        window.DesktopUI?.setBusy(lookupButton, false);
      }
    }
  }

  root.addEventListener('click', event => {
    const day = event.target.closest('[data-day]');
    if (!day) return;
    if (event.target.closest('[data-add-leg]')) {
      if (day.dataset.journeyCovered && day.dataset.noTa === 'true') {
        activateTravelDay(day);
      }
      const target = appendLegs(day, [{}]);
      target.lastElementChild._defaultFrom = true;
      target.lastElementChild.querySelector('[data-mode]').focus();
      updateOrdinaryRate(day);
      markDirty();
      return;
    }
    if (event.target.closest('[data-copy-day]')) {
      copiedLegs = Array.from(day.querySelectorAll('[data-leg]'), legData);
      updatePasteButtons();
      const date = daysByDate.get(day.dataset.day).date_display;
      setStatus(`Copied movements from ${date}. Choose a date and select Paste day.`, 'success');
      return;
    }
    if (event.target.closest('[data-paste-day]')) {
      const date = daysByDate.get(day.dataset.day).date_display;
      if (day.querySelectorAll('[data-leg]').length + copiedLegs.length > maxLegsPerDay) {
        setStatus(`${date} can hold up to ${maxLegsPerDay} movements. Remove rows to make room before pasting.`, 'warning');
        return;
      }
      appendLegs(day, copiedLegs);
      updateOrdinaryRate(day);
      markDirty(`Pasted movements into ${date}. Select Save diary to keep the changes.`);
      return;
    }
    if (event.target.closest('[data-calculate-ordinary]')) {
      day.querySelector('[name="ordinary_rate_mode"]').value = 'auto';
      updateOrdinaryRate(day);
      day.querySelector('[name="ordinary_days"]').focus();
      markDirty();
      return;
    }
    const row = event.target.closest('[data-leg]');
    if (!row) return;
    if (event.target.closest('[data-copy-movement]')) {
      copiedMovement = legData(row);
      updatePasteButtons();
      setStatus('Movement copied. Select Paste on the movement to fill.', 'success');
    } else if (event.target.closest('[data-paste-movement]')) {
      if (!copiedMovement || saveButton.disabled || day.dataset.noTa === 'true') return;
      clearTimeout(row._lookupTimer);
      row._lookupController?.abort();
      const rates = row.querySelector('[data-day-rates]');
      if (rates) day.querySelector('[data-legs]').after(rates);
      if (copiedMovement.arrival_date) day.querySelector('[data-day-type]').value = 'multi_day';
      row.insertAdjacentHTML('afterend', legTemplate(copiedMovement, daysByDate.get(day.dataset.day)));
      const replacement = row.nextElementSibling;
      row.remove();
      initializeMovement(replacement);
      syncDayType(day);
      positionDayRates(day);
      applyRateDisplay();
      updatePasteButtons();
      updateOrdinaryRate(day);
      replacement.querySelector('[data-paste-movement]').focus();
      markDirty('Movement pasted. Select Save diary to keep the changes.');
    } else if (event.target.closest('[data-remove]')) {
      const target = row.parentElement;
      const rates = row.querySelector('[data-day-rates]');
      if (rates) target.after(rates);
      row.remove();
      if (!target.querySelector('[data-leg]')) renderDay(day, []);
      positionDayRates(day);
      updateOrdinaryRate(day);
      markDirty();
    } else if (event.target.closest('[data-lookup]')) lookup(row);
  });

  root.addEventListener('change', event => {
    if (event.target.matches('[data-departure-date]')) {
      moveMovement(event.target.closest('[data-leg]'), event.target);
      return;
    }
    if (event.target.matches('[data-timetable-source]')) {
      root.querySelectorAll('[data-leg]').forEach(row => { clearTimeout(row._lookupTimer); row._lookupController?.abort(); });
      applyTimetableSource();
      return;
    }
    if (event.target.matches('[data-rate-display-option]')) {
      rateDisplay = event.target.value;
      applyRateDisplay();
      try { sessionStorage.setItem('weeklyDiaryRateDisplay', rateDisplay); } catch (_) { /* Optional display preference. */ }
      return;
    }
    if (event.target.matches('[data-day-type]')) {
      const day = event.target.closest('[data-day]');
      const location = day.querySelector('[name="hq_location"]');
      if (event.target.value === 'hq' && !location.value.trim()) location.value = diary.claim.headquarters || '';
      if (event.target.value === 'multi_day' && !day.querySelector('[data-leg]')) {
        appendLegs(day, [{}]).lastElementChild._defaultFrom = true;
      }
      const choices = [...day.querySelectorAll('[data-multi-day]')];
      if (event.target.value === 'multi_day') {
        if (!choices.some(choice => choice.checked)) choices.at(-1).checked = true;
      } else {
        choices.forEach(choice => { choice.checked = false; });
      }
      clearFieldError(event.target);
      syncDayType(day);
      markDirty();
      return;
    }
    const row = event.target.closest('[data-leg]');
    if (!row) return;
    if (event.target.matches('[data-from]')) row._defaultFrom = false;
    if (event.target.matches('input[data-from], input[data-to]')) event.target.dataset.code = '';
    if (event.target.matches('[data-arrival-date], [data-multi-day]')) {
      clearFieldError(event.target);
      updateMovementDates(row);
    }
    if (event.target.matches('[data-mode]')) {
      clearTimeout(row._lookupTimer);
      row._lookupController?.abort();
      row._route = null;
      row.dataset.runningDays = '';
      row.querySelector('.schedule-note')?.remove();
      row.querySelector('[data-leg-status]').classList.add('is-passive');
      const manual = event.target.value !== 'train';
      const fromValue = row.querySelector('[data-from]')?.selectedOptions?.[0]?.dataset.code || row.querySelector('[data-from]')?.value || '';
      const toValue = row.querySelector('[data-to]')?.selectedOptions?.[0]?.dataset.code || row.querySelector('[data-to]')?.value || '';
      textInput(row.querySelector('[data-from-field]'), fromValue, manual ? '' : fromValue);
      textInput(row.querySelector('[data-to-field]'), toValue, manual ? '' : toValue);
      setMovementMode(row);
    } else if (event.target.matches('[data-from]') && row._route && event.target.tagName === 'SELECT') {
      const sequence = Number(event.target.value);
      const choices = row._route.filter(stop => stop.arrival && Number(stop.sequence) > sequence);
      row.querySelector('[data-to-field]').innerHTML = `<select data-to><option value="">Select To</option>${choices.map(stop => `<option value="${stop.sequence}" data-code="${escapeHtml(stop.code)}">${escapeHtml(stop.code)} · ${escapeHtml(stop.name)}</option>`).join('')}</select>`;
    } else if (event.target.matches('[data-to]') && row._route && event.target.tagName === 'SELECT') {
      const from = row._route.find(stop => Number(stop.sequence) === Number(row.querySelector('[data-from]').value));
      const to = row._route.find(stop => Number(stop.sequence) === Number(event.target.value));
      if (from && to) {
        row.querySelector('[data-left]').value = from.departure || '';
        row.querySelector('[data-arrived]').value = to.arrival || '';
        row.dataset.departureDay = from.departure_day || 1;
        row.dataset.arrivalDay = to.arrival_day || 1;
        row.dataset.source = row._scheduleSource || 'online';
        const note = row.querySelector('[data-leg-status]');
        note.textContent = '';
        note.classList.add('is-passive');
        note.classList.remove('is-error');
      }
    } else if ((event.target.matches('[data-left]') || event.target.matches('[data-arrived]')) && ['online', 'local'].includes(row.dataset.source)) {
      row.dataset.source += '_override';
      const note = row.querySelector('[data-leg-status]');
      note.textContent = '';
      note.classList.add('is-passive');
      note.classList.remove('is-error');
    }
    updateTimeTooltip(row);
    updateOrdinaryRate(row.closest('[data-day]'));
    markDirty();
  });

  root.addEventListener('input', event => {
    if (event.target.matches('[name="journey_purpose"]')) {
      clearFieldError(event.target);
    }
    if (event.target.matches('[data-left], [data-arrived]')) {
      const row = event.target.closest('[data-leg]');
      if (['online', 'local'].includes(row.dataset.source)) row.dataset.source += '_override';
    }
    if (event.target.matches('[data-arrival-date]')) {
      updateMovementDates(event.target.closest('[data-leg]'));
      updateOrdinaryRate(event.target.closest('[data-day]'));
    }
    if (event.target.matches('input[data-from], input[data-to]')) {
      event.target.dataset.code = '';
      if (event.target.matches('[data-from]')) event.target.closest('[data-leg]')._defaultFrom = false;
    }
    if (event.target.matches('[data-label]')) {
      const row = event.target.closest('[data-leg]');
      row.dataset.departureDay = '1';
      row.dataset.arrivalDay = '1';
      clearTimeout(row._lookupTimer);
      row._lookupController?.abort();
      row._route = null;
      row.dataset.runningDays = '';
      row.querySelector('.schedule-note')?.remove();
      row.querySelector('[data-leg-status]').classList.add('is-passive');
      ['from', 'to'].forEach(side => {
        const field = row.querySelector(`[data-${side}]`);
        if (field?.tagName === 'SELECT') textInput(row.querySelector(`[data-${side}-field]`), stationCode(field), stationCode(field));
      });
      if (['local', 'online'].includes(row.dataset.source)) row.dataset.source += '_override';
      if (!event.isComposing && row.querySelector('[data-mode]').value === 'train' && /^[0-9]{5}$/.test(event.target.value.trim())) {
        row._lookupTimer = setTimeout(() => lookup(row), 300);
      }
    }
    const day = event.target.closest('[data-day]');
    if (event.target.matches('[name="ordinary_days"], [name="enhanced_days"]')) {
      const mode = day.querySelector('[name="ordinary_rate_mode"]');
      if (mode) mode.value = 'manual';
    }
    if (event.target.matches('[name="enhanced_days"], [name="ordinary_days"]') && Number(event.target.value) > 0) {
      const day = event.target.closest('[data-day]');
      const otherName = event.target.name === 'enhanced_days' ? 'ordinary_days' : 'enhanced_days';
      const otherRate = day.querySelector(`[name="${otherName}"]`);
      otherRate.value = '';
      clearFieldError(otherRate);
    }
    if (event.target.matches('[name="custom_day_label"]')) syncDayType(event.target.closest('[data-day]'));
    if (event.target.matches('[data-left], [data-arrived], [name="ordinary_days"], [name="enhanced_days"]')) updateOrdinaryRate(day);
    if (event.target.closest('[data-leg], [data-day-field]')) {
      clearFieldError(event.target);
      markDirty();
    }
  });

  root.addEventListener('focusout', event => {
    if (event.target.matches('[data-day-remark]') && event.target.dataset.remarkMode === 'progress'
        && !event.target.value.trim()) event.target.value = event.target._originalProgress || '';
  });

  root.addEventListener('compositionstart', () => { composing = true; clearTimeout(draftTimer); clearTimeout(checkTimer); });
  root.addEventListener('compositionend', event => {
    composing = false;
    if (event.target.matches('[data-label]')) event.target.dispatchEvent(new Event('input', {bubbles: true}));
    else if (event.target.closest('[data-leg], [data-day-field]')) markDirty();
  });

  function legData(row) {
    const mode = row.querySelector('[data-mode]').value;
    const fromControl = row.querySelector('[data-from]');
    const toControl = row.querySelector('[data-to]');
    const fromOption = fromControl.tagName === 'SELECT' ? fromControl.options[fromControl.selectedIndex] : null;
    const toOption = toControl.tagName === 'SELECT' ? toControl.options[toControl.selectedIndex] : null;
    const value = {
      mode,
      from: fromControl.tagName === 'SELECT' ? fromOption?.dataset.code || '' : fromControl.value.trim(),
      to: toControl.tagName === 'SELECT' ? toOption?.dataset.code || '' : toControl.value.trim(),
      from_code: fromOption?.dataset.code || fromControl.dataset.code || '',
      to_code: toOption?.dataset.code || toControl.dataset.code || '',
      vehicle: row.querySelector('[data-vehicle]').value.trim(),
      left: row.querySelector('[data-left]').value,
      arrived: row.querySelector('[data-arrived]').value,
      departure_day: Number(row.dataset.departureDay || 1),
      arrival_day: Number(row.dataset.arrivalDay || 1),
      time_source: row.dataset.source || (mode === 'train' ? 'online_override' : 'manual'),
      running_days: row.dataset.runningDays || '',
      multi_day: !row.querySelector('[data-arrival-date]').disabled,
      schedule_checked_at: row.dataset.checkedAt || ''
    };
    if (!row.querySelector('[data-arrival-date]').disabled) {
      value.multi_day = true;
      value.departure_date = row.closest('[data-day]').dataset.day;
      value.arrival_date = row.querySelector('[data-arrival-date]').value;
    }
    value[mode === 'train' ? 'train_number' : 'transport_label'] = row.querySelector('[data-label]').value.trim();
    return value;
  }

  function fieldValues(container, selector) {
    return Object.fromEntries([...container.querySelectorAll(selector)].map(field => [field.name, field.value.trim()]));
  }

  function collectDays() {
    return [...root.querySelectorAll('[data-day]')].map(day => {
      const fields = fieldValues(day, '[data-day-field]');
      if (day.querySelector('[data-day-remark]')) {
        fields.day_remark = remarkValue(day);
        delete fields.journey_purpose;
      }
      return {
        date: day.dataset.day,
        version: day.dataset.version || null,
        legs: day.dataset.noTa === 'true' ? [] : [...day.querySelectorAll('[data-leg]')].map(legData),
        ...fields
      };
    });
  }

  function showSaveHistory(message) {
    if (!saveHistory) return;
    const server = diary.last_saved_at ? `Last saved on this device: ${new Date(diary.last_saved_at).toLocaleString()}.` : 'No saved entries yet.';
    const local = localSavedAt ? ` Draft saved on this device: ${new Date(localSavedAt).toLocaleString()}.` : '';
    saveHistory.textContent = message || `${server}${local}`;
  }

  function readDraft() {
    const value = localStorage.getItem(draftKey);
    knownDraft = value;
    if (!value) return null;
    let draft;
    try { draft = JSON.parse(value); } catch (_) { return null; }
    if (draft.schema !== 1 || !Number.isFinite(draft.savedAt) || Date.now() - draft.savedAt > draftLifetime || draft.savedAt > Date.now() + 60000) {
      localStorage.removeItem(draftKey);
      knownDraft = null;
      return null;
    }
    if (!Array.isArray(draft.days) || !draft.days.length || draft.days.length > daysByDate.size
        || new Set(draft.days.map(day => day?.date)).size !== draft.days.length
        || draft.days.some(day => !day || !daysByDate.has(day.date) || !Array.isArray(day.legs) || day.legs.length > maxLegsPerDay
          || day.legs.some(leg => !leg || typeof leg !== 'object' || !Object.hasOwn(movementModes, leg.mode)))) return null;
    return draft;
  }

  function offerDraft(draft) {
    pendingDraft = draft;
    if (!recovery) return;
    recovery.hidden = !draft;
    if (draft) recovery.querySelector('[data-draft-message]').textContent = `A draft from ${new Date(draft.savedAt).toLocaleString()} is available on this device. Restore or discard it before continuing. Drafts stay on this device for up to 7 days and are not included in backups until you save.`;
  }

  function storeDraft() {
    if (!isCurrent() || !dirty || !baseline || composing || pendingDraft || !recovery) return;
    clearTimeout(draftTimer);
    try {
      if (localStorage.getItem(draftKey) !== knownDraft) {
        offerDraft(readDraft());
        if (pendingDraft) { showSaveHistory('Another tab updated the local draft. Restore or discard it to resume draft recovery.'); return; }
      }
      const days = collectDays().filter(day => JSON.stringify(day) !== JSON.stringify(baseline.get(day.date)));
      if (!days.length) {
        localStorage.removeItem(draftKey);
        knownDraft = null;
        localSavedAt = null;
      } else {
        const draft = {schema: 1, savedAt: Date.now(), days};
        knownDraft = JSON.stringify(draft);
        localStorage.setItem(draftKey, knownDraft);
        localSavedAt = draft.savedAt;
      }
      showSaveHistory();
    } catch (_) {
      showSaveHistory('Draft recovery is unavailable in this browser. Use Save diary to keep your edits.');
    }
  }

  async function restoreDraft() {
    const draft = pendingDraft;
    if (!draft) return;
    const stale = draft.days.some(day => String(day.version || '') !== String(root.querySelector(`[data-day="${day.date}"]`).dataset.version || ''));
    if (dirty || stale) {
      if (!window.DesktopUI?.approve) return;
      if (!await window.DesktopUI.approve(stale
        ? 'The saved diary changed after this draft. Restore the draft values for review? Saving will replace the current values on those dates.'
        : 'Restore this draft and replace your current unsaved edits?',
      {title: 'Restore diary draft', confirmLabel: 'Restore for review', cancelLabel: 'Keep editing', intent: 'warning'})) return;
      if (pendingDraft !== draft) return;
    }
    draft.days.forEach(day => {
      const element = root.querySelector(`[data-day="${day.date}"]`);
      element.querySelectorAll('[data-day-field]').forEach(field => {
        if (Object.hasOwn(day, field.name) && typeof day[field.name] === 'string') field.value = day[field.name];
      });
      if (Object.hasOwn(day, 'day_remark')) {
        const field = element.querySelector('[name="journey_purpose"]');
        field.value = day.day_remark || (field.dataset.remarkMode === 'progress' ? originalProgress(element) : '');
      }
      updateProgress(element, day.progress || "");
      renderDay(element, day.legs);
      syncDayType(element);
    });
    localSavedAt = draft.savedAt;
    offerDraft(null);
    markDirty('Draft restored on this device. Review the entries, then select Save diary.');
    showSaveHistory();
    focusSaveButton();
  }

  function renderReadiness(readiness) {
    const list = root.querySelector('[data-readiness-list]');
    const count = root.querySelector('[data-readiness-count]');
    if (!list || !count) return;
    count.textContent = readiness.count ? `${readiness.count} item${readiness.count === 1 ? '' : 's'} to review` : 'No issues found';
    list.replaceChildren();
    readiness.issues.forEach(issue => {
      const item = document.createElement('li');
      let control;
      if (issue.date) {
        control = document.createElement('button');
        control.type = 'button';
        control.className = 'btn btn-link';
        control.dataset.readinessDate = issue.date;
        control.dataset.readinessField = issue.field || '';
        if (issue.leg !== null && issue.leg !== undefined) control.dataset.readinessLeg = issue.leg;
      } else if (issue.code === 'profile' && root.dataset.profileUrl) {
        control = document.createElement('a');
        control.href = root.dataset.profileUrl;
      } else control = document.createElement('span');
      control.textContent = `${issue.date ? `${issue.date} · ` : ''}${issue.message}`;
      item.append(control);
      list.append(item);
    });
  }

  async function refreshReadiness() {
    const note = root.querySelector('[data-readiness-status]');
    if (!note || composing) return;
    checkController?.abort();
    const controller = new AbortController();
    checkController = controller;
    const revision = editRevision;
    note.textContent = 'Checking current entries…';
    try {
      const response = await request('/api/weekly-diary/readiness', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, signal: controller.signal,
        body: JSON.stringify({month: diary.month, user_id: diary.operator.id, days: collectDays()})
      });
      const payload = await response.json();
      if (controller.signal.aborted || revision !== editRevision) return;
      if (!response.ok) throw new Error(payload.error || 'Checklist unavailable.');
      renderReadiness(payload.readiness);
      note.textContent = 'Checked current entries. Changes still need Save diary.';
    } catch (error) {
      if (!controller.signal.aborted) note.textContent = 'Checklist could not be refreshed. The list may be out of date. Your edits are retained.';
    }
  }

  root.addEventListener('click', event => {
    const target = event.target.closest('[data-readiness-date]');
    if (!target) return;
    const day = root.querySelector(`[data-day="${target.dataset.readinessDate}"]`);
    if (!day) return;
    const row = target.hasAttribute('data-readiness-leg') ? day.querySelectorAll('[data-leg]')[Number(target.dataset.readinessLeg)] : null;
    const field = [...day.querySelectorAll('[data-day-field]')].find(field => field.name === target.dataset.readinessField);
    const control = row?.querySelector('[data-label]') || field || day.querySelector('[data-day-type]');
    const details = control?.closest('details');
    if (details) details.open = true;
    control?.focus();
    control?.scrollIntoView?.({block: 'center'});
  });

  recovery?.querySelector('[data-restore-draft]').addEventListener('click', restoreDraft);
  recovery?.querySelector('[data-discard-draft]').addEventListener('click', async () => {
    if (!window.DesktopUI?.approve || !await window.DesktopUI.approve('Discard the recoverable diary draft on this device?',
      {title: 'Discard diary draft', confirmLabel: 'Discard draft', cancelLabel: 'Keep draft', intent: 'danger'})) return;
    try {
      localStorage.removeItem(draftKey);
      knownDraft = null;
      localSavedAt = null;
      offerDraft(null);
      showSaveHistory();
      storeDraft();
    } catch (_) { showSaveHistory('The local draft could not be discarded. Browser storage is unavailable.'); }
  });

  baseline = new Map(collectDays().map(day => [day.date, day]));
  if (recovery) {
    try { offerDraft(readDraft()); } catch (_) { showSaveHistory('Draft recovery is unavailable in this browser. Use Save diary to keep your edits.'); }
    if (!saveHistory?.textContent) showSaveHistory();
  }
  if (diary.readiness) renderReadiness(diary.readiness);
  window.addEventListener('pagehide', storeDraft);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') storeDraft(); });
  window.addEventListener('storage', event => {
    if (event.key !== draftKey) return;
    try { offerDraft(readDraft()); } catch (_) { /* Current inputs are retained. */ }
  });

  function clearFieldError(field) {
    if (field.getAttribute('aria-describedby') !== 'weeklyDiaryFieldError') return;
    field.removeAttribute('aria-invalid');
    if (field._diaryDescription) field.setAttribute('aria-describedby', field._diaryDescription);
    else field.removeAttribute('aria-describedby');
    root.querySelector('#weeklyDiaryFieldError')?.remove();
  }

  function showFieldError(payload) {
    if (!payload.date) return;
    const scope = root.querySelector(`[data-day="${payload.date}"]`);
    const field = payload.field === 'arrival_date'
      ? [...(scope?.querySelectorAll('[data-arrival-date]') || [])].find(control => !control.disabled && (!control.value || control.value <= payload.date))
      : [...(scope?.querySelectorAll('[data-day-field]') || [])].find(control => control.name === (
        ['common_remark', 'specific_day_remark'].includes(payload.field) ? 'journey_purpose' : payload.field));
    if (!field) {
      scope?.scrollIntoView({block:'center'});
      return;
    }
    const disclosure = field.closest('details');
    if (disclosure) disclosure.open = true;
    const error = document.createElement('span');
    error.id = 'weeklyDiaryFieldError';
    error.className = 'weekly-diary-field-error';
    error.textContent = payload.error;
    field.after(error);
    field.setAttribute('aria-invalid', 'true');
    field._diaryDescription = field.getAttribute('aria-describedby') || '';
    field.setAttribute('aria-describedby', error.id);
    field.focus();
  }

  async function save() {
    if (pendingDraft) {
      recovery.scrollIntoView({block:'center'});
      return setStatus('Restore or discard the previous draft before saving.', 'warning');
    }
    if (saveButton.disabled) return;
    const previousError = root.querySelector('[aria-describedby="weeklyDiaryFieldError"]');
    if (previousError) clearFieldError(previousError);
    const savedRevision = editRevision;
    const days = collectDays();
    storeDraft();
    for (const group of root.querySelectorAll('[data-journey-group]')) {
      const remarks = [...group.querySelectorAll('[data-day-remark]')];
      if (remarks.length && !remarks.some(field => field.value.trim())) {
        const error = 'Add at least one remark for this multi-day movement. It applies to dates without their own remark.';
        showFieldError({field: 'journey_purpose', date: group.querySelector('[data-day]').dataset.day, error});
        setStatus(error, 'danger');
        return;
      }
    }
    clearTimeout(checkTimer);
    checkController?.abort();
    setSaveBusy(true);
    updatePasteButtons();
    setStatus('Saving diary…', 'pending');
    try {
      const response = await request('/api/weekly-diary/travel', {
        method: 'PUT', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({month: diary.month, user_id: diary.operator.id,
          days:days.filter(day=>JSON.stringify(day)!==JSON.stringify(baseline.get(day.date)))})
      });
      const payload = await response.json();
      if (!response.ok) {
        if (payload.field) showFieldError(payload);
        throw new Error(payload.error || 'Diary could not be saved.');
      }
      diary = payload.diary;
      diary.weeks.forEach(week => week.days.forEach(day => {
        daysByDate.set(day.date, day);
        const element = root.querySelector(`[data-day="${day.date}"]`);
        if (element) {
          if(element.dataset.noTa === 'true' && element.querySelector('[data-leg]')) renderDay(element, []);
          element.dataset.version = day.version || '';
          syncDayType(element);
        }
      }));
      dirty = editRevision !== savedRevision;
      baseline = new Map(days.map(day => [day.date, {...day, version: root.querySelector(`[data-day="${day.date}"]`).dataset.version || null}]));
      updateTravelCounts();
      syncJourneyRows();
      if (dirty) {
        setStatus('Unsaved diary changes.', 'warning');
      } else {
        clearTimeout(draftTimer);
        try {
          if (!pendingDraft && localStorage.getItem(draftKey) === knownDraft) {
            localStorage.removeItem(draftKey);
            knownDraft = null;
            localSavedAt = null;
          }
        } catch (_) { /* Server save succeeded even if storage is unavailable. */ }
        setStatus('Diary saved.', 'success');
        window.DesktopUI?.toast?.('Diary saved.', 'success');
      }
      showSaveHistory();
      if (dirty) storeDraft();
      refreshReadiness();
    } catch (error) {
      setStatus(error.message, 'danger');
      if (window.DesktopUI?.notify) window.DesktopUI.notify(error.message, 'danger');
    } finally {
      setSaveBusy(false);
      updatePasteButtons();
    }
  }

  saveButtons.forEach(button => button.addEventListener('click', save));

  function updateProgress(element, text) {
    const day = daysByDate.get(element.dataset.day);
    const field = element.querySelector('[data-day-remark]');
    const override = remarkValue(element);
    day.progress_text = text;
    element.querySelector('[name=progress]').value = text;
    if (!override && !element.closest('[data-journey-group]')) field.value = text;
    element.classList.toggle('is-missing', !text);
    const label = text ? 'Daily Progress' : 'Progress missing';
    element.querySelector('[data-progress-status]').textContent = label;
    element.querySelector('[data-original-progress] p').textContent = text;
    element.querySelector('[data-remark-label] i').className = text ? 'bi bi-check-circle-fill' : 'bi bi-exclamation-circle-fill';
    syncRemarks(element);
    const ready = [...root.querySelectorAll('[name=progress]')].filter(f=>f.value);
    root.querySelector('.weekly-diary-summary dd').firstChild.nodeValue=ready.length;
    root.querySelectorAll('.weekly-diary-week-progress').forEach((group,i)=>{
      const count=diary.weeks[i].days.filter(d=>ready.some(f=>f.closest('[data-day]').dataset.day===d.date)).length;
      group.querySelector('strong').textContent=count;
      group.querySelector('progress').value=count;
    });
  }
  window.addEventListener('beforeunload', event => {
    if (dirty) { event.preventDefault(); event.returnValue = ''; }
  });
  return {
    dirty:()=>dirty, collectDays, refreshReadiness,
    stop(){dirty=false;clearTimeout(draftTimer);},
    profile(value) { diary.claim.headquarters=value.hq; refreshReadiness(); },
    progress(element, text) {
      updateProgress(element,text);
      markDirty('Daily Progress updated. Select Save diary to keep your edits.');
    },
    clear(element) {
      updateProgress(element,'');
      element.querySelectorAll('[data-day-field]').forEach(field=>{
        field.value=field.name==='day_type'?'travel':field.name==='ordinary_rate_mode'?'auto':'';
      });
      renderDay(element,[]);
      syncDayType(element);
      markDirty('Day cleared. Select Save diary to confirm.');
    }
  };
}
