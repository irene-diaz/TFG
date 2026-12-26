import {
  fechaDe,
  pesoDe,
  rachaActiva,
  recordsPersonales,
  sugerenciaAjuste,
  tendenciaPeso,
  volumenPorSemana,
} from '../domain/progress.js';
import { sessionsApi, weightApi, getToken } from '../api/client.js';
import { $id, escapeHtml, showToast } from './dom.js';
import { hoyISO } from './render.js';

// Fase 6: peso, tendencia con ajuste adaptativo, records y volumen semanal.

let logs = [];
let sessionsAll = [];
let context = { objetivo: 'maintain', kcalActual: 0 };

function fmt(n, decimals = 0) {
  const num = Number(n) || 0;
  return num
    .toFixed(decimals)
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function weightChartHtml(list = []) {
  const pts = [...list]
    .filter((l) => fechaDe(l) && Number.isFinite(pesoDe(l)))
    .sort((a, b) => fechaDe(a).localeCompare(fechaDe(b)));
  if (pts.length < 2) {
    return '<p class="small-muted mb-0">Registra al menos 2 pesos en dias distintos para ver la tendencia.</p>';
  }
  const W = 640;
  const H = 180;
  const pad = 28;
  const ys = pts.map(pesoDe);
  let min = Math.min(...ys);
  let max = Math.max(...ys);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const range = max - min;
  min -= range * 0.15;
  max += range * 0.15;
  const points = pts
    .map((l, i) => {
      const x = pts.length === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (pts.length - 1);
      const y = H - pad - ((pesoDe(l) - min) / (max - min)) * (H - pad * 2);
      return `${Math.round(x)},${Math.round(y)}`;
    })
    .join(' ');
  const circles = pts
    .map((l, i) => {
      const x = pts.length === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (pts.length - 1);
      const y = H - pad - ((pesoDe(l) - min) / (max - min)) * (H - pad * 2);
      return `<circle cx="${Math.round(x)}" cy="${Math.round(y)}" r="5"><title>${escapeHtml(fechaDe(l))}: ${fmt(pesoDe(l), 1)} kg</title></circle>`;
    })
    .join('');
  return `<svg class="weight-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafica de peso">
    <polyline points="${points}">${circles}</polyline>
  </svg>
  <p class="small-muted mb-0">${fmt(min + range * 0.15, 1)} – ${fmt(max - range * 0.15, 1)} kg · ${pts.length} registros</p>`;
}

export function recordsHtml(records = []) {
  if (!records.length) {
    return '<p class="small-muted mb-0">Termina alguna sesion y aqui apareceran tus records por ejercicio.</p>';
  }
  return records
    .map(
      (r) =>
        `<div class="routine-row"><span class="routine-info"><strong>${escapeHtml(r.nombre)}</strong>` +
        `<span class="ex-meta">mejor serie ${fmt(r.maxVolumenSet)} kg</span></span>` +
        `<strong class="act-kcal">${fmt(r.maxKg, 1)} kg</strong></div>`,
    )
    .join('');
}

export function weekVolumeHtml(weeks = []) {
  const max = Math.max(1, ...weeks.map((w) => w.volumen));
  return `<div class="week-bars">${weeks
    .map((w) => {
      const pct = Math.max(3, Math.round((w.volumen / max) * 100));
      const label = escapeHtml(w.semana.slice(5));
      return `<div class="week-bar-col"><span class="week-bar-val">${w.volumen ? fmt(w.volumen) : '—'}</span>` +
        `<div class="week-bar" style="height:${pct}%" title="Semana ${label}: ${fmt(w.volumen)} kg"></div><span class="week-bar-label">${label}</span></div>`;
    })
    .join('')}</div>`;
}

function renderSuggestion() {
  const box = $id('progressSuggestion');
  if (!box) return;
  const s = sugerenciaAjuste({ logs, objetivo: context.objetivo, kcalActual: context.kcalActual });
  const kcalTxt =
    s.kcalSugerida && s.accion !== 'datos-insuficientes'
      ? `<p class="mb-0 mt-2">Kcal actuales: <strong>${fmt(context.kcalActual)}</strong> → sugeridas: <strong class="text-accent">${fmt(s.kcalSugerida)}</strong>${s.pct ? ` (${s.pct > 0 ? '+' : ''}${s.pct} %)` : ''}</p>`
      : '';
  const pendiente =
    s.pendienteKgSemana !== null && s.pendienteKgSemana !== undefined
      ? `<p class="small-muted mb-0">Tendencia: ${fmt(s.pendienteKgSemana, 2).replace('-', '−')} kg/semana · ${s.dias} dias · ${s.puntos} registros</p>`
      : '';
  box.innerHTML = `<p class="mb-1">${escapeHtml(s.mensaje)}</p>${pendiente}${kcalTxt}` +
    `<p class="small-muted mb-0 mt-2">Sugerencia orientativa: las kcal objetivo salen de la calculadora; guarda un plan nuevo para aplicar el ajuste.</p>`;
}

function renderAll() {
  const chart = $id('weightChart');
  if (chart) chart.innerHTML = weightChartHtml(logs);

  const list = $id('weightList');
  if (list) {
    const sorted = [...logs].sort((a, b) => fechaDe(b).localeCompare(fechaDe(a)));
    list.innerHTML = sorted.length
      ? sorted
          .slice(0, 10)
          .map(
            (l) =>
              `<div class="routine-row"><span class="routine-info"><strong>${fmt(pesoDe(l), 1)} kg</strong>` +
              `<span class="ex-meta">${escapeHtml(fechaDe(l))}</span></span>` +
              `<button type="button" class="btn btn-sm btn-outline-dark weight-delete" data-id="${l.id}">Borrar</button></div>`,
          )
          .join('')
      : '<p class="small-muted mb-0">Sin registros todavia.</p>';
  }

  const rec = $id('recordsList');
  if (rec) rec.innerHTML = recordsHtml(recordsPersonales(sessionsAll));

  const vol = $id('weekVolumeChart');
  if (vol) vol.innerHTML = weekVolumeHtml(volumenPorSemana(sessionsAll, { hoy: hoyISO() }));

  const streak = $id('progressStreak');
  if (streak) {
    const fechas = sessionsAll.map((s) => s.local_date || String(s.finished_at || '').slice(0, 10)).filter(Boolean);
    const racha = rachaActiva(fechas, hoyISO());
    streak.innerHTML = racha
      ? `<strong>${racha}</strong> dia${racha === 1 ? '' : 's'} seguidos entrenando`
      : 'Sin racha activa: entrena hoy para empezar una.';
  }

  renderSuggestion();

  const t = tendenciaPeso(logs);
  const trendEl = $id('weightTrend');
  if (trendEl) {
    trendEl.textContent = t
      ? `Tendencia: ${fmt(t.pendienteKgSemana, 2).replace('-', '−')} kg/semana (${t.cambioKg > 0 ? '+' : ''}${fmt(t.cambioKg, 1)} kg en ${t.dias} dias)`
      : '';
  }
}

async function loadData() {
  if (!getToken()) {
    logs = [];
    sessionsAll = [];
    renderAll();
    return;
  }
  const [wRes, sRes] = await Promise.allSettled([weightApi.list(365), sessionsApi.listWithExercises()]);
  logs = wRes.status === 'fulfilled' ? wRes.value.logs || [] : [];
  sessionsAll = sRes.status === 'fulfilled' ? sRes.value.sessions || [] : [];
  renderAll();
}

export function setProgresoContext({ objetivo, kcalActual } = {}) {
  if (objetivo) {
    context.objetivo = objetivo;
    const select = $id('progressGoal');
    if (select) select.value = objetivo;
  }
  if (kcalActual !== undefined) context.kcalActual = Number(kcalActual) || 0;
  renderSuggestion();
}

function requireLogin() {
  showToast('Para registrar tu peso debes iniciar sesion.');
  const modal = $id('modalLogin');
  if (modal && typeof bootstrap !== 'undefined') new bootstrap.Modal(modal).show();
}

export function initProgress() {
  if (!$id('progreso')) return;
  const dateEl = $id('weightDate');
  if (dateEl && !dateEl.value) dateEl.value = hoyISO();

  $id('progressGoal')?.addEventListener('change', (e) => {
    context.objetivo = e.target.value;
    renderSuggestion();
  });

  $id('weightForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const weightKg = Number($id('weightInput')?.value || 0);
    if (!(weightKg >= 20 && weightKg <= 500)) {
      return showToast('Introduce un peso entre 20 y 500 kg.');
    }
    if (!getToken()) return requireLogin();
    try {
      await weightApi.upsert({
        weightKg,
        loggedOn: $id('weightDate')?.value || hoyISO(),
      });
      showToast('Peso registrado.', 'success');
      await loadData();
    } catch (err) {
      showToast(err.message || 'No se pudo registrar el peso.');
    }
  });

  $id('weightList')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.weight-delete');
    if (!btn) return;
    try {
      await weightApi.remove(btn.dataset.id);
      await loadData();
    } catch (err) {
      showToast(err.message || 'No se pudo borrar el registro.');
    }
  });

  window.addEventListener('miplan-auth-change', () => {
    loadData();
  });

  loadData();
  renderAll();
}
