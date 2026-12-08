import { catalog } from './catalog.js';
import { createApi } from './api.js';
import { mountManager } from './manager.js';
import { tagAppearance } from './tag-icons.js';

const shapes = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-12 5h.01m6 0h.01"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  bag: '<path d="M5 8h14l2 13H3L5 8Z"/><path d="M9 10V6a3 3 0 1 1 6 0v4"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6 6-6-6 6-6"/>',
  list: '<path d="M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01"/>',
  step: '<path d="M5 7h14M5 12h8m-8 5h5m5 0 2 2 4-5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  circleCheck: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  primo: '<path d="M4 13h16a8 8 0 0 1-16 0Zm6 8h4M8 9c-2-2 2-3 0-5m5 5c-2-2 2-3 0-5m4 5c-2-2 2-3 0-5"/>',
  secondo: '<path d="M4 3v7a3 3 0 0 0 6 0V3m-3 0v18m13 0V3c-3 2-5 5-5 9h5"/>',
  contorno: '<path d="M19.5 4.5c1 9-4 15-10 14a5 5 0 0 1-4-7c2-5 9-2 14-7ZM5 21c3-4 7-6 11-9"/>',
  extra: '<path d="M4 8h13v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm13 1h2a2 2 0 1 1 0 4h-2M3 21h16M8 5V3m4 2V3"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  note: '<path d="M5 4h14v12l-4 4H5V4Zm10 16v-4h4M8 8h8m-8 4h8"/>',
  ticket: '<path d="M2 7h20v3a2 2 0 0 0 0 4v3H2v-3a2 2 0 0 0 0-4V7Zm13 0v2m0 2v2m0 2v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
};

function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
}

const $ = (selector) => document.querySelector(selector);
const courseNames = { primo: 'Primo', secondo: 'Secondo', contorno: 'Contorno', extra: 'Extra e note' };
const stages = Object.keys(courseNames);
const courses = stages.slice(0, 3);
const extras = { acqua: ['Acqua', '💧'], caffe: ['Caffè', '☕'], panino: ['Panino', '🥖'] };
const dockModes = { bar: 'Estesa', compact: 'Compatta', inline: 'A fine pagina' };
const quickNotes = ['Senza lattosio', 'Senza glutine', 'Ben cotto', 'Senza salsa'];
const courseTitles = { ...courseNames, primo: 'Primo piatto', secondo: 'Secondo piatto' };
const dlg = $('#order-dialog');
const dlgInner = $('#order-dialog-inner');
const app = $('#menu-content');
const summary = $('#summary');
const dock = $('#mobile-dock');
const dayRail = $('#days');
const courseNav = $('#course-nav');
const pendingIds = new Map();

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function pref(key, value) {
  try {
    if (value !== undefined) localStorage.setItem(`arkadia.${key}`, value);
    return localStorage.getItem(`arkadia.${key}`);
  } catch {
    return null;
  }
}

function today() {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function asDate(date) {
  return new Date(`${date}T12:00:00Z`);
}

function formatDate(date, options) {
  return new Intl.DateTimeFormat('it-IT', { ...options, timeZone: 'UTC' }).format(asDate(date));
}

function capital(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function fullDay(date) {
  return capital(formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' }));
}

function template() {
  const monday = asDate(today());
  monday.setUTCDate(monday.getUTCDate() + ((8 - monday.getUTCDay()) % 7));
  return catalog.map((day, index) => {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() + index);
    return { date: date.toISOString().slice(0, 10), ...day };
  });
}

const templateDays = template();
const api = createApi({ templateDays });
const savedDock = pref('dock');
const state = {
  menu: null,
  error: '',
  date: '',
  view: pref('view') === 'step' ? 'step' : 'scroll',
  dock: Object.hasOwn(dockModes, savedDock) ? savedDock : 'bar',
  dockOpen: false,
  theme: pref('theme') === 'dark' ? 'dark' : 'light',
  stage: 'primo',
  drafts: new Map(),
  receipt: null,
  review: null,
  submitting: false,
};

const manager = mountManager({ api, getActiveDate: () => state.date, templateDays, onMenuPublished: applyMenu });
const activeDay = () => state.menu?.days.find((day) => day.date === state.date);
const renderableDays = () => (state.menu?.days ?? []).filter((day) => day.date >= today());
let menuDate = '';
let refreshing = false;

function draft(date = state.date) {
  if (!state.drafts.has(date)) state.drafts.set(date, { acqua: false, caffe: false, panino: false, note: '' });
  return state.drafts.get(date);
}

function hasMeal(draftValue) {
  return [...courses, ...Object.keys(extras)].some((key) => draftValue[key]);
}

function mealDays() {
  return renderableDays().filter((day) => hasMeal(draft(day.date)));
}

function dishFor(day, course, id) {
  return day?.[course].find((dish) => dish.id === id);
}

function rangeLabel(days) {
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  if (!first) return '';
  const dayMonth = { day: 'numeric', month: 'long' };
  const full = { ...dayMonth, year: 'numeric' };
  if (first === last) return formatDate(first, full);
  const beginning = first.slice(0, 7) === last.slice(0, 7)
    ? formatDate(first, { day: 'numeric' })
    : formatDate(first, first.slice(0, 4) === last.slice(0, 4) ? dayMonth : full);
  return `${beginning} – ${formatDate(last, full)}`;
}

function announce(text) {
  $('#announcement').textContent = text;
}

function renderStatus() {
  const status = $('#service-status');
  if (api.mode === 'demo') {
    status.innerHTML = '<span class="status-label">Demo locale</span><span>Gli ordini di prova restano su questo browser.</span>';
  } else if (api.mode === 'setup') {
    status.innerHTML = '<span class="status-label">Configurazione richiesta</span>';
  } else if (state.menu && state.error) {
    status.innerHTML = '<span class="status-label">Aggiornamento non riuscito</span>';
  } else if (state.menu && !state.error) {
    status.innerHTML = `<span class="status-label ok">${icon('circleCheck', 14)} Menù aggiornato</span>`;
  } else {
    status.innerHTML = '';
  }
}

function renderDays() {
  const days = renderableDays();
  $('#week-range').textContent = rangeLabel(days);
  for (const button of $('#view-switch').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === state.view));
  }

  dayRail.innerHTML = days.map((day) => {
    const label = capital(formatDate(day.date, { weekday: 'long' }));
    const short = label.slice(0, 3);
    const date = formatDate(day.date, { day: 'numeric', month: 'short' });
    const marked = hasMeal(draft(day.date));
    return `<button class="day" type="button" data-date="${day.date}" aria-pressed="${day.date === state.date}" aria-label="${escape(fullDay(day.date))}${marked ? ', aggiunto all’ordine' : ''}">
      <strong class="day-long">${label}</strong><strong class="day-short" aria-hidden="true">${short}</strong>
      <span>${date}</span>${marked ? `<span class="day-mark">${icon('check', 13)}</span>` : ''}
    </button>`;
  }).join('');
}

function heading(stage) {
  return `<div class="section-heading">
    <span class="category-icon">${icon(stage, 22)}</span>
    <h2 id="heading-${stage}" tabindex="-1">${courseTitles[stage]}</h2>
  </div>`;
}

function dishCard(course, dish, choice) {
  const id = dish?.id ?? null;
  const checked = choice === id;
  const tags = dish?.tags.map((tag) => {
    const appearance = tagAppearance(tag);
    return `<span class="tag ${appearance.tone}">${appearance.icon ? `<span aria-hidden="true">${appearance.icon}</span>` : ''}${escape(tag)}</span>`;
  }).join('');
  return `<button class="dish${dish ? '' : ' dish-none'}" type="button" role="radio" aria-checked="${checked}" tabindex="${checked || (choice === undefined && id === activeDay()[course][0].id) ? 0 : -1}" data-choice="${id ?? ''}" data-course="${course}">
    <span>${tags ? `<span class="tags">${tags}</span>` : ''}
      <span class="dish-name">${escape(dish?.name ?? 'Nessuno')}</span>
      ${dish?.description ? `<span class="dish-description">${escape(dish.description)}</span>` : ''}
    </span>
    ${dish ? `<span class="choice-status" aria-hidden="true"><span class="choice-dot">${icon('check', 18)}</span><span class="choice-selected">Scelto</span></span>` : icon('x', 14)}
  </button>`;
}

function renderCourse(day, key) {
  const choice = draft()[key];
  return `<section class="course" data-course-tone="${key}" id="course-${key}" aria-labelledby="heading-${key}">
    ${heading(key)}
    <div class="dishes" role="radiogroup" aria-labelledby="heading-${key}">
      ${[...day[key], null].map((dish) => dishCard(key, dish, choice)).join('')}
    </div>
  </section>`;
}

function renderExtras() {
  const selection = draft();
  return `<section class="course" data-course-tone="extra" id="course-extra" aria-labelledby="heading-extra">
    ${heading('extra')}
    <div class="extras-grid">${Object.entries(extras).map(([key, [label, emoji]]) => `<button type="button" class="extra" data-extra="${key}" aria-pressed="${selection[key]}"><span class="extra-emoji" aria-hidden="true">${emoji}</span>${label}<span class="extra-check">${icon('check', 13)}</span></button>`).join('')}</div>
    <div class="notes">
      <label for="notes">${icon('note', 18)} <span>Note per la cucina <small style="display:inline">· facoltative</small></span></label>
      <small id="notes-help">Indica eventuali allergie o richieste per la cucina.</small>
      <textarea id="notes" rows="3" maxlength="400" aria-describedby="notes-help" placeholder="Scrivi una nota per la cucina…">${escape(selection.note)}</textarea>
      <div class="chips">${quickNotes.map((note) => `<button class="note-chip" type="button" data-note="${note}">${icon('plus', 15)} ${note}</button>`).join('')}</div>
    </div>
  </section>`;
}

function renderCourseNav() {
  const day = activeDay();
  $('#menu-toolbar').hidden = !day;
  if (!day) return;
  $('#active-date').innerHTML = `${icon('calendar', 17)} <span>${escape(fullDay(day.date))}</span>`;
  const selection = draft();
  courseNav.innerHTML = stages.map((key) => {
    const done = key === 'extra' ? Boolean(selection.note.trim()) || Object.keys(extras).some((extra) => selection[extra]) : selection[key] !== undefined;
    const active = state.stage === key;
    const current = active ? (state.view === 'step' ? 'step' : 'location') : '';
    return `<button type="button" data-stage="${key}" data-course-tone="${key}" ${current ? `aria-current="${current}"` : ''} class="${done ? 'is-done' : ''}">${icon(done ? 'check' : key, 17)}<span>${courseNames[key]}</span>${done ? '<span class="sr-only">, selezione impostata</span>' : ''}</button>`;
  }).join('');
}

function renderMenu() {
  const day = activeDay();
  renderCourseNav();
  if (!day) {
    let title = 'Menù in preparazione';
    let copy = 'Le portate saranno disponibili dopo la pubblicazione da parte del gestore.';
    if (!state.menu && !state.error) { title = 'Caricamento del menù…'; copy = ''; }
    if (state.error) { title = 'Menù al momento non disponibile'; copy = state.error; }
    app.innerHTML = `<div class="empty-state"><h2>${title}</h2><p>${escape(copy)}</p>
      ${state.error && api.mode !== 'setup' ? '<button class="secondary" type="button" data-refresh>Riprova</button>' : ''}</div>`;
    return;
  }

  let current = courses.map((key) => renderCourse(day, key)).join('') + renderExtras();
  if (state.view === 'step') {
    const index = stages.indexOf(state.stage);
    current = state.stage === 'extra' ? renderExtras() : renderCourse(day, state.stage);
    current += `<div class="step-footer"><span>${index > 0 ? `<button class="secondary" data-stage="${stages[index - 1]}" type="button">${icon('back', 15)} Indietro</button>` : ''}</span>
      ${index < stages.length - 1 ? `<button class="secondary" data-stage="${stages[index + 1]}" type="button">Continua ${icon('arrow', 15)}</button>` : `<button class="primary" data-review type="button" ${mealDays().length ? '' : 'disabled'}>Rivedi ordine ${icon('arrow', 15)}</button>`}</div>`;
  }
  app.innerHTML = current;
}

function orderRows(day) {
  const selection = draft(day.date);
  const extraChoices = Object.entries(extras).filter(([key]) => selection[key]).map(([, [label]]) => label);
  if (selection.note.trim()) extraChoices.push('Nota per la cucina');
  return [
    ...courses.map((key) => [key, dishFor(day, key, selection[key])?.name ?? (selection[key] === null ? 'Nessuno' : '')]),
    ['extra', extraChoices.join(', ')],
  ];
}

function orderCount() {
  const days = mealDays();
  const choices = days.reduce((sum, day) => {
    const selection = draft(day.date);
    return sum + [...courses, ...Object.keys(extras)].filter((key) => selection[key]).length;
  }, 0);
  return { days: days.length, choices };
}

function quickChoice(stage, value) {
  return `<button class="order-choice" type="button" data-dock-stage="${stage}" data-course-tone="${stage}" ${state.stage === stage ? 'aria-current="true"' : ''}>
    <span class="order-choice-icon">${icon(stage, 17)}</span><span class="order-choice-text"><strong>${courseNames[stage]}</strong><span class="order-choice-value">${escape(value || 'Da scegliere')}</span></span>
    ${value && value !== 'Nessuno' ? `<span class="order-choice-check">${icon('check', 13)}<span class="sr-only">, selezione impostata</span></span>` : ''}
  </button>`;
}

function renderDock(day = activeDay(), counts = orderCount()) {
  dock.hidden = !day || state.dock === 'inline';
  dock.dataset.mode = state.dock;
  dock.dataset.expanded = String(state.dockOpen);
  if (dock.hidden) return;
  const daysText = counts.days === 1 ? '1 giorno' : `${counts.days} giorni`;
  const choicesText = counts.choices === 1 ? '1 scelta' : `${counts.choices} scelte`;
  dock.innerHTML = `<div class="dock-main">
      <button class="dock-toggle" type="button" data-dock-toggle aria-expanded="${state.dockOpen}" aria-controls="dock-details" aria-label="${state.dockOpen ? 'Chiudi riepilogo' : 'Apri riepilogo'} · ${counts.days ? `${daysText}, ${choicesText}` : 'Nessuna scelta'}">
        <span class="dock-icon">${icon('bag', 20)}${counts.choices ? `<span class="dock-badge" aria-hidden="true">${counts.choices}</span>` : ''}</span>
        <span class="dock-count" aria-hidden="true"><strong>Il tuo ordine</strong><small>${counts.days ? `${daysText} · ${choicesText}` : 'Nessuna scelta'}</small></span>
        <span class="dock-chevron">${icon(state.dockOpen ? 'down' : 'up', 17)}</span>
      </button>
      <button class="primary dock-review" type="button" data-review ${counts.days ? '' : 'disabled'} aria-label="Rivedi ordine">Rivedi ${icon('arrow', 16)}</button>
    </div>
    <div id="dock-details" class="dock-details" ${state.dockOpen ? '' : 'hidden'}>
      <div class="dock-detail-title"><h2>Riepilogo</h2><span>${escape(fullDay(day.date))}</span></div>
      <div class="dock-choices" role="group" aria-label="Scelte del giorno">${orderRows(day).map(([stage, value]) => quickChoice(stage, value)).join('')}</div>
      ${state.receipt ? `<button class="text-link dock-ticket" type="button" data-ticket>${icon('ticket', 17)} Ultimo ticket</button>` : ''}
      <div class="dock-settings" role="group" aria-label="Posizione della barra">
        ${Object.entries(dockModes).map(([value, name]) => `<button type="button" data-dock-mode="${value}" aria-pressed="${state.dock === value}">${name}</button>`).join('')}
      </div>
    </div>`;
}

function renderSummary() {
  const day = activeDay();
  const counts = orderCount();
  renderDock(day, counts);
  summary.hidden = !day && !state.receipt;
  if (summary.hidden) return;
  const countText = counts.days === 1 ? '1 giorno selezionato' : `${counts.days} giorni selezionati`;
  summary.innerHTML = `<div class="summary-card">
      <div class="summary-header"><span>${icon('bag', 20)}</span><h2>Il tuo ordine</h2></div>
      ${day ? `<p class="summary-description">${escape(fullDay(day.date))} <strong>${counts.days ? countText : 'Nessuna scelta'}</strong></p>
      <div class="summary-items">${orderRows(day).map(([stage, value]) => quickChoice(stage, value)).join('')}</div>
      <button class="primary full-width" type="button" data-review ${counts.days ? '' : 'disabled'}>Rivedi ordine ${icon('arrow', 16)}</button>
      <p class="summary-meta">${icon('lock', 14)} Il nome è facoltativo</p>
      <label class="dock-setting">Barra mobile <select data-dock-preference>
        ${Object.entries(dockModes).map(([value, name]) => `<option value="${value}" ${state.dock === value ? 'selected' : ''}>${name}</option>`).join('')}
      </select></label>` : ''}
      ${state.receipt ? `<button class="text-link receipt-link" type="button" data-ticket>${icon('ticket', 17)} Mostra l’ultimo ticket</button>` : ''}
    </div>`;
}

function render() {
  renderStatus();
  renderDays();
  renderMenu();
  renderSummary();
}

function applyMenu(menu) {
  const previous = state.menu;
  if (previous && menu.revision < previous.revision) return;
  let changed = false;
  if (previous && menu.revision !== previous.revision) {
    for (const [date, selection] of state.drafts) {
      const currentDay = menu.days.find((day) => day.date === date);
      const oldDay = previous.days.find((day) => day.date === date);
      if (!currentDay) {
        changed ||= hasMeal(selection) || !!selection.note.trim();
        state.drafts.delete(date);
        continue;
      }
      for (const course of courses) {
        if (selection[course] && JSON.stringify(dishFor(oldDay, course, selection[course])) !== JSON.stringify(dishFor(currentDay, course, selection[course]))) {
          delete selection[course];
          changed = true;
        }
      }
    }
  }
  state.error = '';
  state.menu = menu;
  menuDate = today();
  const days = renderableDays();
  if (!days.some((day) => day.date === state.date)) {
    state.date = days[0]?.date ?? '';
    state.stage = 'primo';
  }
  render();
  if (changed) announce('Il menù è cambiato. Ricontrolla le portate aggiornate.');
}

async function loadMenu() {
  try {
    const menu = await api.getMenu();
    applyMenu(menu);
    return true;
  } catch (error) {
    state.error = error.message || 'Aggiorna la pagina per riprovare.';
    render();
    return false;
  }
}

async function refreshPublishedMenu() {
  const editing = () => document.hidden || document.querySelector('dialog[open], .notes textarea:focus');
  if (refreshing || editing() || api.mode !== 'live') return;
  refreshing = true;
  try {
    const updated = await api.getMenu();
    if (!editing() && (state.menu?.revision !== updated.revision || menuDate !== today() || state.error)) applyMenu(updated);
  } catch {
    // Keep an open draft usable. The order submission still requires server confirmation.
  } finally {
    refreshing = false;
  }
}

function updateStage(stage, focus = true) {
  state.stage = stage;
  if (state.view === 'step') renderMenu();
  else renderCourseNav();
  for (const button of document.querySelectorAll('[data-dock-stage]')) {
    if (button.dataset.dockStage === stage) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
  if (focus) {
    const headingElement = $(`#heading-${stage}`);
    headingElement?.focus({ preventScroll: true });
    headingElement?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}

function updateDish(button, advance = true) {
  const course = button.dataset.course;
  const selection = draft();
  selection[course] = button.dataset.choice || null;
  for (const radio of button.closest('[role="radiogroup"]').querySelectorAll('[role="radio"]')) {
    radio.tabIndex = radio === button ? 0 : -1;
    radio.setAttribute('aria-checked', String(radio === button));
  }
  renderDays();
  if (advance && state.view === 'step') updateStage(stages[stages.indexOf(course) + 1]);
  else {
    state.stage = course;
    renderCourseNav();
  }
  renderSummary();
}

function updateTheme() {
  document.documentElement.dataset.theme = state.theme;
  const dark = state.theme === 'dark';
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon', 17);
  $('#theme').setAttribute('aria-label', dark ? 'Attiva tema chiaro' : 'Attiva tema scuro');
  $('meta[name="theme-color"]').content = dark ? '#1b1219' : '#fff8fb';
}

function orderEntry(day) {
  const selection = draft(day.date);
  return {
    date: day.date,
    primo: selection.primo ?? null,
    secondo: selection.secondo ?? null,
    contorno: selection.contorno ?? null,
    acqua: selection.acqua,
    caffe: selection.caffe,
    panino: selection.panino,
    note: selection.note.trim(),
  };
}

function snapshot(day, entry) {
  const food = courses.map((key) => dishFor(day, key, entry[key])?.name).filter(Boolean);
  for (const [key, [label]] of Object.entries(extras)) {
    if (entry[key]) food.push(label);
  }
  return { date: day.date, food, note: entry.note };
}

function displayDays(days, showNotes = true) {
  return `<div class="order-review-list">${days.map((day) => `<section class="order-review-day">
    <h3>${escape(fullDay(day.date))}</h3>
    <ul>${day.food.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>
    ${showNotes && day.note ? `<p><strong>Nota:</strong> ${escape(day.note)}</p>` : ''}
  </section>`).join('')}</div>`;
}

function dialogTitle(title, copy) {
  return `<div class="dialog-title-row"><div><h2 id="order-dialog-title">${title}</h2><p>${copy}</p></div>
    <button class="icon-button" aria-label="Chiudi" data-close type="button">${icon('x', 17)}</button></div>`;
}

function openReview() {
  const selected = mealDays();
  if (!selected.length) return;
  const entries = selected.map(orderEntry);
  const days = selected.map((day, index) => snapshot(day, entries[index]));
  const noteOnly = renderableDays().filter((day) => !hasMeal(draft(day.date)) && draft(day.date).note.trim());
  state.review = { entries, days, revision: state.menu.revision };
  const problem = noteOnly.length
    ? `<p class="form-error">Aggiungi una portata o un extra per inviare la nota di ${noteOnly.map((day) => escape(fullDay(day.date))).join(', ')}.</p>`
    : '';
  dlgInner.innerHTML = `${dialogTitle('Rivedi il tuo ordine', 'Controlla i giorni e le portate prima di inviare.')}
    ${displayDays(days)}
    ${problem}
    <form id="send-order">
      <label for="nickname">Nome o nickname <small style="display:inline">· facoltativo</small></label>
      <input id="nickname" name="nickname" type="text" maxlength="80" autocomplete="off" placeholder="Il tuo nome" aria-describedby="name-privacy">
      <small id="name-privacy">Il nome è visibile solo al gestore.</small>
      <p id="submit-status" class="form-error" role="alert"></p>
      <div class="dialog-actions">
        <button class="secondary" data-close type="button">Torna al menù</button>
        <button class="primary" type="submit" ${noteOnly.length ? 'disabled' : ''}>${api.mode === 'demo' ? 'Invia ordine di prova' : 'Invia alla cucina'} ${icon('arrow', 16)}</button>
      </div>
    </form>`;
  if (!dlg.open) dlg.showModal();
  $('[data-close]').focus({ preventScroll: true });
}

function openTicket() {
  if (!state.receipt) return;
  dlgInner.innerHTML = `${dialogTitle(api.mode === 'demo' ? 'Ordine di prova registrato' : 'Ordine ricevuto', 'Mostra il codice al momento del ritiro.')}
    <strong class="ticket-code">${escape(state.receipt.code)}</strong>
    ${displayDays(state.receipt.days, false)}
    <div class="dialog-actions"><button class="secondary" type="button" data-copy>${icon('copy', 17)} Copia codice</button><button class="primary" type="button" data-close>Fine</button></div>
    <p class="ticket-message" role="status"></p>`;
  if (!dlg.open) dlg.showModal();
  dlg.querySelector('[data-close]').focus({ preventScroll: true });
}

async function requestId(payload) {
  const raw = JSON.stringify(payload);
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const signature = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
  let id = pendingIds.get(signature);
  try {
    id ??= sessionStorage.getItem(`arkadia.request.${signature}`);
  } catch {}
  if (!id) {
    id = crypto.randomUUID();
    try { sessionStorage.setItem(`arkadia.request.${signature}`, id); } catch {}
  }
  pendingIds.set(signature, id);
  return { id, signature };
}

async function submitOrder(form) {
  if (state.submitting || !state.review) return;
  const review = state.review;
  const name = new FormData(form).get('nickname').trim();
  const status = $('#submit-status');
  const controls = [...form.elements, dlg.querySelector('.dialog-title-row button')];
  state.submitting = true;
  for (const control of controls) control.disabled = true;
  status.textContent = 'Invio in corso…';
  let needsReview = false;
  try {
    const payload = { revision: review.revision, name, entries: review.entries };
    const { id, signature } = await requestId({ name, entries: review.entries });
    const result = await api.submitOrder({ ...payload, requestId: id });
    state.receipt = { ...result, days: review.days };
    pendingIds.delete(signature);
    try { sessionStorage.removeItem(`arkadia.request.${signature}`); } catch {}
    for (const entry of review.entries) state.drafts.delete(entry.date);
    render();
    openTicket();
  } catch (error) {
    needsReview = ['revision_conflict', 'date_unavailable'].includes(error.code);
    if (needsReview) {
      const refreshed = await loadMenu();
      status.textContent = refreshed
        ? 'Il menù è cambiato. Torna al menù e ricontrolla le tue scelte.'
        : 'Il menù potrebbe essere cambiato. Torna al menù e riprova dopo averlo aggiornato.';
    } else {
      status.textContent = error.message || 'Invio non riuscito. Riprova.';
    }
  } finally {
    state.submitting = false;
    for (const control of controls) control.disabled = false;
    if (needsReview) form.querySelector('button[type="submit"]').disabled = true;
  }
}

for (const [id, name] of Object.entries({ 'lock-icon': 'lock', 'list-icon': 'list', 'step-icon': 'step', 'week-icon': 'calendar' })) {
  document.getElementById(id).innerHTML = icon(name, 16);
}
$('#open-manager').addEventListener('click', () => manager.open());
$('#theme').addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  pref('theme', state.theme);
  updateTheme();
});

$('#view-switch').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-view]');
  if (!button) return;
  state.view = button.dataset.view;
  pref('view', state.view);
  for (const option of $('#view-switch').querySelectorAll('button')) {
    option.setAttribute('aria-pressed', String(option === button));
  }
  renderMenu();
});

dayRail.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-date]');
  if (!button || state.date === button.dataset.date) return;
  state.date = button.dataset.date;
  state.stage = 'primo';
  for (const option of dayRail.querySelectorAll('button')) {
    option.setAttribute('aria-pressed', String(option === button));
  }
  renderMenu();
  renderSummary();
  window.scrollTo({ top: 0, behavior: 'instant' });
});

function setDockMode(mode, fromDock) {
  state.dock = mode;
  state.dockOpen = false;
  pref('dock', state.dock);
  renderSummary();
  if (fromDock && mode !== 'inline') dock.querySelector('[data-dock-toggle]')?.focus({ preventScroll: true });
  else summary.querySelector('[data-dock-preference]')?.focus({ preventScroll: !fromDock });
}

function updateNote(note) {
  const selection = draft();
  const presenceChanged = Boolean(selection.note.trim()) !== Boolean(note.trim());
  selection.note = note;
  if (presenceChanged) {
    renderCourseNav();
    renderSummary();
  }
}

function buttonActions(event) {
  const button = event.target.closest('button');
  if (!button) return;
  if ('review' in button.dataset) openReview();
  if ('ticket' in button.dataset) openTicket();
  if ('dockToggle' in button.dataset) {
    state.dockOpen = !state.dockOpen;
    renderDock();
    dock.querySelector('[data-dock-toggle]')?.focus({ preventScroll: true });
  }
  if (button.dataset.dockMode) setDockMode(button.dataset.dockMode, true);
  if (button.dataset.dockStage) {
    state.dockOpen = false;
    renderDock();
    updateStage(button.dataset.dockStage);
  }
}

summary.addEventListener('click', buttonActions);
summary.addEventListener('change', (event) => {
  if (event.target.matches('[data-dock-preference]')) setDockMode(event.target.value, false);
});
dock.addEventListener('click', buttonActions);
dock.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !state.dockOpen) return;
  event.preventDefault();
  state.dockOpen = false;
  renderDock();
  dock.querySelector('[data-dock-toggle]')?.focus({ preventScroll: true });
});
document.addEventListener('pointerdown', (event) => {
  if (!state.dockOpen || dock.contains(event.target) || event.target.closest('dialog[open]')) return;
  state.dockOpen = false;
  renderDock();
});
courseNav.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-stage]');
  if (button) updateStage(button.dataset.stage);
});
app.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  buttonActions(event);
  const { choice, stage, extra, note, refresh } = button.dataset;
  if (choice !== undefined) updateDish(button);
  if (stage) updateStage(stage);
  if (extra) {
    const selection = draft();
    selection[extra] = !selection[extra];
    button.setAttribute('aria-pressed', String(selection[extra]));
    renderDays();
    renderSummary();
    renderCourseNav();
    const stepReview = app.querySelector('[data-review]');
    if (stepReview) stepReview.disabled = !mealDays().length;
  }
  if (note) {
    const notes = $('#notes');
    const parts = notes.value.trim().split('\n').filter(Boolean);
    if (!parts.includes(note)) {
      const value = [...parts, note].join('\n');
      if (value.length > notes.maxLength) {
        announce('La nota ha raggiunto il limite.');
        return;
      }
      notes.value = value;
      updateNote(value);
    }
  }
  if (refresh !== undefined) loadMenu();
});

app.addEventListener('input', (event) => {
  if (event.target.id === 'notes') updateNote(event.target.value);
});

app.addEventListener('keydown', (event) => {
  const button = event.target.closest('[role="radio"]');
  const offsets = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (!button || !offsets[event.key]) return;
  event.preventDefault();
  const radios = [...button.closest('[role="radiogroup"]').querySelectorAll('[role="radio"]')];
  const next = radios[(radios.indexOf(button) + offsets[event.key] + radios.length) % radios.length];
  updateDish(next, false);
  next.focus();
});

dlg.addEventListener('cancel', (event) => {
  if (state.submitting) event.preventDefault();
});
dlg.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if ('close' in (button?.dataset ?? {}) && !state.submitting) dlg.close();
  if ('copy' in (button?.dataset ?? {})) {
    try {
      await navigator.clipboard.writeText(state.receipt.code);
      dlg.querySelector('.ticket-message').textContent = 'Codice copiato.';
    } catch {
      dlg.querySelector('.ticket-message').textContent = 'Seleziona il codice qui sopra per copiarlo.';
    }
  }
});
dlg.addEventListener('submit', (event) => {
  event.preventDefault();
  submitOrder(event.target);
});
dlg.addEventListener('close', () => {
  if (state.receipt && document.activeElement === document.body) summary.querySelector('[data-ticket]')?.focus();
});

updateTheme();
renderStatus();
loadMenu();

const selectionBar = $('.selection');
const headerBar = $('.site-header');
const barObserver = new ResizeObserver(() => {
  const inset = Math.ceil(selectionBar.getBoundingClientRect().height + headerBar.getBoundingClientRect().height + 12);
  document.documentElement.style.setProperty('--scroll-inset', `${inset}px`);
});
barObserver.observe(selectionBar);
barObserver.observe(headerBar);

if (api.mode === 'live') {
  window.addEventListener('focus', refreshPublishedMenu);
  window.setInterval(refreshPublishedMenu, 30000);
}
