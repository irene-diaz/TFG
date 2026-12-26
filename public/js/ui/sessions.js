import {
  EXERCISES,
  crearEntradaRutina,
  getExercise,
} from '../domain/exercises.js';
import {
  DEFAULT_REST_SEC,
  ejercicioSesionDesdeEntrada,
  resumenSesion,
} from '../domain/sessions.js';
import { routinesApi, sessionsApi, getToken } from '../api/client.js';
import { $id, escapeHtml, showToast } from './dom.js';
import { refreshHoy } from './activities.js';
import { hoyISO } from './render.js';

// Fase 3: sesion de entrenamiento en directo (log tipo Hevy).
// La plantilla (rutina) se convierte a sets editables; al terminar se
// guarda como sesion y suma kcal al balance de Hoy via sessionsApi.

const ACTIVE_KEY = 'miplan_activeSession';
let active = null;
let routinesCache = [];

function fmt(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function isoLocal(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function mondayOfWeek(iso = hoyISO()) {
  const d = new Date(`${iso}T12:00:00`);
  const shift = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - shift);
  return isoLocal(d);
}

export function weekDotsHtml(isoSet, mondayISO) {
  const labels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const monday = new Date(`${mondayISO}T12:00:00`);
  let html = '<div class="week-dots" aria-label="Dias con sesion esta semana">';
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    const iso = isoLocal(d);
    const done = isoSet.has(iso);
    html += `<span class="week-dot${done ? ' done' : ''}" title="${iso}">${labels[i]}</span>`;
  }
  return html + '</div>';
}

function previousText(previous = []) {
  if (!previous.length) return '';
  return `Anterior: ${previous
    .map((s) => `${s.kg ?? '—'} kg × ${s.reps ?? '—'}`)
    .join(' · ')}`;
}

export function activeExerciseHtml(ex, idx) {
  const prev = previousText(ex.previous);
  const setsHtml = ex.sets
    .map((set, sIdx) => {
      return `<div class="sess-setrow">
        <span class="sess-setnum">${sIdx + 1}</span>
        <input type="number" step="0.5" min="0" class="form-control sess-input" data-ex="${idx}" data-set="${sIdx}" data-field="kg" value="${set.kg ?? ''}" placeholder="kg" aria-label="Kg serie ${sIdx + 1} de ${escapeHtml(ex.nombre)}">
        <input type="number" min="0" class="form-control sess-input" data-ex="${idx}" data-set="${sIdx}" data-field="reps" value="${set.reps ?? ''}" placeholder="reps" aria-label="Reps serie ${sIdx + 1} de ${escapeHtml(ex.nombre)}">
        <input type="number" min="1" max="10" class="form-control sess-input" data-ex="${idx}" data-set="${sIdx}" data-field="rpe" value="${set.rpe ?? ''}" placeholder="RPE" aria-label="RPE serie ${sIdx + 1} de ${escapeHtml(ex.nombre)}">
        <input type="checkbox" class="sess-done" data-ex="${idx}" data-set="${sIdx}"${set.done ? ' checked' : ''} aria-label="Marcar serie ${sIdx + 1} de ${escapeHtml(ex.nombre)} como hecha">
        <button type="button" class="btn btn-sm btn-outline-dark sess-del-set" data-ex="${idx}" data-set="${sIdx}" aria-label="Borrar serie ${sIdx + 1}">✕</button>
      </div>`;
    })
    .join('');
  return `<div class="sess-exercise">
    <div class="sess-ex-head">
      <strong>${idx + 1}. ${escapeHtml(ex.nombre)}</strong>
      <span class="ex-meta">${escapeHtml(ex.grupo || '')}${prev ? ` · ${escapeHtml(prev)}` : ''}</span>
      <label class="sess-rest-label">Descanso
        <input type="number" min="0" max="600" step="5" class="form-control sess-rest" data-ex="${idx}" value="${ex.restSec ?? DEFAULT_REST_SEC}" aria-label="Segundos de descanso para ${escapeHtml(ex.nombre)}"> s</label>
    </div>
    <div class="sess-setrow sess-sethead" aria-hidden="true"><span>#</span><span>Kg</span><span>Reps</span><span>RPE</span><span>✓</span><span></span></div>
    ${setsHtml}
    <div class="d-flex gap-2 mt-2">
      <button type="button" class="btn btn-sm btn-outline-ink sess-add-set" data-ex="${idx}">+ Serie</button>
      <button type="button" class="btn btn-sm btn-outline-dark sess-del-ex" data-ex="${idx}">Quitar ejercicio</button>
    </div>
  </div>`;
}

export function sessionSummaryHtml(session) {
  if (!session?.exercises?.length) return '<p class="small-muted">Sin detalle.</p>';
  return session.exercises
    .map((ex) => {
      const rows = (ex.sets || [])
        .map(
          (s) =>
            `<tr><td>${s.done ? '✓' : '—'}</td><td>${s.kg ?? '—'}</td><td>${s.reps ?? '—'}</td><td>${s.rpe ?? '—'}</td></tr>`,
        )
        .join('');
      return `<h6 class="mt-2">${escapeHtml(ex.nombre)}</h6>
        <table class="data-table sess-summary"><thead><tr><th>Hecha</th><th>Kg</th><th>Reps</th><th>RPE</th></tr></thead><tbody>${rows}</tbody></table>`;
    })
    .join('');
}

export function historyHtml(list = []) {
  if (!list.length) {
    return '<p class="small-muted mb-0">Todavia no hay sesiones registradas. Empieza la primera arriba.</p>';
  }
  return list
    .map((s) => {
      const fecha = s.local_date || (s.finished_at ? String(s.finished_at).slice(0, 10) : '');
      return `<div class="routine-row session-row"><span class="routine-info"><strong>${escapeHtml(s.name)}</strong>` +
        `<span class="ex-meta">${fecha} · ${s.duration_min ?? '—'} min · ${s.exercise_count ?? (s.exercises?.length || 0)} ejercicios · volumen ${fmt(s.total_volume)} kg · ≈ ${fmt(s.kcal_est)} kcal</span></span>` +
        `<span class="d-flex gap-2"><button type="button" class="btn btn-sm btn-outline-ink session-view" data-id="${s.id}">Ver</button>` +
        `<button type="button" class="btn btn-sm btn-outline-dark session-delete" data-id="${s.id}">Borrar</button></span></div>` +
        `<div class="session-detail" data-detail="${s.id}" hidden></div>`;
    })
    .join('');
}

function persistActive() {
  try {
    if (active) localStorage.setItem(ACTIVE_KEY, JSON.stringify(active));
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* sin almacenamiento local */
  }
}

function loadPersistedActive() {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.exercises) && parsed.startedAt) active = parsed;
    }
  } catch {
    active = null;
  }
}

function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    /* audio no disponible */
  }
}

function renderRest() {
  const box = $id('restTimer');
  if (!box) return;
  const running = Boolean(active?.restEndsAt);
  box.classList.toggle('d-none', !running);
  if (!running) return;
  const remaining = Math.max(0, Math.round((new Date(active.restEndsAt) - Date.now()) / 1000));
  const clock = $id('restClock');
  if (clock) clock.textContent = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
  const fill = $id('restBarFill');
  if (fill && active.restTotalSec) {
    fill.style.width = `${Math.min(100, Math.round((remaining / active.restTotalSec) * 100))}%`;
  }
}

function startRest(seconds) {
  if (!active) return;
  const sec = Math.max(0, Number(seconds) || 0);
  if (!sec) return;
  active.restTotalSec = sec;
  active.restEndsAt = new Date(Date.now() + sec * 1000).toISOString();
  persistActive();
  renderRest();
}

function notifyRestEnd() {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Descanso terminado', { body: 'A por la siguiente serie.', tag: 'miplan-rest', icon: '/icons/icon-192.png' });
    }
  } catch {
    /* notificaciones no disponibles */
  }
}

function tickClock() {
  if (!active) return;
  const elapsedSec = Math.max(0, Math.floor((Date.now() - new Date(active.startedAt)) / 1000));
  const clock = $id('sessionClock');
  if (clock) {
    clock.textContent = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;
  }
  if (active.restEndsAt && new Date(active.restEndsAt) <= new Date()) {
    active.restEndsAt = null;
    persistActive();
    beep();
    notifyRestEnd();
    showToast('Descanso terminado. A por la siguiente serie.', 'success');
  }
  renderRest();
}

function renderVolumePreview() {
  const el = $id('sessionVolumePreview');
  if (!el || !active) return;
  const r = resumenSesion(active.exercises);
  el.textContent = `Volumen: ${fmt(r.volumen)} kg · series hechas: ${r.seriesHechas}/${active.exercises.reduce((s, e) => s + e.sets.length, 0)}`;
}

function renderActive() {
  const startControls = $id('sessionStartControls');
  const activeWrap = $id('sessionActive');
  if (!startControls || !activeWrap) return;
  startControls.classList.toggle('d-none', Boolean(active));
  activeWrap.classList.toggle('d-none', !active);
  if (!active) return;
  const nameEl = $id('sessionName');
  if (nameEl && document.activeElement !== nameEl) nameEl.value = active.name || '';
  const box = $id('sessionExercises');
  if (box) {
    box.innerHTML = active.exercises.length
      ? active.exercises.map(activeExerciseHtml).join('')
      : '<p class="small-muted">Sesion sin ejercicios todavia: añadelos con el selector de abajo.</p>';
  }
  renderVolumePreview();
  renderRest();
  tickClock();
}

async function fetchPrevious(exerciseId) {
  if (!getToken()) return [];
  try {
    const data = await sessionsApi.previous(exerciseId);
    return data.sets || [];
  } catch {
    return [];
  }
}

async function buildSessionExercise(entry) {
  const ejercicio = getExercise(entry.exerciseId);
  const ex = ejercicioSesionDesdeEntrada(entry, ejercicio);
  if (ex) ex.previous = await fetchPrevious(entry.exerciseId);
  return ex;
}

function requireLogin() {
  showToast('Para entrenar con registro debes iniciar sesion.');
  const modal = $id('modalLogin');
  if (modal && typeof bootstrap !== 'undefined') new bootstrap.Modal(modal).show();
}

async function startFromSelected() {
  if (!getToken()) return requireLogin();
  if (active) return showToast('Ya hay una sesion en curso. Termínala o cancélala primero.');
  const routineIdRaw = $id('sessionRoutineSelect')?.value || '';
  const routineId = routineIdRaw ? Number(routineIdRaw) : null;
  try {
    if (routineId) {
      const routine = await routinesApi.get(routineId);
      const exercises = [];
      for (const entry of routine.exercises || []) {
        const ex = await buildSessionExercise(entry);
        if (ex) exercises.push(ex);
      }
      active = {
        name: routine.name,
        routineId: routine.id,
        location: routine.location || 'gimnasio',
        startedAt: new Date().toISOString(),
        exercises,
        restEndsAt: null,
        restTotalSec: DEFAULT_REST_SEC,
      };
    } else {
      active = {
        name: 'Entrenamiento',
        routineId: null,
        location: $id('sessionLocation')?.value || 'gimnasio',
        startedAt: new Date().toISOString(),
        exercises: [],
        restEndsAt: null,
        restTotalSec: DEFAULT_REST_SEC,
      };
    }
    persistActive();
    renderActive();
    $id('sessionActive')?.scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    showToast(err.message || 'No se pudo empezar la sesion.');
  }
}

async function addExerciseToSession() {
  if (!active) return;
  const ejercicio = getExercise($id('sessionExerciseSelect')?.value);
  const entrada = crearEntradaRutina(ejercicio);
  if (!entrada) return;
  const ex = await buildSessionExercise(entrada);
  if (!ex) return;
  active.exercises.push(ex);
  persistActive();
  renderActive();
}

async function finishSession() {
  if (!active) return;
  const name = ($id('sessionName')?.value || '').trim() || 'Entrenamiento';
  const weightKg = Number($id('sessionWeight')?.value || 0);
  if (!(weightKg >= 20 && weightKg <= 500)) {
    return showToast('Introduce tu peso (kg) para estimar las kcal quemadas.');
  }
  if (!active.exercises.length) return showToast('Añade al menos un ejercicio a la sesion.');
  const elapsedMin = Math.max(1, Math.round((Date.now() - new Date(active.startedAt)) / 60000));
  const durationMin = Math.min(
    1440,
    Math.max(1, Number($id('sessionDurationMin')?.value || elapsedMin) || elapsedMin),
  );
  const payload = {
    name,
    routineId: active.routineId || null,
    location: active.location || 'gimnasio',
    startedAt: active.startedAt,
    finishedAt: new Date().toISOString(),
    durationMin,
    weightKg,
    exercises: active.exercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      nombre: ex.nombre,
      restSec: ex.restSec ?? DEFAULT_REST_SEC,
      sets: ex.sets,
    })),
  };
  try {
    const saved = await sessionsApi.create(payload);
    active = null;
    persistActive();
    renderActive();
    await loadHistory();
    await loadWeek();
    await refreshHoy();
    showToast(`Sesion guardada · volumen ${fmt(saved.total_volume)} kg · ≈ ${fmt(saved.kcal_est)} kcal`, 'success');
  } catch (err) {
    showToast(err.message || 'No se pudo guardar la sesion.');
  }
}

async function loadRoutineOptions() {
  const select = $id('sessionRoutineSelect');
  if (!select) return;
  if (!getToken()) {
    select.innerHTML = '<option value="">En blanco (sin rutina)</option>';
    routinesCache = [];
    return;
  }
  try {
    const data = await routinesApi.list();
    routinesCache = data.routines || [];
  } catch {
    routinesCache = [];
  }
  select.innerHTML =
    '<option value="">En blanco (sin rutina)</option>' +
    routinesCache
      .map((r) => `<option value="${r.id}">${escapeHtml(r.name)} (${r.exercise_count} ej.)</option>`)
      .join('');
}

async function loadHistory() {
  const box = $id('sessionHistory');
  if (!box) return;
  if (!getToken()) {
    box.innerHTML = '<p class="small-muted mb-0">Inicia sesión para ver tu historial.</p>';
    return;
  }
  try {
    const data = await sessionsApi.listRecent();
    box.innerHTML = historyHtml(data.sessions || []);
  } catch {
    box.innerHTML = '<p class="small-muted mb-0">No se pudo cargar el historial.</p>';
  }
}

async function loadWeek() {
  const box = $id('sessionWeek');
  if (!box) return;
  if (!getToken()) {
    box.innerHTML = '';
    return;
  }
  const monday = mondayOfWeek();
  const sundayDate = new Date(`${monday}T12:00:00`);
  sundayDate.setDate(sundayDate.getDate() + 6);
  const sunday = isoLocal(sundayDate);
  try {
    const data = await sessionsApi.listRange(monday, sunday);
    const set = new Set((data.sessions || []).map((s) => s.local_date).filter(Boolean));
    box.innerHTML = `<p class="small-muted mb-1">Esta semana</p>${weekDotsHtml(set, monday)}`;
  } catch {
    box.innerHTML = '';
  }
}

export function setSessionWeight(kg) {
  const el = $id('sessionWeight');
  if (el && kg && !el.value) el.value = kg;
}

export function initSessions() {
  if (!$id('sessionPanel')) return;
  loadPersistedActive();

  const select = $id('sessionExerciseSelect');
  if (select) {
    const byGrupo = new Map();
    for (const e of EXERCISES) {
      if (!byGrupo.has(e.grupo)) byGrupo.set(e.grupo, []);
      byGrupo.get(e.grupo).push(e);
    }
    select.innerHTML = '';
    for (const [grupo, list] of byGrupo) {
      const group = document.createElement('optgroup');
      group.label = grupo;
      for (const e of list) {
        const opt = document.createElement('option');
        opt.value = e.id;
        opt.textContent = e.nombre;
        group.appendChild(opt);
      }
      select.appendChild(group);
    }
  }

  $id('sessionStartBtn')?.addEventListener('click', startFromSelected);
  $id('sessionRoutineSelect')?.addEventListener('change', (e) => {
    const routine = routinesCache.find((r) => String(r.id) === e.target.value);
    if (routine && $id('sessionLocation')) $id('sessionLocation').value = routine.location;
  });
  $id('sessionAddExercise')?.addEventListener('click', addExerciseToSession);
  $id('sessionFinish')?.addEventListener('click', finishSession);
  $id('sessionCancel')?.addEventListener('click', () => {
    if (!confirm('¿Cancelar la sesion sin guardarla?')) return;
    active = null;
    persistActive();
    renderActive();
  });
  const notifyBtn = $id('restNotifyBtn');
  if (notifyBtn && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      notifyBtn.textContent = 'Avisos activados';
      notifyBtn.disabled = true;
    }
    notifyBtn.classList.remove('d-none');
    notifyBtn.addEventListener('click', async () => {
      const perm = await Notification.requestPermission().catch(() => 'denied');
      if (perm === 'granted') {
        notifyBtn.textContent = 'Avisos activados';
        notifyBtn.disabled = true;
        showToast('Te avisaré cuando termine cada descanso.', 'success');
      } else {
        showToast('Sin permiso de notificaciones: seguiremos avisando con sonido y en pantalla.');
      }
    });
  }

  $id('restSkip')?.addEventListener('click', () => {
    if (!active) return;
    active.restEndsAt = null;
    persistActive();
    renderRest();
  });
  $id('restPlus')?.addEventListener('click', () => {
    if (!active?.restEndsAt) return;
    active.restEndsAt = new Date(new Date(active.restEndsAt).getTime() + 15000).toISOString();
    active.restTotalSec = (active.restTotalSec || 0) + 15;
    persistActive();
    renderRest();
  });

  const box = $id('sessionExercises');
  box?.addEventListener('input', (e) => {
    const input = e.target.closest('.sess-input');
    const restInput = e.target.closest('.sess-rest');
    if (!active) return;
    if (restInput) {
      const ex = active.exercises[Number(restInput.dataset.ex)];
      if (ex) ex.restSec = Math.max(0, Number(restInput.value) || 0);
      persistActive();
      return;
    }
    if (!input) return;
    const ex = active.exercises[Number(input.dataset.ex)];
    const set = ex?.sets[Number(input.dataset.set)];
    if (!set) return;
    const field = input.dataset.field;
    if (field === 'kg') set.kg = input.value === '' ? null : Number(input.value);
    else if (field === 'reps') set.reps = input.value === '' ? null : Math.trunc(Number(input.value));
    else if (field === 'rpe') set.rpe = input.value === '' ? null : Math.trunc(Number(input.value));
    persistActive();
    renderVolumePreview();
  });
  box?.addEventListener('change', (e) => {
    const cb = e.target.closest('.sess-done');
    if (!cb || !active) return;
    const ex = active.exercises[Number(cb.dataset.ex)];
    const set = ex?.sets[Number(cb.dataset.set)];
    if (!set) return;
    set.done = cb.checked;
    persistActive();
    renderVolumePreview();
    if (cb.checked) startRest(ex.restSec ?? DEFAULT_REST_SEC);
  });
  box?.addEventListener('click', (e) => {
    if (!active) return;
    const addBtn = e.target.closest('.sess-add-set');
    const delSetBtn = e.target.closest('.sess-del-set');
    const delExBtn = e.target.closest('.sess-del-ex');
    if (addBtn) {
      const ex = active.exercises[Number(addBtn.dataset.ex)];
      if (ex) {
        const last = ex.sets[ex.sets.length - 1] || { kg: null, reps: null, rpe: null };
        ex.sets.push({ kg: last.kg ?? null, reps: last.reps ?? null, rpe: null, done: false });
      }
    } else if (delSetBtn) {
      const ex = active.exercises[Number(delSetBtn.dataset.ex)];
      if (ex && ex.sets.length > 1) ex.sets.splice(Number(delSetBtn.dataset.set), 1);
    } else if (delExBtn) {
      active.exercises.splice(Number(delExBtn.dataset.ex), 1);
    } else {
      return;
    }
    persistActive();
    renderActive();
  });

  $id('sessionHistory')?.addEventListener('click', async (e) => {
    const viewBtn = e.target.closest('.session-view');
    const deleteBtn = e.target.closest('.session-delete');
    if (viewBtn) {
      const detailBox = document.querySelector(`[data-detail="${viewBtn.dataset.id}"]`);
      if (!detailBox) return;
      if (!detailBox.hidden) {
        detailBox.hidden = true;
        return;
      }
      try {
        const session = await sessionsApi.get(viewBtn.dataset.id);
        detailBox.innerHTML = sessionSummaryHtml(session);
        detailBox.hidden = false;
      } catch (err) {
        showToast(err.message || 'No se pudo cargar la sesion.');
      }
      return;
    }
    if (deleteBtn) {
      if (!confirm('¿Borrar esta sesion del historial?')) return;
      try {
        await sessionsApi.remove(deleteBtn.dataset.id);
        await loadHistory();
        await loadWeek();
        await refreshHoy();
        showToast('Sesion borrada.', 'success');
      } catch (err) {
        showToast(err.message || 'No se pudo borrar la sesion.');
      }
    }
  });

  window.addEventListener('miplan-auth-change', () => {
    loadRoutineOptions();
    loadHistory();
    loadWeek();
  });
  window.addEventListener('miplan-routines-changed', () => {
    loadRoutineOptions();
  });

  setInterval(tickClock, 1000);
  renderActive();
  loadRoutineOptions();
  loadHistory();
  loadWeek();
}
