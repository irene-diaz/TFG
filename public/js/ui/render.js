import { escapeHtml } from './dom.js';
import { MEAL_LABELS, MEAL_ORDER, generarListaCompra, generarListaPlatos, totalesDia } from '../domain/menu.js';

// Renderizado de resultados. Todo valor que venga de API/datos se escapa;
// nunca se guarda ni se inyecta HTML generado en versiones anteriores.
const MACRO_COLORS = { protein: '#ff6b00', fat: '#fbbf24', carbs: '#38bdf8' };

const ACTIVITY_LEVELS = [
  { factor: 1.2, label: 'Sedentario' },
  { factor: 1.375, label: 'Ligero' },
  { factor: 1.55, label: 'Moderado' },
  { factor: 1.725, label: 'Activo' },
  { factor: 1.9, label: 'Muy activo' },
];

const GOAL_LABELS = { loss: 'Perder', maintain: 'Mantener', gain: 'Ganar' };

function fmt(n) {
  if (!Number.isFinite(Number(n))) return '—';
  // Manual: toLocaleString('es-ES') no agrupa en todos los entornos Node.
  return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function inferGoal(res) {
  if (!res.tdee) return 'maintain';
  const ratio = res.calories / res.tdee;
  if (ratio < 0.94) return 'loss';
  if (ratio > 1.06) return 'gain';
  return 'maintain';
}

function nearestActivity(factor) {
  if (!factor) return null;
  return ACTIVITY_LEVELS.reduce((best, level) =>
    Math.abs(level.factor - factor) < Math.abs(best.factor - factor) ? level : best,
  ACTIVITY_LEVELS[0]);
}

function calcChainHtml(res, extras) {
  if (!res.bmr || !res.tdee) return '';
  const goal = extras.goal || inferGoal(res);
  const activity = nearestActivity(extras.activityFactor || res.tdee / res.bmr);
  const factorTxt = activity ? String(activity.factor).replace('.', ',') : '—';
  const goalRows = [
    { key: 'loss', label: 'Perder', note: '−15 % sobre el TDEE', kcal: res.tdee * 0.85 },
    { key: 'maintain', label: 'Mantener', note: 'Tu TDEE tal cual', kcal: res.tdee },
    { key: 'gain', label: 'Ganar', note: '+15 % sobre el TDEE', kcal: res.tdee * 1.15 },
  ]
    .map(
      (row) =>
        `<tr${row.key === goal ? ' class="is-selected"' : ''}><th scope="row">${row.label}` +
        `<span class="cell-note">${row.note}</span></th><td>${fmt(row.kcal)} kcal</td></tr>`,
    )
    .join('');

  const activityRows = ACTIVITY_LEVELS.map((level) => {
      const selected = activity && Math.abs(level.factor - activity.factor) < 0.001;
      return (
        `<tr${selected ? ' class="is-selected"' : ''}><th scope="row">${escapeHtml(level.label)}` +
        `<span class="cell-note">× ${String(level.factor).replace('.', ',')}</span></th>` +
        `<td>${fmt(res.bmr * level.factor)} kcal</td></tr>`
      );
    })
    .join('');

  return `<div class="calc-chain">
    <p class="calc-step"><span class="calc-num">1</span><span><strong>BMR ${fmt(res.bmr)} kcal</strong>` +
    `<span class="cell-note">Mifflin-St Jeor, en reposo</span></span></p>` +
    `<p class="calc-step"><span class="calc-num">2</span><span><strong>TDEE ${fmt(res.tdee)} kcal</strong>` +
    `<span class="cell-note">BMR × ${factorTxt}${activity ? ` (${escapeHtml(activity.label)})` : ''}</span></span></p>` +
    `<p class="calc-step"><span class="calc-num">3</span><span><strong>Objetivo ${fmt(res.calories)} kcal</strong>` +
    `<span class="cell-note">${escapeHtml(GOAL_LABELS[goal] || 'Mantener')}: ${goal === 'loss' ? '−15 %' : goal === 'gain' ? '+15 %' : 'sin ajuste'}</span></span></p>` +
    `</div>
    <div class="calc-tables">
      <div class="calc-table-wrap"><h4>Según tu objetivo</h4><table class="data-table"><tbody>${goalRows}</tbody></table></div>
      <div class="calc-table-wrap"><h4>Tu TDEE según actividad</h4><table class="data-table"><tbody>${activityRows}</tbody></table></div>
    </div>`;
}

export function macrosHtml(res, extras = {}) {
  const proteinCal = res.proteinCal ?? (res.proteinG || 0) * 4;
  const fatCal = res.fatCal ?? (res.fatG || 0) * 9;
  const carbsCal = Math.max(0, (res.calories || 0) - proteinCal - fatCal);
  const total = proteinCal + fatCal + carbsCal || res.calories || 1;
  const weight = Number(extras.weight) || (res.proteinG ? res.proteinG / 2 : 0);
  const C = 213.63; // circunferencia r=34
  const parts = [
    { key: 'protein', name: 'Proteínas', grams: res.proteinG || 0, kcal: proteinCal },
    { key: 'fat', name: 'Grasas', grams: res.fatG || 0, kcal: fatCal },
    { key: 'carbs', name: 'Carbohidratos', grams: res.carbsG ?? Math.round(carbsCal / 4), kcal: carbsCal },
  ];

  let offset = 0;
  const segments = parts
    .map((p) => {
      const len = (p.kcal / total) * C;
      const dashoffset = -offset;
      offset += len;
      return `<circle class="donut-segment" cx="42" cy="42" r="34" fill="none" stroke="${MACRO_COLORS[p.key]}" stroke-width="11" stroke-dasharray="${len.toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${dashoffset.toFixed(1)}"></circle>`;
    })
    .join('');

  const legend = parts
    .map((p) => {
      const perKg =
        p.key === 'protein' && weight
          ? ` · ${(p.grams / weight).toFixed(1).replace('.', ',')} g/kg`
          : '';
      return `<li><span class="dot" style="background:${MACRO_COLORS[p.key]}"></span>` +
        `<span class="legend-name">${p.name}</span>` +
        `<span class="legend-value">${p.grams} g · ${Math.round(p.kcal)} kcal${perKg}</span></li>`;
    })
    .join('');

  const reparto =
    weight > 0
      ? `<p class="reparto-note">Proteína: 2,0 g/kg × ${fmt(weight)} kg. Grasa: 25 % de las kcal. El resto, carbos.` +
        `</p>`
      : '';

  const macroBars = `<div class="macro-bars">${parts
    .map(
      (p) =>
        `<div class="macro-bar-row"><div class="macro-head"><span class="macro-name">${p.name}</span>` +
        `<span class="macro-value">${p.grams} g</span></div>` +
        `<div class="macro-track"><div class="macro-fill fill-${p.key}" style="width:${Math.round((p.kcal / total) * 100)}%"></div></div></div>`,
    )
    .join('')}</div>`;

  return `${calcChainHtml(res, extras)}<div class="donut-wrap">
    <svg class="donut-svg" viewBox="0 0 84 84" role="img" aria-label="Distribución de macros">
      <circle cx="42" cy="42" r="34" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="11"></circle>
      ${segments}
      <g class="donut-center">
        <text id="kcalCount" class="donut-kcal" x="42" y="45" text-anchor="middle">${res.calories}</text>
        <text class="donut-kcal-label" x="42" y="56" text-anchor="middle">KCAL/DÍA</text>
      </g>
    </svg>
    <ul class="donut-legend">${legend}</ul>
  </div>${macroBars}${reparto}`;
}

function mealLabel(comida) {
  if (MEAL_LABELS[comida]) return MEAL_LABELS[comida];
  const pretty = comida.replaceAll('_', ' ');
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}

function isoLocal(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function hoyISO() {
  return isoLocal(new Date());
}

function fechaDeColumna(fechaInicio, offset) {
  if (!fechaInicio) return null;
  const d = new Date(`${fechaInicio}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + offset);
  return isoLocal(d);
}

function etiquetaFecha(iso) {
  const d = new Date(`${iso}T12:00:00`);
  const txt = d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

export function menuHtml(menuSemanal, targetKcal, options = {}) {
  const { fechaInicio = null, consumed = {}, checklist = false, hoy = hoyISO() } = options;
  let html = '<div class="matrix-scroll"><div class="days-grid week-matrix">';
  const dias = Object.keys(menuSemanal || {});
  // Columnas en el orden de la semana que trae el generador (Día 1..7).
  dias.forEach((dia, idx) => {
    const comidas = menuSemanal[dia] || {};
    const totales = totalesDia(comidas);
    const isoColumna = fechaDeColumna(fechaInicio, idx);
    const fechaTxt = isoColumna ? `<span class="day-date">${etiquetaFecha(isoColumna)}</span>` : '';
    const esHoy = Boolean(isoColumna) && isoColumna === hoy;
    html += `<article class="day-card${esHoy ? ' is-today' : ''}"><h6 class="day-title">${escapeHtml(dia)}${fechaTxt}</h6>`;
    for (const comida of MEAL_ORDER) {
      if (!(comida in comidas)) continue;
      const plato = comidas[comida][0] || { nombre: '-', macros: {} };
      const m = plato.macros || {};
      const kcal = m.kcal ? `<span class="meal-kcal">${m.kcal} kcal</span>` : '';
      const porciones =
        plato.porciones && Number(plato.porciones) !== 1
          ? ` · ración ×${String(plato.porciones).replace('.', ',')}`
          : '';
      const macrosTxt =
        m.protein != null || m.fat != null || m.carbs != null
          ? `<span class="meal-macros">P ${m.protein || 0} · G ${m.fat || 0} · C ${m.carbs || 0}${porciones}</span>`
          : '';
      const check =
        checklist && esHoy
          ? `<label class="meal-check"><input type="checkbox" class="meal-consumed" data-dia="${escapeHtml(dia)}" ` +
            `data-comida="${escapeHtml(comida)}" data-fecha="${escapeHtml(isoColumna)}"${consumed[comida] ? ' checked' : ''}> Comido</label>`
          : '';
      html += `<div class="meal-row"><span class="meal-label">${escapeHtml(mealLabel(comida))}</span>` +
        `<span class="meal-name">${escapeHtml(plato.nombre)}</span>${kcal}${macrosTxt}${check}` +
        `<button type="button" class="swap-btn" data-dia="${escapeHtml(dia)}" data-comida="${escapeHtml(comida)}" ` +
        `title="Cambiar plato" aria-label="Cambiar plato de ${escapeHtml(mealLabel(comida))} del ${escapeHtml(dia)}">↻</button></div>`;
    }
    const diff = targetKcal ? totales.kcal - targetKcal : 0;
    const diffTxt = targetKcal
      ? ` <span class="day-diff">${diff > 0 ? '+' : ''}${fmt(diff)} vs objetivo</span>`
      : '';
    const pct = targetKcal ? Math.min(100, Math.round((totales.kcal / targetKcal) * 100)) : 0;
    const progress = targetKcal
      ? `<div class="day-progress" role="img" aria-label="Día ${escapeHtml(dia)}: ${pct} % del objetivo diario"><span style="width:${pct}%"></span></div>`
      : '';
    html += `${progress}<p class="day-total">Total ${fmt(totales.kcal)} kcal${diffTxt}</p></article>`;
  });
  return html + '</div></div>';
}

export function trainingHtml(planEntrenamiento) {
  let html = '<div class="matrix-scroll"><div class="days-grid days-grid-training week-matrix">';
  for (const [dia, actividad] of Object.entries(planEntrenamiento || {})) {
    const texto = String(actividad);
    const isRest = texto.startsWith('Descanso');
    const [foco, ...resto] = texto.split('\n');
    const notaIndex = resto.findIndex((l) => l.startsWith('Nota:'));
    const ejercicios = (notaIndex >= 0 ? resto.slice(0, notaIndex) : resto)
      .map((l) => l.replace(/^- /, ''))
      .filter(Boolean);
    const nota = notaIndex >= 0 ? resto[notaIndex] : '';

    html += `<article class="day-card training-card${isRest ? ' is-rest' : ''}">`;
    html += `<h6 class="day-title">${escapeHtml(dia)}${isRest ? '<span class="rest-badge">Descanso</span>' : ''}</h6>`;
    if (isRest) {
      html += `<p class="mb-0">${escapeHtml(texto.replace(/^Descanso[^:]*:\s*/, ''))}</p>`;
    } else {
      html += `<p class="foco">${escapeHtml(foco)}</p><ul>`;
      for (const ej of ejercicios) {
        const [titulo, detalle] = ej.split(': ');
        html += detalle
          ? `<li><strong>${escapeHtml(titulo)}:</strong> ${escapeHtml(detalle)}</li>`
          : `<li>${escapeHtml(ej)}</li>`;
      }
      html += `</ul>`;
      if (nota) html += `<p class="nota">${escapeHtml(nota.replace(/^Nota:\s*/, ''))}</p>`;
    }
    html += '</article>';
  }
  return html + '</div></div>';
}

// Lista de la compra: ingredientes agregados si hay datos (Fase 5);
// si no, platos unicos por comida (planes antiguos sin ingredientes).
export function shoppingHtml(menuSemanal, foodData = null) {
  const compra = generarListaCompra(menuSemanal, foodData);
  if (compra.length) {
    const fmtCantidad = (n) => String(n).replace('.', ',');
    const rows = compra
      .map(
        (ing) =>
          `<li><span class="shopping-name">${escapeHtml(ing.nombre)}${ing.veces > 1 ? ` <span class="shopping-times">×${ing.veces}</span>` : ''}</span>` +
          `<span class="shopping-times">${fmtCantidad(ing.cantidad)} ${escapeHtml(ing.unidad)}</span></li>`,
      )
      .join('');
    return `<div class="shopping-list"><p class="shopping-note">Ingredientes de tu semana, con cantidades segun la racion escalada de cada plato. ` +
      `El ×N es en cuantos platos aparece.</p><ul class="shopping-items">${rows}</ul></div>`;
  }

  const lista = generarListaPlatos(menuSemanal);
  let html = '<div class="shopping-list"><p class="shopping-note">Platos únicos de tu semana, agrupados por comida. ' +
    'Úsala como lista de partida: compra la proteína, la verdura y la despensa que cada plato necesita.</p>';
  for (const comida of MEAL_ORDER) {
    const platos = lista[comida] || [];
    if (!platos.length) continue;
    html += `<h6 class="shopping-title">${escapeHtml(mealLabel(comida))}</h6><ul class="shopping-items">`;
    for (const plato of platos) {
      html += `<li><span class="shopping-name">${escapeHtml(plato.nombre)}</span>` +
        `<span class="shopping-times">×${plato.veces}</span></li>`;
    }
    html += '</ul>';
  }
  return html + '</div>';
}

export function planHtml(menuSemanal, planEntrenamiento, options = {}) {
  return `
    <div class="plan-tabs" role="tablist" aria-label="Plan generado">
      <button type="button" class="plan-tab active" role="tab" aria-selected="true" data-tab="menu">Menú semanal</button>
      <button type="button" class="plan-tab" role="tab" aria-selected="false" data-tab="training">Entrenamiento</button>
      <button type="button" class="plan-tab" role="tab" aria-selected="false" data-tab="shopping">Lista de platos</button>
    </div>
    <div class="tab-pane" data-pane="menu">${menuHtml(menuSemanal, options.targetKcal, options)}</div>
    <div class="tab-pane d-none" data-pane="training">${trainingHtml(planEntrenamiento)}</div>
    <div class="tab-pane d-none" data-pane="shopping">${shoppingHtml(menuSemanal, options.foodData || null)}</div>`;
}
