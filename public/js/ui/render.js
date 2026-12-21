import { escapeHtml } from './dom.js';

// Renderizado de resultados. Todo valor que venga de API/datos se escapa;
// nunca se guarda ni se inyecta HTML generado en versiones anteriores.
export function macrosHtml(res) {
  const pct = (kcal) => (res.calories > 0 ? Math.round((kcal / res.calories) * 100) : 0);
  const row = (name, grams, kcal, fillClass) => `
    <div class="macro-bar-row">
      <div class="macro-head">
        <span class="macro-name">${name}</span>
        <span class="macro-value">${grams} g · ${Math.round(kcal)} kcal</span>
      </div>
      <div class="macro-track"><div class="macro-fill ${fillClass}" style="width:${pct(kcal)}%"></div></div>
    </div>`;
  return `<div class="macro-bars">
    ${row('Proteínas', res.proteinG, res.proteinCal, 'fill-protein')}
    ${row('Grasas', res.fatG, res.fatCal, 'fill-fat')}
    ${row('Carbohidratos', res.carbsG, res.carbsG * 4, 'fill-carbs')}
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
  let html = '<div class="days-grid">';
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
