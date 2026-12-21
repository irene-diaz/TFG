import { escapeHtml } from './dom.js';

// Renderizado de resultados. Todo valor que venga de API/datos se escapa;
// nunca se guarda ni se inyecta HTML generado en versiones anteriores.
const MACRO_COLORS = { protein: '#ff6b00', fat: '#fbbf24', carbs: '#38bdf8' };

export function macrosHtml(res) {
  const carbsCal = res.carbsG * 4;
  const total = res.proteinCal + res.fatCal + carbsCal || res.calories || 1;
  const C = 213.63; // circunferencia r=34
  const parts = [
    { key: 'protein', name: 'Proteínas', grams: res.proteinG, kcal: res.proteinCal },
    { key: 'fat', name: 'Grasas', grams: res.fatG, kcal: res.fatCal },
    { key: 'carbs', name: 'Carbohidratos', grams: res.carbsG, kcal: carbsCal },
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
    .map(
      (p) =>
        `<li><span class="dot" style="background:${MACRO_COLORS[p.key]}"></span>` +
        `<span class="legend-name">${p.name}</span>` +
        `<span class="legend-value">${p.grams} g · ${Math.round(p.kcal)} kcal</span></li>`,
    )
    .join('');

  return `<div class="donut-wrap">
    <svg class="donut-svg" viewBox="0 0 84 84" role="img" aria-label="Distribución de macros">
      <circle cx="42" cy="42" r="34" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="11"></circle>
      ${segments}
      <g class="donut-center">
        <text id="kcalCount" class="donut-kcal" x="42" y="45" text-anchor="middle">${res.calories}</text>
        <text class="donut-kcal-label" x="42" y="56" text-anchor="middle">KCAL/DÍA</text>
      </g>
    </svg>
    <ul class="donut-legend">${legend}</ul>
  </div>`;
}

export function menuHtml(menuSemanal) {
  let html = '<div class="days-grid">';
  for (const [dia, comidas] of Object.entries(menuSemanal)) {
    html += `<article class="day-card"><h6 class="day-title">${escapeHtml(dia)}</h6>`;
    for (const [comida, platos] of Object.entries(comidas)) {
      const plato = platos[0] || { nombre: '-', macros: {} };
      const pretty = comida.replaceAll('_', ' ');
      const label = escapeHtml(pretty.charAt(0).toUpperCase() + pretty.slice(1));
      const kcal = plato.macros?.kcal
        ? `<span class="meal-kcal">${plato.macros.kcal} kcal</span>`
        : '';
      html += `<div class="meal-row"><span class="meal-label">${label}</span><span class="meal-name">${escapeHtml(plato.nombre)}</span>${kcal}</div>`;
    }
    html += '</article>';
  }
  return html + '</div>';
}

export function trainingHtml(planEntrenamiento) {
  let html = '<div class="days-grid days-grid-training">';
  for (const [dia, actividad] of Object.entries(planEntrenamiento)) {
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
  return html + '</div>';
}

// Pestanas Menu / Entrenamiento para la tarjeta de resultados.
export function planHtml(menuSemanal, planEntrenamiento) {
  return `
    <div class="plan-tabs" role="tablist" aria-label="Plan generado">
      <button type="button" class="plan-tab active" role="tab" aria-selected="true" data-tab="menu">Menú semanal</button>
      <button type="button" class="plan-tab" role="tab" aria-selected="false" data-tab="training">Entrenamiento</button>
    </div>
    <div class="tab-pane" data-pane="menu">${menuHtml(menuSemanal)}</div>
    <div class="tab-pane d-none" data-pane="training">${trainingHtml(planEntrenamiento)}</div>`;
}
