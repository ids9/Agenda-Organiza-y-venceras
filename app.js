'use strict';

const STORAGE_KEY = 'agenda.tasks.v1';

/** @type {{id:string,text:string,date:string,time:string,color:string,done:boolean,created:number}[]} */
let tasks = load();
let filter = 'all';
let pickedDay = '';               // día elegido en el calendario ('' = todos)
let calMonth = startOfMonth(new Date());
const selected = new Set();

const $ = (s) => document.querySelector(s);
const listEl = $('#list');
const emptyEl = $('#empty');
const toolbar = $('#toolbar');

// ---------- Persistencia ----------
function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch (e) { return []; }
}
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

// ---------- Fechas ----------
function localISO(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// Normaliza la hora a HH:MM (algunos navegadores dejan escribir "9:30" a mano)
function normTime(v) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '').trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return '';
  return m[1].padStart(2, '0') + ':' + m[2];
}
function todayISO() { return localISO(new Date()); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function dateLabel(iso) {
  if (!iso) return 'Sin fecha';
  const now = new Date();
  if (iso === localISO(now)) return 'Hoy';
  if (iso === localISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return 'Mañana';
  const [y, m, d] = iso.split('-');
  const wd = new Date(+y, m - 1, +d).toLocaleDateString('es-ES', { weekday: 'long' });
  return `${wd} ${d}/${m}/${y}`;
}

// ---------- Render ----------
function visibleTasks() {
  return tasks
    .filter((t) => filter === 'all' || (filter === 'done' ? t.done : !t.done))
    .filter((t) => !pickedDay || t.date === pickedDay)
    .sort((a, b) => {
      // Con fecha primero (ascendente), después sin fecha; dentro, por creación
      if (a.date !== b.date) {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return a.date < b.date ? -1 : 1;
      }
      // Mismo día: con hora primero (ascendente), después sin hora
      const ta = normTime(a.time), tb = normTime(b.time);
      if (ta !== tb) {
        if (!ta) return 1;
        if (!tb) return -1;
        return ta < tb ? -1 : 1;
      }
      return a.created - b.created;
    });
}

function render() {
  const items = visibleTasks();
  listEl.innerHTML = '';
  let lastDate = null;
  const today = todayISO();

  for (const t of items) {
    if (t.date !== lastDate) {
      lastDate = t.date;
      const h = document.createElement('li');
      h.className = 'date-head' + (t.date && t.date < today ? ' overdue' : '');
      h.textContent = dateLabel(t.date);
      listEl.appendChild(h);
    }
    const li = document.createElement('li');
    li.className = 'task' + (t.done ? ' done' : '') + (selected.has(t.id) ? ' selected' : '');
    li.dataset.id = t.id;

    const check = document.createElement('button');
    check.className = 'check';
    check.setAttribute('aria-label', t.done ? 'Marcar como pendiente' : 'Marcar como completada');
    check.textContent = t.done ? '✓' : '';

    const body = document.createElement('div');
    body.className = 'body';
    if (normTime(t.time)) {
      const time = document.createElement('span');
      time.className = 'time';
      time.textContent = normTime(t.time);
      body.appendChild(time);
    }
    const content = document.createElement('div');
    content.className = 'content';
    const span = document.createElement('span');
    span.className = 'text' + (t.color ? ' hl-' + t.color : '');
    span.textContent = t.text;
    content.appendChild(span);
    body.appendChild(content);

    li.append(check, body);
    listEl.appendChild(li);
  }

  emptyEl.hidden = items.length > 0;
  emptyEl.textContent = pickedDay ? 'No hay tareas este día.' : 'No hay tareas aquí.';
  const pending = tasks.filter((t) => !t.done).length;
  $('#counter').textContent = `${pending} pendiente${pending === 1 ? '' : 's'} de ${tasks.length}`;

  $('#dayFilter').hidden = !pickedDay;
  if (pickedDay) $('#dayFilterLabel').textContent = cap(dateLabel(pickedDay));

  renderCalendar();
  renderToolbar();
}

function renderCalendar() {
  const today = todayISO();
  $('#calTitle').textContent = cap(calMonth.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));

  // Días con tareas pendientes (y si alguno está vencido)
  const pendingDays = new Set();
  tasks.forEach((t) => { if (t.date && !t.done) pendingDays.add(t.date); });

  // La cuadrícula empieza en lunes; 6 semanas fijas para que no cambie de alto
  const offset = (calMonth.getDay() + 6) % 7;
  const start = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1 - offset);
  const grid = $('#calDays');
  grid.innerHTML = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = localISO(d);
    const b = document.createElement('button');
    b.className = 'cal-day';
    if (d.getMonth() !== calMonth.getMonth()) b.classList.add('other');
    if (d.getDay() === 0 || d.getDay() === 6) b.classList.add('weekend');
    if (iso === today) { b.classList.add('today'); b.setAttribute('aria-current', 'date'); }
    if (iso === pickedDay) b.classList.add('picked');
    if (pendingDays.has(iso)) b.classList.add('has-tasks', ...(iso < today ? ['has-overdue'] : []));
    b.dataset.date = iso;
    b.setAttribute('aria-label', d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
    const n = document.createElement('span');
    n.className = 'num';
    n.textContent = d.getDate();
    b.appendChild(n);
    grid.appendChild(b);
  }
}

function pickDay(iso) {
  pickedDay = pickedDay === iso ? '' : iso;   // tocar otra vez el mismo día lo desmarca
  $('#taskDate').value = pickedDay;
  if (pickedDay) {
    const [y, m] = pickedDay.split('-');
    calMonth = new Date(+y, m - 1, 1);
  }
  selected.clear();
  render();
}

function renderToolbar() {
  // Limpia selecciones de tareas que ya no existen
  for (const id of selected) if (!tasks.some((t) => t.id === id)) selected.delete(id);
  toolbar.hidden = selected.size === 0;
  if (!selected.size) return;
  $('#selCount').textContent = `${selected.size} seleccionada${selected.size === 1 ? '' : 's'}`;
  const sel = tasks.filter((t) => selected.has(t.id));
  $('#actDone').textContent = sel.every((t) => t.done) ? '↺ Pendiente' : '✓ Completar';
  $('#actEdit').disabled = selected.size !== 1;
}

// ---------- Acciones ----------
$('#addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('#taskText').value.trim();
  if (!text) return;
  tasks.push({ id: uid(), text, date: $('#taskDate').value, time: normTime($('#taskTime').value), color: '', done: false, created: Date.now() });
  save();
  $('#taskText').value = '';
  $('#taskTime').value = '';
  render();
});

document.querySelectorAll('.filters button').forEach((b) =>
  b.addEventListener('click', () => {
    filter = b.dataset.filter;
    document.querySelectorAll('.filters button').forEach((x) => x.classList.toggle('active', x === b));
    render();
  })
);

listEl.addEventListener('click', (e) => {
  const li = e.target.closest('.task');
  if (!li || li.classList.contains('editing')) return;
  const id = li.dataset.id;
  if (e.target.closest('.check')) {
    const t = tasks.find((x) => x.id === id);
    t.done = !t.done;
    save();
  } else {
    selected.has(id) ? selected.delete(id) : selected.add(id);
  }
  render();
});

toolbar.querySelectorAll('.swatch').forEach((b) =>
  b.addEventListener('click', () => {
    tasks.forEach((t) => { if (selected.has(t.id)) t.color = b.dataset.color; });
    save();
    render();
  })
);

$('#actDone').addEventListener('click', () => {
  const sel = tasks.filter((t) => selected.has(t.id));
  const markDone = !sel.every((t) => t.done);
  sel.forEach((t) => { t.done = markDone; });
  selected.clear();
  save();
  render();
});

$('#actDelete').addEventListener('click', () => {
  const n = selected.size;
  if (!confirm(`¿Borrar ${n} tarea${n === 1 ? '' : 's'}?`)) return;
  tasks = tasks.filter((t) => !selected.has(t.id));
  selected.clear();
  save();
  render();
});

$('#actCancel').addEventListener('click', () => { selected.clear(); render(); });

$('#actEdit').addEventListener('click', () => {
  const id = [...selected][0];
  const t = tasks.find((x) => x.id === id);
  const li = listEl.querySelector(`.task[data-id="${id}"]`);
  if (!t || !li) return;
  li.classList.add('editing');
  const body = li.querySelector('.body');
  body.innerHTML = '';
  const input = document.createElement('input');
  input.className = 'edit-input';
  input.value = t.text;
  const dateIn = document.createElement('input');
  dateIn.type = 'date';
  dateIn.className = 'edit-input';
  dateIn.value = t.date;
  dateIn.setAttribute('aria-label', 'Fecha');
  const timeIn = document.createElement('input');
  timeIn.type = 'time';
  timeIn.className = 'edit-input';
  timeIn.value = t.time || '';
  timeIn.setAttribute('aria-label', 'Hora');
  const row = document.createElement('div');
  row.className = 'edit-row';
  row.append(dateIn, timeIn);
  body.append(input, row);
  toolbar.hidden = true;
  input.focus();

  let finished = false;
  const finish = (commit) => {
    if (finished) return;
    finished = true;
    if (commit && input.value.trim()) { t.text = input.value.trim(); t.date = dateIn.value; t.time = normTime(timeIn.value); save(); }
    selected.clear();
    render();
  };
  body.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  body.addEventListener('focusout', () => {
    // Espera a ver si el foco pasa al otro campo de edición
    setTimeout(() => { if (!body.contains(document.activeElement)) finish(true); }, 0);
  });
});

// ---------- Calendario ----------
$('#calDays').addEventListener('click', (e) => {
  const b = e.target.closest('.cal-day');
  if (b) pickDay(b.dataset.date);
});
$('#calPrev').addEventListener('click', () => {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1);
  renderCalendar();
});
$('#calNext').addEventListener('click', () => {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1);
  renderCalendar();
});
$('#calToday').addEventListener('click', () => {
  calMonth = startOfMonth(new Date());
  pickedDay = '';
  pickDay(todayISO());
});
$('#dayFilterClear').addEventListener('click', () => pickDay(pickedDay));

// Si la app queda abierta y cambia el día, actualiza la marca de "hoy"
let lastToday = todayISO();
function refreshIfNewDay() {
  if (todayISO() !== lastToday) { lastToday = todayISO(); calMonth = startOfMonth(new Date()); render(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
setInterval(refreshIfNewDay, 60 * 1000);

// ---------- Exportar / importar ----------
const COLORS = ['', 'yellow', 'green', 'blue', 'pink', 'orange'];
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 3000);
}

$('#btnExport').addEventListener('click', () => {
  if (!tasks.length) { toast('No hay tareas que exportar.'); return; }
  const data = { app: 'agenda', version: 1, exported: new Date().toISOString(), tasks };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `agenda-tareas-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`${tasks.length} tarea${tasks.length === 1 ? '' : 's'} exportada${tasks.length === 1 ? '' : 's'}.`);
});

// Convierte lo leído del archivo en tareas válidas; descarta lo que no lo sea
function sanitizeTask(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 200) : '';
  if (!text) return null;
  return {
    id: typeof raw.id === 'string' && /^[a-z0-9]{1,40}$/i.test(raw.id) ? raw.id : uid(),
    text,
    date: typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : '',
    time: typeof raw.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time) ? raw.time : '',
    color: COLORS.includes(raw.color) ? raw.color : '',
    done: raw.done === true,
    created: Number.isFinite(raw.created) ? raw.created : Date.now(),
  };
}

// FileReader en lugar de file.text(): funciona también en Safari antiguo (< iOS 14)
function readText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

$('#btnImport').addEventListener('click', () => $('#importFile').click());

$('#importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';                     // permite volver a elegir el mismo archivo
  if (!file) return;
  if (file.size > MAX_IMPORT_BYTES) { toast('El archivo es demasiado grande.'); return; }

  let incoming;
  try {
    const data = JSON.parse(await readText(file));
    const list = Array.isArray(data) ? data : data && data.tasks;   // acepta {tasks:[…]} o […]
    if (!Array.isArray(list)) throw new Error('formato');
    incoming = list.map(sanitizeTask).filter(Boolean);
  } catch (err) {
    toast('No es un archivo de tareas válido.');
    return;
  }
  if (!incoming.length) { toast('El archivo no contiene tareas.'); return; }

  pendingImport = incoming;
  $('#importInfo').textContent =
    `El archivo tiene ${incoming.length} tarea${incoming.length === 1 ? '' : 's'}. ` +
    `Ahora tienes ${tasks.length}.`;
  $('#importDialog').showModal();
});

// Tareas leídas del archivo, a la espera de que se elija Combinar / Reemplazar / Cancelar
let pendingImport = null;

$('#importDialog').addEventListener('click', (e) => {
  const b = e.target.closest('[data-choice]');
  if (!b) return;
  $('#importDialog').close();
  const incoming = pendingImport;
  pendingImport = null;
  if (!incoming || b.dataset.choice === 'cancel') return;

  if (b.dataset.choice === 'replace') {
    tasks = incoming;
  } else {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    incoming.forEach((t) => byId.set(t.id, t));     // misma id: gana la del archivo
    tasks = [...byId.values()];
  }
  selected.clear();
  save();
  render();
  toast(`Importadas ${incoming.length} tarea${incoming.length === 1 ? '' : 's'}.`);
});

// ---------- PWA ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
}

render();
