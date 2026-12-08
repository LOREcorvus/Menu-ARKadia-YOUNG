import config from './config.js';

const COURSES = ['primo', 'secondo', 'contorno'];
const EXTRAS = ['acqua', 'caffe', 'panino'];
const DEMO_KEY = 'arkadia-demo-v1';
const DEMO_SESSION_KEY = 'arkadia-demo-manager-v1';
const publicErrorMessages = {
  setup_required: 'Per collegare il menù, configura il progetto Supabase.',
  offline: 'Connessione a Supabase interrotta. Controlla la rete e riprova.',
  invalid_credentials: 'Verifica email e password del gestore.',
  email_not_confirmed: 'Conferma l’indirizzo email del gestore su Supabase.',
  over_request_rate_limit: 'Troppi tentativi. Attendi qualche minuto e riprova.',
  manager_required: 'Accedi con un account autorizzato per il gestore.',
  revision_conflict: 'Il menù è stato aggiornato. Ricaricalo prima di continuare.',
  date_unavailable: 'Una delle date selezionate non è più disponibile.',
  invalid_order: 'Controlla le scelte e le note di ogni giorno selezionato.',
  invalid_menu: 'Controlla date, piatti ed etichette prima di pubblicare.',
  request_conflict: 'Questa richiesta è già associata a un altro ordine.',
  connection_error: 'Supabase non ha completato la richiesta. Riprova tra poco.',
};

function appError(code) {
  return Object.assign(new Error(publicErrorMessages[code] ?? publicErrorMessages.connection_error), { code });
}

function translateError(error, status) {
  const { code, message = '', name } = error ?? {};
  if (Object.hasOwn(publicErrorMessages, message)) return appError(message);
  if (Object.hasOwn(publicErrorMessages, code)) return appError(code);
  if (status === 429 || error?.status === 429) return appError('over_request_rate_limit');
  if (code === '42501' || code === 'PGRST301' || name === 'AuthSessionMissingError') return appError('manager_required');
  if (code?.startsWith('PGRST') && [404, 406].includes(status)) return appError('setup_required');
  if (status === 0 || error?.status === 0 || name === 'AuthRetryableFetchError' ||
      /fetch failed|failed to fetch|networkerror|aborterror|load failed/i.test(message)) {
    return appError('offline');
  }
  return appError('connection_error');
}

function unwrap({ data, error, status }) {
  if (error) throw translateError(error, status);
  return data;
}

function readPublicConfig() {
  try {
    const url = new URL(config.supabaseUrl.trim());
    const key = config.supabasePublishableKey.trim();
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
        url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      return null;
    }
    const tokenParts = key.split('.');
    const publicJwt = tokenParts.length === 3 &&
      JSON.parse(atob(tokenParts[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon';
    return /^sb_publishable_[A-Za-z0-9_-]+$/.test(key) || publicJwt ? { url: url.origin, key } : null;
  } catch {
    return null;
  }
}

let sdkRequest;
function loadSupabase() {
  sdkRequest ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./assets/supabase.js', import.meta.url).href;
    script.onload = () => {
      if (typeof globalThis.supabase?.createClient === 'function') resolve(globalThis.supabase);
      else reject(appError('setup_required'));
    };
    script.onerror = () => {
      script.remove();
      reject(appError('setup_required'));
    };
    document.head.append(script);
  }).catch(error => {
    sdkRequest = undefined;
    throw error;
  });
  return sdkRequest;
}

function browserStorage(type) {
  const fallback = new Map();
  return {
    getItem(key) {
      if (fallback.has(key)) return fallback.get(key);
      try { return globalThis[type].getItem(key); } catch { return null; }
    },
    setItem(key, value) {
      try {
        globalThis[type].setItem(key, value);
        fallback.delete(key);
      } catch {
        fallback.set(key, value);
      }
    },
    removeItem(key) {
      try { globalThis[type].removeItem(key); } catch { }
      fallback.delete(key);
    },
  };
}

function requestWithTimeout(resource, options) {
  const controller = new AbortController();
  const upstream = options?.signal;
  const abort = () => controller.abort(upstream?.reason);
  if (upstream?.aborted) abort();
  else upstream?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => controller.abort(), 12000);
  return fetch(resource, { ...options, signal: controller.signal }).finally(() => {
    clearTimeout(timeout);
    upstream?.removeEventListener('abort', abort);
  });
}

function resultRow(result) {
  return Array.isArray(result) ? result[0] : result;
}

function menuRow(result) {
  const row = resultRow(result);
  if (!row || row.revision == null || !Number.isSafeInteger(Number(row.revision)) || !Array.isArray(row.days)) {
    throw appError('setup_required');
  }
  return { ...row, revision: Number(row.revision) };
}

function createLiveApi({ url, key }) {
  const transport = { fetch: requestWithTimeout };
  const clients = {};
  const managerStorage = browserStorage('sessionStorage');
  const storageKey = `arkadia.auth.${url}`;
  async function getClient(kind) {
    if (clients[kind]) return clients[kind];
    const sdk = await loadSupabase();
    if (clients[kind]) return clients[kind];
    const options = kind === 'public'
      ? { accessToken: async () => null, global: transport }
      : { auth: { storage: managerStorage, storageKey, detectSessionInUrl: false }, global: transport };
    clients[kind] = sdk.createClient(url, key, options);
    return clients[kind];
  }

  async function requireManager(client) {
    const authorized = unwrap(await client.rpc('arkadia_is_manager'));
    if (authorized !== true) throw appError('manager_required');
  }

  async function closeManagerSession(client) {
    const { error } = await client.auth.signOut({ scope: 'local' }).catch(error => ({ error }));
    if (!error) return;
    managerStorage.removeItem(storageKey);
    return { warning: 'Sessione chiusa su questo dispositivo. Supabase non ha confermato la revoca sul server.' };
  }

  return {
    mode: 'live',
    async signIn(email = '', password = '') {
      const client = await getClient('manager');
      const { user } = unwrap(await client.auth.signInWithPassword({ email: email.trim(), password }));
      try {
        await requireManager(client);
      } catch (error) {
        await closeManagerSession(client);
        throw error;
      }
      return { email: user.email };
    },
    async getSession() {
      const client = await getClient('manager');
      const { session } = unwrap(await client.auth.getSession());
      if (!session) return null;
      try {
        await requireManager(client);
        return { email: session.user.email };
      } catch (error) {
        if (error.code !== 'manager_required') throw error;
        await closeManagerSession(client);
        return null;
      }
    },
    async signOut() {
      const client = await getClient('manager');
      return closeManagerSession(client);
    },
    async getMenu() {
      const client = await getClient('public');
      return menuRow(unwrap(await client.from('arkadia_menu').select('revision,days,updated_at').eq('id', 1).single()));
    },
    async publishMenu(revision, days) {
      const client = await getClient('manager');
      return menuRow(unwrap(await client.rpc('arkadia_publish_menu', { p_revision: revision, p_days: days })));
    },
    async submitOrder({ requestId, revision, name = '', entries }) {
      const client = await getClient('public');
      const receipt = resultRow(unwrap(await client.rpc('arkadia_submit_order', {
        p_request_id: requestId, p_revision: revision, p_name: name, p_entries: entries,
      })));
      if (typeof receipt?.code !== 'string' || typeof receipt.created_at !== 'string') {
        throw appError('connection_error');
      }
      return receipt;
    },
    async getOrders(date) {
      const client = await getClient('manager');
      await requireManager(client);
      const orders = [];
      let cursor;
      do {
        let query = client.from('arkadia_orders')
          .select('id,code,service_date,created_at,customer_name,primo,secondo,contorno,acqua,caffe,panino,note')
          .eq('service_date', date)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(250);
        if (cursor) {
          query = query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
        }
        const rows = unwrap(await query);
        orders.push(...rows);
        cursor = rows.at(-1);
      } while (cursor);
      return orders;
    },
    async deleteOrder(id) {
      const client = await getClient('manager');
      await requireManager(client);
      unwrap(await client.from('arkadia_orders').delete().eq('id', id));
    },
    async clearOrders(date) {
      const client = await getClient('manager');
      await requireManager(client);
      unwrap(await client.from('arkadia_orders').delete().eq('service_date', date));
    },
  };
}

function todayInRome() {
  const parts = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${year}-${month}-${day}`;
}

function makeUuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}

function validDish(dish, prefix) {
  if (!dish || ![1, 2, 3].some(slot => dish.id === prefix + slot) ||
      typeof dish.name !== 'string' || !dish.name.trim() || Array.from(dish.name.trim()).length > 100 ||
      typeof dish.description !== 'string' || Array.from(dish.description).length > 250 ||
      !Array.isArray(dish.tags) || dish.tags.length < 1 || dish.tags.length > 3) return false;
  if (dish.tags.some(tag => typeof tag !== 'string' || !tag.trim() || Array.from(tag.trim()).length > 32)) return false;
  return new Set(dish.tags.map(tag => tag.trim().toLocaleLowerCase('it-IT'))).size === dish.tags.length;
}

function ticketCode() {
  return `#PASTO-${makeUuid().replaceAll('-', '').slice(-12).toUpperCase()}`;
}

function seedDemo(templateDays) {
  const today = todayInRome();
  const days = templateDays.filter(({ date }) => {
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    return date >= today && weekday > 0 && weekday < 6;
  });
  const updated_at = new Date().toISOString();
  const firstDay = days[0];
  const orders = firstDay ? [
    ['Giulia', 0, 1, 0, true, false, false, 'Senza cipolla, se possibile.'],
    ['', 1, 0, 2, true, true, false, ''],
    ['Marta', 0, 2, 1, false, true, true, ''],
    ['', 2, -1, 1, true, false, true, ''],
    ['Andrea', 1, 0, -1, true, true, false, ''],
  ].map(([customer_name, first, main, side, acqua, caffe, panino, note], index) => ({
    id: makeUuid(), code: ticketCode(), customer_name: customer_name || null, service_date: firstDay.date,
    created_at: new Date(Date.now() - index * 60000).toISOString(),
    primo: firstDay.primo[first]?.name ?? null, secondo: firstDay.secondo[main]?.name ?? null,
    contorno: firstDay.contorno[side]?.name ?? null, acqua, caffe, panino, note,
  })) : [];
  return { menu: { revision: 1, days, updated_at }, orders, receipts: {} };
}

function createDemoApi(templateDays) {
  const storage = browserStorage('localStorage');
  const session = browserStorage('sessionStorage');
  function load() {
    try {
      const saved = JSON.parse(storage.getItem(DEMO_KEY));
      if (saved?.menu && Array.isArray(saved.orders) && saved.receipts) return saved;
    } catch { }
    const data = seedDemo(templateDays);
    save(data);
    return data;
  }
  function save(data) {
    storage.setItem(DEMO_KEY, JSON.stringify(data));
  }
  function transact(update) {
    const commit = () => {
      const data = load();
      const result = update(data);
      save(data);
      return result;
    };
    return globalThis.navigator?.locks ? navigator.locks.request(DEMO_KEY, commit) : commit();
  }
  async function getSession() {
    return session.getItem(DEMO_SESSION_KEY) ? { email: 'Gestore demo' } : null;
  }
  async function requireManager() {
    if (!await getSession()) throw appError('manager_required');
  }

  return {
    mode: 'demo',
    async signIn() {
      session.setItem(DEMO_SESSION_KEY, 'active');
      return getSession();
    },
    getSession,
    async signOut() {
      session.removeItem(DEMO_SESSION_KEY);
    },
    async getMenu() {
      return load().menu;
    },
    async publishMenu(revision, days) {
      await requireManager();
      return transact(data => {
        if (data.menu.revision !== revision) throw appError('revision_conflict');
        if (!Array.isArray(days) || days.length > 7 || days.some(day => !day || !validDate(day.date) ||
            COURSES.some(course => !Array.isArray(day[course]) || day[course].length !== 3 ||
              day[course].some(dish => !validDish(dish, course[0])) ||
              new Set(day[course].map(dish => dish.id)).size !== 3)) ||
            new Set(days.map(day => day.date)).size !== days.length) {
          throw appError('invalid_menu');
        }
        data.menu = { revision: revision + 1, days, updated_at: new Date().toISOString() };
        return data.menu;
      });
    },
    async submitOrder({ requestId, revision, name = '', entries }) {
      return transact(data => {
        if (typeof name !== 'string') throw appError('invalid_order');
        const customer = name.trim();
        if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestId) ||
            Array.from(customer).length > 80 || !Array.isArray(entries) || !entries.length || entries.length > 7) {
          throw appError('invalid_order');
        }
        const payload = JSON.stringify({ name: customer, entries });
        const existing = data.receipts[requestId];
        if (existing) {
          if (existing.payload !== payload) throw appError('request_conflict');
          return existing.receipt;
        }
        if (revision !== data.menu.revision) throw appError('revision_conflict');
        if (entries.some(entry => !entry || !validDate(entry.date) || typeof entry.note !== 'string' ||
            Array.from(entry.note).length > 400 || EXTRAS.some(extra => typeof entry[extra] !== 'boolean') ||
            COURSES.some(course => entry[course] !== null && typeof entry[course] !== 'string')) ||
            new Set(entries.map(entry => entry.date)).size !== entries.length) {
          throw appError('invalid_order');
        }
        const receipt = { code: ticketCode(), created_at: new Date().toISOString() };
        const today = todayInRome();
        const orders = entries.map(entry => {
          const day = data.menu.days.find(item => item.date === entry.date);
          if (!day || entry.date < today) throw appError('date_unavailable');
          const dishes = Object.fromEntries(COURSES.map(course => {
            if (entry[course] === null) return [course, null];
            const dish = day[course].find(item => item.id === entry[course]);
            if (!dish) throw appError('invalid_order');
            return [course, dish.name];
          }));
          if (!COURSES.some(course => dishes[course]) && !EXTRAS.some(extra => entry[extra] === true)) {
            throw appError('invalid_order');
          }
          return { ...receipt, ...dishes, id: makeUuid(), service_date: day.date, customer_name: customer || null,
            acqua: entry.acqua === true, caffe: entry.caffe === true, panino: entry.panino === true,
            note: entry.note?.trim() || '' };
        });
        data.receipts[requestId] = { payload, receipt };
        data.orders.unshift(...orders);
        return receipt;
      });
    },
    async getOrders(date) {
      await requireManager();
      return load().orders.filter(order => order.service_date === date);
    },
    async deleteOrder(id) {
      await requireManager();
      return transact(data => { data.orders = data.orders.filter(order => order.id !== id); });
    },
    async clearOrders(date) {
      await requireManager();
      return transact(data => { data.orders = data.orders.filter(order => order.service_date !== date); });
    },
  };
}

export function createApi({ templateDays = [] } = {}) {
  if (config.mode === 'demo') return createDemoApi(templateDays);
  const credentials = config.mode === 'live' && readPublicConfig();
  if (credentials) return createLiveApi(credentials);
  const unavailable = async () => { throw appError('setup_required'); };
  return {
    mode: 'setup',
    getSession: async () => null,
    signOut: async () => {},
    signIn: unavailable,
    getMenu: unavailable,
    publishMenu: unavailable,
    submitOrder: unavailable,
    getOrders: unavailable,
    deleteOrder: unavailable,
    clearOrders: unavailable,
  };
}
