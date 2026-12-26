import {
  ACTIVITY_CATALOG,
  calcularKcalActividad,
  resumenDia,
} from '../domain/activity.js';
import { activitiesApi, sessionsApi, getToken } from '../api/client.js';
import { $id, escapeHtml, showToast } from './dom.js';
import { hoyISO } from './render.js';

// Vista "Hoy": registro de actividades (solo con cuenta) y balance del dia.
// El objetivo/comido lo fija main.js via setHoyDatos(); las actividades
// quemadas salen de la API y se recalculan en el servidor.

let actividades = [];
let objetivoKcal = 0;
let comidoKcal = 0;
// Totales de sesiones de entrenamiento del dia seleccionado (Fase 3):
// se suman al quemado sin crear filas en activities.
let sessionTotals = { kcal: 0, minutes: 0 };

function fmt(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function activitiesHtml(list = []) {
  if (!list.length) {
    return '<p class="small-muted mb-0">Aun no hay actividades este dia. Registra la primera arriba.</p>';
  }
  return list
    .map((a) => {
      return `<div class="activity-row"><span class="act-label">${escapeHtml(a.label)}` +
        `<span class="act-meta">${a.minutes} min · ${escapeHtml(a.intensity)}${a.occurred_on ? ` · ${escapeHtml(String(a.occurred_on).slice(0, 10))}` : ''}</span></span>` +
        `<span class="act-kcal">≈ ${fmt(a.kcal_est)} kcal</span>` +
        `<button type="button" class="btn btn-sm btn-outline-dark activity-delete" data-id="${a.id}" aria-label="Borrar ${escapeHtml(a.label)}">Borrar</button></div>`;
    })
    .join('');
}

function renderBalance() {
  const r = resumenDia({
    objetivoKcal,
    comidoKcal,
    actividades: [
      ...actividades,
      ...(sessionTotals.kcal ? [{ kcal_est: sessionTotals.kcal, minutes: sessionTotals.minutes }] : []),
    ],
  });
  const set = (id, val) => {
    const el = $id(id);
    if (el) el.textContent = val;
  };
  set('hoyObjetivo', objetivoKcal ? `${fmt(objetivoKcal)} kcal` : '—');
  set('hoyComido', `${fmt(r.comidoKcal)} kcal`);
  set('hoyQuemado', `${fmt(r.quemadoKcal)} kcal`);
  set('hoyRestante', objetivoKcal ? fmt(r.restanteKcal) : '—');
  const bar = $id('hoyBar');
  if (bar) {
    const pct = objetivoKcal
      ? Math.max(0, Math.min(100, Math.round(((r.comidoKcal - r.quemadoKcal) / objetivoKcal) * 100)))
      : 0;
    bar.style.width = `${pct}%`;
  }
}

function renderList() {
  const box = $id('todayActivities');
  if (!box) return;
  box.innerHTML = getToken()
    ? activitiesHtml(actividades)
    : '<p class="small-muted mb-0">Inicia sesión para ver y guardar tus actividades.</p>';
}

export function setHoyDatos({ objetivoKcal: obj, consumidoKcal } = {}) {
  if (obj !== undefined) objetivoKcal = Number(obj) || 0;
  if (consumidoKcal !== undefined) comidoKcal = Number(consumidoKcal) || 0;
  renderBalance();
}

export function setActivityWeight(kg) {
  const el = $id('actWeight');
  if (el && kg && !el.value) el.value = kg;
}

async function loadActivities() {
  if (!getToken()) {
    actividades = [];
    sessionTotals = { kcal: 0, minutes: 0 };
    renderList();
    renderBalance();
    return;
  }
  const date = $id('actDate')?.value || hoyISO();
  const [actRes, sessRes] = await Promise.allSettled([
    activitiesApi.listByDate(date),
    sessionsApi.listByDate(date),
  ]);
  actividades = actRes.status === 'fulfilled' ? actRes.value.activities || [] : [];
  sessionTotals =
    sessRes.status === 'fulfilled' && sessRes.value.totals
      ? { kcal: sessRes.value.totals.kcal || 0, minutes: sessRes.value.totals.minutes || 0 }
      : { kcal: 0, minutes: 0 };
  renderList();
  renderBalance();
}

// Lo llama la vista de sesiones tras guardar/borrar una sesion.
export async function refreshHoy() {
  return loadActivities();
}

function readActivityForm() {
  // Claves en espanol: asi consume calcularKcalActividad tal cual.
  const tipo = $id('actType')?.value || 'padel';
  const intensidad =
    document.querySelector('input[name="actIntensity"]:checked')?.value || 'normal';
  return {
    tipo,
    intensidad,
    minutos: Number($id('actMinutes')?.value || 0),
    pesoKg: Number($id('actWeight')?.value || 0),
    occurredOn: $id('actDate')?.value || hoyISO(),
    label: $id('actLabel')?.value.trim() || undefined,
    met: $id('actMet')?.value ? Number($id('actMet').value) : undefined,
  };
}

function updateActPreview() {
  const el = $id('actPreview');
  if (!el) return;
  const data = readActivityForm();
  const calc = calcularKcalActividad(data);
  el.textContent = calc
    ? `≈ ${fmt(calc.kcal)} kcal quemadas (MET ${String(calc.met).replace('.', ',')})`
    : 'Completa minutos y peso para estimar las kcal.';
}

function toggleCustom() {
  const isCustom = $id('actType')?.value === 'custom';
  $id('actCustomWrap')?.classList.toggle('visible', isCustom);
}

function populateCatalog() {
  const select = $id('actType');
  if (!select) return;
  const byCategoria = new Map();
  for (const act of ACTIVITY_CATALOG) {
    if (!byCategoria.has(act.categoria)) byCategoria.set(act.categoria, []);
    byCategoria.get(act.categoria).push(act);
  }
  select.innerHTML = '';
  for (const [categoria, acts] of byCategoria) {
    const group = document.createElement('optgroup');
    group.label = categoria;
    for (const act of acts) {
      const opt = document.createElement('option');
      opt.value = act.key;
      opt.textContent = act.label;
      group.appendChild(opt);
    }
    select.appendChild(group);
  }
  select.value = 'padel';
}

function requireLogin() {
  showToast('Para guardar actividades debes iniciar sesion.');
  const modal = $id('modalLogin');
  if (modal && typeof bootstrap !== 'undefined') new bootstrap.Modal(modal).show();
}

export function initActivities() {
  const form = $id('activityForm');
  if (!form) return;

  populateCatalog();
  const dateEl = $id('actDate');
  if (dateEl && !dateEl.value) dateEl.value = hoyISO();

  form.addEventListener('input', () => {
    toggleCustom();
    updateActPreview();
  });
  form.addEventListener('change', () => {
    toggleCustom();
    updateActPreview();
    loadActivities();
  });
  toggleCustom();
  updateActPreview();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = readActivityForm();
    if (!calcularKcalActividad(data)) {
      return showToast('Revisa minutos, peso y, si es "Otra actividad", su nombre y MET (1-20).');
    }
    if (data.tipo === 'custom' && !data.label) {
      return showToast('Ponle un nombre a tu actividad personalizada.');
    }
    if (!getToken()) return requireLogin();
    try {
      await activitiesApi.create({
        type: data.tipo,
        intensity: data.intensidad,
        minutes: data.minutos,
        weightKg: data.pesoKg,
        occurredOn: data.occurredOn,
        label: data.label,
        met: data.met,
      });
      showToast('Actividad registrada.', 'success');
      if ($id('actMinutes')) $id('actMinutes').value = '';
      updateActPreview();
      await loadActivities();
    } catch (err) {
      showToast(err.message || 'No se pudo guardar la actividad.');
    }
  });

  $id('todayActivities')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.activity-delete');
    if (!btn) return;
    try {
      await activitiesApi.remove(btn.dataset.id);
      await loadActivities();
    } catch (err) {
      showToast(err.message || 'No se pudo borrar la actividad.');
    }
  });

  window.addEventListener('miplan-auth-change', () => {
    loadActivities();
  });

  loadActivities();
  renderBalance();
}
