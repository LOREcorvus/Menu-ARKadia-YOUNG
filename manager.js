import { tagAppearance } from './tag-icons.js';

const courses = [
  { key: 'primo', singular: 'Primo', label: 'Primi', symbol: '🍝' },
  { key: 'secondo', singular: 'Secondo', label: 'Secondi', symbol: '🍽️' },
  { key: 'contorno', singular: 'Contorno', label: 'Contorni', symbol: '🥗' },
];
const extras = [
  { key: 'acqua', label: 'Acqua', symbol: '💧' },
  { key: 'caffe', label: 'Caffè', symbol: '☕' },
  { key: 'panino', label: 'Panino', symbol: '🥖' },
];
const suggestedTags = [
  'Classico', 'Vegetariano', 'Vegano', 'Carne', 'Pesce', 'Latticini',
  'Senza Glutine', 'Piccante', 'Freddo', 'Leggero',
];
const dateLabel = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});
const dateShort = new Intl.DateTimeFormat('it-IT', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
});
const orderTime = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome',
});
const romeDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' });
const lockIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></svg>';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function emoji(symbol, badge = false) {
  if (!symbol) return '';
  return `<span class="mgr-icon${badge ? ' mgr-icon-badge' : ''}" aria-hidden="true">${escapeHtml(symbol)}</span>`;
}

function formatDate(value, formatter = dateLabel) {
  if (!value) return '';
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.valueOf())) return value;
  const label = formatter.format(date);
  return label[0].toLocaleUpperCase('it-IT') + label.slice(1);
}

function getOrderStats(orders, menuDay) {
  const count = orders.length;
  const breakdown = courses.map((course) => {
    const { key } = course;
    const dishes = new Map((menuDay?.[key] ?? []).map(({ name }) => [name, 0]));
    let omitted = 0;
    for (const order of orders) {
      const dish = order[key];
      if (!dish) {
        omitted += 1;
        continue;
      }
      dishes.set(dish, (dishes.get(dish) ?? 0) + 1);
    }
    return { ...course, dishes, omitted, selected: count - omitted };
  });
  const complements = extras.map((extra) => ({
    ...extra, count: orders.filter((order) => order[extra.key]).length,
  }));
  return { count, breakdown, complements };
}

function getOrderExtras(order) {
  return extras.filter(({ key }) => order[key]).map(({ label }) => label).join(' · ');
}

function csvCell(value) {
  let text = String(value ?? '');
  // Spreadsheet clients may interpret text starting with one of these characters as a formula.
  if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}

function download(filename, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadOrders(orders, date) {
  const rows = [
    ['Data servizio', 'Ricevuto', 'Codice', 'Nome', 'Primo', 'Secondo', 'Contorno', 'Acqua', 'Caffè', 'Panino', 'Note'],
    ...orders.map((order) => [
      order.service_date, orderTime.format(new Date(order.created_at)), order.code, order.customer_name,
      order.primo, order.secondo, order.contorno,
      ...extras.map(({ key }) => order[key] ? 'Sì' : 'No'), order.note,
    ]),
  ];
  download(`ordini-${date}.csv`, 'text/csv;charset=utf-8', '\uFEFF' + rows
    .map((row) => row.map(csvCell).join(';')).join('\r\n'));
}

function downloadKitchen(stats, orders, date) {
  const lines = [
    'ARKadia · Foglio cucina', formatDate(date), `Ordini: ${stats.count}`, '',
    ...stats.breakdown.flatMap(({ label, dishes, selected, omitted }) => [
      `${label} (${selected})`,
      ...Array.from(dishes, ([name, count]) => `  ${count} × ${name}`),
      `  Nessuna scelta: ${omitted}`, '',
    ]),
    ...stats.complements.map(({ label, count }) => `${label}: ${count}`),
  ];
  const notes = orders.filter(({ note }) => note);
  if (notes.length) {
    lines.push('', 'Note per la cucina', ...notes.map(({ code, note }) =>
      `[${code}] ${note.trim().replaceAll(/\r?\n/g, '\n  ')}`));
  }
  download(`cucina-${date}.txt`, 'text/plain;charset=utf-8', lines.join('\r\n'));
}

function orderCard(order) {
  const name = order.customer_name || 'Anonimo';
  return `<article class="mgr-order">
    <p class="mgr-order-code">${emoji('🎟️')} ${escapeHtml(order.code)}</p>
    <h3 class="mgr-article-title">${escapeHtml(name)}</h3>
    <dl>${courses.map(({ key, singular }) =>
      `<dt>${singular}</dt><dd>${escapeHtml(order[key] || 'Nessuno')}</dd>`).join('')}
      <dt>Extra</dt><dd>${escapeHtml(getOrderExtras(order) || 'Nessuno')}</dd>
    </dl>
    ${order.note ? `<p class="mgr-note">${emoji('📝')}<span>${escapeHtml(order.note)}</span></p>` : ''}
    <time class="mgr-order-meta" datetime="${escapeHtml(order.created_at)}">${emoji('🕒')} ${escapeHtml(orderTime.format(new Date(order.created_at)))}</time>
    <button class="mgr-button mgr-danger" type="button" data-manager-delete="${escapeHtml(order.id)}">${emoji('🗑️')} Elimina ordine</button>
  </article>`;
}

function kitchenSummary(stats) {
  const metrics = stats.breakdown.map(({ key, label, symbol, selected, omitted }) =>
    `<article class="mgr-metric" data-manager-category="${key}">
      <div class="mgr-metric-label">${emoji(symbol, true)}<span>${label}</span></div>
      <div class="mgr-metric-value"><strong>${selected}</strong><small>${omitted} senza</small></div>
    </article>`);
  return `<div class="mgr-metrics">
    <article class="mgr-metric mgr-metric-total">
      <div class="mgr-metric-label">${emoji('🧾', true)}<span>Ordini del giorno</span></div>
      <div class="mgr-metric-value"><strong>${stats.count}</strong></div>
    </article>
    ${metrics.join('')}
  </div>
  <div class="mgr-extras">${stats.complements.map(({ key, label, symbol, count }) =>
    `<span class="mgr-extra" data-manager-extra="${key}">${emoji(symbol)} ${label} <strong>${count}</strong></span>`).join('')}</div>`;
}

function kitchenResults(stats, orders) {
  const countCards = stats.breakdown.map(({ key, label, symbol, dishes, omitted }) =>
    `<article class="mgr-courses-card" data-manager-category="${key}">
      <h3 class="mgr-article-title mgr-icon-heading">${emoji(symbol, true)} ${label}</h3>
      <ul class="mgr-course-count">${Array.from(dishes, ([name, count]) => {
        const percent = stats.count ? Math.round(count / stats.count * 100) : 0;
        return `<li><span>${escapeHtml(name)}</span><strong>${count} <small>(${percent}%)</small></strong>
          <progress value="${count}" max="${stats.count || 1}" aria-label="${escapeHtml(name)}"></progress></li>`;
      }).join('')}<li><span>Nessuna scelta</span><strong>${omitted}</strong></li></ul>
    </article>`);
  return `<section class="mgr-section" aria-label="Spoglio cucina">
    <h3 class="mgr-subtitle mgr-icon-heading">${emoji('📊', true)} Spoglio cucina</h3>
    <div class="mgr-courses">${countCards.join('')}</div>
  </section>
  <section class="mgr-section" aria-label="Ordini ricevuti">
    <h3 class="mgr-subtitle mgr-icon-heading">${emoji('📥', true)} Ordini ricevuti</h3>
    ${orders.length ? `<div class="mgr-order-list">${orders.map(orderCard).join('')}</div>` :
      '<p class="mgr-empty">Nessun ordine ricevuto per questa data.</p>'}
  </section>`;
}

function dishFields(dish, key, index) {
  const tags = dish.tags;
  const tagChoices = new Set([...tags, ...suggestedTags]);
  return `<div class="mgr-dish-editor" data-manager-dish="${key}:${index}">
    <h4>Opzione ${index + 1}</h4>
    <label class="mgr-field">Nome del piatto
      <input data-manager-field="name" value="${escapeHtml(dish.name)}" maxlength="100" required>
    </label>
    <label class="mgr-field"><span>Descrizione <span class="mgr-optional-label">(facoltativa)</span></span>
      <textarea data-manager-field="description" rows="2" maxlength="250">${escapeHtml(dish.description)}</textarea>
    </label>
    ${dishTags(tags, tagChoices)}
  </div>`;
}

function dishTags(tags, tagChoices = new Set([...tags, ...suggestedTags])) {
  return `<div data-manager-tags>
    <p class="mgr-tag-title">${emoji('🏷️')} <span>Etichette</span> <strong>${tags.length}/3 attive</strong></p>
    <div class="mgr-tags">${Array.from(tagChoices, (tag) => {
      const active = tags.includes(tag);
      const maximum = tags.length >= 3;
      const minimum = tags.length <= 1;
      const { icon, tone } = tagAppearance(tag);
      return `<button class="mgr-chip" type="button" data-manager-tag="${escapeHtml(tag)}" data-manager-tag-tone="${escapeHtml(tone)}"
        aria-pressed="${active}" ${(active && minimum) || (!active && maximum) ? 'disabled' : ''}>${emoji(icon)}<span class="mgr-chip-label">${escapeHtml(tag)}</span></button>`;
    }).join('')}</div>
    <div class="mgr-custom-tag">
      <label class="mgr-field">Etichetta personalizzata
        <input data-manager-custom-tag maxlength="32" ${tags.length >= 3 ? 'disabled' : ''}>
      </label>
      <button class="mgr-button" type="button" data-manager-action="add-tag" ${tags.length >= 3 ? 'disabled' : ''}>Aggiungi</button>
    </div>
  </div>`;
}

function niceError(error, fallback) {
  const messages = {
    offline: 'Connessione non disponibile. Riprova tra poco.',
    revision_conflict: 'Il menù è stato aggiornato da un altro dispositivo. Le modifiche qui sono ancora visibili.',
    rate_limited: 'Troppe richieste. Attendi prima di riprovare.',
  };
  return messages[error?.code] || fallback;
}

function cleanDraft(days) {
  const seen = new Set();
  return days.map((day) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date) || seen.has(day.date)) {
      throw new Error('Verifica che ogni giornata abbia una data diversa.');
    }
    seen.add(day.date);
    const result = { date: day.date };
    for (const { key, label } of courses) {
      result[key] = day[key].map((dish) => {
        const name = dish.name.trim();
        if (!name) throw new Error(`Inserisci tutti i nomi dei ${label.toLocaleLowerCase('it-IT')} per ${formatDate(day.date)}.`);
        return { ...dish, name, description: dish.description.trim() };
      });
    }
    return result;
  }).sort((a, b) => a.date.localeCompare(b.date));
}

function nextDate(current) {
  const date = new Date(`${current}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function availableDate(days) {
  const selected = new Set(days.map(({ date }) => date));
  let date = romeDate.format(new Date());
  while (selected.has(date)) date = nextDate(date);
  return date;
}

export function mountManager({ api, onMenuPublished, getActiveDate, templateDays = [] }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'manager-dialog';
  dialog.setAttribute('aria-labelledby', 'ark-manager-title');
  dialog.innerHTML = `<header class="mgr-header">
    <div class="mgr-brand"><span class="mgr-brand-mark">${lockIcon}</span><span id="ark-manager-title">Area gestore</span></div>
    <div class="mgr-header-actions">
      <button class="mgr-button" type="button" data-manager-action="logout" hidden>Esci</button>
      <button class="mgr-close" type="button" data-manager-action="close" aria-label="Chiudi l’area gestore">×</button>
    </div>
  </header>
  <div class="mgr-body"></div>`;
  document.body.append(dialog);

  const body = dialog.querySelector('.mgr-body');
  const logout = dialog.querySelector('[data-manager-action="logout"]');
  const state = {
    session: null,
    stage: 'login',
    tab: 'kitchen',
    menu: null,
    date: '',
    orders: null,
    orderSignature: '',
    orderRequest: 0,
    draft: null,
    editorIndex: 0,
    dirty: false,
    lifecycle: 0,
    mutation: false,
  };
  let poll;
  const showError = (error, fallback) => showStatus(niceError(error, fallback), true);

  function showStatus(message, error = false, tone = 'neutral') {
    const status = body.querySelector('[data-manager-status]');
    if (!status) return;
    status.dataset.error = String(error);
    status.dataset.tone = error ? 'error' : tone;
    status.textContent = message;
  }

  function showLogin(message = '', loading = false) {
    state.stage = 'login';
    state.session = null;
    dialog.dataset.stage = 'login';
    logout.hidden = true;
    const modeMessage = {
      demo: 'Gli ordini della demo restano su questo browser.',
      setup: 'Completa il collegamento al progetto Supabase per accedere.',
      live: 'Accedi con l’account abilitato alla gestione del menù.',
    };
    body.innerHTML = `<h2 class="mgr-title">Accesso gestore</h2>
      <p class="mgr-copy">${modeMessage[api.mode]}</p>
      ${api.mode === 'live' ? `<form class="mgr-login">
        <label class="mgr-field">Email
          <input name="email" type="email" autocomplete="username" required>
        </label>
        <label class="mgr-field">Password
          <input name="password" type="password" autocomplete="current-password" required>
        </label>
        <button class="mgr-button mgr-button-primary" type="submit" ${loading ? 'disabled' : ''}>Accedi</button>
      </form>` : ''}
      ${api.mode === 'demo' ? `<form class="mgr-login">
        <button class="mgr-button mgr-button-primary" type="submit" ${loading ? 'disabled' : ''}>Apri la demo gestore</button>
      </form>` : ''}
      <p class="mgr-status" data-manager-status role="status"></p>`;
    showStatus(loading ? 'Verifica dell’accesso…' : message, Boolean(message));
  }

  function showApp(session) {
    if (state.session?.email !== session.email) {
      state.draft = null;
      state.dirty = false;
    }
    state.session = session;
    state.stage = 'app';
    state.tab = 'kitchen';
    state.date = getActiveDate?.() || romeDate.format(new Date());
    dialog.dataset.stage = 'app';
    logout.hidden = false;
    renderApp();
  }

  function renderApp() {
    body.innerHTML = `<nav class="mgr-tabs" aria-label="Sezioni dell’area gestore">
      <button class="mgr-tab" type="button" data-manager-tab="kitchen" aria-pressed="${state.tab === 'kitchen'}">${emoji('🍽️')} Cucina e ordini</button>
      <button class="mgr-tab" type="button" data-manager-tab="menu" aria-pressed="${state.tab === 'menu'}">${emoji('🗓️')} Date e piatti</button>
    </nav>
    <div data-manager-page></div>`;
    if (state.tab === 'menu') renderEditor();
    else renderKitchen();
  }

  function renderKitchen() {
    body.querySelector('[data-manager-page]').innerHTML = `<div class="mgr-page-heading">
      <div>
        <h2 class="mgr-title">Riepilogo cucina</h2>
        <p class="mgr-copy" data-manager-date-label>${escapeHtml(formatDate(state.date))}</p>
      </div>
      <label class="mgr-field">Data del servizio
        <input type="date" data-manager-order-date value="${escapeHtml(state.date)}" required>
      </label>
    </div>
    <div class="mgr-service-dates mgr-tags" data-manager-service-dates></div>
    <div data-manager-summary></div>
    <div class="mgr-actions mgr-order-actions" aria-label="Azioni ordini">
      <button class="mgr-button" type="button" data-manager-action="refresh">${emoji('↻')} Aggiorna</button>
      <button class="mgr-button mgr-button-tonal" type="button" data-manager-action="txt" disabled>${emoji('📋')} Foglio cucina (.txt)</button>
      <button class="mgr-button mgr-button-tonal" type="button" data-manager-action="csv" disabled>${emoji('⬇️')} Esporta ordini (.csv)</button>
      <button class="mgr-button mgr-danger" type="button" data-manager-action="clear" disabled>${emoji('🗑️')} Svuota giornata</button>
    </div>
    <p class="mgr-status" data-manager-status role="status"></p>
    <div class="mgr-kitchen-results" data-manager-results></div>`;
    state.orderSignature = '';
    renderServiceDates();
    if (state.orders) updateResults();
  }

  function renderServiceDates() {
    const dates = state.menu?.days.map(({ date }) => date) ?? [];
    body.querySelector('[data-manager-service-dates]').innerHTML = dates.map((date) =>
      `<button class="mgr-chip" type="button" data-manager-service-date="${escapeHtml(date)}"
        aria-label="${escapeHtml(formatDate(date))}" aria-pressed="${date === state.date}">${escapeHtml(formatDate(date, dateShort))}</button>`
    ).join('');
  }

  function selectServiceDate(date) {
    if (state.date === date) return;
    state.date = date;
    state.orders = null;
    body.querySelector('[data-manager-order-date]').value = date;
    body.querySelector('[data-manager-date-label]').textContent = formatDate(date);
    body.querySelectorAll('[data-manager-service-date]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.managerServiceDate === date));
    });
    updateResults();
    void loadOrders();
  }

  function updateResults() {
    const region = body.querySelector('[data-manager-results]');
    const summary = body.querySelector('[data-manager-summary]');
    if (!region) return;
    const loaded = Array.isArray(state.orders);
    const anyOrders = loaded && state.orders.length > 0;
    body.querySelector('[data-manager-action="txt"]').disabled = !loaded;
    body.querySelector('[data-manager-action="csv"]').disabled = !anyOrders;
    body.querySelector('[data-manager-action="clear"]').disabled = !anyOrders || state.mutation;
    body.querySelector('[data-manager-action="refresh"]').disabled = state.mutation;
    body.querySelector('[data-manager-order-date]').disabled = state.mutation;
    const menuDay = state.menu?.days.find(({ date }) => date === state.date);
    const signature = JSON.stringify([state.date, state.orders, menuDay]);
    if (signature === state.orderSignature) {
      region.querySelectorAll('[data-manager-delete]').forEach((button) => {
        button.disabled = state.mutation;
      });
      return;
    }
    state.orderSignature = signature;
    if (!loaded) {
      region.innerHTML = '';
      summary.innerHTML = '';
      return;
    }
    const focusedOrder = document.activeElement?.dataset.managerDelete;
    const stats = getOrderStats(state.orders, menuDay);
    summary.innerHTML = kitchenSummary(stats);
    region.innerHTML = kitchenResults(stats, state.orders);
    region.querySelectorAll('[data-manager-delete]').forEach((button) => {
      button.disabled = state.mutation;
      if (focusedOrder && button.dataset.managerDelete === focusedOrder) button.focus({ preventScroll: true });
    });
  }

  async function loadOrders({ quiet = false } = {}) {
    if (!dialog.open || state.stage !== 'app' || state.tab !== 'kitchen' || !state.date) return;
    const request = ++state.orderRequest;
    const { date, lifecycle } = state;
    if (!quiet) showStatus('Caricamento ordini…');
    try {
      const orders = await api.getOrders(date);
      if (request !== state.orderRequest || lifecycle !== state.lifecycle || state.tab !== 'kitchen') return;
      state.orders = orders;
      updateResults();
      if (!quiet || body.querySelector('[data-manager-status]')?.dataset.error === 'true') {
        showStatus(`Aggiornato alle ${new Intl.DateTimeFormat('it-IT', { timeStyle: 'short', timeZone: 'Europe/Rome' }).format(new Date())}`, false, 'success');
      }
    } catch (error) {
      if (request !== state.orderRequest || lifecycle !== state.lifecycle || state.tab !== 'kitchen') return;
      if (error?.code === 'manager_required') {
        closeSession('Accedi di nuovo per aprire l’area gestore.');
        return;
      }
      showError(error, 'Impossibile caricare gli ordini. Riprova.');
    }
  }

  function startPoll() {
    window.clearInterval(poll);
    poll = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !state.mutation) void loadOrders({ quiet: true });
    }, 12000);
  }

  function closeSession(message = '') {
    window.clearInterval(poll);
    state.lifecycle += 1;
    state.orders = null;
    state.draft = null;
    state.dirty = false;
    state.mutation = false;
    showLogin(message);
  }

  async function enterApp(session) {
    showApp(session);
    const lifecycle = state.lifecycle;
    const menuLoad = api.getMenu().then((menu) => {
      if (lifecycle !== state.lifecycle) return;
      state.menu = menu;
      if (!state.dirty) state.draft = null;
      if (state.tab === 'kitchen') {
        renderServiceDates();
        updateResults();
      } else if (!state.draft) {
        initializeDraft();
        renderEditor();
      }
    }).catch((error) => {
      if (lifecycle !== state.lifecycle || state.tab !== 'menu') return;
      showError(error, 'Impossibile caricare il menù da modificare.');
    });
    startPoll();
    await Promise.all([loadOrders(), menuLoad]);
  }

  function initializeDraft() {
    if (!state.menu || state.draft) return;
    state.draft = structuredClone(state.menu);
    const activeIndex = state.draft.days.findIndex(({ date }) => date === state.date);
    state.editorIndex = Math.max(0, activeIndex);
  }

  function renderEditor() {
    const page = body.querySelector('[data-manager-page]');
    const days = state.draft?.days ?? [];
    const editing = days[state.editorIndex];
    const expandedCourses = Array.from(page.querySelectorAll('.mgr-editor-group[open]'), (element) => element.dataset.managerCourse);
    page.innerHTML = `<h2 class="mgr-title">Date e piatti</h2>
      <p class="mgr-copy">Fino a sette giornate, con tre proposte per portata e da una a tre etichette per piatto.</p>
      ${state.draft ? `<form class="mgr-editor-form" novalidate>
        <div class="mgr-editor-head">
          <div class="mgr-edit-topline">
            ${days.length ? `<label class="mgr-field">Data da modificare
              <select data-manager-editor-day>${days.map(({ date }, index) =>
                `<option value="${index}" ${index === state.editorIndex ? 'selected' : ''}>${escapeHtml(formatDate(date))}</option>`).join('')}</select>
            </label>` : ''}
            <button type="button" class="mgr-button" data-manager-action="add-date" ${days.length >= 7 ? 'disabled' : ''}>Aggiungi data</button>
            ${editing ? '<button type="button" class="mgr-button mgr-danger" data-manager-action="remove-date">Rimuovi data</button>' : ''}
          </div>
          ${editing ? `<label class="mgr-field mgr-editor-date">Data del servizio
            <input data-manager-editor-date type="date" value="${escapeHtml(editing.date)}" required>
          </label>` : '<p class="mgr-copy">Aggiungi una giornata o carica il menù di esempio.</p>'}
        </div>
        ${editing ? courses.map(({ key, label, symbol }) => `<details class="mgr-editor-group" data-manager-course="${key}" data-manager-category="${key}"
          ${expandedCourses.includes(key) || (!expandedCourses.length && key === 'primo') ? 'open' : ''}>
          <summary>${emoji(symbol, true)} ${label}</summary>
          <div class="mgr-editor-dishes">${editing[key].map((dish, index) => dishFields(dish, key, index)).join('')}</div>
        </details>`).join('') : ''}
        <div class="mgr-actions mgr-publish">
          <button type="submit" class="mgr-button mgr-button-primary" ${state.dirty ? '' : 'disabled'}>Pubblica il menù</button>
          ${templateDays.length ? '<button type="button" class="mgr-button" data-manager-action="template">Carica menù di esempio</button>' : ''}
          <button type="button" class="mgr-button" data-manager-action="read-menu">Carica versione pubblicata</button>
        </div>
      </form>` : `<p class="mgr-empty mgr-section">Caricamento del menù…</p>
        <button type="button" class="mgr-button" data-manager-action="read-menu">Ricarica il menù</button>`}
      <p class="mgr-status" data-manager-status role="status"></p>`;
  }

  function updateDirty() {
    state.dirty = true;
    const publish = body.querySelector('.mgr-editor-form button[type=submit]');
    if (publish) publish.disabled = false;
  }

  function draftDish(target) {
    const dish = target.closest('[data-manager-dish]');
    const [key, index] = dish.dataset.managerDish.split(':');
    return [dish, state.draft.days[state.editorIndex][key][index]];
  }

  function changeTag(target, tag, add) {
    const [region, dish] = draftDish(target);
    const same = dish.tags.find((item) => item.toLocaleLowerCase('it-IT') === tag.toLocaleLowerCase('it-IT'));
    if (add && !tag) return;
    if (add && (same || dish.tags.length >= 3)) {
      showStatus(same ? 'Questa etichetta è già presente.' : 'Puoi aggiungere al massimo tre etichette.', true);
      return;
    }
    if (!add && dish.tags.length <= 1) return;
    dish.tags = add ? [...dish.tags, tag] : dish.tags.filter((item) => item !== same);
    region.querySelector('[data-manager-tags]').outerHTML = dishTags(dish.tags);
    const nextFocus = Array.from(region.querySelectorAll('[data-manager-tag]')).find((chip) =>
      chip.dataset.managerTag === tag && !chip.disabled);
    (nextFocus || region.querySelector('[data-manager-tag]:not(:disabled)'))?.focus({ preventScroll: true });
    updateDirty();
    showStatus('');
  }

  async function reloadEditorMenu({ announce = true } = {}) {
    if (state.dirty && !window.confirm('Caricare la versione pubblicata e scartare le modifiche locali?')) return;
    const lifecycle = state.lifecycle;
    const form = body.querySelector('.mgr-editor-form');
    state.mutation = true;
    if (form) form.inert = true;
    showStatus('Caricamento del menù…');
    try {
      const menu = await api.getMenu();
      if (lifecycle !== state.lifecycle) return;
      state.menu = menu;
      state.draft = null;
      state.dirty = false;
      initializeDraft();
      if (state.tab === 'menu') {
        renderEditor();
        if (announce) showStatus('Versione pubblicata caricata.');
      }
    } catch (error) {
      if (lifecycle === state.lifecycle && state.tab === 'menu') {
        showError(error, 'Impossibile caricare il menù da modificare.');
      }
    } finally {
      if (lifecycle === state.lifecycle) state.mutation = false;
      if (form) form.inert = false;
    }
  }

  async function login(form) {
    if (state.mutation) return;
    state.mutation = true;
    const lifecycle = state.lifecycle;
    const button = form.querySelector('button');
    const email = form.querySelector('[name="email"]')?.value.trim();
    const password = form.querySelector('[name="password"]')?.value;
    button.disabled = true;
    showStatus('Verifica dell’accesso…');
    try {
      const result = api.mode === 'demo' ? await api.signIn() : await api.signIn(email, password);
      if (lifecycle !== state.lifecycle) return;
      const session = result ?? await api.getSession();
      if (lifecycle !== state.lifecycle) return;
      if (!session) throw new Error('Accesso non disponibile');
      await enterApp(session);
    } catch (error) {
      if (lifecycle !== state.lifecycle) return;
      showError(error, 'Accesso non riuscito. Verifica le credenziali dell’account gestore.');
    } finally {
      if (lifecycle === state.lifecycle) {
        state.mutation = false;
        button.disabled = false;
        if (state.stage === 'app' && state.tab === 'kitchen') updateResults();
      }
    }
  }

  async function publish(form) {
    if (!state.dirty || state.mutation) return;
    let days;
    try {
      days = cleanDraft(state.draft.days);
    } catch (error) {
      showStatus(error.message, true);
      return;
    }
    if (!days.length && !window.confirm('Pubblicare un menù vuoto e chiudere le ordinazioni?')) return;
    const lifecycle = state.lifecycle;
    state.mutation = true;
    form.inert = true;
    showStatus('Pubblicazione in corso…');
    try {
      const menu = await api.publishMenu(state.draft.revision, days);
      onMenuPublished?.(menu);
      if (lifecycle !== state.lifecycle) return;
      state.menu = menu;
      state.draft = structuredClone(menu);
      state.editorIndex = Math.min(state.editorIndex, Math.max(0, menu.days.length - 1));
      state.dirty = false;
      renderEditor();
      showStatus(api.mode === 'demo' ? 'Menù aggiornato in questo browser.' : 'Menù pubblicato. Le modifiche sono visibili a tutti.', false, 'success');
    } catch (error) {
      if (lifecycle !== state.lifecycle) return;
      if (error?.code === 'manager_required') {
        closeSession('Accedi di nuovo per pubblicare il menù.');
        return;
      }
      showError(error, 'Impossibile pubblicare il menù. Le modifiche sono ancora qui.');
    } finally {
      if (lifecycle === state.lifecycle) state.mutation = false;
      form.inert = false;
    }
  }

  async function removeOrders(id) {
    if (state.mutation || !state.orders?.length) return;
    const order = id && state.orders.find((candidate) => candidate.id === id);
    if (id && !order) return;
    const { date, lifecycle } = state;
    const question = id
      ? `Eliminare l’ordine ${order.code}? L’operazione è definitiva.`
      : `Svuotare gli ordini di ${formatDate(date)}? L’operazione è definitiva.`;
    if (!window.confirm(question)) return;
    state.mutation = true;
    updateResults();
    try {
      if (id) await api.deleteOrder(id);
      else await api.clearOrders(date);
      if (lifecycle !== state.lifecycle) return;
      await loadOrders();
    } catch (error) {
      if (lifecycle !== state.lifecycle) return;
      if (error?.code === 'manager_required') {
        closeSession('Accedi di nuovo per gestire gli ordini.');
        return;
      }
      showError(error, 'Impossibile eliminare gli ordini. Riprova.');
    } finally {
      if (lifecycle === state.lifecycle) {
        state.mutation = false;
        updateResults();
      }
    }
  }

  async function logOut() {
    if (state.mutation) return;
    if (state.dirty && !window.confirm('Uscire e scartare le modifiche al menù?')) return;
    const lifecycle = state.lifecycle;
    state.mutation = true;
    try {
      const result = await api.signOut();
      if (lifecycle === state.lifecycle) closeSession(result?.warning);
    } catch (error) {
      if (lifecycle === state.lifecycle) showError(error, 'Impossibile terminare la sessione. Riprova.');
    } finally {
      if (lifecycle === state.lifecycle) state.mutation = false;
    }
  }

  function addDate() {
    if (state.draft.days.length >= 7) return;
    const date = availableDate(state.draft.days);
    const source = templateDays.find((day) => day.date === date) ?? templateDays[0];
    const groups = Object.fromEntries(courses.map(({ key }) => [
      key, Array.from({ length: 3 }, (_, index) => ({
        id: source?.[key]?.[index]?.id ?? `${key[0]}${index + 1}`,
        name: '',
        description: '',
        tags: ['Classico'],
      })),
    ]));
    state.editorIndex = state.draft.days.length;
    state.draft.days.push({ date, ...groups });
    updateDirty();
    renderEditor();
    body.querySelector('[data-manager-editor-date]')?.focus();
  }

  function removeDate() {
    const days = state.draft.days;
    const day = days[state.editorIndex];
    if (!day || !window.confirm(`Rimuovere ${formatDate(day.date)} dal menù in modifica?`)) return;
    days.splice(state.editorIndex, 1);
    state.editorIndex = Math.max(0, Math.min(state.editorIndex, days.length - 1));
    updateDirty();
    renderEditor();
  }

  function fillTemplate() {
    if ((state.dirty || state.draft.days.length) && !window.confirm('Sostituire le date e i piatti della bozza con il menù di esempio?')) return;
    state.draft.days = structuredClone(templateDays);
    state.editorIndex = 0;
    updateDirty();
    renderEditor();
    showStatus('Menù di esempio caricato nella bozza.');
  }

  function changeTab(tab) {
    if (tab === state.tab || state.mutation) return;
    state.tab = tab;
    if (tab === 'menu') initializeDraft();
    renderApp();
    body.querySelector(`[data-manager-tab="${tab}"]`)?.focus();
    if (tab === 'kitchen') void loadOrders();
    else if (!state.dirty && state.menu) void reloadEditorMenu({ announce: false });
  }

  const actions = {
    logout: logOut,
    refresh: () => loadOrders(),
    clear: () => removeOrders(),
    txt: () => {
      if (!state.orders) return;
      const day = state.menu?.days.find(({ date }) => state.date === date);
      downloadKitchen(getOrderStats(state.orders, day), state.orders, state.date);
    },
    csv: () => state.orders?.length && downloadOrders(state.orders, state.date),
    'add-date': addDate,
    'remove-date': removeDate,
    template: fillTemplate,
    'read-menu': () => reloadEditorMenu(),
    'add-tag': (button) => {
      const field = button.closest('[data-manager-tags]').querySelector('[data-manager-custom-tag]');
      changeTag(button, field.value.trim(), true);
    },
  };

  dialog.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const data = button.dataset;
    if (data.managerAction === 'close') {
      dialog.close();
      return;
    }
    if (state.mutation) return;
    if ('managerTab' in data) changeTab(data.managerTab);
    if ('managerServiceDate' in data) selectServiceDate(data.managerServiceDate);
    if ('managerDelete' in data) void removeOrders(data.managerDelete);
    if ('managerTag' in data) changeTag(button, data.managerTag, button.getAttribute('aria-pressed') === 'false');
    if ('managerAction' in data) void actions[data.managerAction]?.(button);
  });

  dialog.addEventListener('change', (event) => {
    if (state.mutation) return;
    const field = event.target;
    if (field.matches('[data-manager-order-date]') && field.validity.valid) selectServiceDate(field.value);
    if (field.matches('[data-manager-editor-day]')) {
      state.editorIndex = Number(field.value);
      renderEditor();
      body.querySelector('[data-manager-editor-day]')?.focus({ preventScroll: true });
    }
    if (field.matches('[data-manager-editor-date]')) {
      const day = state.draft.days[state.editorIndex];
      body.querySelector('[data-manager-editor-day] option:checked').textContent = day.date
        ? formatDate(day.date)
        : 'Data da completare';
    }
  });

  dialog.addEventListener('input', (event) => {
    const field = event.target;
    if (field.matches('[data-manager-field]')) {
      const [, dish] = draftDish(field);
      dish[field.dataset.managerField] = field.value;
      updateDirty();
    }
    if (field.matches('[data-manager-editor-date]')) {
      state.draft.days[state.editorIndex].date = field.value;
      updateDirty();
    }
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !event.target.matches('[data-manager-custom-tag]')) return;
    event.preventDefault();
    if (!state.mutation) changeTag(event.target, event.target.value.trim(), true);
  });

  dialog.addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.target.matches('.mgr-login')) void login(event.target);
    if (event.target.matches('.mgr-editor-form')) void publish(event.target);
  });

  dialog.addEventListener('close', () => {
    window.clearInterval(poll);
    state.lifecycle += 1;
    state.orders = null;
    state.mutation = false;
    body.replaceChildren();
  });

  return {
    async open() {
      if (dialog.open) return;
      const lifecycle = ++state.lifecycle;
      const priorAccount = state.session?.email;
      const restoring = api.mode !== 'setup';
      showLogin('', restoring);
      dialog.showModal();
      if (!restoring) return;
      try {
        const session = await api.getSession();
        if (lifecycle !== state.lifecycle) return;
        if (session) {
          if (priorAccount === session.email) state.session = session;
          await enterApp(session);
        } else {
          state.draft = null;
          state.dirty = false;
          showLogin();
        }
      } catch (error) {
        if (lifecycle !== state.lifecycle) return;
        state.draft = null;
        state.dirty = false;
        showLogin(niceError(error, 'Impossibile verificare l’accesso. Riprova.'));
      }
    },
  };
}
